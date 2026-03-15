/**
 * Payment routes: SePay checkout (session + membership) and webhook.
 *
 * Checkout (GET /sepay/checkout/:id, POST /sepay/checkout-proxy):
 * - :id can be a Session.session_id (parking) or Payment.payment_id (membership).
 * - When :id is a Payment we use membership-specific order_description and custom_data
 *   (see SepayAdapter.buildCheckoutFormFields orderDescription/customData).
 *
 * Webhook (POST /webhook):
 * - Session: updates session.bill and marks paid.
 * - Membership Payment: marks payment succeeded, grants/extends user.membership_plan.
 *   Out-of-order protection: if the user already has an active membership (different plan)
 *   and this payment is older (payment.createdAt < current plan start_date), we do not
 *   overwrite the newer plan (return 200 without changing membership).
 */
const express = require('express');
const router = express.Router();

const Session = require('../models/Session');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Membership = require('../models/Membership');
const Wallet = require('../models/Wallet');
const WalletPaymentMethod = require('../models/WalletPaymentMethod');
const { getBillAmount } = require('../services/PaymentService');
const { runAutoRenewForExpiringMemberships } = require('../services/AutoRenewService');
const { authenticate, requireAdmin } = require('../middleware/auth');
const SepayAdapter = require('../services/payments/SepayAdapter');
const logger = require('../lib/logger');

/**
 * External script for checkout form auto-submit. Avoids inline script blocked by CSP.
 */
router.get('/sepay/checkout-submit.js', (req, res) => {
  res.set('Content-Type', 'application/javascript');
  res.send("document.getElementById('sepayCheckoutForm').submit();");
});

/**
 * SePay checkout redirect.
 *
 * Kiosk/client opens this URL (returned as payment_url from the API),
 * and this route generates a minimal HTML form that auto-submits to
 * SePay's checkout endpoint using the official SDK fields.
 */
router.get('/sepay/checkout/:id', async (req, res) => {
  try {
    if (!SepayAdapter.isConfigured()) {
      return res.status(503).send('SePay gateway is not configured');
    }

    const { id } = req.params;
    const { returnUrl = '', notifyUrl = '', method = 'qr', amount } = req.query || {};

    // Try to resolve as Session first (existing behavior)
    let effectiveAmount;
    let sessionIdForGateway = null;
    /** When :id is a Payment (membership), this is set so we can use membership-specific checkout copy. */
    let membershipPaymentDoc = null;

    const session = await Session.findOne({ session_id: id });
    if (session) {
      const billAmount = getBillAmount(session);
      effectiveAmount =
        amount != null && !Number.isNaN(Number(amount)) ? Number(amount) : billAmount;
      sessionIdForGateway = session.session_id;
    } else {
      // Fallback: treat :id as Payment.payment_id for membership payments
      const payment = await Payment.findOne({ payment_id: id }).populate('membership_plan');
      if (!payment) {
        return res.status(404).send('Session or payment not found');
      }

      const rawAmount = amount != null && !Number.isNaN(Number(amount)) ? Number(amount) : Number(String(payment.amount || 0));
      if (!(rawAmount > 0)) {
        return res.status(400).send('Invalid amount for checkout');
      }
      effectiveAmount = rawAmount;
      sessionIdForGateway = payment.payment_id;
      membershipPaymentDoc = payment;
    }

    if (!(effectiveAmount > 0)) {
      return res.status(400).send('Invalid amount for checkout');
    }

    const checkoutOptions = {
      sessionId: sessionIdForGateway,
      amount: effectiveAmount,
      method,
      returnUrl,
      notifyUrl
    };
    if (membershipPaymentDoc) {
      const membership = membershipPaymentDoc.membership_plan;
      checkoutOptions.orderDescription = membership?.name
        ? `Membership: ${membership.name}`
        : 'Membership plan';
      checkoutOptions.customData = {
        payment_id: sessionIdForGateway,
        payment_type: 'membership',
        membership_plan_id: membership ? String(membership._id) : ''
      };
    }
    const { checkoutURL, fields } = SepayAdapter.buildCheckoutFormFields(checkoutOptions);

    const inputsHtml = Object.keys(fields)
      .map(
        (key) =>
          `<input type="hidden" name="${key}" value="${String(fields[key]).replace(/"/g, '&quot;')}" />`
      )
      .join('\n');

    // Form POSTs to our proxy so in-app browser only hits same origin; we forward to SePay and return redirect
    const proxyUrl = '/api/payments/sepay/checkout-proxy';
    const refEsc = String(sessionIdForGateway).replace(/"/g, '&quot;');
    const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Redirecting to SePay...</title>
    <style>
      body { font-family: system-ui, sans-serif; padding: 24px; text-align: center; }
      .btn { display: inline-block; margin-top: 16px; padding: 12px 24px; background: #007AFF; color: #fff; border: none; border-radius: 8px; font-size: 16px; cursor: pointer; text-decoration: none; }
      .btn:active { opacity: 0.8; }
    </style>
  </head>
  <body>
    <p>Redirecting to payment gateway, please wait...</p>
    <form id="sepayCheckoutForm" action="${proxyUrl}" method="POST">
      <input type="hidden" name="_ref" value="${refEsc}" />
${inputsHtml}
      <button type="submit" class="btn">Continue to payment</button>
    </form>
    <script>
      setTimeout(function(){ var f = document.getElementById('sepayCheckoutForm'); if (f) f.submit(); }, 300);
    </script>
  </body>
</html>`;

    res.set('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    logger.warn('SePay checkout redirect error', { error: err.message });
    return res.status(500).send('Failed to prepare SePay checkout');
  }
});

/**
 * Proxy for checkout form POST. In-app browsers often block form POST to external SePay;
 * we POST to ourselves then forward to SePay and return the redirect to the client.
 */
router.post('/sepay/checkout-proxy', async (req, res) => {
  try {
    if (!SepayAdapter.isConfigured()) {
      return res.status(503).send('SePay gateway is not configured');
    }
    const ref = req.body && req.body._ref;
    if (!ref) {
      return res.status(400).send('Missing _ref');
    }
    let effectiveAmount;
    let membershipPaymentDoc = null;
    const session = await Session.findOne({ session_id: ref });
    if (session) {
      effectiveAmount = getBillAmount(session);
    } else {
      const payment = await Payment.findOne({ payment_id: ref }).populate('membership_plan');
      if (!payment) return res.status(404).send('Payment or session not found');
      effectiveAmount = Number(String(payment.amount || 0));
      membershipPaymentDoc = payment;
    }
    if (!(effectiveAmount > 0)) return res.status(400).send('Invalid amount');
    const proxyCheckoutOptions = {
      sessionId: ref,
      amount: effectiveAmount,
      method: req.body.method || 'qr',
      returnUrl: req.body.returnUrl || '',
      notifyUrl: req.body.notifyUrl || ''
    };
    if (membershipPaymentDoc) {
      const membership = membershipPaymentDoc.membership_plan;
      proxyCheckoutOptions.orderDescription = membership?.name
        ? `Membership: ${membership.name}`
        : 'Membership plan';
      proxyCheckoutOptions.customData = {
        payment_id: ref,
        payment_type: 'membership',
        membership_plan_id: membership ? String(membership._id) : ''
      };
    }
    const { checkoutURL } = SepayAdapter.buildCheckoutFormFields(proxyCheckoutOptions);
    const bodyCopy = { ...req.body };
    delete bodyCopy._ref;
    const encoded = new URLSearchParams(bodyCopy).toString();
    const forward = await fetch(checkoutURL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encoded,
      redirect: 'manual'
    });
    const location = forward.headers.get('location');
    const text = await forward.text();

    // Diagnose what SePay returned (remove or reduce in production if noisy)
    logger.info('SePay checkout-proxy response', {
      ref,
      status: forward.status,
      location: location || null,
      bodyLength: text.length,
      bodyPreview: text.slice(0, 300)
    });

    if (forward.status >= 301 && forward.status <= 308 && location) {
      // In-app browsers often do not follow 302 after form POST. Return 200 with
      // HTML that redirects via meta + JS, and a clickable link as fallback.
      const safeUrl = String(location).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const linkHref = String(location).replace(/"/g, '&quot;');
      const linkHtml = `<a href="${linkHref}" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#007AFF;color:#fff;text-decoration:none;border-radius:8px;">Continue to payment</a>`;
      res.set('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(
        `<!DOCTYPE html><html><head><meta charset="utf-8"/><meta http-equiv="refresh" content="0;url=${safeUrl}"/><script>window.location.href=${JSON.stringify(location)};</script><title>Redirecting to payment...</title></head><body><p>Redirecting to payment gateway...</p><p>If nothing happens, ${linkHtml}</p></body></html>`
      );
    }

    // No redirect: forward SePay response (e.g. error page or HTML)
    const contentType = forward.headers.get('content-type');
    if (contentType) res.set('Content-Type', contentType);
    res.status(forward.status).send(text);
  } catch (err) {
    logger.warn('SePay checkout proxy error', { error: err.message });
    res.status(500).send('Checkout proxy failed');
  }
});

/**
 * SePay webhook endpoint.
 */
router.post('/webhook', async (req, res) => {
  try {
    if (!SepayAdapter.isConfigured()) {
      return res.status(501).json({ message: 'Payment gateway webhook is not configured' });
    }

    const result = await SepayAdapter.verifyWebhook(req.body, req.headers);

    const {
      session_id: referenceId,
      amount,
      success,
      transaction_id,
      gateway_transaction_id,
      gateway_status,
      gateway_response
    } = result || {};

    if (!referenceId) {
      return res.status(400).json({ message: 'Missing reference in webhook payload' });
    }

    // Branch 1: parking Session bill (existing behavior)
    const session = await Session.findOne({ session_id: referenceId });
    if (session) {
      if (!session.bill || session.bill.status === 'paid') {
        // Idempotent: already paid or no bill to update
        return res.status(200).json({ message: 'Webhook processed (no state change)' });
      }

      const billAmount = getBillAmount(session);
      if (typeof amount === 'number' && amount > 0 && Math.round(amount) !== Math.round(billAmount)) {
        return res.status(400).json({ message: 'Webhook amount does not match session bill amount' });
      }

      if (!success) {
        return res.status(400).json({ message: 'Gateway reported payment failure' });
      }

      session.bill.receipt = {
        amount: session.bill.amount,
        method: session.bill.receipt?.method || 'card',
        transaction_id: transaction_id || gateway_transaction_id || `SEPAY-${Date.now()}`,
        createdAt: new Date(),
        provider: 'sepay',
        gateway_transaction_id,
        gateway_status,
        gateway_response,
        confirmed_via: 'webhook'
      };
      session.bill.status = 'paid';

      await session.save();

      return res.status(200).json({ message: 'Webhook processed successfully (session)' });
    }

    // Branch 2: membership Payment (new behavior)
    const payment = await Payment.findOne({ payment_id: referenceId });
    if (!payment) {
      return res.status(404).json({ message: 'No session or payment found for webhook reference' });
    }

    // Idempotent: if already succeeded or failed, do not re-apply membership
    if (payment.status === 'succeeded' || payment.status === 'failed' || payment.status === 'cancelled') {
      return res.status(200).json({ message: 'Webhook processed (no state change for payment)' });
    }

    if (!success) {
      payment.status = 'failed';
      payment.error_code = gateway_status || 'FAILED';
      payment.error_message = 'Gateway reported payment failure';
      await payment.save();
      return res.status(400).json({ message: 'Gateway reported payment failure (membership payment)' });
    }

    payment.status = 'succeeded';
    payment.provider_payment_id = gateway_transaction_id || transaction_id || payment.provider_payment_id;
    await payment.save();

    // Optionally create a wallet payment method from this successful payment
    if (payment.save_payment_method && !payment.wallet_payment_method) {
      try {
        const wallet =
          (await Wallet.findOne({ user_id: payment.user_id })) ||
          (await new Wallet({ user_id: payment.user_id }).save());

        const providerPaymentMethodId = gateway_transaction_id || transaction_id;
        if (providerPaymentMethodId) {
          const method = new WalletPaymentMethod({
            wallet: wallet._id,
            provider: payment.provider || 'sepay',
            provider_payment_method_id: providerPaymentMethodId,
            label: 'SePay payment method',
            status: 'active'
          });
          await method.save();

          if (!wallet.default_payment_method) {
            wallet.default_payment_method = method._id;
            await wallet.save();
          }

          payment.wallet_payment_method = method._id;
          await payment.save();
        }
      } catch (err) {
        logger.warn('Failed to create wallet payment method from successful payment', {
          payment_id: payment.payment_id,
          error: err.message
        });
      }
    }

    // Grant or extend membership for the user
    const user = await User.findOne({ user_id: payment.user_id });
    const membership = payment.membership_plan
      ? await Membership.findById(payment.membership_plan)
      : null;

    if (!user || !membership) {
      return res.status(200).json({ message: 'Payment succeeded but user or membership not found; no membership change applied' });
    }

    // Avoid overwriting a newer membership with an older payment (e.g. out-of-order webhooks).
    // If user already has an active membership with a start_date and this payment is older, skip update.
    const currentPlan = user.membership_plan || {};
    if (
      currentPlan.status === 'yes' &&
      currentPlan.start_date &&
      String(currentPlan.plan) !== String(membership._id)
    ) {
      const currentStart = new Date(currentPlan.start_date);
      const paymentCreated = payment.createdAt ? new Date(payment.createdAt) : null;
      if (paymentCreated && paymentCreated < currentStart) {
        return res.status(200).json({
          message: 'Webhook processed (membership not updated; newer plan already active)'
        });
      }
    }

    const now = new Date();

    let startDate = now;
    if (
      currentPlan.status === 'yes' &&
      currentPlan.plan &&
      String(currentPlan.plan) === String(membership._id) &&
      currentPlan.end_date &&
      new Date(currentPlan.end_date) > now
    ) {
      // Extend from existing end_date if same plan still active
      startDate = new Date(currentPlan.end_date);
    }

    let endDate;
    if (membership.stat && typeof membership.stat.duration === 'number') {
      const d = new Date(startDate);
      d.setMonth(d.getMonth() + membership.stat.duration);
      endDate = d;
    } else {
      endDate = undefined;
    }

    user.membership_plan = {
      status: 'yes',
      plan: membership._id,
      start_date: startDate,
      end_date: endDate
    };

    await user.save();

    return res.status(200).json({ message: 'Webhook processed successfully (membership payment)' });
  } catch (err) {
    const isAuthError =
      err.message?.includes('X-Secret-Key') ||
      err.message?.includes('Webhook secret not configured');
    if (isAuthError) {
      logger.warn('SePay webhook auth failed', { error: err.message });
      return res.status(401).json({ message: 'Invalid or missing webhook authentication' });
    }
    logger.warn('SePay webhook handler error', { error: err.message });
    return res.status(400).json({ message: err.message || 'Invalid webhook payload' });
  }
});

/**
 * Manual trigger for membership auto-renew job.
 * Intended to be called by an external scheduler or admin tooling.
 */
router.post('/auto-renew/run', authenticate, requireAdmin, async (req, res) => {
  try {
    const { daysBefore, limit } = req.body || {};
    const summary = await runAutoRenewForExpiringMemberships({
      daysBefore: typeof daysBefore === 'number' && daysBefore > 0 ? daysBefore : 3,
      limit: typeof limit === 'number' && limit > 0 ? limit : 50
    });
    return res.status(200).json({ success: true, data: summary });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to run auto-renew job', error: err.message });
  }
});

module.exports = router;

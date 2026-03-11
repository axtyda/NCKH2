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
    const { returnUrl = '', notifyUrl = '', method = 'card', amount } = req.query || {};

    // Try to resolve as Session first (existing behavior)
    let effectiveAmount;
    let sessionIdForGateway = null;

    const session = await Session.findOne({ session_id: id });
    if (session) {
      const billAmount = getBillAmount(session);
      effectiveAmount =
        amount != null && !Number.isNaN(Number(amount)) ? Number(amount) : billAmount;
      sessionIdForGateway = session.session_id;
    } else {
      // Fallback: treat :id as Payment.payment_id for membership payments
      const payment = await Payment.findOne({ payment_id: id });
      if (!payment) {
        return res.status(404).send('Session or payment not found');
      }

      const rawAmount = amount != null && !Number.isNaN(Number(amount)) ? Number(amount) : Number(String(payment.amount || 0));
      if (!(rawAmount > 0)) {
        return res.status(400).send('Invalid amount for checkout');
      }
      effectiveAmount = rawAmount;
      sessionIdForGateway = payment.payment_id;
    }

    if (!(effectiveAmount > 0)) {
      return res.status(400).send('Invalid amount for checkout');
    }

    const { checkoutURL, fields } = SepayAdapter.buildCheckoutFormFields({
      sessionId: sessionIdForGateway,
      amount: effectiveAmount,
      method,
      returnUrl,
      notifyUrl
    });

    const inputsHtml = Object.keys(fields)
      .map(
        (key) =>
          `<input type="hidden" name="${key}" value="${String(fields[key]).replace(/"/g, '&quot;')}" />`
      )
      .join('\n');

    // Use external script (not inline) to avoid CSP script-src 'self' blocking inline scripts
    const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Redirecting to SePay...</title>
  </head>
  <body>
    <p>Redirecting to payment gateway, please wait...</p>
    <form id="sepayCheckoutForm" action="${checkoutURL}" method="POST">
${inputsHtml}
    </form>
    <script src="/api/payments/sepay/checkout-submit.js"></script>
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

    const now = new Date();
    const currentPlan = user.membership_plan || {};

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

const express = require('express');
const router = express.Router();

const Session = require('../models/Session');
const { getBillAmount } = require('../services/PaymentService');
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
router.get('/sepay/checkout/:session_id', async (req, res) => {
  try {
    if (!SepayAdapter.isConfigured()) {
      return res.status(503).send('SePay gateway is not configured');
    }

    const { session_id } = req.params;
    const { returnUrl = '', notifyUrl = '', method = 'card', amount } = req.query || {};

    const session = await Session.findOne({ session_id });
    if (!session) {
      return res.status(404).send('Session not found');
    }

    const billAmount = getBillAmount(session);
    const effectiveAmount =
      amount != null && !Number.isNaN(Number(amount)) ? Number(amount) : billAmount;

    if (!(effectiveAmount > 0)) {
      return res.status(400).send('Invalid amount for checkout');
    }

    const { checkoutURL, fields } = SepayAdapter.buildCheckoutFormFields({
      sessionId: session_id,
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
      session_id: sessionId,
      amount,
      success,
      transaction_id,
      gateway_transaction_id,
      gateway_status,
      gateway_response
    } = result || {};

    if (!sessionId) {
      return res.status(400).json({ message: 'Missing session reference in webhook payload' });
    }

    const session = await Session.findOne({ session_id: sessionId });
    if (!session) {
      return res.status(404).json({ message: 'Session not found for webhook reference' });
    }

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

    return res.status(200).json({ message: 'Webhook processed successfully' });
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

module.exports = router;

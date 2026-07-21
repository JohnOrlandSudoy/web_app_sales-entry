/**
 * Vercel Serverless — POST /api/send-invoice
 * Uses Settings sender + Gmail App Password (free). Same as device SMTP+CSV.
 */
import { sendInvoiceSmtp } from './_smtp.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      acceptsSettingsSmtp: true,
      hint: 'POST with from + smtpPass + to + csv',
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const result = await sendInvoiceSmtp(req.body || {});
    if (!result.ok) {
      return res.status(result.status || 500).json({ ok: false, error: result.error });
    }
    return res.status(200).json({
      ok: true,
      messageId: result.messageId,
      via: result.via,
    });
  } catch (err) {
    console.error('[mail] handler error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to send email',
    });
  }
}

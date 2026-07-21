/**
 * Shared Gmail SMTP send (device-style). Used by Vercel /api and Vite dev middleware.
 * Free: nodemailer + Gmail App Password for the sender account.
 */
import nodemailer from 'nodemailer';

function trimPass(pass) {
  return String(pass || '')
    .replace(/\s+/g, '')
    .trim();
}

function createTransport({ user, pass, host, port, secure }) {
  const u = (user || '').trim();
  const p = trimPass(pass);
  if (!u || !p) return null;

  return nodemailer.createTransport({
    host: (host || 'smtp.gmail.com').trim(),
    port,
    secure,
    requireTLS: !secure && port === 587,
    auth: { user: u, pass: p },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
  });
}

function friendlySmtpError(err) {
  const msg = String(err?.message || err || 'Failed to send email');
  const low = msg.toLowerCase();
  if (
    low.includes('invalid login') ||
    low.includes('username and password') ||
    low.includes('badcredentials') ||
    low.includes('535')
  ) {
    return 'Gmail rejected login. App Password must be for the SENDER email (16 chars from myaccount.google.com/apppasswords), not your normal password.';
  }
  if (
    low.includes('enotfound') ||
    low.includes('econnrefused') ||
    low.includes('etimedout') ||
    low.includes('timeout')
  ) {
    return `Cannot reach Gmail SMTP (${msg}). Check internet / firewall.`;
  }
  return msg;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtml(body) {
  const { promoHeadName, rows } = body;
  const tr = (rows || [])
    .map(
      (r) =>
        `<tr>
          <td>${escapeHtml(r.date)}</td>
          <td>${escapeHtml(r.salesman)}</td>
          <td>${escapeHtml(r.barcode)}</td>
          <td style="text-align:right">${Number(r.price).toFixed(2)}</td>
          <td style="text-align:right">${r.qty}</td>
          <td style="text-align:right">${r.totQty ?? ''}</td>
          <td style="text-align:right">${r.sysTotal ?? ''}</td>
          <td style="text-align:right">${r.manual ?? ''}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html><body style="font-family:Arial,sans-serif;background:#0f172a;color:#e2e8f0;padding:16px">
  <h2 style="color:#eab308">Daily Sales Invoice</h2>
  <p>Promo head: <strong>${escapeHtml(promoHeadName || '')}</strong></p>
  <table border="1" cellpadding="4" cellspacing="0" style="border-collapse:collapse;font-size:12px;width:100%">
    <thead style="background:#1e293b;color:#eab308">
      <tr>
        <th>Date</th><th>Salesman</th><th>Barcode</th>
        <th>Price</th><th>Qty</th><th>Tot Qty</th><th>Sys Total</th><th>Manual</th>
      </tr>
    </thead>
    <tbody>${tr}</tbody>
  </table>
</body></html>`;
}

/**
 * @param {Record<string, unknown>} body
 * @returns {Promise<{ ok: true, messageId?: string, via?: string } | { ok: false, error: string, status: number }>}
 */
export async function sendInvoiceSmtp(body) {
  const {
    to,
    from,
    smtpPass,
    smtpHost,
    promoHeadName,
    subject,
    text,
    html,
    rows,
    csv,
    csvFilename,
  } = body || {};

  if (!to || !String(to).includes('@')) {
    return { ok: false, status: 400, error: 'Missing or invalid recipient email.' };
  }

  const mailFrom = String(from || process.env.SMTP_FROM || process.env.SMTP_USER || '').trim();
  const pass = trimPass(smtpPass || process.env.SMTP_PASS);
  if (!mailFrom || !mailFrom.includes('@')) {
    return {
      ok: false,
      status: 400,
      error: 'Set sender email in Settings (same as device).',
    };
  }
  if (!pass) {
    return {
      ok: false,
      status: 400,
      error: 'Set Gmail App Password in Settings (for the sender email), then Save.',
    };
  }

  const host = String(smtpHost || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const attempts = [
    { port: 587, secure: false, label: '587 STARTTLS' },
    { port: 465, secure: true, label: '465 SSL' },
  ];

  const mailSubject =
    subject ||
    (csv
      ? 'Daily Sales Invoice (CSV)'
      : `Daily Sales Invoice — ${promoHeadName || 'Promo Head'}`);

  const mailText =
    text ||
    (csv
      ? 'Daily sales invoice attached as CSV.'
      : 'See HTML invoice attached in body.');

  const attachments = [];
  if (typeof csv === 'string' && csv.length > 0) {
    attachments.push({
      filename: csvFilename || 'daily_sales.csv',
      content: csv,
      contentType: 'text/csv',
    });
  }

  let lastErr = null;
  for (const attempt of attempts) {
    const transport = createTransport({
      user: mailFrom,
      pass,
      host,
      port: attempt.port,
      secure: attempt.secure,
    });
    if (!transport) continue;

    try {
      console.log(`[mail] send ${mailFrom} → ${to} via ${host}:${attempt.port}`);
      const info = await transport.sendMail({
        from: mailFrom,
        to: String(to).trim(),
        subject: mailSubject,
        text: mailText,
        html: html || (csv ? undefined : buildHtml({ promoHeadName, rows })),
        attachments,
      });
      console.log(`[mail] OK ${attempt.label} id=${info.messageId}`);
      return { ok: true, messageId: info.messageId, via: attempt.label };
    } catch (err) {
      lastErr = err;
      console.error(`[mail] ${attempt.label} failed:`, err?.message || err);
    }
  }

  return { ok: false, status: 500, error: friendlySmtpError(lastErr) };
}

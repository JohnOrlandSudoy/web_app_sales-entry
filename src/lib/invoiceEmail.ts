import type { AppSettings, SalesEntry } from '../types';
import { generateSalesCSV, padBarcode } from './storage';

export function buildInvoiceReviewRows(entries: SalesEntry[]) {
  const rows = entries.flatMap((entry) => {
    const lastIdx = entry.items.length - 1;
    return entry.items.map((item, itemIdx) => ({
      entry,
      item,
      isLastInSale: itemIdx === lastIdx,
    }));
  });

  rows.sort((a, b) => {
    const byName = a.entry.employeeName.localeCompare(b.entry.employeeName);
    if (byName !== 0) return byName;
    return a.entry.date.localeCompare(b.entry.date);
  });

  const totalQtyBySalesman = new Map<string, number>();
  for (const { entry, item } of rows) {
    totalQtyBySalesman.set(
      entry.employeeName,
      (totalQtyBySalesman.get(entry.employeeName) ?? 0) + item.quantity
    );
  }

  const lastRowBySalesman = new Map<string, number>();
  rows.forEach((r, i) => lastRowBySalesman.set(r.entry.employeeName, i));

  return rows.map((r, i) => ({
    ...r,
    isLastForSalesman: lastRowBySalesman.get(r.entry.employeeName) === i,
    salesmanTotalQty: totalQtyBySalesman.get(r.entry.employeeName) ?? 0,
    barcodeDisplay: padBarcode(r.item.barcode),
  }));
}

/**
 * Same approach as device (`app_mail.cpp`):
 * SMTP send with CSV attachment using Settings sender / app password / recipient.
 * Local: Vite middleware. Production: Vercel `/api/send-invoice` (free Gmail SMTP).
 */
export async function sendInvoiceEmail(
  settings: AppSettings,
  entries: SalesEntry[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = settings.recipientEmail?.trim();
  const from = settings.senderEmail?.trim();
  const smtpPass = (settings.smtpAppPassword ?? '').replace(/\s+/g, '').trim();

  if (!from) {
    return { ok: false, error: 'Set sender email in Settings.' };
  }
  if (!smtpPass) {
    return { ok: false, error: 'Set Gmail App Password in Settings (same as device).' };
  }
  if (!to) {
    return { ok: false, error: 'Set recipient email in Settings.' };
  }
  if (entries.length === 0) {
    return { ok: false, error: 'Nothing ready to email.' };
  }

  const csv = generateSalesCSV(entries, {
    storeCode: settings.storeCode,
    employees: settings.employees,
  });

  let res: Response;
  try {
    res = await fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        from,
        smtpPass,
        subject: 'Daily Sales Invoice (CSV)',
        text: 'Daily sales invoice attached as CSV.',
        csv,
        csvFilename: 'daily_sales.csv',
        promoHeadName: settings.promoHeadName,
      }),
    });
  } catch {
    return {
      ok: false,
      error: 'Cannot reach /api/send-invoice. Redeploy the web app (Vercel API) or restart npm run dev.',
    };
  }

  const raw = await res.text();
  let data: { ok?: boolean; error?: string } = {};
  try {
    data = JSON.parse(raw) as { ok?: boolean; error?: string };
  } catch {
    if (res.status === 404 || res.status === 500 || res.status === 502 || res.status === 504) {
      return {
        ok: false,
        error:
          'Email API missing on this deploy. Push latest code and redeploy Vercel (needs /api/send-invoice).',
      };
    }
    return { ok: false, error: `Email server error (${res.status})` };
  }

  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: data.error || `Email server error (${res.status})`,
    };
  }

  return { ok: true };
}

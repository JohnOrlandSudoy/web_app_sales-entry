import type { AppSettings, SalesEntry } from '../types';
import { generateSalesCSV, padBarcode, downloadText } from './storage';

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

/** Web: download CSV (+ optional mailto). Real SMTP needs a backend like the root app. */
export async function sendInvoiceEmail(
  settings: AppSettings,
  entries: SalesEntry[]
): Promise<{ ok: true; mode: 'csv' | 'api' } | { ok: false; error: string }> {
  const to = settings.recipientEmail?.trim();
  if (!to) {
    return { ok: false, error: 'Set invoice recipient email in Settings first.' };
  }
  if (entries.length === 0) {
    return { ok: false, error: 'No pending invoice rows.' };
  }

  try {
    const res = await fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        from: settings.senderEmail?.trim() || undefined,
        promoHeadName: settings.promoHeadName,
        subject: `Daily Sales Invoice — ${settings.promoHeadName}`,
        csv: generateSalesCSV(entries),
      }),
    });
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (data.ok !== false) return { ok: true, mode: 'api' };
    }
  } catch {
    /* fall through to CSV download */
  }

  const dates = [...new Set(entries.map((e) => e.date))].sort().join('_');
  downloadText(`sales_invoice_${dates || 'export'}.csv`, generateSalesCSV(entries));

  const subject = encodeURIComponent(`Daily Sales Invoice — ${settings.promoHeadName}`);
  const body = encodeURIComponent(
    `Please find the attached / downloaded CSV for daily sales.\nPromo head: ${settings.promoHeadName}\nStore: ${settings.storeCode || '—'}\nPromo: ${settings.promoCode || '—'}`
  );
  window.open(`mailto:${to}?subject=${subject}&body=${body}`, '_blank');

  return { ok: true, mode: 'csv' };
}

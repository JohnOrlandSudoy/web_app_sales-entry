import { Download, Send } from 'lucide-react';
import type { AppSettings, SalesEntry } from '../types';
import { buildInvoiceReviewRows } from '../lib/invoiceEmail';
import { generateSalesCSV, downloadText, resolvePromoCode } from '../lib/storage';

interface Props {
  pending: SalesEntry[];
  settings: AppSettings;
  sending: boolean;
  message: string;
  onSend: () => void;
  onClose: () => void;
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EmailScreen({
  pending,
  settings,
  sending,
  message,
  onSend,
  onClose,
}: Props) {
  const rows = buildInvoiceReviewRows(pending);

  const download = () => {
    if (pending.length === 0) return;
    const dates = [...new Set(pending.map((e) => e.date))].sort().join('_');
    downloadText(
      `sales_invoice_${dates || 'export'}.csv`,
      generateSalesCSV(pending, {
        storeCode: settings.storeCode,
        employees: settings.employees,
      })
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Invoice email</h2>
          <p className="text-sm text-mist">
            Closed + cash-matched sales → SMTP with CSV (same as device) ({pending.length})
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Back
          </button>
          <button type="button" className="btn-ghost" disabled={pending.length === 0} onClick={download}>
            <Download size={16} /> CSV
          </button>
          <button type="button" className="btn-success" disabled={pending.length === 0 || sending} onClick={onSend}>
            <Send size={16} /> {sending ? 'Sending…' : 'Send invoice'}
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-cyan/30 bg-cyan-dim/30 px-4 py-3 text-sm text-cyan">
          {message}
        </div>
      )}

      {pending.length === 0 ? (
        <div className="card p-10 text-center text-sm text-ash">
          Nothing pending. Close sales on Sales, then Match cash on Dash.
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase text-ash">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Store</th>
                <th className="px-3 py-2.5">Promo</th>
                <th className="px-3 py-2.5">Salesman</th>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">TotQty</th>
                <th className="px-3 py-2.5 text-right">Sys</th>
                <th className="px-3 py-2.5 text-right">Manual</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.entry.id}-${r.item.id}-${i}`} className="border-t border-line/60">
                  <td className="px-3 py-2 text-mist">{r.entry.date}</td>
                  <td className="px-3 py-2 font-mono text-xs text-mist">{settings.storeCode || '—'}</td>
                  <td className="px-3 py-2 font-mono text-xs text-cyan">
                    {resolvePromoCode(r.entry, settings.employees) || '—'}
                  </td>
                  <td className="px-3 py-2 text-mint">{r.entry.employeeName}</td>
                  <td className="px-3 py-2 font-mono text-xs text-white">{r.barcodeDisplay}</td>
                  <td className="px-3 py-2 text-right font-mono">{r.item.price.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">{r.item.quantity}</td>
                  <td className="px-3 py-2 text-right text-cyan">
                    {r.isLastForSalesman ? r.salesmanTotalQty : ''}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-sun">
                    {r.isLastInSale ? peso(r.entry.grandTotal) : ''}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {r.isLastInSale ? (r.entry.manualTotal ?? 0).toFixed(2) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

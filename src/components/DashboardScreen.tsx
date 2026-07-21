import { useRef, useState } from 'react';
import { CheckCircle2, XCircle, List, ScanBarcode } from 'lucide-react';
import type { CashReconciliation, Employee, SalesEntry } from '../types';
import { salesSentKey } from '../lib/storage';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner';

interface Props {
  entries: SalesEntry[];
  employees: Employee[];
  reconciliation: CashReconciliation[];
  selectedDate: string;
  sentSalesKeys: string[];
  isDayFullySent: boolean;
  onReconcile: (rec: CashReconciliation) => void;
  onGoToSales: (employeeId: string) => void;
  /** Scan on Dash → open Sales with this barcode (scanner = keyboard) */
  onScanToSales: (barcode: string) => void;
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DashboardScreen({
  entries,
  employees,
  reconciliation,
  selectedDate,
  sentSalesKeys,
  isDayFullySent,
  onReconcile,
  onGoToSales,
  onScanToSales,
}: Props) {
  const sent = new Set(sentSalesKeys);
  const [cashInput, setCashInput] = useState('');
  const [selectedEmp, setSelectedEmp] = useState('');
  const [viewEmp, setViewEmp] = useState<string | null>(null);
  const cashRef = useRef<HTMLInputElement>(null);

  useHidBarcodeScanner(!viewEmp, (code) => {
    // Don't steal cash typing bursts that are short decimals
    if (/^\d{1,3}(\.\d*)?$/.test(code) && code.length < 6) return;
    onScanToSales(code);
  });

  const today = entries.filter((e) => e.date === selectedDate);

  const summary = employees.map((emp) => {
    const empEntries = today.filter((e) => e.employeeId === emp.id);
    const totalSales = empEntries.reduce((s, e) => s + e.grandTotal, 0);
    const itemCount = empEntries.reduce((s, e) => s + e.items.length, 0);
    const hasOpen = empEntries.some((e) => e.status === 'OPEN');
    const isEmailed = sent.has(salesSentKey(emp.id, selectedDate));
    const status: 'OPEN' | 'CLOSED' | 'SENT' | '-' = isEmailed
      ? 'SENT'
      : empEntries.length === 0
        ? '-'
        : hasOpen
          ? 'OPEN'
          : 'CLOSED';
    const rec = reconciliation.find(
      (r) =>
        r.employeeId === emp.id &&
        r.date === selectedDate &&
        Math.abs(r.systemTotal - totalSales) < 0.01
    );
    return { ...emp, totalSales, itemCount, status, rec, entries: empEntries };
  });

  const view = summary.find((s) => s.id === viewEmp);
  const selectedSent = selectedEmp ? sent.has(salesSentKey(selectedEmp, selectedDate)) : false;

  const reconcile = () => {
    if (!selectedEmp || !cashInput || selectedSent) return;
    const emp = summary.find((s) => s.id === selectedEmp);
    if (!emp || emp.status === '-' || emp.status === 'OPEN') return;
    const actualCash = parseFloat(cashInput) || 0;
    onReconcile({
      employeeId: selectedEmp,
      date: selectedDate,
      systemTotal: emp.totalSales,
      actualCash,
      status: Math.abs(actualCash - emp.totalSales) < 0.01 ? 'MATCH' : 'NOT MATCH',
    });
    setCashInput('');
    setSelectedEmp('');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="font-display text-lg font-bold text-white">Daily summary</h2>
          {isDayFullySent && (
            <span className="chip bg-mint-dim text-mint">Day sent</span>
          )}
        </div>

        <div className="mx-3 mt-3 flex items-center gap-2 rounded-xl border border-cyan/25 bg-cyan-dim/25 px-3 py-2 text-xs text-cyan md:mx-4">
          <ScanBarcode size={16} className="shrink-0" />
          <span>
            Scanner = keyboard — scan any barcode here to jump to Sales (no programming needed).
          </span>
        </div>

        {/* Mobile cards */}
        <div className="mt-3 space-y-2 p-3 md:hidden">
          {summary.map((s) => (
            <div key={s.id} className="rounded-xl border border-line bg-ink-soft p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-mint">{s.name}</div>
                  <div className="mt-0.5 font-mono text-sun">{peso(s.totalSales)}</div>
                  <div className="text-xs text-ash">{s.itemCount} items · {s.status}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {s.rec?.status === 'MATCH' ? (
                    <CheckCircle2 className="text-mint" size={18} />
                  ) : s.rec ? (
                    <XCircle className="text-coral" size={18} />
                  ) : (
                    <span className="text-xs text-ash">No rec</span>
                  )}
                  <button type="button" className="btn-ghost !py-1 !text-xs" onClick={() => setViewEmp(s.id)}>
                    <List size={12} /> Items
                  </button>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <button type="button" className="btn-ghost flex-1 !py-2 !text-xs" onClick={() => onGoToSales(s.id)}>
                  Sales
                </button>
                {s.status === 'CLOSED' && !sent.has(salesSentKey(s.id, selectedDate)) && (
                  <button
                    type="button"
                    className="btn-primary flex-1 !py-2 !text-xs"
                    onClick={() => {
                      setSelectedEmp(s.id);
                      setCashInput('');
                    }}
                  >
                    Reconcile
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="bg-panel-2 text-left text-xs uppercase text-ash">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5 text-right">Sales</th>
                <th className="px-4 py-2.5 text-right">Items</th>
                <th className="px-4 py-2.5 text-center">Status</th>
                <th className="px-4 py-2.5 text-center">Rec</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {summary.map((s) => (
                <tr key={s.id} className="border-t border-line/70">
                  <td className="px-4 py-3 font-semibold text-mint">{s.name}</td>
                  <td className="px-4 py-3 text-right font-mono text-sun">{peso(s.totalSales)}</td>
                  <td className="px-4 py-3 text-right text-mist">{s.itemCount}</td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`chip ${
                        s.status === 'OPEN'
                          ? 'bg-ember/20 text-ember'
                          : s.status === 'CLOSED'
                            ? 'bg-mint-dim text-mint'
                            : s.status === 'SENT'
                              ? 'bg-cyan-dim text-cyan'
                              : 'bg-panel-2 text-ash'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {s.rec?.status === 'MATCH' ? (
                      <CheckCircle2 className="mx-auto text-mint" size={18} />
                    ) : s.rec ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-coral"
                        onClick={() => {
                          setSelectedEmp(s.id);
                          setCashInput('');
                        }}
                      >
                        <XCircle size={18} /> Retry
                      </button>
                    ) : (
                      <span className="text-ash">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" className="btn-ghost !px-2 !py-1.5" onClick={() => setViewEmp(s.id)}>
                        <List size={14} />
                      </button>
                      <button type="button" className="btn-ghost !px-2 !py-1.5 !text-xs" onClick={() => onGoToSales(s.id)}>
                        Open
                      </button>
                      {s.status === 'CLOSED' && !sent.has(salesSentKey(s.id, selectedDate)) && (
                        <button
                          type="button"
                          className="btn-primary !px-2 !py-1.5 !text-xs"
                          onClick={() => {
                            setSelectedEmp(s.id);
                            setCashInput('');
                          }}
                        >
                          Rec
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-3 p-4 sm:p-5 sm:max-w-md">
        <h3 className="font-display font-bold text-white">Cash reconcile</h3>
        <select
          className="field"
          value={selectedEmp}
          onChange={(e) => setSelectedEmp(e.target.value)}
        >
          <option value="">Select salesman</option>
          {summary
            .filter((s) => s.status === 'CLOSED' || s.rec)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {peso(s.totalSales)}
              </option>
            ))}
        </select>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ash">
            Actual cash (type on keyboard)
          </span>
          <input
            ref={cashRef}
            className="field font-mono text-mint"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={cashInput}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.]/g, '');
              if (v.length >= 8 && !v.includes('.')) {
                setCashInput('');
                onScanToSales(v);
                return;
              }
              setCashInput(v.slice(0, 10));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                reconcile();
              }
            }}
          />
        </label>
        <button
          type="button"
          className="btn-success w-full"
          disabled={!selectedEmp || !cashInput || selectedSent}
          onClick={reconcile}
        >
          Match cash
        </button>
      </section>

      {view && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="card max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-b-none p-4 sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display font-bold">{view.name} items</h3>
              <button type="button" className="btn-ghost !py-1.5" onClick={() => setViewEmp(null)}>
                Close
              </button>
            </div>
            {view.entries.flatMap((e) => e.items).length === 0 ? (
              <p className="py-6 text-center text-sm text-ash">No items</p>
            ) : (
              <ul className="divide-y divide-line">
                {view.entries.flatMap((e) =>
                  e.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2 py-2 text-sm">
                      <div className="min-w-0">
                        <div className="font-mono text-mint">{item.barcode}</div>
                        {item.discount > 0 && (
                          <div className="text-xs text-coral">−{item.discount}% off</div>
                        )}
                      </div>
                      <span className="shrink-0 text-sun">{peso(item.lineTotal)}</span>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

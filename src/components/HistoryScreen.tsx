import { useMemo, useState } from 'react';
import type { CashReconciliation, SalesEntry } from '../types';
import { buildWeekRecords, isEntryReconciled, salesSentKey } from '../lib/storage';

interface Props {
  sales: SalesEntry[];
  sentSales: SalesEntry[];
  reconciliation: CashReconciliation[];
  sentSalesKeys: string[];
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function HistoryScreen({
  sales,
  sentSales,
  reconciliation,
  sentSalesKeys,
}: Props) {
  const all = useMemo(() => [...sales, ...sentSales], [sales, sentSales]);
  const weeks = useMemo(() => buildWeekRecords(all), [all]);
  const [openWeek, setOpenWeek] = useState<string | null>(weeks[0]?.weekKey ?? null);
  const sent = new Set(sentSalesKeys);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="mb-2">
        <h2 className="font-display text-xl font-bold text-white">Weekly history</h2>
        <p className="text-sm text-mist">Active and emailed sales by week</p>
      </div>

      {weeks.length === 0 && (
        <div className="card p-8 text-center text-sm text-ash">No sales recorded yet</div>
      )}

      {weeks.map((week) => {
        const open = openWeek === week.weekKey;
        const total = week.entries.reduce((s, e) => s + e.grandTotal, 0);
        return (
          <div key={week.weekKey} className="card overflow-hidden">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-panel-2/50"
              onClick={() => setOpenWeek(open ? null : week.weekKey)}
            >
              <div>
                <div className="font-semibold text-white">{week.weekLabel}</div>
                <div className="text-xs text-ash">
                  {week.entries.length} entries · {peso(total)}
                </div>
              </div>
              <span className="text-cyan">{open ? '−' : '+'}</span>
            </button>
            {open && (
              <ul className="divide-y divide-line border-t border-line">
                {week.entries
                  .slice()
                  .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName))
                  .map((e) => {
                    const emailed = sent.has(salesSentKey(e.employeeId, e.date));
                    const recOk = isEntryReconciled(e, reconciliation);
                    return (
                      <li key={e.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-mint">{e.employeeName}</div>
                          <div className="text-xs text-ash">
                            {e.date} · {e.items.length} items · {e.status}
                          </div>
                        </div>
                        <div className="font-mono text-sun">{peso(e.grandTotal)}</div>
                        <div className="flex gap-1">
                          {recOk && <span className="chip bg-mint-dim text-mint">Rec</span>}
                          {emailed && <span className="chip bg-cyan-dim text-cyan">Sent</span>}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

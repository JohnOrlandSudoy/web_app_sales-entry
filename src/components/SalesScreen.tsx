import { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2, Send, AlertTriangle, ScanBarcode } from 'lucide-react';
import type { Employee, SalesEntry, SalesItem } from '../types';
import { genId, padBarcode, getWeekKey } from '../lib/storage';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner';

interface Props {
  employees: Employee[];
  existingEntry: SalesEntry | null;
  selectedEmployeeId: string;
  onEmployeeChange: (id: string) => void;
  selectedDate: string;
  isSent: boolean;
  onSubmit: (entry: SalesEntry) => void;
  initialBarcode?: string | null;
  onInitialBarcodeConsumed?: () => void;
}

const DISCOUNTS = [0, 10, 20] as const;

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function normalizeBarcode(code: string): string {
  const digits = code.replace(/\D/g, '');
  const raw = digits || code.replace(/[^\w-]/g, '');
  if (!raw) return '';
  return raw.length > 13 ? raw.slice(-13) : raw;
}

function lineTotal(price: number, discountPct: number, qty = 1): number {
  return Math.round(price * qty * (1 - discountPct / 100) * 100) / 100;
}

export default function SalesScreen({
  employees,
  existingEntry,
  selectedEmployeeId,
  onEmployeeChange,
  selectedDate,
  isSent,
  onSubmit,
  initialBarcode,
  onInitialBarcodeConsumed,
}: Props) {
  const [employeeId, setEmployeeId] = useState(selectedEmployeeId);
  const [barcode, setBarcode] = useState('');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState(0);
  const [items, setItems] = useState<SalesItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [manualTotal, setManualTotal] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  const focusBarcode = () => {
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  };

  const focusPrice = () => {
    requestAnimationFrame(() => priceInputRef.current?.focus());
  };

  useEffect(() => {
    setEmployeeId(selectedEmployeeId);
    setEditingId(null);
    setBarcode('');
    setPrice('');
    setDiscount(0);
    setReviewing(false);
    setManualTotal('');
    setItems(existingEntry?.items ?? []);
    focusBarcode();
  }, [existingEntry?.id, selectedEmployeeId, selectedDate]);

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 1800);
  };

  useEffect(() => {
    if (!initialBarcode) return;
    const next = normalizeBarcode(initialBarcode);
    if (!next || isSent) {
      onInitialBarcodeConsumed?.();
      return;
    }
    setBarcode(next);
    onInitialBarcodeConsumed?.();
    flash(`Scanned ${padBarcode(next.replace(/\D/g, '') || next)}`);
    focusPrice();
  }, [initialBarcode]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyScannedBarcode = (code: string) => {
    if (isSent || reviewing || confirmOpen) return;
    const next = normalizeBarcode(code);
    if (!next) return;
    setBarcode(next);
    flash(`Scanned ${padBarcode(next.replace(/\D/g, '') || next)}`);
    focusPrice();
  };

  useHidBarcodeScanner(!isSent && !reviewing && !confirmOpen, applyScannedBarcode);

  const emp = employees.find((e) => e.id === employeeId);
  const grandTotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const priceNum = parseFloat(price);
  const previewTotal =
    !Number.isNaN(priceNum) && priceNum > 0 ? lineTotal(priceNum, discount) : null;
  const modified =
    existingEntry != null
      ? JSON.stringify(items) !== JSON.stringify(existingEntry.items)
      : items.length > 0;
  const alreadyClosed = existingEntry?.status === 'CLOSED' && !modified;

  const draft = (list: SalesItem[]): SalesEntry => ({
    id: existingEntry?.id || genId(),
    employeeId,
    employeeName: emp?.name || 'Unknown',
    items: list,
    grandTotal: Math.round(list.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100,
    status:
      existingEntry?.status === 'CLOSED' &&
      JSON.stringify(list) !== JSON.stringify(existingEntry.items)
        ? 'OPEN'
        : existingEntry?.status || 'OPEN',
    date: selectedDate,
    weekKey: getWeekKey(selectedDate),
  });

  const switchEmp = (id: string) => {
    if (reviewing || isSent) {
      setEmployeeId(id);
      onEmployeeChange(id);
      return;
    }
    if (items.length > 0) onSubmit(draft(items));
    setEmployeeId(id);
    onEmployeeChange(id);
  };

  const addItem = () => {
    if (isSent) return flash('Invoice already sent');
    const p = parseFloat(price);
    if (!barcode || Number.isNaN(p) || p <= 0) return flash('Scan barcode, then enter price');
    const item: SalesItem = {
      id: editingId || genId(),
      barcode: padBarcode(barcode),
      price: p,
      discount,
      quantity: 1,
      lineTotal: lineTotal(p, discount),
    };
    const next = editingId ? items.map((i) => (i.id === editingId ? item : i)) : [...items, item];
    setItems(next);
    onSubmit(draft(next));
    setBarcode('');
    setPrice('');
    setDiscount(0);
    setEditingId(null);
    flash(editingId ? 'Item updated' : 'Item added');
    focusBarcode();
  };

  const removeItem = (id: string) => {
    if (isSent) return;
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    if (editingId === id) {
      setEditingId(null);
      setBarcode('');
      setPrice('');
      setDiscount(0);
    }
    if (next.length > 0) onSubmit(draft(next));
  };

  const editItem = (item: SalesItem) => {
    if (isSent || reviewing) return;
    setEditingId(item.id);
    setBarcode(item.barcode.replace(/^0+/, '') || '0');
    setPrice(String(item.price));
    setDiscount(item.discount === 10 || item.discount === 20 ? item.discount : 0);
    focusBarcode();
  };

  const startReview = () => {
    if (isSent) return flash('Invoice already sent');
    if (items.length === 0) return flash('Add items first');
    if (alreadyClosed) {
      setReviewing(true);
      return;
    }
    setReviewing(true);
    setManualTotal('');
    setMismatch(false);
    requestAnimationFrame(() => confirmInputRef.current?.focus());
  };

  const doClose = () => {
    const entry: SalesEntry = {
      ...draft(items),
      grandTotal: Math.round(grandTotal * 100) / 100,
      manualTotal: parseFloat(manualTotal) || 0,
      status: 'CLOSED',
    };
    onSubmit(entry);
    setConfirmOpen(false);
    setReviewing(false);
    setManualTotal('');
    flash('Sale closed');
    focusBarcode();
  };

  const trySubmit = () => {
    const input = parseFloat(manualTotal) || 0;
    const sys = Math.round(grandTotal * 100) / 100;
    if (Math.abs(input - sys) > 0.01) {
      setMismatch(true);
      flash('Total mismatch');
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <section className="card space-y-4 p-4 sm:p-5">
        {isSent && (
          <div className="chip bg-mint-dim text-mint">Invoice sent — read only</div>
        )}
        {alreadyClosed && !isSent && (
          <div className="chip bg-cyan-dim text-cyan">Posted — edit to reopen</div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ash">
            Promo staff
          </span>
          <select
            className="field"
            value={employeeId}
            disabled={isSent}
            onChange={(e) => switchEmp(e.target.value)}
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.promoCode ? `${e.promoCode} · ${e.name}` : e.name}
              </option>
            ))}
          </select>
        </label>

        {!reviewing ? (
          <>
            {!isSent && (
              <div className="flex items-center gap-2 rounded-xl border border-cyan/25 bg-cyan-dim/25 px-3 py-2 text-xs text-cyan">
                <ScanBarcode size={16} className="shrink-0" />
                <span>Scan barcode (keyboard), type price, pick discount — phone or PC keyboard.</span>
              </div>
            )}

            <label className="block rounded-xl border border-cyan/40 bg-cyan-dim/30 px-3 py-2.5 shadow-glow">
              <div className="text-[11px] uppercase text-ash">Barcode</div>
              <input
                ref={barcodeInputRef}
                data-scanner="barcode"
                inputMode="text"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={isSent}
                value={barcode}
                placeholder="Scan or type…"
                onChange={(e) => setBarcode(e.target.value.replace(/\D/g, '').slice(0, 13))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (barcode.length >= 4) focusPrice();
                  }
                }}
                className="mt-1 w-full bg-transparent font-mono text-base text-mint outline-none placeholder:text-ash"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="rounded-xl border border-line bg-ink-soft px-3 py-2.5">
                <div className="text-[11px] uppercase text-ash">Price</div>
                <input
                  ref={priceInputRef}
                  inputMode="decimal"
                  autoComplete="off"
                  disabled={isSent}
                  value={price}
                  placeholder="0.00"
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^\d.]/g, '');
                    const parts = v.split('.');
                    const clean =
                      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : v;
                    setPrice(clean.slice(0, 10));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addItem();
                    }
                  }}
                  className="mt-1 w-full bg-transparent font-mono text-base text-mint outline-none placeholder:text-ash"
                />
              </label>

              <div className="rounded-xl border border-line bg-ink-soft px-3 py-2.5">
                <div className="text-[11px] uppercase text-ash">Discount</div>
                <div className="mt-2 flex gap-2">
                  {DISCOUNTS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={isSent}
                      onClick={() => setDiscount(d)}
                      className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${
                        discount === d
                          ? 'bg-ember/25 text-sun border border-ember/50'
                          : 'bg-panel-2 text-mist border border-line hover:text-white'
                      }`}
                    >
                      {d}%
                    </button>
                  ))}
                </div>
                {previewTotal != null && (
                  <p className="mt-2 text-xs text-mist">
                    Line total:{' '}
                    <span className="font-mono text-sun">{peso(previewTotal)}</span>
                    {discount > 0 && (
                      <span className="text-coral"> (−{discount}%)</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-success flex-1" disabled={isSent} onClick={addItem}>
                {editingId ? 'Update item' : 'Add item'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setEditingId(null);
                    setBarcode('');
                    setPrice('');
                    setDiscount(0);
                    focusBarcode();
                  }}
                >
                  Cancel edit
                </button>
              )}
              <button
                type="button"
                className="btn-primary flex-1"
                disabled={isSent || items.length === 0}
                onClick={startReview}
              >
                <Send size={16} /> Review & close
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-3 rounded-xl border border-line bg-ink-soft p-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white">Confirm total</h3>
              <button
                type="button"
                className="btn-ghost !py-1.5 !text-xs"
                onClick={() => {
                  setReviewing(false);
                  focusBarcode();
                }}
              >
                Back
              </button>
            </div>
            <p className="text-2xl font-bold text-sun">{peso(grandTotal)}</p>
            <label className="block rounded-xl border border-cyan/40 bg-cyan-dim/20 px-3 py-3">
              <div className="text-[11px] uppercase text-ash">Type the same total</div>
              <input
                ref={confirmInputRef}
                inputMode="decimal"
                autoComplete="off"
                value={manualTotal}
                placeholder="0.00"
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d.]/g, '');
                  setManualTotal(v.slice(0, 10));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    trySubmit();
                  }
                }}
                className="mt-1 w-full bg-transparent font-mono text-lg text-mint outline-none"
              />
            </label>
            {mismatch && (
              <p className="flex items-center gap-1 text-sm text-coral">
                <AlertTriangle size={14} /> System and manual totals must match
              </p>
            )}
            {!alreadyClosed && (
              <button type="button" className="btn-success w-full" onClick={trySubmit}>
                Submit sale
              </button>
            )}
          </div>
        )}

        {msg && <p className="text-center text-sm text-cyan">{msg}</p>}

        <div className="overflow-hidden rounded-xl border border-line">
          <div className="border-b border-line bg-panel-2 px-3 py-2 text-xs font-semibold uppercase text-ash">
            Items ({items.length}) · {peso(grandTotal)}
          </div>
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-ash">
              Scan barcode, enter price, choose 0% / 10% / 20% discount
            </p>
          ) : (
            <ul className="divide-y divide-line/60">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-sm text-mint">{item.barcode}</div>
                    <div className="text-xs text-mist">
                      {peso(item.price)}
                      {item.discount > 0 && (
                        <span className="text-coral"> −{item.discount}%</span>
                      )}
                      {' · '}
                      <span className="text-sun">{peso(item.lineTotal)}</span>
                    </div>
                  </div>
                  {!isSent && !reviewing && (
                    <div className="flex gap-1">
                      <button type="button" className="btn-ghost !px-2 !py-1.5" onClick={() => editItem(item)}>
                        <Pencil size={14} />
                      </button>
                      <button type="button" className="btn-danger !px-2 !py-1.5" onClick={() => removeItem(item.id)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-sm space-y-4 p-5">
            <h3 className="font-display text-lg font-bold">Close this sale?</h3>
            <p className="text-sm text-mist">
              {emp?.name} · {selectedDate} · <span className="text-sun">{peso(grandTotal)}</span>
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={() => setConfirmOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn-success flex-1" onClick={doClose}>
                Yes, close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

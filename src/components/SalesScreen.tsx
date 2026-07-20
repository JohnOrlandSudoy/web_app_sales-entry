import { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2, Send, AlertTriangle, ScanBarcode } from 'lucide-react';
import type { Employee, SalesEntry, SalesItem } from '../types';
import { genId, padBarcode, getWeekKey } from '../lib/storage';
import { useHidBarcodeScanner } from '../hooks/useHidBarcodeScanner';
import Keypad from './Keypad';

interface Props {
  employees: Employee[];
  existingEntry: SalesEntry | null;
  selectedEmployeeId: string;
  onEmployeeChange: (id: string) => void;
  selectedDate: string;
  isSent: boolean;
  onSubmit: (entry: SalesEntry) => void;
}

type Field = 'barcode' | 'price' | 'confirm';

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function SalesScreen({
  employees,
  existingEntry,
  selectedEmployeeId,
  onEmployeeChange,
  selectedDate,
  isSent,
  onSubmit,
}: Props) {
  const [employeeId, setEmployeeId] = useState(selectedEmployeeId);
  const [barcode, setBarcode] = useState('');
  const [price, setPrice] = useState('');
  const [items, setItems] = useState<SalesItem[]>([]);
  const [activeField, setActiveField] = useState<Field>('barcode');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [manualTotal, setManualTotal] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const focusBarcode = () => {
    setActiveField('barcode');
    // Defer so focus wins after button clicks / state updates
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  };

  useEffect(() => {
    setEmployeeId(selectedEmployeeId);
    setEditingId(null);
    setBarcode('');
    setPrice('');
    setActiveField('barcode');
    setReviewing(false);
    setManualTotal('');
    setItems(existingEntry?.items ?? []);
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  }, [existingEntry?.id, selectedEmployeeId, selectedDate]);

  const applyScannedBarcode = (code: string) => {
    if (isSent || reviewing || confirmOpen) return;
    const digits = code.replace(/\D/g, '');
    const raw = digits || code;
    if (!raw) return;
    const next = raw.length > 13 ? raw.slice(-13) : raw;
    setBarcode(next);
    setActiveField('price');
    flash(`Scanned ${padBarcode(next.replace(/\D/g, '') || next)}`);
  };

  useHidBarcodeScanner(!isSent && !reviewing && !confirmOpen, applyScannedBarcode);

  const emp = employees.find((e) => e.id === employeeId);
  const grandTotal = items.reduce((s, i) => s + i.lineTotal, 0);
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

  const onKeypad = (next: string) => {
    if (activeField === 'barcode') {
      const dig = next.replace(/[^\d]/g, '');
      if (dig.length > 13) {
        setBarcode(dig.slice(0, 13));
        setActiveField('price');
        setPrice(dig.slice(13).slice(0, 10));
        return;
      }
      setBarcode(dig);
      return;
    }
    if (activeField === 'price') {
      setPrice(next.slice(0, 10));
      return;
    }
    setManualTotal(next.slice(0, 10));
  };

  const keypadVal =
    activeField === 'barcode' ? barcode : activeField === 'price' ? price : manualTotal;

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 1800);
  };

  const addItem = () => {
    if (isSent) return flash('Invoice already sent');
    const p = parseFloat(price);
    if (!barcode || Number.isNaN(p) || p <= 0) return flash('Invalid barcode / price');
    const item: SalesItem = {
      id: editingId || genId(),
      barcode: padBarcode(barcode),
      price: p,
      discount: 0,
      quantity: 1,
      lineTotal: Math.round(p * 100) / 100,
    };
    const next = editingId ? items.map((i) => (i.id === editingId ? item : i)) : [...items, item];
    setItems(next);
    onSubmit(draft(next));
    setBarcode('');
    setPrice('');
    setEditingId(null);
    setActiveField('barcode');
    flash(editingId ? 'Item updated' : 'Item added');
    requestAnimationFrame(() => barcodeInputRef.current?.focus());
  };

  const removeItem = (id: string) => {
    if (isSent) return;
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    if (editingId === id) {
      setEditingId(null);
      setBarcode('');
      setPrice('');
    }
    if (next.length > 0) onSubmit(draft(next));
  };

  const editItem = (item: SalesItem) => {
    if (isSent || reviewing) return;
    setEditingId(item.id);
    setBarcode(item.barcode.replace(/^0+/, '') || '0');
    setPrice(String(item.price));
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
    setActiveField('confirm');
    setManualTotal('');
    setMismatch(false);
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
    setActiveField('barcode');
    flash('Sale closed');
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
    <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <section className="card space-y-4 p-4 sm:p-5">
        {isSent && (
          <div className="chip bg-mint-dim text-mint">Invoice sent — read only</div>
        )}
        {alreadyClosed && !isSent && (
          <div className="chip bg-cyan-dim text-cyan">Posted — edit to reopen</div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ash">Salesman</span>
          <select
            className="field"
            value={employeeId}
            disabled={isSent}
            onChange={(e) => switchEmp(e.target.value)}
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>

        {!reviewing ? (
          <>
            {!isSent && (
              <div className="flex items-center gap-2 rounded-xl border border-cyan/25 bg-cyan-dim/25 px-3 py-2 text-xs text-cyan">
                <ScanBarcode size={16} className="shrink-0" />
                <span>
                  USB / Bluetooth scanner ready — click barcode field, then scan (or type + Enter)
                </span>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <label
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  activeField === 'barcode'
                    ? 'border-cyan/50 bg-cyan-dim/40 shadow-glow'
                    : 'border-line bg-ink-soft'
                }`}
              >
                <div className="text-[11px] uppercase text-ash">Barcode</div>
                <input
                  ref={barcodeInputRef}
                  data-scanner="barcode"
                  inputMode="numeric"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={isSent}
                  value={barcode}
                  placeholder="Scan or type…"
                  onFocus={() => setActiveField('barcode')}
                  onChange={(e) => {
                    const dig = e.target.value.replace(/\D/g, '').slice(0, 13);
                    setBarcode(dig);
                    setActiveField('barcode');
                  }}
                  className="mt-1 w-full bg-transparent font-mono text-sm text-mint outline-none placeholder:text-ash"
                />
              </label>

              <button
                type="button"
                disabled={isSent}
                onClick={() => setActiveField('price')}
                className={`rounded-xl border px-3 py-3 text-left transition ${
                  activeField === 'price'
                    ? 'border-cyan/50 bg-cyan-dim/40'
                    : 'border-line bg-ink-soft'
                }`}
              >
                <div className="text-[11px] uppercase text-ash">Price</div>
                <div className="mt-1 truncate font-mono text-sm text-mint">
                  {price ? `₱${price}` : '—'}
                </div>
              </button>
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
              <button type="button" className="btn-ghost !py-1.5 !text-xs" onClick={() => setReviewing(false)}>
                Back
              </button>
            </div>
            <p className="text-2xl font-bold text-sun">{peso(grandTotal)}</p>
            <button
              type="button"
              onClick={() => setActiveField('confirm')}
              className={`w-full rounded-xl border px-3 py-3 text-left ${
                activeField === 'confirm' ? 'border-cyan/50 bg-cyan-dim/40' : 'border-line'
              }`}
            >
              <div className="text-[11px] uppercase text-ash">Enter same total</div>
              <div className="mt-1 font-mono text-mint">{manualTotal || '—'}</div>
            </button>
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
              Scan barcode with your USB scanner, then enter price
            </p>
          ) : (
            <ul className="divide-y divide-line/60">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-sm text-mint">{item.barcode}</div>
                    <div className="text-xs text-mist">{peso(item.price)}</div>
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

      <aside className="card h-fit p-4 lg:sticky lg:top-20">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ash">
          Keypad · {activeField}
        </p>
        <Keypad
          value={keypadVal}
          onChange={onKeypad}
          maxLen={activeField === 'barcode' ? 13 : 10}
          decimal={activeField !== 'barcode'}
        />
      </aside>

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

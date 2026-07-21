import type { AppSettings, SalesEntry, CashReconciliation, WeekRecord } from '../types';

const NS = 'se_web_v1';
const SETTINGS_KEY = `${NS}_settings`;
const SALES_KEY = `${NS}_sales`;
const SENT_SALES_KEY = `${NS}_sent_sales`;
const RECON_KEY = `${NS}_recon`;

export const DEFAULT_SETTINGS: AppSettings = {
  systemPin: '1234',
  masterPin: '9999',
  employees: [
    { id: '1', promoCode: '18897', name: 'John' },
    { id: '2', promoCode: '18898', name: 'Howard Lee' },
  ],
  sentDates: [],
  sentSalesKeys: [],
  promoHeadName: 'Ms. Helen',
  storeCode: '',
  promoCode: '',
  senderEmail: '',
  recipientEmail: '',
  smtpAppPassword: '',
};

export function loadSettings(): AppSettings {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (!raw) {
    saveSettings(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }
  const p = JSON.parse(raw) as Partial<AppSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...p,
    employees: (p.employees ?? DEFAULT_SETTINGS.employees).map((e) => {
      const emp = e as { id: string; name: string; promoCode?: string };
      let promoCode = (emp.promoCode ?? '').trim();
      let name = emp.name;
      if (!promoCode) {
        const us = name.indexOf('_');
        if (us > 0) {
          promoCode = name.slice(0, us);
          name = name.slice(us + 1);
        }
      }
      return { id: emp.id, promoCode, name };
    }),
    sentDates: p.sentDates ?? [],
    sentSalesKeys: p.sentSalesKeys ?? [],
    promoHeadName: p.promoHeadName?.trim() || DEFAULT_SETTINGS.promoHeadName,
    storeCode: p.storeCode?.trim() ?? '',
    promoCode: p.promoCode?.trim() ?? '',
    senderEmail: p.senderEmail?.trim() ?? '',
    recipientEmail: p.recipientEmail?.trim() ?? '',
    smtpAppPassword: p.smtpAppPassword ?? '',
  };
}

export function saveSettings(s: AppSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function loadSales(): SalesEntry[] {
  const raw = localStorage.getItem(SALES_KEY);
  return raw ? (JSON.parse(raw) as SalesEntry[]) : [];
}

export function saveSales(entries: SalesEntry[]) {
  localStorage.setItem(SALES_KEY, JSON.stringify(entries));
}

export function loadSentSales(): SalesEntry[] {
  const raw = localStorage.getItem(SENT_SALES_KEY);
  return raw ? (JSON.parse(raw) as SalesEntry[]) : [];
}

export function saveSentSales(entries: SalesEntry[]) {
  localStorage.setItem(SENT_SALES_KEY, JSON.stringify(entries));
}

export function isEntryReconciled(
  entry: SalesEntry,
  recs: CashReconciliation[]
): boolean {
  return recs.some(
    (r) =>
      r.employeeId === entry.employeeId &&
      (!r.date || r.date === entry.date) &&
      Math.abs(r.systemTotal - entry.grandTotal) < 0.01 &&
      r.status === 'MATCH'
  );
}

export function loadReconciliation(): CashReconciliation[] {
  const raw = localStorage.getItem(RECON_KEY);
  return raw ? (JSON.parse(raw) as CashReconciliation[]) : [];
}

export function saveReconciliation(recs: CashReconciliation[]) {
  localStorage.setItem(RECON_KEY, JSON.stringify(recs));
}

export function genId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export function padBarcode(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length > 13) return digits.slice(-13);
  return digits.padStart(13, '0');
}

export function csvBarcodeField(barcode: string): string {
  return `="${padBarcode(barcode)}"`;
}

export function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekKey(dateStr: string): string {
  const date = new Date(dateStr + 'T12:00:00');
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date);
  monday.setDate(diff);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekLabel(weekKey: string): string {
  return `Week of ${weekKey}`;
}

export function salesSentKey(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

export function dateOptions(daysBack = 7): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = 0; i <= daysBack; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

export function buildWeekRecords(entries: SalesEntry[]): WeekRecord[] {
  const map = new Map<string, SalesEntry[]>();
  for (const e of entries) {
    if (!map.has(e.weekKey)) map.set(e.weekKey, []);
    map.get(e.weekKey)!.push(e);
  }
  return [...map.entries()]
    .map(([weekKey, weekEntries]) => ({
      weekKey,
      weekLabel: getWeekLabel(weekKey),
      entries: weekEntries,
    }))
    .sort((a, b) => b.weekKey.localeCompare(a.weekKey));
}

function csvTextField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Resolve per-promo code for a sale row (employees map, else legacy name "code_Name"). */
export function resolvePromoCode(
  entry: SalesEntry,
  employees: { id: string; promoCode?: string; name: string }[]
): string {
  const emp = employees.find((e) => e.id === entry.employeeId);
  if (emp?.promoCode?.trim()) return emp.promoCode.trim();
  const i = entry.employeeName.indexOf('_');
  if (i > 0) return entry.employeeName.slice(0, i);
  return '';
}

export function generateSalesCSV(
  entries: SalesEntry[],
  opts?: { storeCode?: string; employees?: { id: string; promoCode?: string; name: string }[] }
): string {
  const storeCode = opts?.storeCode?.trim() ?? '';
  const employees = opts?.employees ?? [];
  const header =
    'Date,StoreCode,PromoCode,Salesman,Barcode,Price,Qty,LineTotal,TotQty,SysTotal,Manual\n';
  const flat = entries.flatMap((entry) => {
    const lastIdx = entry.items.length - 1;
    return entry.items.map((item, itemIdx) => ({
      entry,
      item,
      isLastInSale: itemIdx === lastIdx,
    }));
  });
  flat.sort((a, b) => {
    const byName = a.entry.employeeName.localeCompare(b.entry.employeeName);
    if (byName !== 0) return byName;
    return a.entry.date.localeCompare(b.entry.date);
  });
  const totalQtyBySalesman = new Map<string, number>();
  for (const { entry, item } of flat) {
    totalQtyBySalesman.set(
      entry.employeeName,
      (totalQtyBySalesman.get(entry.employeeName) ?? 0) + item.quantity
    );
  }
  const lastRowBySalesman = new Map<string, number>();
  flat.forEach((r, i) => lastRowBySalesman.set(r.entry.employeeName, i));

  const rows = flat.map((r, i) => {
    const isLastForSalesman = lastRowBySalesman.get(r.entry.employeeName) === i;
    const totQty = isLastForSalesman
      ? String(totalQtyBySalesman.get(r.entry.employeeName) ?? 0)
      : '';
    const sysTotal = r.isLastInSale ? r.entry.grandTotal.toFixed(2) : '';
    const manual = r.isLastInSale ? (r.entry.manualTotal ?? 0).toFixed(2) : '';
    const promo = resolvePromoCode(r.entry, employees);
    return `${r.entry.date},${csvTextField(storeCode)},${csvTextField(promo)},${csvTextField(r.entry.employeeName)},${csvBarcodeField(r.item.barcode)},${r.item.price},${r.item.quantity},${r.item.lineTotal},${totQty},${sysTotal},${manual}`;
  });
  return header + rows.join('\n') + (rows.length ? '\n' : '');
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

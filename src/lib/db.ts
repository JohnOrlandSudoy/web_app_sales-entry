import type {
  AppSettings,
  CashReconciliation,
  Employee,
  SalesEntry,
  SalesItem,
  StoreInfo,
} from '../types';
import { getWeekKey, salesSentKey } from './storage';
import { supabase } from './supabase';

const STORE_KEY = 'se_web_store_id';

export function getSavedStoreId(): string | null {
  return localStorage.getItem(STORE_KEY);
}

export function saveStoreId(id: string | null) {
  if (!id) localStorage.removeItem(STORE_KEY);
  else localStorage.setItem(STORE_KEY, id);
}

export async function fetchMyStores(): Promise<StoreInfo[]> {
  const { data: memberships, error: mErr } = await supabase
    .from('store_members')
    .select('store_id');
  if (mErr) throw mErr;
  const ids = (memberships ?? []).map((m) => m.store_id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase.from('stores').select('*').in('id', ids).order('name');
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    storeCode: s.store_code,
    promoCode: s.promo_code,
  }));
}

export async function verifyPin(
  storeId: string,
  kind: 'system' | 'master',
  pin: string
): Promise<boolean> {
  const digits = pin.replace(/\D/g, '');
  if (digits.length !== 4) return false;

  const { data, error } = await supabase.rpc('verify_store_pin', {
    p_store_id: storeId,
    p_kind: kind,
    p_pin: digits,
  });
  if (error) {
    throw new Error(error.message || 'PIN verify RPC failed');
  }
  return data === true;
}

export async function loadStoreBundle(storeId: string): Promise<{
  settings: AppSettings;
  sales: SalesEntry[];
  sentSales: SalesEntry[];
  recon: CashReconciliation[];
}> {
  const [storeRes, settingsRes, empRes, entriesRes, itemsRes, reconRes] = await Promise.all([
    supabase.from('stores').select('*').eq('id', storeId).single(),
    supabase.from('store_settings').select('*').eq('store_id', storeId).single(),
    supabase
      .from('employees')
      .select('*')
      .eq('store_id', storeId)
      .eq('active', true)
      .order('sort_order'),
    supabase.from('sales_entries').select('*').eq('store_id', storeId).order('sale_date', {
      ascending: false,
    }),
    supabase.from('sales_items').select('*').eq('store_id', storeId).order('sort_order'),
    supabase.from('reconciliations').select('*').eq('store_id', storeId),
  ]);

  if (storeRes.error) throw storeRes.error;
  if (settingsRes.error) throw settingsRes.error;
  if (empRes.error) throw empRes.error;
  if (entriesRes.error) throw entriesRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (reconRes.error) throw reconRes.error;

  const employees: Employee[] = (empRes.data ?? []).map((e) => {
    const row = e as { id: string; name: string; promo_code?: string };
    let promoCode = (row.promo_code ?? '').trim();
    let name = row.name;
    if (!promoCode) {
      const us = name.indexOf('_');
      if (us > 0) {
        promoCode = name.slice(0, us);
        name = name.slice(us + 1);
      }
    }
    return { id: row.id, promoCode, name };
  });

  const itemsByEntry = new Map<string, SalesItem[]>();
  for (const it of itemsRes.data ?? []) {
    const list = itemsByEntry.get(it.entry_id) ?? [];
    list.push({
      id: it.id,
      barcode: it.barcode,
      price: Number(it.price),
      discount: Number(it.discount),
      quantity: it.quantity,
      lineTotal: Number(it.line_total),
    });
    itemsByEntry.set(it.entry_id, list);
  }

  const allEntries: SalesEntry[] = (entriesRes.data ?? []).map((e) => ({
    id: e.id,
    employeeId: e.employee_id,
    employeeName: e.employee_name,
    items: itemsByEntry.get(e.id) ?? [],
    grandTotal: Number(e.grand_total),
    manualTotal: e.manual_total != null ? Number(e.manual_total) : undefined,
    status: e.status as 'OPEN' | 'CLOSED',
    date: e.sale_date,
    weekKey: e.week_key,
    emailedAt: e.emailed_at,
  }));

  const sales = allEntries.filter((e) => !e.emailedAt);
  const sentSales = allEntries.filter((e) => !!e.emailedAt);

  const sentSalesKeys = sentSales.map((e) => salesSentKey(e.employeeId, e.date));
  const sentDates = [...new Set(sentSales.map((e) => e.date))];

  const settings: AppSettings = {
    systemPin: '',
    masterPin: '',
    employees,
    sentDates,
    sentSalesKeys,
    promoHeadName: settingsRes.data.promo_head_name,
    storeCode: storeRes.data.store_code,
    promoCode: storeRes.data.promo_code,
    senderEmail: settingsRes.data.sender_email,
    recipientEmail: settingsRes.data.recipient_email,
    smtpAppPassword: settingsRes.data.smtp_app_password ?? '',
  };

  const recon: CashReconciliation[] = (reconRes.data ?? []).map((r) => ({
    employeeId: r.employee_id,
    date: r.sale_date,
    systemTotal: Number(r.system_total),
    actualCash: Number(r.actual_cash),
    status: r.status as 'MATCH' | 'NOT MATCH',
  }));

  return { settings, sales, sentSales, recon };
}

export async function saveStoreProfile(
  storeId: string,
  patch: {
    name?: string;
    storeCode: string;
    promoCode: string;
    promoHeadName: string;
    senderEmail: string;
    recipientEmail: string;
    smtpAppPassword?: string;
  }
) {
  const { error: sErr } = await supabase
    .from('stores')
    .update({
      store_code: patch.storeCode,
      promo_code: patch.promoCode,
      ...(patch.name ? { name: patch.name } : {}),
    })
    .eq('id', storeId);
  if (sErr) throw sErr;

  const settingsPatch: Record<string, string> = {
    promo_head_name: patch.promoHeadName,
    sender_email: patch.senderEmail,
    recipient_email: patch.recipientEmail,
    updated_at: new Date().toISOString(),
  };
  /* Empty password field = keep existing (device Settings UX). */
  if (patch.smtpAppPassword !== undefined && patch.smtpAppPassword.trim() !== '') {
    settingsPatch.smtp_app_password = patch.smtpAppPassword.replace(/\s+/g, '').trim();
  }

  const { error } = await supabase
    .from('store_settings')
    .update(settingsPatch)
    .eq('store_id', storeId);
  if (error) throw error;
}

export async function saveStorePins(storeId: string, systemPin: string, masterPin: string) {
  const { error } = await supabase.rpc('set_store_pins', {
    p_store_id: storeId,
    p_system_pin: systemPin,
    p_master_pin: masterPin,
  });
  if (error) throw error;
}

export async function syncEmployees(storeId: string, employees: Employee[]) {
  const { data: existing, error: eErr } = await supabase
    .from('employees')
    .select('id')
    .eq('store_id', storeId);
  if (eErr) throw eErr;

  const keep = new Set(employees.map((e) => e.id));
  const toDeactivate = (existing ?? []).filter((e) => !keep.has(e.id)).map((e) => e.id);

  if (toDeactivate.length) {
    const { error } = await supabase
      .from('employees')
      .update({ active: false })
      .in('id', toDeactivate);
    if (error) throw error;
  }

  for (let i = 0; i < employees.length; i++) {
    const emp = employees[i];
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        emp.id
      );

    if (isUuid && (existing ?? []).some((e) => e.id === emp.id)) {
      const { error } = await supabase
        .from('employees')
        .update({
          name: emp.name,
          promo_code: emp.promoCode ?? '',
          active: true,
          sort_order: i,
        })
        .eq('id', emp.id)
        .eq('store_id', storeId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase
        .from('employees')
        .insert({
          store_id: storeId,
          name: emp.name,
          promo_code: emp.promoCode ?? '',
          active: true,
          sort_order: i,
        })
        .select('id')
        .single();
      if (error) throw error;
      emp.id = data.id;
    }
  }

  return employees;
}

export async function upsertSaleEntry(storeId: string, entry: SalesEntry): Promise<SalesEntry> {
  const weekKey = entry.weekKey || getWeekKey(entry.date);
  const payload = {
    id: entry.id,
    store_id: storeId,
    employee_id: entry.employeeId,
    employee_name: entry.employeeName,
    sale_date: entry.date,
    week_key: weekKey,
    status: entry.status,
    grand_total: entry.grandTotal,
    manual_total: entry.manualTotal ?? null,
    updated_at: new Date().toISOString(),
  };

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entry.id);

  let entryId = entry.id;

  if (isUuid) {
    const { error } = await supabase.from('sales_entries').upsert(payload, {
      onConflict: 'store_id,employee_id,sale_date',
    });
    if (error) {
      // fallback: update by id
      const { error: uErr } = await supabase
        .from('sales_entries')
        .update(payload)
        .eq('id', entry.id)
        .eq('store_id', storeId);
      if (uErr) throw uErr;
    }
    // resolve id if upsert matched unique constraint with different id
    const { data: row } = await supabase
      .from('sales_entries')
      .select('id')
      .eq('store_id', storeId)
      .eq('employee_id', entry.employeeId)
      .eq('sale_date', entry.date)
      .maybeSingle();
    if (row) entryId = row.id;
  } else {
    const { data, error } = await supabase
      .from('sales_entries')
      .upsert(
        {
          store_id: storeId,
          employee_id: entry.employeeId,
          employee_name: entry.employeeName,
          sale_date: entry.date,
          week_key: weekKey,
          status: entry.status,
          grand_total: entry.grandTotal,
          manual_total: entry.manualTotal ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'store_id,employee_id,sale_date' }
      )
      .select('id')
      .single();
    if (error) throw error;
    entryId = data.id;
  }

  const { error: delErr } = await supabase.from('sales_items').delete().eq('entry_id', entryId);
  if (delErr) throw delErr;

  if (entry.items.length) {
    const { error: insErr } = await supabase.from('sales_items').insert(
      entry.items.map((it, i) => ({
        id: /^[0-9a-f-]{36}$/i.test(it.id) ? it.id : undefined,
        store_id: storeId,
        entry_id: entryId,
        barcode: it.barcode,
        price: it.price,
        discount: it.discount,
        quantity: it.quantity,
        line_total: it.lineTotal,
        sort_order: i,
      }))
    );
    if (insErr) throw insErr;
  }

  return { ...entry, id: entryId, weekKey };
}

export async function upsertReconciliation(storeId: string, rec: CashReconciliation) {
  const { error } = await supabase.from('reconciliations').upsert(
    {
      store_id: storeId,
      employee_id: rec.employeeId,
      sale_date: rec.date,
      system_total: rec.systemTotal,
      actual_cash: rec.actualCash,
      status: rec.status,
    },
    { onConflict: 'store_id,employee_id,sale_date' }
  );
  if (error) throw error;
}

export async function markEntriesEmailed(storeId: string, entries: SalesEntry[]) {
  const ids = entries.map((e) => e.id);
  if (!ids.length) return;
  const { error } = await supabase
    .from('sales_entries')
    .update({ emailed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('store_id', storeId)
    .in('id', ids);
  if (error) throw error;
}

/** Device Unlock: clear emailed_at for all sales on a locked invoice date. */
export async function unlockSentDate(storeId: string, date: string) {
  const { error } = await supabase
    .from('sales_entries')
    .update({ emailed_at: null, updated_at: new Date().toISOString() })
    .eq('store_id', storeId)
    .eq('sale_date', date)
    .not('emailed_at', 'is', null);
  if (error) throw error;
}

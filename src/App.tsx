import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type {
  AppSettings,
  CashReconciliation,
  SalesEntry,
  Screen,
  StoreInfo,
} from './types';
import {
  dateOptions,
  isEntryReconciled,
  salesSentKey,
  todayStr,
} from './lib/storage';
import { sendInvoiceEmail } from './lib/invoiceEmail';
import { supabase } from './lib/supabase';
import {
  fetchMyStores,
  getSavedStoreId,
  loadStoreBundle,
  markEntriesEmailed,
  saveStoreId,
  saveStorePins,
  saveStoreProfile,
  syncEmployees,
  unlockSentDate,
  upsertReconciliation,
  upsertSaleEntry,
  verifyPin,
} from './lib/db';
import AppShell from './components/AppShell';
import LockScreen from './components/LockScreen';
import LoginScreen from './components/LoginScreen';
import StorePicker from './components/StorePicker';
import SalesScreen from './components/SalesScreen';
import DashboardScreen from './components/DashboardScreen';
import HistoryScreen from './components/HistoryScreen';
import SettingsScreen from './components/SettingsScreen';
import EmailScreen from './components/EmailScreen';
import { PinGate } from './components/Keypad';

type MasterTarget = 'settings' | 'email' | null;

const emptySettings = (): AppSettings => ({
  systemPin: '',
  masterPin: '',
  employees: [],
  sentDates: [],
  sentSalesKeys: [],
  promoHeadName: 'Ms. Helen',
  storeCode: '',
  promoCode: '',
  senderEmail: '',
  recipientEmail: '',
  smtpAppPassword: '',
});

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [bootError, setBootError] = useState('');
  const [loadingStore, setLoadingStore] = useState(false);

  const [unlocked, setUnlocked] = useState(false);
  const [screen, setScreen] = useState<Screen>('sales');
  const [settings, setSettings] = useState<AppSettings>(emptySettings);
  const [sales, setSales] = useState<SalesEntry[]>([]);
  const [sentSales, setSentSales] = useState<SalesEntry[]>([]);
  const [recon, setRecon] = useState<CashReconciliation[]>([]);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [salesEmployeeId, setSalesEmployeeId] = useState('');
  const [masterTarget, setMasterTarget] = useState<MasterTarget>(null);
  const [emailMsg, setEmailMsg] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [pendingBarcode, setPendingBarcode] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshStores = useCallback(async () => {
    setBootError('');
    try {
      const list = await fetchMyStores();
      setStores(list);
      const saved = getSavedStoreId();
      const match = list.find((s) => s.id === saved) ?? (list.length === 1 ? list[0] : null);
      if (match) {
        saveStoreId(match.id);
        setStore(match);
      } else {
        setStore(null);
      }
    } catch (e) {
      setBootError(e instanceof Error ? e.message : 'Failed to load stores');
      setStores([]);
      setStore(null);
    }
  }, []);

  useEffect(() => {
    if (!session) {
      setStores([]);
      setStore(null);
      setUnlocked(false);
      return;
    }
    void refreshStores();
  }, [session, refreshStores]);

  const loadBundle = useCallback(async (storeId: string) => {
    setLoadingStore(true);
    setBootError('');
    setUnlocked(false);
    try {
      const bundle = await loadStoreBundle(storeId);
      setSettings(bundle.settings);
      setSales(bundle.sales);
      setSentSales(bundle.sentSales);
      setRecon(bundle.recon);
      setSalesEmployeeId(bundle.settings.employees[0]?.id ?? '');
      setScreen('sales');
    } catch (e) {
      setBootError(e instanceof Error ? e.message : 'Failed to load store data');
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    if (store?.id) void loadBundle(store.id);
  }, [store?.id, loadBundle]);

  const dates = useMemo(() => dateOptions(14), []);
  const sentKeySet = useMemo(() => new Set(settings.sentSalesKeys || []), [settings.sentSalesKeys]);

  const pendingEmail = useMemo(
    () =>
      sales.filter(
        (e) =>
          e.items.length > 0 &&
          e.status === 'CLOSED' &&
          isEntryReconciled(e, recon) &&
          !sentKeySet.has(salesSentKey(e.employeeId, e.date))
      ),
    [sales, recon, sentKeySet]
  );

  const existingEntry =
    sales.find(
      (e) =>
        e.employeeId === salesEmployeeId &&
        e.date === selectedDate &&
        !sentKeySet.has(salesSentKey(e.employeeId, e.date))
    ) ?? null;

  const isSalesmanSent = sentKeySet.has(salesSentKey(salesEmployeeId, selectedDate));

  const isDayFullySent = useMemo(() => {
    const dayEntries = [...sales, ...sentSales].filter(
      (e) => e.date === selectedDate && e.items.length > 0
    );
    if (dayEntries.length === 0) return false;
    const empIds = [...new Set(dayEntries.map((e) => e.employeeId))];
    return empIds.every((id) => sentKeySet.has(salesSentKey(id, selectedDate)));
  }, [sales, sentSales, selectedDate, sentKeySet]);

  const navigate = useCallback((s: Screen) => {
    if (s === 'settings' || s === 'email') {
      setMasterTarget(s);
      return;
    }
    setScreen(s);
  }, []);

  const signOut = async () => {
    saveStoreId(null);
    setStore(null);
    setUnlocked(false);
    await supabase.auth.signOut();
  };

  const switchStore = () => {
    saveStoreId(null);
    setStore(null);
    setUnlocked(false);
  };

  const upsertSale = async (entry: SalesEntry) => {
    if (!store) return;
    setSaveError('');
    try {
      const saved = await upsertSaleEntry(store.id, entry);
      setSales((prev) => {
        const without = prev.filter(
          (e) =>
            e.id !== saved.id &&
            !(e.employeeId === saved.employeeId && e.date === saved.date)
        );
        return [...without, saved];
      });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Save sale failed');
    }
  };

  const onReconcile = async (rec: CashReconciliation) => {
    if (!store) return;
    setSaveError('');
    try {
      await upsertReconciliation(store.id, rec);
      setRecon((prev) => {
        const without = prev.filter(
          (r) => !(r.employeeId === rec.employeeId && r.date === rec.date)
        );
        return [...without, rec];
      });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Reconcile failed');
    }
  };

  const handleSend = async () => {
    if (!store) return;
    if (pendingEmail.length === 0) {
      setEmailMsg('Nothing to send.');
      return;
    }
    setEmailSending(true);
    const result = await sendInvoiceEmail(settings, pendingEmail);
    setEmailSending(false);
    if (!result.ok) {
      setEmailMsg(result.error);
      return;
    }
    try {
      await markEntriesEmailed(store.id, pendingEmail);
      const ids = new Set(pendingEmail.map((e) => e.id));
      const keys = pendingEmail.map((e) => salesSentKey(e.employeeId, e.date));
      setSales((prev) => prev.filter((e) => !ids.has(e.id)));
      setSentSales((prev) => {
        const existing = new Set(prev.map((e) => e.id));
        return [...prev, ...pendingEmail.filter((e) => !existing.has(e.id))];
      });
      setSettings((prev) => ({
        ...prev,
        sentSalesKeys: [...new Set([...(prev.sentSalesKeys || []), ...keys])],
        sentDates: [...new Set([...(prev.sentDates || []), ...pendingEmail.map((e) => e.date)])],
      }));
      setEmailMsg('Invoice emailed successfully.');
    } catch (e) {
      setEmailMsg(e instanceof Error ? e.message : 'Marked send failed');
    }
  };

  const saveSettings = async (draft: AppSettings): Promise<AppSettings> => {
    if (!store) throw new Error('No store selected');
    await saveStoreProfile(store.id, {
      storeCode: draft.storeCode,
      promoCode: draft.promoCode,
      promoHeadName: draft.promoHeadName,
      senderEmail: draft.senderEmail,
      recipientEmail: draft.recipientEmail,
      smtpAppPassword: draft.smtpAppPassword,
    });

    const employees = await syncEmployees(store.id, draft.employees);

    if (draft.systemPin && draft.masterPin) {
      if (draft.systemPin.length !== 4 || draft.masterPin.length !== 4) {
        throw new Error('Both PINs must be 4 digits to change');
      }
      await saveStorePins(store.id, draft.systemPin, draft.masterPin);
    } else if (draft.systemPin || draft.masterPin) {
      throw new Error('Enter both system and master PIN to change them');
    }

    /* Unlock locked invoice dates (device People → Unlock → Save). */
    const prevDates = new Set(settings.sentDates || []);
    const nextDates = new Set(draft.sentDates || []);
    const unlockedDates = [...prevDates].filter((d) => !nextDates.has(d));
    for (const date of unlockedDates) {
      await unlockSentDate(store.id, date);
    }

    if (unlockedDates.length > 0) {
      const unlocked = new Set(unlockedDates);
      setSentSales((prev) => {
        const stay = prev.filter((e) => !unlocked.has(e.date));
        const restored = prev
          .filter((e) => unlocked.has(e.date))
          .map((e) => ({ ...e, emailedAt: null }));
        setSales((sPrev) => {
          const ids = new Set(sPrev.map((e) => e.id));
          return [...sPrev, ...restored.filter((e) => !ids.has(e.id))];
        });
        return stay;
      });
    }

    const next: AppSettings = {
      ...draft,
      employees,
      systemPin: '',
      masterPin: '',
      sentDates: draft.sentDates || [],
      sentSalesKeys: draft.sentSalesKeys || [],
    };
    setSettings(next);
    setStore((s) =>
      s
        ? { ...s, storeCode: draft.storeCode, promoCode: draft.promoCode }
        : s
    );
    if (!salesEmployeeId && employees[0]) setSalesEmployeeId(employees[0].id);
    return next;
  };

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-mist">Loading…</div>
    );
  }

  if (!session) {
    return <LoginScreen onSignedIn={() => undefined} />;
  }

  if (!store) {
    return (
      <StorePicker
        stores={stores}
        error={bootError}
        onPick={(s) => {
          saveStoreId(s.id);
          setStore(s);
        }}
        onSignOut={() => void signOut()}
      />
    );
  }

  if (loadingStore) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-mist">
        Loading {store.name}…
      </div>
    );
  }

  if (!unlocked) {
    return (
      <LockScreen
        storeName={store.name}
        onUnlock={() => setUnlocked(true)}
        onVerify={(pin) => verifyPin(store.id, 'system', pin)}
      />
    );
  }

  return (
    <>
      <AppShell
        screen={screen}
        onNav={navigate}
        selectedDate={selectedDate}
        dateOptions={dates.includes(selectedDate) ? dates : [selectedDate, ...dates]}
        onDateChange={setSelectedDate}
        onToday={() => setSelectedDate(todayStr())}
        storeLabel={store.name}
        onSwitchStore={switchStore}
        onSignOut={() => void signOut()}
      >
        {saveError && (
          <div className="mb-3 rounded-xl border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral">
            {saveError}
          </div>
        )}
        {screen === 'sales' && (
          <SalesScreen
            employees={settings.employees}
            existingEntry={existingEntry}
            selectedEmployeeId={salesEmployeeId || settings.employees[0]?.id || ''}
            onEmployeeChange={setSalesEmployeeId}
            selectedDate={selectedDate}
            isSent={isSalesmanSent}
            onSubmit={(e) => void upsertSale(e)}
            initialBarcode={pendingBarcode}
            onInitialBarcodeConsumed={() => setPendingBarcode(null)}
          />
        )}
        {screen === 'dashboard' && (
          <DashboardScreen
            entries={[...sales, ...sentSales]}
            employees={settings.employees}
            reconciliation={recon}
            selectedDate={selectedDate}
            sentSalesKeys={settings.sentSalesKeys || []}
            isDayFullySent={isDayFullySent}
            onReconcile={(r) => void onReconcile(r)}
            onGoToSales={(id) => {
              setSalesEmployeeId(id);
              setScreen('sales');
            }}
            onScanToSales={(code) => {
              setPendingBarcode(code);
              setScreen('sales');
            }}
          />
        )}
        {screen === 'history' && (
          <HistoryScreen
            sales={sales}
            sentSales={sentSales}
            reconciliation={recon}
            sentSalesKeys={settings.sentSalesKeys || []}
          />
        )}
        {screen === 'settings' && (
          <SettingsScreen settings={settings} onSave={saveSettings} />
        )}
        {screen === 'email' && (
          <EmailScreen
            pending={pendingEmail}
            settings={settings}
            sending={emailSending}
            message={emailMsg}
            onSend={() => void handleSend()}
            onClose={() => setScreen('sales')}
          />
        )}
      </AppShell>

      {masterTarget && (
        <PinGate
          title={masterTarget === 'settings' ? 'Settings' : 'Email invoice'}
          subtitle="Enter master PIN"
          onVerify={(pin) => verifyPin(store.id, 'master', pin)}
          onSuccess={() => {
            setScreen(masterTarget);
            if (masterTarget === 'email') setEmailMsg('');
            setMasterTarget(null);
          }}
          onCancel={() => setMasterTarget(null)}
        />
      )}
    </>
  );
}

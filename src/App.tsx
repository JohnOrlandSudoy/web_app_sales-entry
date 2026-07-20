import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppSettings, CashReconciliation, SalesEntry, Screen } from './types';
import {
  dateOptions,
  isEntryReconciled,
  loadReconciliation,
  loadSales,
  loadSentSales,
  loadSettings,
  salesSentKey,
  saveReconciliation,
  saveSales,
  saveSentSales,
  saveSettings,
  todayStr,
} from './lib/storage';
import { sendInvoiceEmail } from './lib/invoiceEmail';
import AppShell from './components/AppShell';
import LockScreen from './components/LockScreen';
import SalesScreen from './components/SalesScreen';
import DashboardScreen from './components/DashboardScreen';
import HistoryScreen from './components/HistoryScreen';
import SettingsScreen from './components/SettingsScreen';
import EmailScreen from './components/EmailScreen';
import { PinGate } from './components/Keypad';

type MasterTarget = 'settings' | 'email' | null;

export default function App() {
  const [unlocked, setUnlocked] = useState(false);
  const [screen, setScreen] = useState<Screen>('sales');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [sales, setSales] = useState<SalesEntry[]>(loadSales);
  const [sentSales, setSentSales] = useState<SalesEntry[]>(loadSentSales);
  const [recon, setRecon] = useState<CashReconciliation[]>(loadReconciliation);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [salesEmployeeId, setSalesEmployeeId] = useState(() => loadSettings().employees[0]?.id ?? '1');
  const [masterTarget, setMasterTarget] = useState<MasterTarget>(null);
  const [emailMsg, setEmailMsg] = useState('');
  const [emailSending, setEmailSending] = useState(false);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveSales(sales);
  }, [sales]);
  useEffect(() => {
    saveSentSales(sentSales);
  }, [sentSales]);
  useEffect(() => {
    saveReconciliation(recon);
  }, [recon]);

  useEffect(() => {
    const sentKeys = new Set(settings.sentSalesKeys || []);
    if (sentKeys.size === 0) return;
    const toArchive = sales.filter((e) => sentKeys.has(salesSentKey(e.employeeId, e.date)));
    if (toArchive.length === 0) return;
    const archiveIds = new Set(toArchive.map((e) => e.id));
    setSales((prev) => prev.filter((e) => !archiveIds.has(e.id)));
    setSentSales((prev) => {
      const existing = new Set(prev.map((e) => e.id));
      return [...prev, ...toArchive.filter((e) => !existing.has(e.id))];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time migration
  }, []);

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
    if (s === 'settings') {
      setMasterTarget('settings');
      return;
    }
    if (s === 'email') {
      setMasterTarget('email');
      return;
    }
    setScreen(s);
  }, []);

  const onMasterOk = () => {
    if (masterTarget === 'settings') setScreen('settings');
    if (masterTarget === 'email') {
      setScreen('email');
      setEmailMsg('');
    }
    setMasterTarget(null);
  };

  const upsertSale = (entry: SalesEntry) => {
    setSales((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      const sameDay = prev.findIndex(
        (e) => e.employeeId === entry.employeeId && e.date === entry.date
      );
      if (sameDay >= 0) {
        const next = [...prev];
        next[sameDay] = { ...entry, id: prev[sameDay].id };
        return next;
      }
      return [...prev, entry];
    });
  };

  const onReconcile = (rec: CashReconciliation) => {
    setRecon((prev) => {
      const without = prev.filter(
        (r) => !(r.employeeId === rec.employeeId && r.date === rec.date)
      );
      return [...without, rec];
    });
  };

  const markSent = (batch: SalesEntry[]) => {
    const keys = batch.map((e) => salesSentKey(e.employeeId, e.date));
    const ids = new Set(batch.map((e) => e.id));
    setSales((prev) => prev.filter((e) => !ids.has(e.id)));
    setSentSales((prev) => {
      const existing = new Set(prev.map((e) => e.id));
      return [...prev, ...batch.filter((e) => !existing.has(e.id))];
    });
    setSettings((prev) => {
      const sentSalesKeys = [...new Set([...(prev.sentSalesKeys || []), ...keys])];
      const sentDates = [...(prev.sentDates || [])];
      const remaining = sales.filter((e) => !ids.has(e.id));
      for (const date of [...new Set(batch.map((e) => e.date))]) {
        const onDate = [
          ...remaining.filter((e) => e.date === date && e.items.length > 0),
          ...batch.filter((e) => e.date === date),
          ...sentSales.filter((e) => e.date === date && e.items.length > 0 && !ids.has(e.id)),
        ];
        const allEmailed = onDate.every((e) =>
          sentSalesKeys.includes(salesSentKey(e.employeeId, e.date))
        );
        if (allEmailed && !sentDates.includes(date)) sentDates.push(date);
      }
      return { ...prev, sentSalesKeys, sentDates };
    });
  };

  const handleSend = async () => {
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
    markSent(pendingEmail);
    setEmailMsg(
      result.mode === 'api'
        ? 'Invoice emailed successfully.'
        : 'CSV downloaded and mail client opened. Marked as sent.'
    );
  };

  if (!unlocked) {
    return <LockScreen systemPin={settings.systemPin} onUnlock={() => setUnlocked(true)} />;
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
        storeLabel={settings.storeCode || undefined}
      >
        {screen === 'sales' && (
          <SalesScreen
            employees={settings.employees}
            existingEntry={existingEntry}
            selectedEmployeeId={salesEmployeeId}
            onEmployeeChange={setSalesEmployeeId}
            selectedDate={selectedDate}
            isSent={isSalesmanSent}
            onSubmit={upsertSale}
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
            onReconcile={onReconcile}
            onGoToSales={(id) => {
              setSalesEmployeeId(id);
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
          <SettingsScreen settings={settings} onSave={setSettings} />
        )}
        {screen === 'email' && (
          <EmailScreen
            pending={pendingEmail}
            sending={emailSending}
            message={emailMsg}
            onSend={handleSend}
            onClose={() => setScreen('sales')}
          />
        )}
      </AppShell>

      {masterTarget && (
        <PinGate
          title={masterTarget === 'settings' ? 'Settings' : 'Email invoice'}
          subtitle="Enter master PIN"
          expected={settings.masterPin}
          onSuccess={onMasterOk}
          onCancel={() => setMasterTarget(null)}
        />
      )}
    </>
  );
}

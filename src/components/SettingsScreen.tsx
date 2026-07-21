import { useEffect, useState, type HTMLAttributes } from 'react';
import { Plus, Trash2, Unlock } from 'lucide-react';
import type { AppSettings, Employee } from '../types';
import { genId } from '../lib/storage';

interface Props {
  settings: AppSettings;
  onSave: (s: AppSettings) => Promise<AppSettings | void>;
}

type Tab = 'invoice' | 'people' | 'device';

export default function SettingsScreen({ settings, onSave }: Props) {
  const [tab, setTab] = useState<Tab>('invoice');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  };

  const unlockDate = (date: string) => {
    const nextDates = (draft.sentDates || []).filter((d) => d !== date);
    const nextKeys = (draft.sentSalesKeys || []).filter((k) => !k.endsWith(`|${date}`));
    setDraft((d) => ({ ...d, sentDates: nextDates, sentSalesKeys: nextKeys }));
    setSaved(false);
    setMsg(`Unlocked ${date} — Save to apply`);
    setErr('');
  };

  const save = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const next: AppSettings = {
        ...draft,
        systemPin: draft.systemPin.replace(/\D/g, '').slice(0, 4),
        masterPin: draft.masterPin.replace(/\D/g, '').slice(0, 4),
        promoHeadName: draft.promoHeadName.trim() || 'Ms. Helen',
        storeCode: draft.storeCode.trim(),
        promoCode: '',
        senderEmail: draft.senderEmail.trim(),
        recipientEmail: draft.recipientEmail.trim(),
        smtpAppPassword: draft.smtpAppPassword.replace(/\s+/g, '').trim(),
        sentDates: draft.sentDates || [],
        sentSalesKeys: draft.sentSalesKeys || [],
        employees: draft.employees
          .filter((e) => e.name.trim())
          .map((e) => ({
            ...e,
            promoCode: (e.promoCode ?? '').trim(),
            name: e.name.trim(),
          })),
      };
      const result = await onSave(next);
      if (result) setDraft({ ...result, systemPin: '', masterPin: '' });
      else setDraft((d) => ({ ...d, systemPin: '', masterPin: '' }));
      setSaved(true);
      setMsg('Saved');
      setTimeout(() => {
        setSaved(false);
        setMsg('');
      }, 2000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const addEmp = () => {
    const promoCode = newCode.trim().replace(/\s+/g, '');
    const name = newName.trim();
    if (!promoCode) {
      setErr('Enter promo code (ex: 18897)');
      return;
    }
    if (!name) {
      setErr('Enter promo name');
      return;
    }
    if (draft.employees.some((e) => e.promoCode === promoCode || e.name === name)) {
      setErr('That promo code or name already exists');
      return;
    }
    const emp: Employee = { id: genId(), promoCode, name };
    set('employees', [...draft.employees, emp]);
    setNewCode('');
    setNewName('');
    setErr('');
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'invoice', label: 'Invoice' },
    { id: 'people', label: 'People' },
    { id: 'device', label: 'Device' },
  ];

  const lockedDates = [...(draft.sentDates || [])].sort().reverse();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Settings</h2>
          <p className="text-sm text-mist">Saved to Supabase for this store</p>
        </div>
        <button type="button" className="btn-success" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : saved ? 'Saved' : 'Save'}
        </button>
      </div>

      {err && <p className="text-sm text-coral">{err}</p>}
      {msg && !err && <p className="text-sm text-cyan">{msg}</p>}

      <div className="flex gap-1 rounded-xl border border-line bg-panel p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              tab === t.id ? 'bg-cyan-dim text-cyan' : 'text-mist hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'invoice' && (
        <div className="card space-y-3 p-4 sm:p-5">
          <Field label="Promo head name" value={draft.promoHeadName} onChange={(v) => set('promoHeadName', v)} />
          <Field
            label="Store code (general for this store)"
            value={draft.storeCode}
            onChange={(v) => set('storeCode', v)}
          />
          <p className="text-xs text-ash">
            Promo codes are per salesman — set them under People. CSV includes StoreCode + PromoCode.
          </p>
          <Field
            label="Sender email"
            value={draft.senderEmail}
            onChange={(v) => set('senderEmail', v)}
            type="email"
          />
          <Field
            label="Recipient email"
            value={draft.recipientEmail}
            onChange={(v) => set('recipientEmail', v)}
            type="email"
          />
          <Field
            label="Gmail App Password"
            value={draft.smtpAppPassword}
            onChange={(v) => set('smtpAppPassword', v)}
            type="password"
            placeholder="16-char app password (same as device)"
          />
          <p className="text-xs text-ash">
            App Password = for the <span className="text-mist">sender</span> Gmail (
            {draft.senderEmail || 'sender email'}), 16 characters from{' '}
            <span className="text-mist">myaccount.google.com/apppasswords</span>. Not your normal
            login password. Live site uses free Vercel + Gmail SMTP (no paid mail service).
          </p>
        </div>
      )}

      {tab === 'people' && (
        <div className="space-y-3">
          {lockedDates.length > 0 && (
            <div className="card space-y-2 p-4 sm:p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">
                Locked dates (invoice sent)
              </h3>
              <p className="text-xs text-mist">
                Unlock then Save — same as device — so that day can be edited / re-sent.
              </p>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-mint/30 bg-mint-dim/10">
                {lockedDates.map((date) => (
                  <li key={date} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="font-mono text-sm text-mint">{date}</span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg border border-sun/40 bg-sun/10 px-2.5 py-1.5 text-xs font-semibold text-sun hover:bg-sun/20"
                      onClick={() => unlockDate(date)}
                    >
                      <Unlock size={14} /> Unlock
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card space-y-3 p-4 sm:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">
              Promo staff (code + name)
            </h3>
            <p className="text-xs text-mist">
              Each promo has their own code (ex: <span className="font-mono text-cyan">18897</span> + Howard
              Lee).
            </p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {draft.employees.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  <input
                    className="field !w-24 !py-2 font-mono sm:!w-28"
                    placeholder="Code"
                    value={e.promoCode ?? ''}
                    onChange={(ev) => {
                      const promoCode = ev.target.value.replace(/\s+/g, '');
                      set(
                        'employees',
                        draft.employees.map((x) => (x.id === e.id ? { ...x, promoCode } : x))
                      );
                    }}
                  />
                  <input
                    className="field min-w-0 flex-1 !py-2"
                    placeholder="Full name"
                    value={e.name}
                    onChange={(ev) => {
                      set(
                        'employees',
                        draft.employees.map((x) =>
                          x.id === e.id ? { ...x, name: ev.target.value } : x
                        )
                      );
                    }}
                  />
                  <button
                    type="button"
                    className="btn-danger !px-2.5"
                    onClick={() => set('employees', draft.employees.filter((x) => x.id !== e.id))}
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <input
                className="field !w-28 font-mono"
                placeholder="18897"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.replace(/\s+/g, ''))}
              />
              <input
                className="field min-w-0 flex-1"
                placeholder="Howard Lee"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addEmp()}
              />
              <button type="button" className="btn-primary shrink-0" onClick={addEmp}>
                <Plus size={16} /> Add
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'device' && (
        <div className="card space-y-3 p-4 sm:p-5">
          <Field
            label="New system PIN (leave blank to keep)"
            value={draft.systemPin}
            onChange={(v) => set('systemPin', v.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
          />
          <Field
            label="New master PIN (leave blank to keep)"
            value={draft.masterPin}
            onChange={(v) => set('masterPin', v.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
          />
          <p className="text-xs text-ash">
            PINs are hashed in Supabase (bcrypt). Both fields required together when changing.
          </p>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-ash">{label}</span>
      <input
        className="field"
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={type === 'password' ? 'new-password' : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

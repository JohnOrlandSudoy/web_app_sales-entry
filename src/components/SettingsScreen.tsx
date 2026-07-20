import { useState, type HTMLAttributes } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AppSettings, Employee } from '../types';
import { genId } from '../lib/storage';

interface Props {
  settings: AppSettings;
  onSave: (s: AppSettings) => void;
}

type Tab = 'invoice' | 'people' | 'device';

export default function SettingsScreen({ settings, onSave }: Props) {
  const [tab, setTab] = useState<Tab>('invoice');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [newName, setNewName] = useState('');

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  };

  const save = () => {
    onSave({
      ...draft,
      systemPin: draft.systemPin.replace(/\D/g, '').slice(0, 4) || '1234',
      masterPin: draft.masterPin.replace(/\D/g, '').slice(0, 4) || '9999',
      promoHeadName: draft.promoHeadName.trim() || 'Ms. Helen',
      storeCode: draft.storeCode.trim(),
      promoCode: draft.promoCode.trim(),
      senderEmail: draft.senderEmail.trim(),
      recipientEmail: draft.recipientEmail.trim(),
      employees: draft.employees.filter((e) => e.name.trim()),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const addEmp = () => {
    const name = newName.trim();
    if (!name) return;
    const emp: Employee = { id: genId(), name };
    set('employees', [...draft.employees, emp]);
    setNewName('');
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'invoice', label: 'Invoice' },
    { id: 'people', label: 'People' },
    { id: 'device', label: 'Device' },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Settings</h2>
          <p className="text-sm text-mist">Same structure as the JC3248 desk app</p>
        </div>
        <button type="button" className="btn-success" onClick={save}>
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>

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
          <Field label="Store code" value={draft.storeCode} onChange={(v) => set('storeCode', v)} />
          <Field label="Promo code" value={draft.promoCode} onChange={(v) => set('promoCode', v)} />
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
            label="SMTP app password (optional)"
            value={draft.smtpAppPassword}
            onChange={(v) => set('smtpAppPassword', v)}
            type="password"
          />
        </div>
      )}

      {tab === 'people' && (
        <div className="card space-y-3 p-4 sm:p-5">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {draft.employees.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-2.5">
                <input
                  className="field !py-2"
                  value={e.name}
                  onChange={(ev) =>
                    set(
                      'employees',
                      draft.employees.map((x) =>
                        x.id === e.id ? { ...x, name: ev.target.value } : x
                      )
                    )
                  }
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
          <div className="flex gap-2">
            <input
              className="field"
              placeholder="New salesman name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addEmp()}
            />
            <button type="button" className="btn-primary shrink-0" onClick={addEmp}>
              <Plus size={16} /> Add
            </button>
          </div>
        </div>
      )}

      {tab === 'device' && (
        <div className="card space-y-3 p-4 sm:p-5">
          <Field
            label="System PIN (unlock)"
            value={draft.systemPin}
            onChange={(v) => set('systemPin', v.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
          />
          <Field
            label="Master PIN (settings / email)"
            value={draft.masterPin}
            onChange={(v) => set('masterPin', v.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
          />
          <p className="text-xs text-ash">
            Web app stores data in this browser only (localStorage). Device shut-down is not available here.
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
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-ash">{label}</span>
      <input
        className="field"
        type={type}
        value={value}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

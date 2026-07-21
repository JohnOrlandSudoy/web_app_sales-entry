import type { StoreInfo } from '../types';
import { LogOut, Store } from 'lucide-react';

interface Props {
  stores: StoreInfo[];
  onPick: (store: StoreInfo) => void;
  onSignOut: () => void;
  error?: string;
}

export default function StorePicker({ stores, onPick, onSignOut, error }: Props) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4">
      <div className="card w-full max-w-lg space-y-4 p-6 shadow-glow">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan">Multi-store</p>
            <h1 className="font-display mt-1 text-2xl font-bold text-white">Choose store</h1>
            <p className="mt-1 text-sm text-mist">Only stores linked to your manager account are listed.</p>
          </div>
          <button type="button" className="btn-ghost !px-3" onClick={onSignOut} title="Sign out">
            <LogOut size={16} />
          </button>
        </div>

        {error && <p className="text-sm text-coral">{error}</p>}

        {stores.length === 0 ? (
          <div className="rounded-xl border border-line bg-ink-soft p-4 text-sm text-mist">
            No store membership yet. Run the seed SQL in{' '}
            <code className="text-cyan">supabase/schema.sql</code> after creating your Auth user.
          </div>
        ) : (
          <ul className="space-y-2">
            {stores.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onPick(s)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-ink-soft px-4 py-3 text-left transition hover:border-cyan/40 hover:bg-cyan-dim/20"
                >
                  <Store className="shrink-0 text-cyan" size={20} />
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{s.name}</div>
                    <div className="truncate text-xs text-ash">
                      Store code: {s.storeCode || '—'}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

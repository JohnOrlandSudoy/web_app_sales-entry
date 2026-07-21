import type { ReactNode } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  History,
  Settings,
  Mail,
  CalendarDays,
  LogOut,
  Store,
} from 'lucide-react';
import type { Screen } from '../types';

interface Props {
  screen: Screen;
  onNav: (s: Screen) => void;
  selectedDate: string;
  dateOptions: string[];
  onDateChange: (d: string) => void;
  onToday: () => void;
  storeLabel?: string;
  onSwitchStore?: () => void;
  onSignOut?: () => void;
  children: ReactNode;
}

const NAV: { id: Screen; label: string; icon: typeof ShoppingBag }[] = [
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'dashboard', label: 'Dash', icon: LayoutDashboard },
  { id: 'history', label: 'Hist', icon: History },
];

export default function AppShell({
  screen,
  onNav,
  selectedDate,
  dateOptions,
  onDateChange,
  onToday,
  storeLabel,
  onSwitchStore,
  onSignOut,
  children,
}: Props) {
  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-line bg-panel/60 p-4 md:flex">
        <div className="font-display text-lg font-extrabold tracking-tight text-white">
          Sales<span className="text-cyan">Entry</span>
        </div>
        {storeLabel ? (
          <p className="mt-1 truncate text-xs text-mist">{storeLabel}</p>
        ) : (
          <p className="mt-1 text-xs text-ash">Daily store desk</p>
        )}
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNav(id)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition
                ${screen === id ? 'bg-cyan-dim text-cyan' : 'text-mist hover:bg-panel-2 hover:text-white'}`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
          <div className="my-3 h-px bg-line" />
          <button
            type="button"
            onClick={() => onNav('email')}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition
              ${screen === 'email' ? 'bg-cyan-dim text-cyan' : 'text-mist hover:bg-panel-2 hover:text-white'}`}
          >
            <Mail size={18} />
            Email
          </button>
          <button
            type="button"
            onClick={() => onNav('settings')}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition
              ${screen === 'settings' ? 'bg-cyan-dim text-cyan' : 'text-mist hover:bg-panel-2 hover:text-white'}`}
          >
            <Settings size={18} />
            Settings
          </button>
          {onSwitchStore && (
            <button
              type="button"
              onClick={onSwitchStore}
              className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-mist hover:bg-panel-2 hover:text-white"
            >
              <Store size={18} />
              Switch store
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-coral hover:bg-coral/10"
            >
              <LogOut size={18} />
              Sign out
            </button>
          )}
        </nav>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-ink/85 px-3 py-3 backdrop-blur-md sm:px-5">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="font-display text-base font-bold text-white md:hidden">
              Sales<span className="text-cyan">Entry</span>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 rounded-xl border border-line bg-panel px-2 py-1.5 text-xs text-mist">
                <CalendarDays size={14} className="text-cyan" />
                <select
                  className="bg-transparent text-sm text-white outline-none"
                  value={selectedDate}
                  onChange={(e) => onDateChange(e.target.value)}
                >
                  {dateOptions.map((d) => (
                    <option key={d} value={d} className="bg-panel">
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn-ghost !py-1.5 !text-xs" onClick={onToday}>
                Today
              </button>
              <button
                type="button"
                className="btn-ghost !px-2.5 md:hidden"
                onClick={() => onNav('email')}
                aria-label="Email"
              >
                <Mail size={16} />
              </button>
              <button
                type="button"
                className="btn-ghost !px-2.5 md:hidden"
                onClick={() => onNav('settings')}
                aria-label="Settings"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5 safe-pb">{children}</main>

        {/* Mobile bottom nav */}
        <nav className="safe-pb sticky bottom-0 z-30 grid grid-cols-3 gap-1 border-t border-line bg-ink/90 px-2 pt-2 backdrop-blur-md md:hidden">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNav(id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold
                ${screen === id ? 'text-cyan bg-cyan-dim/50' : 'text-ash'}`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

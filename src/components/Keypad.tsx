import { useState } from 'react';

interface Props {
  value: string;
  onChange: (v: string) => void;
  maxLen?: number;
  decimal?: boolean;
  className?: string;
}

export default function Keypad({ value, onChange, maxLen = 13, decimal = false, className = '' }: Props) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'AC', '0', 'DEL'] as const;

  const press = (k: string) => {
    if (k === 'AC') {
      onChange('');
      return;
    }
    if (k === 'DEL') {
      onChange(value.slice(0, -1));
      return;
    }
    if (k === '.') {
      if (!decimal || value.includes('.')) return;
      onChange(value + '.');
      return;
    }
    if (value.length >= maxLen) return;
    onChange(value + k);
  };

  return (
    <div className={`grid grid-cols-3 gap-2 ${className}`}>
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => press(k)}
          className={`min-h-[48px] rounded-xl border text-base font-semibold transition active:scale-95
            ${
              k === 'DEL'
                ? 'border-coral/50 text-coral bg-coral/10'
                : k === 'AC'
                  ? 'border-ember/50 text-sun bg-ember/10'
                  : 'border-line text-mint bg-panel-2 hover:border-mint/40'
            }`}
        >
          {k}
        </button>
      ))}
      {decimal && (
        <button
          type="button"
          onClick={() => press('.')}
          className="col-span-3 min-h-[44px] rounded-xl border border-line bg-panel-2 text-sun font-semibold"
        >
          .
        </button>
      )}
    </div>
  );
}

interface PinProps {
  title: string;
  subtitle?: string;
  onSuccess: () => void;
  expected: string;
  onCancel?: () => void;
  embedded?: boolean;
}

export function PinGate({ title, subtitle, onSuccess, expected, onCancel, embedded }: PinProps) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  const onChange = (v: string) => {
    const next = v.replace(/\D/g, '').slice(0, 4);
    setPin(next);
    setErr('');
    if (next.length === 4) {
      if (next === expected) onSuccess();
      else {
        setErr('Wrong PIN');
        setPin('');
      }
    }
  };

  const card = (
    <div className="card w-full max-w-sm p-5 shadow-glow">
      <h2 className="font-display text-xl font-bold text-white">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-mist">{subtitle}</p>}
      <div className="mt-4 flex justify-center gap-2">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-3 w-3 rounded-full ${i < pin.length ? 'bg-cyan' : 'bg-line'}`}
          />
        ))}
      </div>
      {err && <p className="mt-2 text-center text-sm text-coral">{err}</p>}
      <Keypad value={pin} onChange={onChange} maxLen={4} className="mt-5" />
      {onCancel && (
        <button type="button" className="btn-ghost mt-4 w-full" onClick={onCancel}>
          Cancel
        </button>
      )}
    </div>
  );

  if (embedded) return card;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4 backdrop-blur-md">
      {card}
    </div>
  );
}

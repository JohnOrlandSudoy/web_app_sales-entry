import { useEffect, useRef, useState } from 'react';

interface PinProps {
  title: string;
  subtitle?: string;
  expected?: string;
  onVerify?: (pin: string) => boolean | Promise<boolean>;
  onSuccess: () => void;
  onCancel?: () => void;
  embedded?: boolean;
}

/**
 * Desk PIN — type="tel" + visible digits (not password).
 * Password + "••••" placeholder looked filled while React state was empty.
 */
export function PinGate({
  title,
  subtitle,
  expected,
  onVerify,
  onSuccess,
  onCancel,
  embedded,
}: PinProps) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const checkingRef = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const check = async (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 4);
    if (next.length !== 4 || checkingRef.current) return;
    checkingRef.current = true;
    setBusy(true);
    setErr('');
    try {
      let ok = false;
      if (onVerify) ok = await onVerify(next);
      else if (expected) ok = next === expected;
      if (ok) {
        onSuccess();
        return;
      }
      setErr('Wrong PIN');
      setPin('');
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'PIN check failed';
      setErr(msg);
      setPin('');
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      checkingRef.current = false;
      setBusy(false);
    }
  };

  const applyDigits = (raw: string) => {
    const next = String(raw ?? '')
      .replace(/\D/g, '')
      .slice(0, 4);
    setPin(next);
    if (err) setErr('');
    if (next.length === 4) void check(next);
  };

  const card = (
    <div className="card w-full max-w-sm p-5 shadow-glow">
      <h2 className="font-display text-xl font-bold text-white">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-mist">{subtitle}</p>}

      <div className="mt-5 flex justify-center gap-3" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`flex h-14 w-12 items-center justify-center rounded-xl border font-mono text-2xl font-bold
              ${
                i < pin.length
                  ? 'border-cyan/60 bg-cyan-dim/40 text-cyan'
                  : 'border-line bg-ink-soft text-ash'
              }`}
          >
            {pin[i] ?? '·'}
          </span>
        ))}
      </div>

      <label className="mt-4 block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-ash">
          Type PIN here
        </span>
        <input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={4}
          value={pin}
          onChange={(e) => applyDigits(e.target.value)}
          placeholder="1234"
          className="field text-center font-mono text-2xl tracking-[0.4em] text-mint"
        />
      </label>

      {err && <p className="mt-2 text-center text-sm text-coral break-words">{err}</p>}
      {busy && <p className="mt-2 text-center text-sm text-mist">Checking…</p>}

      <button
        type="button"
        className="btn-primary mt-4 w-full"
        disabled={pin.length !== 4 || busy}
        onClick={() => void check(pin)}
      >
        Unlock
      </button>

      {onCancel && (
        <button type="button" className="btn-ghost mt-2 w-full" onClick={onCancel}>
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

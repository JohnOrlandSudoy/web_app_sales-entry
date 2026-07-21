import { useState, type FormEvent } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase';

interface Props {
  onSignedIn: () => void;
}

export default function LoginScreen({ onSignedIn }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!supabaseConfigured) {
      setErr('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    onSignedIn();
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 p-6 shadow-glow">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan">Manager</p>
          <h1 className="font-display mt-1 text-2xl font-bold text-white">Sign in</h1>
          <p className="mt-1 text-sm text-mist">
            No public sign-up — accounts are created in Supabase Auth by admin.
          </p>
        </div>

        {!supabaseConfigured && (
          <div className="rounded-xl border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral">
            Copy <code className="text-xs">.env.example</code> → <code className="text-xs">.env</code> and
            paste your project URL + anon key.
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase text-ash">Email</span>
          <input
            className="field"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase text-ash">Password</span>
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {err && <p className="text-sm text-coral">{err}</p>}

        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

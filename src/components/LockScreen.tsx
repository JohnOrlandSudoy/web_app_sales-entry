import { PinGate } from './Keypad';

interface Props {
  onUnlock: () => void;
  onVerify: (pin: string) => boolean | Promise<boolean>;
  storeName?: string;
}

export default function LockScreen({ onUnlock, onVerify, storeName }: Props) {
  return (
    <div className="relative flex h-full min-h-[100dvh] flex-col items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.12),_transparent_55%)]" />
      <div className="relative z-10 mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan">Store desk</p>
        <h1 className="font-display mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
          Sales<span className="text-cyan">Entry</span>
        </h1>
        {storeName && <p className="mt-2 text-sm text-mint">{storeName}</p>}
        <p className="mt-1 text-sm text-mist">Enter system PIN to continue</p>
      </div>
      <div className="relative z-10 w-full max-w-sm">
        <PinGate
          title="Unlock"
          subtitle="System PIN"
          onVerify={onVerify}
          onSuccess={onUnlock}
          embedded
        />
      </div>
    </div>
  );
}

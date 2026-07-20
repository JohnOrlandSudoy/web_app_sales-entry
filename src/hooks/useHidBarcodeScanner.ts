import { useEffect, useRef } from 'react';

/**
 * USB / Bluetooth barcode scanners usually act as a keyboard (HID wedge):
 * they type characters very fast, then send Enter (sometimes Tab).
 *
 * - When a `[data-scanner=barcode]` input is focused: normal typing works;
 *   Enter/Tab commits that field's value.
 * - Otherwise: capture rapid key bursts (so scans work even if focus is on
 *   a button / select / keypad).
 */
export function useHidBarcodeScanner(
  enabled: boolean,
  onScan: (code: string) => void
) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    let buffer = '';
    let lastTs = 0;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const clearIdle = () => {
      if (idleTimer !== undefined) {
        clearTimeout(idleTimer);
        idleTimer = undefined;
      }
    };

    const commit = (raw: string) => {
      const cleaned = raw.replace(/[\r\n\t]/g, '').trim().replace(/[^\w-]/g, '');
      if (cleaned.length < 4) return;
      onScanRef.current(cleaned);
    };

    const flushBuffer = () => {
      clearIdle();
      if (!buffer) return;
      const raw = buffer;
      buffer = '';
      commit(raw);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isBarcodeField = target?.dataset?.scanner === 'barcode';

      // Focused barcode input: allow typing; Enter commits
      if (isBarcodeField) {
        buffer = '';
        clearIdle();
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          commit((target as HTMLInputElement).value);
        }
        return;
      }

      // Other real text fields (settings, etc.) — don't steal
      if (
        tag === 'TEXTAREA' ||
        (tag === 'INPUT' &&
          (target as HTMLInputElement).type !== 'button' &&
          (target as HTMLInputElement).type !== 'submit' &&
          (target as HTMLInputElement).type !== 'checkbox' &&
          (target as HTMLInputElement).type !== 'radio' &&
          (target as HTMLInputElement).type !== 'hidden')
      ) {
        return;
      }

      if (e.key === 'Enter' || e.key === 'Tab') {
        if (buffer.length >= 4) {
          e.preventDefault();
          e.stopPropagation();
          flushBuffer();
        }
        return;
      }

      if (e.key === 'Escape') {
        buffer = '';
        clearIdle();
        return;
      }

      if (e.key.length !== 1) return;

      const now = Date.now();
      // Slow gaps = start a new potential scan burst
      if (now - lastTs > 80) buffer = '';
      lastTs = now;
      buffer += e.key;

      // Stop scanner keys from changing <select> / activating buttons
      e.preventDefault();
      e.stopPropagation();

      clearIdle();
      // Scanners that omit Enter: commit after a short quiet period
      idleTimer = setTimeout(() => {
        if (buffer.length >= 6) flushBuffer();
        else buffer = '';
      }, 120);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      clearIdle();
    };
  }, [enabled]);
}

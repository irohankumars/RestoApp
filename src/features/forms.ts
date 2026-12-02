import { safeErrorMessage } from '../lib/errors';
import { useRef, useState } from 'react';
import { z } from 'zod';


export const email = z.string().trim().pipe(z.email('Enter a valid email address.'));
export const password = z.string().min(8, 'Use at least 8 characters.').max(72, 'Use at most 72 characters.');
export const confirmPassword = { message: 'Passwords must match.', path: ['confirmPassword'] };
export const emailInput = {
  keyboardType: 'email-address',
  autoCapitalize: 'none',
  autoCorrect: false,
  autoComplete: 'email',
} as const;

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>, context?: Parameters<typeof safeErrorMessage>[1]) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(safeErrorMessage(cause, context));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run };
}

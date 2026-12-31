import { useEffect, useState } from 'react';
import type { Session } from '@/lib/auth';

// Recovery is restricted to this browser tab and authenticated session.
export function useRecovery<T>(session: Session, scope: 'public' | 'private', value: T | null) {
  const key = 'ipds.recovery.' + scope;
  const [saved, setSaved] = useState<T | null>(() => {
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (
        cached?.account === session.login &&
        cached?.provider === (session.provider || 'github') &&
        cached?.expires === session.expires &&
        session.expires > Date.now()
      )
        return cached.value;
    } catch {
      /* A broken draft must not prevent login. */
    }
    return null;
  });
  const [status, message] = useState('');
  useEffect(() => {
    if (!status.startsWith('Gagal')) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);
  function discard() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* unavailable */
    }
    setSaved(null);
    message('');
  }
  useEffect(() => {
    if (!value || saved) return;
    const write = () => {
      if (Date.now() >= session.expires) return;
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            account: session.login,
            provider: session.provider || 'github',
            expires: session.expires,
            value,
          }),
        );
        message('Tersimpan otomatis di tab ini selama sesi aktif.');
      } catch {
        message('Gagal menyimpan otomatis. Periksa ruang penyimpanan tab.');
      }
    };
    write();
  }, [value, session, saved, key]);
  return { saved, discard, status };
}

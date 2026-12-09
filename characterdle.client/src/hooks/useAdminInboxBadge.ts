import { useEffect, useEffectEvent, useState } from 'react';
import { useUpdatesResource } from './useUpdatesResource';

export function useAdminInboxBadge(inbox: 'comments' | 'bug-reports', userId: string, token: string) {
  const key = `characterdle:${inbox}:last-seen:${userId}`;
  const [seen, setSeen] = useState<string | null>(() => {
    try { return localStorage.getItem(key); } catch { return null; }
  });
  const latest = useUpdatesResource<{ id: string | null }>(`/api/admin/${inbox}/latest`, token, undefined, true);
  const refresh = useEffectEvent(() => { if (!document.hidden) latest.reload(); });
  useEffect(() => {
    const timer = window.setInterval(() => refresh(), 60000);
    const visible = () => refresh();
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setSeen(e.newValue);
    };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('storage', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('storage', sync);
    };
  }, [key]);

  function markOpened(id: string) {
    // An older comment can become the first row if a newer one was deleted.
    // Never move a comment marker backwards, including from a stale second tab.
    let marker = id;
    try {
      const stored = localStorage.getItem(key);
      if (inbox === 'comments' && stored && stored > marker) marker = stored;
      localStorage.setItem(key, marker);
    } catch { /* Still remembered for this visit. */ }
    setSeen(previous => inbox === 'comments' && previous && previous > marker ? previous : marker);
    if (latest.data?.id !== id) latest.reload();
  }
  const id = latest.data?.id;
  return { hasNew: !!id && (!seen || (inbox === 'comments' ? id > seen : id !== seen)), markOpened };
}

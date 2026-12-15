import React from 'react';
import { fetchLiveRoom } from '../api/dashboard';
import type { LiveRoomData } from '../types/liveRoom';

export function useLiveRoom() {
  const [data, setData] = React.useState<LiveRoomData | null>(null);
  const [error, setError] = React.useState('');
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    const load = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await fetchLiveRoom(controller.signal);
        if (!controller.signal.aborted) { setData(result); setError(''); }
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Market connection interrupted'); }
      finally { busy = false; }
    };
    void load();
    const poll = window.setInterval(load, 2000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    document.addEventListener('visibilitychange', load);
    return () => { controller.abort(); window.clearInterval(poll); window.clearInterval(clock); document.removeEventListener('visibilitychange', load); };
  }, []);
  return { data, error, now };
}

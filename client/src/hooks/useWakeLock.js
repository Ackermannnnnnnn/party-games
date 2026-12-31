import { useEffect } from 'react';

/** Garde l'écran allumé tant que `on` est vrai (redemandé à chaque retour sur la page). Sans effet si le navigateur ne sait pas le faire. */
export function useWakeLock(on) {
  useEffect(() => {
    if (!on) return undefined;
    let lock = null; let stop = false;
    const ask = async () => {
      if (stop || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try { lock = await navigator.wakeLock?.request('screen'); if (stop) lock?.release?.(); } catch { /* batterie faible, refus : tant pis */ }
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    window.addEventListener('pointerdown', ask); // certains navigateurs attendent un appui
    return () => { stop = true; document.removeEventListener('visibilitychange', ask); window.removeEventListener('pointerdown', ask); lock?.release?.().catch?.(() => {}); };
  }, [on]);
}

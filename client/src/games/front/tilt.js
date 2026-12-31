import { useEffect, useRef, useState } from 'react';
import { createTilt, facing } from './tiltMath.js';

/** iPhone : l'autorisation doit être demandée pendant un appui. */
export async function askTilt() {
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* refusé : on utilisera les boutons */ }
}

/** onTilt('down' | 'up'). Renvoie true quand le capteur répond (sinon on affiche des boutons). */
export function useTilt(active, onTilt) {
  const [works, setWorks] = useState(false);
  const cb = useRef(onTilt);
  cb.current = onTilt;
  useEffect(() => {
    if (!active) { setWorks(false); return undefined; }
    const step = createTilt();
    const on = (e) => {
      if (e.beta === null || e.gamma === null) return;
      setWorks(true);
      const r = step(facing(e.beta, e.gamma));
      if (r) cb.current(r);
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, [active]);
  return works;
}

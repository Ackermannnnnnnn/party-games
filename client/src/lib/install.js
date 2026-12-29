import { useEffect, useState } from 'react';

/** Installation du site comme une appli (Android, ordinateur : bouton ; iPhone : menu Partager). */
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

const installed = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** mode : 'prompt' (bouton), 'ios' (explication) ou null (déjà installé, ou navigateur sans installation). */
export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  const mode = installed() ? null : deferred ? 'prompt' : isIos() ? 'ios' : null;
  const install = async () => { const d = deferred; if (!d) return; deferred = null; d.prompt(); await d.userChoice.catch(() => {}); notify(); };
  return { mode, install };
}

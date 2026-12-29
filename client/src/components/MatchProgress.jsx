import { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore } from '../store/gameStore.js';

const ProfilePanel = lazy(() => import('./ProfilePanel.jsx'));

/** Carte « +XP » après une partie : niveau, succès débloqués, accès au profil. */
export default function MatchProgress() {
  const progress = useGameStore((s) => s.matchProgress);
  const setProgress = useGameStore((s) => s.setMatchProgress);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!progress || open) return undefined;
    const t = setTimeout(() => setProgress(null), 9000);
    return () => clearTimeout(t);
  }, [progress, open]);
  const pct = progress ? Math.min(100, ((progress.xp - progress.levelXp) / Math.max(1, progress.nextXp - progress.levelXp)) * 100) : 0;
  return (
    <>
      <AnimatePresence>
        {progress && !open && (
          <motion.button type="button" key={`${progress.xp}`} onClick={() => setOpen(true)} role="status"
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
            className="fixed z-40 bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 rounded-2xl bg-slate-800 ring-1 ring-white/10 shadow-2xl p-4 text-left">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xl text-token">+{progress.gained} XP</span>
              <span className="text-xs text-slate-300">{progress.leveledUp ? `Niveau ${progress.level} atteint !` : `Niveau ${progress.level} · ${progress.title}`}</span>
            </span>
            <span className="block h-2 mt-2 rounded-full bg-white/10 overflow-hidden"><span className="block h-full rounded-full bg-token" style={{ width: `${pct}%` }} /></span>
            {progress.newAchievements?.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {progress.newAchievements.map((a) => <span key={a.id} className="rounded-full bg-token/15 px-2.5 py-1 text-xs text-token">{a.icon} {a.name}</span>)}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
      {open && <Suspense fallback={null}><ProfilePanel onClose={() => { setOpen(false); setProgress(null); }} /></Suspense>}
    </>
  );
}

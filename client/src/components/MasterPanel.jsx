import { useState } from 'react';
import { api } from '../hooks/useSocket.js';
import { useGameStore } from '../store/gameStore.js';

/** Quand on regarde sans jouer. Le maître du jeu voit en plus les réponses, s'il le veut. */
export default function MasterPanel() {
  const { gameState, room, playerId } = useGameStore();
  const [open, setOpen] = useState(true);
  const v = gameState?.private;
  if (!v?.watching) return null;
  const host = playerId === room.hostId;
  return (
    <section className="rounded-2xl bg-sky-500/10 ring-1 ring-sky-400/30 px-3 py-2.5 text-sm">
      <div className="flex items-center gap-2">
        <p className="flex-1 min-w-0 font-semibold text-sky-100">{host ? 'Tu es maître du jeu : tu animes sans jouer.' : 'Tu regardes la partie.'}</p>
        <button type="button" className="shrink-0 text-sky-100 underline" style={{ minHeight: 0 }} onClick={() => api.watch(playerId, false)}>Jouer</button>
      </div>
      {host && v.gmInfo?.length > 0 && (
        <div className="mt-2">
          <button type="button" className="text-sky-200 underline" style={{ minHeight: 0 }} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? 'Cacher ce que je sais' : 'Voir ce que je sais'}</button>
          {open && <dl className="mt-1.5 space-y-1">{v.gmInfo.map((x) => <div key={x.label} className="flex gap-2"><dt className="shrink-0 text-slate-300">{x.label} :</dt><dd className="font-semibold text-slate-50 min-w-0 break-words">{x.text}</dd></div>)}</dl>}
        </div>
      )}
    </section>
  );
}

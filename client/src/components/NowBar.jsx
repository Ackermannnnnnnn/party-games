import { nowOf } from '../games/now.js';
import { useGameStore } from '../store/gameStore.js';
import { fr } from '../lib/fr.js';

/** Une phrase, toujours au même endroit : ce qui se passe, et si c'est à toi de faire quelque chose. */
export default function NowBar({ tv = false }) {
  const { gameState, room, playerId } = useGameStore();
  const p = gameState?.public;
  if (!p || !room?.gameId) return null;
  const names = new Map(room.players.map((x) => [x.id, x.pseudo]));
  for (const x of [...(room.guests || []), ...(p.players || []), ...(p.seats || [])]) if (x?.id && x.pseudo && !names.has(x.id)) names.set(x.id, x.pseudo);
  const watching = !!gameState.private?.watching;
  const now = nowOf(room.gameId, { p, v: gameState.private || {}, id: tv ? null : playerId, together: !!room.together, name: (id) => names.get(id) || 'quelqu\'un', tv, watching: watching || tv, lineup: p.lineup });
  if (!now) return null;
  return (
    <p role="status" className={`rounded-2xl px-4 text-center font-semibold ${tv ? 'text-3xl py-4' : 'text-base sm:text-lg py-2.5 leading-snug'} ${now.me ? 'bg-token text-slate-900' : 'bg-white/[0.05] ring-1 ring-white/[0.07] text-slate-200'}`}>
      {fr(now.t)}
    </p>
  );
}

import Avatar from './Avatar.jsx';
import { useGameStore } from '../store/gameStore.js';
import { teamName, teamStyle } from '../lib/teams.js';

const ONE = { vies: 'vie', dés: 'dé', pts: 'pt', manches: 'manche' };

/** Phase de fin de chaque jeu où l'on montre l'équipe gagnante. */
const OVER = new Set(['PODIUM', 'GAME_OVER', 'REVEAL_END']);
const isOver = (gameId, phase) => OVER.has(phase) || (gameId === 'cemantix' && phase === 'REVEAL');

function useNames() {
  const { room, gameState } = useGameStore();
  const p = gameState?.public;
  const all = new Map();
  for (const x of [...(p?.players || []), ...(p?.seats || []), ...(room?.guests || []), ...(room?.players || [])]) if (x?.id && x.pseudo) all.set(x.id, x);
  return (id) => all.get(id) || { pseudo: '?' };
}

/** Points des équipes, en haut de la partie ; à la fin, l'équipe gagnante en grand. */
export default function TeamScores({ tv = false }) {
  const { gameState, room, playerId } = useGameStore();
  const person = useNames();
  const lineup = gameState?.public?.lineup;
  if (!lineup?.board?.length) return null;
  const over = isOver(room.gameId, gameState.public.phase);
  const rows = [...lineup.board].sort((a, b) => (over ? b.score - a.score : 0) || a.t - b.t); // en jeu, chaque équipe garde sa place
  const mine = lineup.of[playerId];
  const value = (r) => { const v = r.value ?? r.score; const u = r.unit ?? lineup.unit; return `${v}${u ? `\u00a0${v > 1 || v < -1 ? u : ONE[u] || u}` : ''}`; };
  const many = !tv && rows.length > 3; const tight = !tv && rows.length > 2; // trois équipes sur un téléphone : pas la place pour les têtes
  if (over) {
    const best = rows[0].score; const winners = rows.filter((r) => r.score === best && best > 0);
    return (
      <section className={`card text-center ${tv ? 'space-y-6 py-8' : 'space-y-4'}`}>
        <p className={`font-display text-slate-50 ${tv ? 'text-7xl' : 'text-4xl'}`}>{winners.length === 1 ? `L'${teamName(winners[0].t).toLowerCase()} gagne !` : winners.length ? 'Égalité !' : 'Partie terminée'}</p>
        <ol className={`space-y-2 text-left mx-auto ${tv ? 'max-w-3xl' : 'max-w-lg'}`}>
          {rows.map((r) => (
            <li key={r.t} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${teamStyle(r.t).soft} ${r.t === mine ? '!ring-2' : ''}`}>
              <span className="flex -space-x-2 shrink-0">{r.ids.slice(0, tv ? 5 : 2).map((id) => <Avatar key={id} id={person(id).avatar} size={tv ? 'md' : 'sm'} />)}</span>
              <span className="flex-1 min-w-0"><span className={`block font-display ${tv ? 'text-4xl' : 'text-xl'} ${teamStyle(r.t).text}`}>{teamName(r.t)}</span><span className={`block truncate text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}>{r.ids.map((id) => person(id).pseudo).join(', ')}</span></span>
              <span className={`font-display tabular-nums whitespace-nowrap ${tv ? 'text-5xl' : 'text-2xl'}`}>{value(r)}</span>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  return (
    <div className={`flex ${many ? 'gap-1.5' : 'gap-2'}`} aria-label="Points des équipes">
      {rows.map((r) => (
        <div key={r.t} className={`flex-1 rounded-xl ring-1 min-w-0 ${many ? 'px-1.5' : tight ? 'px-2' : 'px-3'} ${tv ? 'py-3' : 'py-1.5'} ${teamStyle(r.t).soft} ${r.t === mine ? '!ring-2' : ''}`}>
          <p className={`${tv ? 'text-xl' : 'text-xs'} font-semibold ${teamStyle(r.t).text} truncate`}>{tight ? (r.t === mine ? 'Toi' : teamName(r.t).replace('Équipe ', '').replace(/^./, (c) => c.toUpperCase())) : `${teamName(r.t)}${r.t === mine ? ' (toi)' : ''}`}</p>
          <div className="flex items-end justify-between gap-2">
            <p className={`font-display tabular-nums leading-tight text-slate-50 whitespace-nowrap ${tv ? 'text-4xl' : 'text-xl'}`}>{many ? <>{value(r).split('\u00a0')[0]} <span className="block font-sans text-[11px] font-medium text-slate-300">{value(r).split('\u00a0').slice(1).join(' ')}</span></> : value(r)}</p>
            {!tight && <span className="flex -space-x-2 pb-0.5">{r.ids.slice(0, tv ? 6 : 4).map((id) => <Avatar key={id} id={person(id).avatar} size={tv ? 'sm' : 'xs'} />)}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

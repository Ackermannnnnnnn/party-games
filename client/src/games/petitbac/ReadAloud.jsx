import { useGameStore } from '../../store/gameStore.js';
import { api } from '../../hooks/useSocket.js';
import { canLead } from '../../lib/lead.js';
import { plain } from './letter.js';

/**
 * Dans la même pièce : on relit une catégorie à la fois, tous sur la même page.
 * Les réponses identiques sont regroupées ; on touche celle qu'on refuse. Avec un maître du jeu, c'est lui qui tranche.
 */
export default function ReadAloud({ tv = false }) {
  const { gameState, room, playerId } = useGameStore();
  const p = gameState.public;
  if (typeof p.page !== 'number') return null; // l'écran est en train de disparaître
  const cats = p.categories || []; const cat = cats[p.page] || cats[0];
  const lead = !tv && canLead(room, playerId); const boss = p.masterId; const me = boss === playerId;
  const name = (id) => room.players.find((x) => x.id === id)?.pseudo || '?';
  const ids = Object.keys(p.scores || {}); const threshold = p.challengeThreshold || 1;
  const groups = new Map(); const empty = [];
  for (const id of ids) {
    const text = (p.allAnswers?.[id]?.[cat.id] || '').trim();
    if (!text) { empty.push(id); continue; }
    const k = plain(text); if (!groups.has(k)) groups.set(k, { text, ids: [] }); groups.get(k).ids.push(id);
  }
  const votes = (g) => new Set(g.ids.flatMap((id) => p.challenges?.[id]?.[cat.id] || []));
  const wrong = (g) => plain(g.text)[0] !== plain(p.currentLetter) || g.text.length < 2;
  const refused = (g) => { const j = p.hostJudgments?.[g.ids[0]]?.[cat.id]; return wrong(g) || (j === undefined ? votes(g).size >= threshold : j); };
  const judge = !tv && (boss ? me : ids.includes(playerId));
  const touch = (g) => api.gameAction(boss || p.options.validationMode === 'host' ? 'hostJudge' : 'toggleChallenge', { targetId: g.ids[0], targets: g.ids, category: cat.id });
  const list = [...groups.values()].sort((a, b) => b.ids.length - a.ids.length || a.text.localeCompare(b.text));
  const last = p.page >= cats.length - 1; const hostOnly = p.options.validationMode === 'host' && !boss;
  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className={`text-slate-400 ${tv ? 'text-2xl' : 'text-sm'}`}>Catégorie {p.page + 1} sur {cats.length}</p>
        <p className={`font-display text-token ${tv ? 'text-6xl' : 'text-3xl'}`}>{p.currentLetter}</p>
      </div>
      <h2 className={`font-display text-center text-slate-50 leading-tight ${tv ? 'text-7xl' : 'text-4xl'}`}>{cat.icon} {cat.label}</h2>
      <ul className={tv ? 'grid grid-cols-2 gap-3' : 'space-y-2'}>
        {list.map((g) => {
          const no = refused(g); const n = votes(g).size; const can = judge && !wrong(g) && (!hostOnly || lead) && !(g.ids.length === 1 && g.ids[0] === playerId);
          return (
            <li key={plain(g.text)}>
              <button type="button" disabled={!can} aria-pressed={no} onClick={() => touch(g)}
                className={`w-full flex items-center gap-3 rounded-2xl px-4 text-left ring-1 transition ${tv ? 'py-4' : 'py-3'} ${no ? 'bg-rose-500/10 ring-rose-400/50' : 'bg-white/[0.05] ring-white/10'}`}>
                <span className="flex-1 min-w-0">
                  <span className={`block break-words font-semibold ${tv ? 'text-4xl' : 'text-xl'} ${no ? 'line-through text-rose-200' : 'text-slate-50'}`}>{g.text}</span>
                  <span className={`block text-slate-400 ${tv ? 'text-xl' : 'text-sm'}`}>{g.ids.map(name).join(', ')}</span>
                </span>
                <span className={`shrink-0 text-right font-semibold ${tv ? 'text-2xl' : 'text-sm'} ${no ? 'text-rose-300' : g.ids.length > 1 ? 'text-amber-200' : 'text-emerald-300'}`}>
                  {wrong(g) ? `Pas en ${p.currentLetter}` : no ? 'Refusé' : `${g.ids.length > 1 ? p.options.samePts : p.options.solo && list.filter((x) => !refused(x)).length === 1 ? 15 : 10}\u00a0pts`}
                  {!boss && !hostOnly && n > 0 && !no && <span className="block text-xs text-rose-300">{n} refus sur {threshold}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="text-center text-slate-300 py-4">Personne n'a trouvé.</p>}
      {empty.length > 0 && list.length > 0 && <p className={`text-center text-slate-400 ${tv ? 'text-xl' : 'text-sm'}`}>Rien trouvé&nbsp;: {empty.map(name).join(', ')}</p>}
      {!tv && <p className="text-center text-sm text-slate-400">{judge && (!hostOnly || lead) ? (boss || hostOnly ? 'Touche une réponse pour la refuser.' : `Touche une réponse que tu refuses. À ${threshold} refus, elle ne compte pas.`) : boss ? `${name(boss)} accepte ou refuse les réponses.` : 'Le maître du jeu accepte ou refuse les réponses.'}</p>}
      {lead && (
        <div className="flex gap-2">
          {p.page > 0 && <button type="button" className="btn btn-ghost shrink-0" onClick={() => api.gameAction('page', { to: p.page - 1 })}>Retour</button>}
          <button type="button" className="btn btn-token flex-1 !text-lg" onClick={() => (last ? api.gameAction('forceScoring', {}) : api.gameAction('page', { to: p.page + 1 }))}>{last ? 'Compter les points' : `Suite : ${cats[p.page + 1].label}`}</button>
        </div>
      )}
    </div>
  );
}

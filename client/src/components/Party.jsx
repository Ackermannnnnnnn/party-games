import { useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../hooks/useSocket.js';
import { GAME_LIST, getGame } from '../games/registry.js';
import Avatar from './Avatar.jsx';

const MAX_STEPS = 12;
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

/** Hôte : compose le programme de la soirée (ordre = ordre des touches ; un jeu peut revenir). */
export function PartyBuilder({ playerCount, onClose }) {
  const [games, setGames] = useState([]);
  const add = (id) => setGames((g) => (g.length < MAX_STEPS ? [...g, id] : g));
  const removeAt = (i) => setGames((g) => g.filter((_, k) => k !== i));
  const surprise = () => {
    const ok = GAME_LIST.filter((g) => playerCount >= g.minPlayers).map((g) => g.id);
    for (let i = ok.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ok[i], ok[j]] = [ok[j], ok[i]]; }
    setGames(ok.slice(0, 5));
  };
  return (
    <section className="card space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl text-slate-50">Programme de la soirée</h2>
          <p className="text-sm text-slate-400 mt-1">Touche les jeux dans l'ordre. Les points s'additionnent d'un jeu à l'autre.</p>
        </div>
        <button type="button" className="btn btn-ghost !px-3 !py-1.5 !min-h-0" onClick={onClose} aria-label="Fermer">✕</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {GAME_LIST.map((g) => {
          const few = playerCount < g.minPlayers;
          const n = games.filter((x) => x === g.id).length;
          return (
            <button key={g.id} type="button" onClick={() => add(g.id)} disabled={games.length >= MAX_STEPS}
              className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${n ? 'bg-brand/15 ring-2 ring-brand' : 'bg-white/[0.03] ring-1 ring-white/[0.06] hover:bg-white/[0.06]'}`}>
              <span className="text-2xl leading-none" aria-hidden="true">{g.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-50 leading-tight">{g.label}</span>
                <span className={`block text-[11px] ${few ? 'text-rose-300/80' : 'text-slate-400'}`}>dès {plural(g.minPlayers, 'joueur')}</span>
              </span>
              {n > 1 && <span className="ml-auto text-xs font-bold text-brand-light">×{n}</span>}
            </button>
          );
        })}
      </div>
      {games.length > 0 && (
        <ol className="flex flex-wrap gap-2">
          {games.map((id, i) => (
            <li key={`${id}-${i}`}>
              <button type="button" onClick={() => removeAt(i)} title="Retirer" style={{ minHeight: 0 }}
                className="flex items-center gap-1.5 rounded-full bg-white/[0.06] ring-1 ring-white/10 px-3 py-1.5 text-sm hover:bg-rose-500/15">
                <span className="text-slate-400">{i + 1}.</span> {getGame(id).icon} {getGame(id).label} <span className="text-slate-500" aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" className="btn btn-token flex-1 disabled:opacity-40" disabled={games.length < 2} onClick={() => { api.startParty(games); onClose(); }}>
          {games.length < 2 ? 'Choisis au moins 2 jeux' : `Commencer la soirée (${games.length} jeux)`}
        </button>
        <button type="button" className="btn btn-ghost" onClick={surprise}>Programme au hasard</button>
      </div>
    </section>
  );
}

function Ranking({ ranking, big }) {
  if (!ranking.length) return <p className="text-sm text-slate-400">Le classement apparaît après le premier jeu.</p>;
  return (
    <ol className="space-y-1.5">
      {ranking.map((r) => (
        <motion.li layout key={r.pseudo} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.rank === 1 ? 'bg-token/10 ring-1 ring-token/30' : 'bg-white/[0.03]'}`}>
          <span className={`w-6 text-center font-bold ${r.rank === 1 ? 'text-token' : 'text-slate-400'}`}>{r.rank}</span>
          <Avatar id={r.avatar} size={big ? 'md' : 'sm'} />
          <span className="flex-1 min-w-0 truncate font-semibold text-slate-100">{r.pseudo}</span>
          {r.wins > 0 && <span className="text-xs text-slate-400">{plural(r.wins, 'victoire')}</span>}
          <span className="font-display text-xl text-slate-50">{r.points}<span className="text-xs text-slate-400 font-sans"> pts</span></span>
        </motion.li>
      ))}
    </ol>
  );
}

function Steps({ party }) {
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1">
      {party.steps.map((s, i) => {
        const g = getGame(s.gameId);
        const now = !party.finished && i === party.index;
        return (
          <li key={i} className={`shrink-0 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ring-1 ${now ? 'bg-brand/15 ring-brand text-slate-50' : 'bg-white/[0.03] ring-white/[0.06] text-slate-300'} ${s.status === 'skipped' ? 'opacity-40 line-through' : ''}`}>
            <span aria-hidden="true">{g?.icon}</span>
            <span className="whitespace-nowrap">{g?.label}</span>
            {s.status === 'done' && <span className="text-emerald-300" aria-label="joué">✓</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Salle d'attente pendant une soirée : programme, classement, commandes de l'hôte. */
export function PartyBoard({ party, isHost }) {
  const [confirm, setConfirm] = useState(false);
  const step = party.steps[party.index];
  const last = party.index === party.steps.length - 1;
  if (party.finished) {
    const champions = party.ranking.filter((r) => r.rank === 1);
    return (
      <section className="card space-y-5 text-center">
        <div>
          <p className="text-sm text-slate-400">Fin de la soirée</p>
          <h2 className="font-display text-4xl text-token mt-1">
            {champions.length > 3 ? `${champions.length} gagnants ex æquo !` : champions.length ? `${champions.map((c) => c.pseudo).join(', ').replace(/, ([^,]*)$/, ' et $1')} ${champions.length > 1 ? 'gagnent' : 'gagne'} la soirée !` : 'Aucun jeu terminé'}
          </h2>
          {champions.length > 0 && <div className="mt-4 flex flex-wrap justify-center gap-3">{champions.map((c) => <Avatar key={c.pseudo} id={c.avatar} size={champions.length > 3 ? 'md' : 'xl'} />)}</div>}
        </div>
        <div className="text-left max-w-md mx-auto"><Ranking ranking={party.ranking} big /></div>
        {isHost && <button type="button" className="btn btn-token" onClick={() => api.stopParty()}>Terminer et revenir aux jeux</button>}
      </section>
    );
  }
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl text-slate-50">Soirée · jeu {party.index + 1} sur {party.steps.length}</h2>
        {isHost && (
          <div className="flex gap-2">
            {step.status !== 'done' && <button type="button" className="btn btn-ghost text-sm !px-3 !py-1.5 !min-h-0" onClick={() => api.nextParty()}>Passer ce jeu</button>}
            <button type="button" className={`btn text-sm !px-3 !py-1.5 !min-h-0 ${confirm ? 'bg-rose-500 text-white' : 'btn-ghost'}`}
              onClick={() => { if (confirm) api.stopParty(); else { setConfirm(true); setTimeout(() => setConfirm(false), 4000); } }}>
              {confirm ? 'Confirmer ?' : 'Arrêter la soirée'}
            </button>
          </div>
        )}
      </div>
      <Steps party={party} />
      <Ranking ranking={party.ranking} />
      {step.status === 'done' && (isHost
        ? <button type="button" className="btn btn-token w-full" onClick={() => api.nextParty()}>{last ? 'Voir le podium de la soirée' : 'Jeu suivant'}</button>
        : <p className="text-center text-sm text-slate-400">Le maître du jeu lance le jeu suivant…</p>)}
    </section>
  );
}

/** Pendant une partie : bandeau des points gagnés dès que le jeu est terminé. */
export function PartyBar({ party, isHost, me }) {
  const step = !party.finished && party.steps[party.index];
  if (!step || step.status !== 'done') return null;
  const mine = step.gains?.find((g) => g.pseudo === me);
  const rank = party.ranking.find((r) => r.pseudo === me);
  const last = party.index === party.steps.length - 1;
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
      className="mb-3 lg:col-span-2 rounded-2xl bg-token/10 ring-1 ring-token/30 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm text-slate-100 flex-1 min-w-[12rem]">
        <span className="font-semibold text-token">Soirée</span>{' '}
        {mine ? `Tu gagnes ${mine.points} pts` : 'Points comptés'}{rank ? ` · tu es ${rank.rank === 1 ? '1er' : `${rank.rank}e`} avec ${rank.points} pts` : ''}
      </p>
      {isHost
        ? <button type="button" className="btn btn-token text-sm !px-4 !py-2 !min-h-0" onClick={() => api.nextParty()}>{last ? 'Podium de la soirée' : `Jeu suivant : ${getGame(party.steps[party.index + 1].gameId)?.label}`}</button>
        : <p className="text-xs text-slate-400">Le maître du jeu lance la suite</p>}
    </motion.div>
  );
}

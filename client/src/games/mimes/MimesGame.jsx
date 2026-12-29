import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, useSeconds, useTable } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);
const TEAM = {
  rouge: { name: 'Rouges', text: 'text-rose-300', bg: 'bg-rose-500', soft: 'bg-rose-500/10 ring-rose-400/40' },
  bleu: { name: 'Bleus', text: 'text-sky-300', bg: 'bg-sky-500', soft: 'bg-sky-500/10 ring-sky-400/40' },
  vert: { name: 'Verts', text: 'text-emerald-300', bg: 'bg-emerald-500', soft: 'bg-emerald-500/10 ring-emerald-400/40' },
  jaune: { name: 'Jaunes', text: 'text-amber-200', bg: 'bg-amber-500', soft: 'bg-amber-500/10 ring-amber-300/40' },
};
const T = (p, i) => TEAM[p.teams[i]?.color] || TEAM.rouge;

export default function MimesGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const myTurn = p?.phase === 'READY' && p.actorId === playerId;
  useEffect(() => { if (myTurn) { playTurnChime(); navigator.vibrate?.(120); } }, [myTurn]);

  // Bruitages : carte trouvée, faute, fin du chrono
  const n = useRef(0);
  const count = p?.found?.length || 0;
  useEffect(() => { if (speaker && count > n.current) playSuccess(); n.current = count; }, [count]);
  const phase = useRef(null);
  useEffect(() => {
    if (speaker && phase.current === 'TURN' && p?.phase !== 'TURN') playFail();
    if (speaker && p?.phase === 'GAME_OVER') playBonus();
    phase.current = p?.phase;
  }, [p?.phase]);
  useEffect(() => {
    const on = (e) => { if (e?.type === 'fault' && speaker) playFail(); };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [speaker]);

  if (!p) return null;
  const View = { TEAMS: Teams, READY: Ready, TURN: Turn, ROUND_END: RoundEnd, GAME_OVER: Over }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      {p.phase !== 'TEAMS' && <Scoreboard p={p} />}
      {View && <View {...t} />}
    </div>
  );
}

function Scoreboard({ p }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${p.teams.length}, minmax(0, 1fr))` }}>
      {p.teams.map((team, i) => (
        <div key={team.color} className={`rounded-xl px-3 py-2 ring-1 text-center ${T(p, i).soft} ${p.turnTeam === i && ['READY', 'TURN'].includes(p.phase) ? '!ring-2' : 'opacity-75'}`}>
          <p className={`text-sm font-semibold ${T(p, i).text}`}>{T(p, i).name}</p>
          <p className="font-display text-4xl leading-none text-slate-50">{team.total}</p>
        </div>
      ))}
    </div>
  );
}

function Teams({ p, playerId, isHost, tv }) {
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="font-display text-4xl text-slate-50">Les équipes</h2>
        <p className="text-slate-400 mt-1">{tv ? 'Choisissez votre équipe sur votre téléphone.' : 'Touche une équipe pour la rejoindre.'}</p>
      </div>
      <div className="grid gap-3 grid-cols-2">
        {p.teams.map((team, i) => {
          const members = p.players.filter((x) => x.team === i);
          const mine = members.some((x) => x.id === playerId);
          return (
            <button key={team.color} type="button" onClick={() => act('joinTeam', { team: i })} className={`rounded-2xl p-3 sm:p-4 ring-1 text-left align-top ${T(p, i).soft} ${mine ? '!ring-2' : ''}`}>
              <p className={`font-display text-2xl ${T(p, i).text}`}>{T(p, i).name}</p>
              <ul className="mt-2 space-y-1.5">
                {members.map((x) => <li key={x.id} className="flex items-center gap-2 min-w-0"><Avatar id={x.avatar} size="sm" /><span className="truncate text-slate-100">{x.pseudo}</span></li>)}
              </ul>
            </button>
          );
        })}
      </div>
      {isHost && (
        <div className="flex flex-col sm:flex-row gap-2">
          <button type="button" className="btn btn-token flex-1 disabled:opacity-40" disabled={!p.ready} onClick={() => act('begin')}>Commencer</button>
          <button type="button" className="btn btn-ghost" onClick={() => act('shuffle')}>Mélanger les équipes</button>
        </div>
      )}
      {!p.ready && <p className="text-center text-sm text-amber-200">Il faut au moins deux joueurs par équipe.</p>}
    </div>
  );
}

function Rule({ p }) {
  const m = p.modes[p.roundIdx];
  return (
    <div className="text-center">
      <p className="text-sm text-slate-400">Manche {p.roundIdx + 1} sur {p.modes.length} · {p.left} carte{p.left > 1 ? 's' : ''} dans le paquet</p>
      <p className="font-display text-3xl sm:text-4xl text-slate-50"><span aria-hidden="true">{m.icon}</span> {m.label}</p>
      <p className="text-slate-300">{m.rule}</p>
    </div>
  );
}

function Ready({ p, playerId, person, isHost }) {
  const a = person(p.actorId);
  const mine = p.actorId === playerId;
  return (
    <div className="space-y-5 text-center">
      <Rule p={p} />
      <div className="flex flex-col items-center gap-2">
        <Avatar id={a.avatar} size="xl" />
        <p className="text-2xl text-slate-100">{mine ? 'C\'est à toi de faire deviner' : <><strong className={T(p, p.turnTeam).text}>{a.pseudo}</strong> fait deviner aux {T(p, p.turnTeam).name}</>}</p>
      </div>
      {mine && <button type="button" className="btn btn-token w-full !text-2xl !py-6" onClick={() => act('go')}>Je suis prêt</button>}
      {p.lastTurn && <LastTurn p={p} person={person} />}
      <HostLink show={isHost && !mine} onClick={() => act('skip')}>Passer ce joueur</HostLink>
    </div>
  );
}

function LastTurn({ p, person }) {
  const l = p.lastTurn;
  return <p className="text-sm text-slate-400">Tour précédent, {person(l.actorId).pseudo} : {l.words.length ? `${l.words.length} (${l.words.join(', ')})` : 'aucune carte'}</p>;
}

function Turn({ p, priv, playerId, person, tv, isHost }) {
  const mine = p.actorId === playerId;
  const guess = !tv && priv.team === p.turnTeam && !mine;
  const c = priv.card;
  const m = p.modes[p.roundIdx];
  const s = useSeconds(p.endsAt);
  return (
    <div className="space-y-5 text-center">
      <div className="flex items-center justify-center gap-4">
        <Chrono endsAt={p.endsAt} big={tv || guess} />
      </div>
      {mine && c && (
        <>
          <motion.div key={p.cardNo} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-2xl bg-slate-50 text-slate-900 px-4 py-10">
            <p className="text-sm text-slate-500">{m.label}</p>
            <p className="font-display text-4xl sm:text-5xl leading-tight break-words">{c.w}</p>
          </motion.div>
          <div className="grid grid-cols-[1fr_2fr] gap-2">
            <button type="button" className="btn btn-ghost !py-5" onClick={() => act('pass', { no: p.cardNo })}>Passer</button>
            <button type="button" className="btn bg-emerald-500 hover:bg-emerald-600 text-white !text-xl !py-5" onClick={() => act('found', { no: p.cardNo })}>Trouvé !</button>
          </div>
        </>
      )}
      {(guess || tv) && (
        <div className="flex flex-col items-center gap-3">
          <Avatar id={person(p.actorId).avatar} size="lg" />
          <p className="text-2xl">{guess ? <>Devine ce que {m.id === 'mime' ? 'mime' : 'dit'} {person(p.actorId).pseudo} !</> : <><strong className={T(p, p.turnTeam).text}>{person(p.actorId).pseudo}</strong> · {m.icon} {m.label}</>}</p>
        </div>
      )}
      {!mine && c && (
        <div className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10 p-4 space-y-3">
          <p className="text-sm text-slate-400">Surveille : {person(p.actorId).pseudo} fait deviner</p>
          <p className="font-display text-3xl text-slate-50">{c.w}</p>
          <button type="button" className="btn bg-rose-500 hover:bg-rose-600 text-white" onClick={() => act('fault', { no: p.cardNo })}>Faute !</button>
        </div>
      )}
      {p.found.length > 0 && <p className={`${tv ? 'text-2xl' : 'text-sm'} text-emerald-200`}>✓ {p.found.join(' · ')}</p>}
      <HostLink show={isHost && s !== null && !mine} onClick={() => act('skip')}>Arrêter ce tour</HostLink>
    </div>
  );
}

function RoundEnd({ p, isHost, person }) {
  const next = p.modes[p.roundIdx + 1];
  return (
    <div className="space-y-5 text-center">
      <p className="font-display text-4xl text-slate-50">Paquet terminé !</p>
      {p.lastTurn && <LastTurn p={p} person={person} />}
      {next && <div><p className="text-slate-400">Prochaine manche, {p.options.same ? 'mêmes' : 'nouvelles'} cartes</p><p className="font-display text-5xl text-token mt-1"><span aria-hidden="true">{next.icon}</span> {next.label}</p><p className="text-slate-300 mt-1">{next.rule}</p></div>}
      {isHost ? <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>Manche suivante</button> : <p className="text-sm text-slate-400">L'hôte lance la suite.</p>}
    </div>
  );
}

function Over({ p, isHost }) {
  const w = p.winners || [];
  return (
    <div className="space-y-5 text-center">
      <p className="font-display text-5xl text-slate-50">{w.length ? `Les ${w.map((i) => T(p, i).name).join(' et les ')} ${w.length > 1 ? 'à égalité' : 'gagnent'} !` : 'Partie terminée'}</p>
      <div className="flex flex-wrap justify-center gap-3">{p.players.filter((x) => w.includes(x.team)).map((x) => <div key={x.id} className="flex flex-col items-center gap-1"><Avatar id={x.avatar} size="lg" /><span>{x.pseudo}</span></div>)}</div>
      <table className="mx-auto text-sm sm:text-base">
        <thead><tr className="text-slate-400"><th />{p.modes.map((m) => <th key={m.id} className="px-3 font-medium">{m.icon} {m.label}</th>)}</tr></thead>
        <tbody>{p.teams.map((team, i) => <tr key={team.color}><th className={`text-left pr-3 ${T(p, i).text}`}>{T(p, i).name}</th>{team.rounds.map((r, k) => <td key={k} className="px-3 py-1 tabular-nums">{r}</td>)}</tr>)}</tbody>
      </table>
      <EndButtons isHost={isHost} />
    </div>
  );
}

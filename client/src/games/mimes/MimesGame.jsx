import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { useGameStore } from '../../store/gameStore.js';
import { Chrono, EndButtons, HostLink, useSeconds, useTable } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);
const TEAM = {
  rouge: { name: 'Rouges', text: 'text-rose-300', bg: 'bg-rose-600', soft: 'bg-rose-500/10 ring-rose-400/40' },
  bleu: { name: 'Bleus', text: 'text-sky-300', bg: 'bg-sky-600', soft: 'bg-sky-500/10 ring-sky-400/40' },
  vert: { name: 'Verts', text: 'text-emerald-300', bg: 'bg-emerald-600', soft: 'bg-emerald-500/10 ring-emerald-400/40' },
  jaune: { name: 'Jaunes', text: 'text-amber-200', bg: 'bg-amber-600', soft: 'bg-amber-500/10 ring-amber-300/40' },
  violet: { name: 'Violets', text: 'text-violet-300', bg: 'bg-violet-600', soft: 'bg-violet-500/10 ring-violet-400/40' },
};
const T = (p, i) => TEAM[p.teams[i]?.color] || TEAM.rouge;

export default function MimesGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const myTurn = p?.phase === 'READY' && p.actorId === playerId;
  useEffect(() => { if (myTurn) { playTurnChime(); navigator.vibrate?.(120); } }, [myTurn, p?.turnNo]);

  // Bruitages : un seul appareil. La fin du chrono fait aussi vibrer tous les téléphones.
  useEffect(() => {
    const on = (e) => {
      if (e?.type === 'stop') navigator.vibrate?.([120, 60, 120]);
      if (!speaker) return;
      if (e?.type === 'found') playSuccess();
      if (e?.type === 'fault' || e?.type === 'stop') playFail();
    };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [speaker]);
  useEffect(() => { if (speaker && p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase]);

  if (!p) return null;
  // l'écran de celui qui joue ne montre que le mot, en énorme
  if (p.phase === 'TURN' && p.screenId === playerId) return createPortal(<Stage {...t} />, document.body);
  const View = { TEAMS: Teams, READY: Ready, TURN: Turn, ROUND_END: RoundEnd, GAME_OVER: Over }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      {!['TEAMS', 'GAME_OVER'].includes(p.phase) && <Scoreboard p={p} />}
      {View && <View {...t} />}
    </div>
  );
}

function Scoreboard({ p }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${p.teams.length}, minmax(0, 1fr))` }}>
      {p.teams.map((team, i) => (
        <div key={team.color} className={`rounded-xl py-1.5 ring-1 flex items-center ${p.teams.length > 3 ? 'flex-col sm:flex-row sm:justify-between px-1 sm:px-3' : 'justify-between px-3'} ${T(p, i).soft} ${p.turnTeam === i && ['READY', 'TURN'].includes(p.phase) ? '!ring-2' : 'opacity-75'}`}>
          <p className={`font-semibold ${p.teams.length > 3 ? 'text-xs sm:text-base' : ''} ${T(p, i).text}`}>{T(p, i).name}</p>
          <p className="font-display text-3xl leading-none text-slate-50">{team.total}</p>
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
            <div key={team.color} role="button" tabIndex={0} onClick={() => act('joinTeam', { team: i })} onKeyDown={(e) => { if (e.key === 'Enter') act('joinTeam', { team: i }); }}
              className={`cursor-pointer rounded-2xl p-3 sm:p-4 ring-1 text-left align-top ${T(p, i).soft} ${mine ? '!ring-2' : ''}`}>
              <p className={`font-display text-2xl ${T(p, i).text}`}>{T(p, i).name}</p>
              <ul className="mt-2 space-y-1.5">
                {members.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 min-w-0"><Avatar id={x.avatar} size="sm" /><span className="truncate text-slate-100">{x.pseudo}</span>
                    {x.guest && isHost && <button type="button" className="ml-auto text-xs text-slate-300 underline" style={{ minHeight: 0 }} onClick={(e) => { e.stopPropagation(); act('joinTeam', { id: x.id, team: (i + 1) % p.teams.length }); }}>changer</button>}
                  </li>
                ))}
              </ul>
            </div>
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

function Ready({ p, playerId, person, isHost, tv }) {
  const a = person(p.actorId);
  const mine = p.actorId === playerId;
  const m = p.modes[p.roundIdx];
  const team = T(p, p.turnTeam);
  const lend = !mine && p.starters.includes(playerId);
  return (
    <div className="space-y-5 text-center">
      <p className="text-sm text-slate-400">Manche {p.roundIdx + 1} sur {p.modes.length} · {p.options.same ? `${p.left} carte${p.left > 1 ? 's' : ''} dans le paquet` : `tour ${p.turnNo + 1} sur ${p.turnsTotal}`}</p>
      <div className="flex flex-col items-center gap-2">
        <Avatar id={a.avatar} size="xl" />
        <p className={`font-display ${tv ? 'text-6xl' : 'text-4xl'} text-slate-50`}>{mine ? 'À toi !' : <><span className={team.text}>{a.pseudo}</span> joue pour les {team.name}</>}</p>
      </div>
      <div className="rounded-2xl bg-white/[0.04] px-4 py-3">
        <p className={`font-display text-token ${tv ? 'text-5xl' : 'text-3xl'}`}><span aria-hidden="true">{m.icon}</span> {m.label}</p>
        <p className={`text-slate-200 mt-1 ${tv ? 'text-2xl' : ''}`}>{m.rule}</p>
      </div>
      {mine && p.starters.includes(playerId) && (
        <>
          <button type="button" className="btn btn-token w-full !text-2xl !py-6" onClick={() => act('go')}>C'est parti</button>
          <p className="text-sm text-slate-400">{p.options.judge === 'joueur' ? 'Garde ton téléphone en main : c\'est toi qui valides.' : 'Regarde ton mot, pose ton téléphone et joue. Les adversaires valident pour toi.'}</p>
        </>
      )}
      {lend && (
        <button type="button" className="btn btn-token w-full !text-lg !py-5" onClick={() => act('go')}>Lancer ici et prêter mon téléphone à {a.pseudo}</button>
      )}
      {p.lastTurn && <LastTurn p={p} person={person} tv={tv} />}
      <HostLink show={isHost && !tv} onClick={() => act('skip')}>{mine ? 'Laisser jouer quelqu\'un d\'autre' : `${a.pseudo} n'est pas là : au suivant`}</HostLink>
    </div>
  );
}

/** Résultat du tour d'avant : une erreur se corrige d'un appui. */
function LastTurn({ p, person, tv }) {
  const l = p.lastTurn;
  const n = l.list.filter((c) => c.ok).length;
  return (
    <div className="border-t border-white/[0.06] pt-4">
      <p className={`${tv ? 'text-2xl' : ''} text-slate-200`}><strong className={T(p, l.team).text}>{person(l.actorId).pseudo}</strong> : {n} trouvé{n > 1 ? 's' : ''}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-1.5">
        {l.list.map((c, i) => (
          <button key={i} type="button" disabled={tv} onClick={() => act('fix', { i })} style={{ minHeight: 0 }} title="Corriger"
            className={`rounded-full px-3 py-1 ${tv ? 'text-xl' : 'text-sm'} ${c.ok ? 'bg-emerald-500/25 text-emerald-100' : 'bg-white/[0.06] text-slate-400'}`}>{c.ok ? '✓' : c.last ? '⏱' : '✗'} {c.w}{c.fault && !c.ok && p.options.faults === 'moins' ? ' (−1)' : ''}</button>
        ))}
      </div>
      {!tv && <p className="mt-1.5 text-xs text-slate-500">Une erreur ? Touche le mot.</p>}
    </div>
  );
}

/** Téléphone de celui qui joue : le mot, le temps, et de quoi valider soi-même si on préfère. */
function Stage({ p, priv, person, playerId }) {
  const m = p.modes[p.roundIdx];
  const w = priv.card?.w || '';
  const s = useSeconds(p.endsAt);
  const longest = Math.max(...w.split(' ').map((x) => x.length), 4);
  const lent = p.actorId !== playerId;
  const room = useGameStore((st) => st.room);
  const self = p.options.judge === 'joueur';
  const others = !self && p.players.some((x) => x.team !== p.turnTeam && !x.guest && x.connected) && !!room;
  return (
    <div className={`fixed inset-0 z-[70] flex flex-col ${T(p, p.turnTeam).bg} text-white select-none`} style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center justify-between px-5 pt-4">
        <p className="text-lg font-semibold"><span aria-hidden="true">{m.icon}</span> {m.label}{lent ? ` · ${person(p.actorId).pseudo}` : ''}</p>
        <p className={`font-display text-6xl tabular-nums leading-none ${s !== null && s <= 5 ? 'animate-pulse' : ''}`}>{s}</p>
      </div>
      <motion.p key={p.cardNo} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex-1 flex items-center justify-center text-center px-4 font-display leading-[1.05] break-words" style={{ fontSize: `min(4.75rem, ${(150 / longest).toFixed(1)}vw)` }}>{w}</motion.p>
      <p className="text-center text-lg font-semibold">{p.found.length} trouvé{p.found.length > 1 ? 's' : ''}</p>
      {others && <p className="text-center text-sm text-white/80 px-6">Garde les mains libres : les adversaires valident.</p>}
      <div className={`grid ${self ? 'grid-cols-[1fr_1fr_1.6fr]' : 'grid-cols-[1fr_2fr]'} gap-3 p-4`}>
        <button type="button" className="btn bg-black/25 text-white !py-4 !px-2 disabled:opacity-30" disabled={p.passesLeft === 0} onClick={() => act('pass', { no: p.cardNo })}>Passer{p.passesLeft > 0 ? ` (${p.passesLeft})` : ''}</button>
        {self && <button type="button" className="btn bg-black/25 text-white !py-4 !px-2" onClick={() => act('fault', { no: p.cardNo })}>Faute</button>}
        <button type="button" className="btn bg-white text-slate-900 !py-4 !text-xl" onClick={() => act('found', { no: p.cardNo })}>Trouvé</button>
      </div>
    </div>
  );
}

function Turn(t) {
  const { p, priv, person, tv, isHost } = t;
  const m = p.modes[p.roundIdx];
  const a = person(p.actorId).pseudo;
  if (priv.judge && priv.card) {
    return (
      <div className="space-y-4 text-center">
        <div className="flex items-center justify-between"><p className="text-left text-slate-300">{a} fait deviner aux <strong className={T(p, p.turnTeam).text}>{T(p, p.turnTeam).name}</strong><br /><span className="text-sm text-slate-400">Chut, c'est toi l'arbitre</span></p><Chrono endsAt={p.endsAt} /></div>
        <motion.div key={p.cardNo} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-2xl bg-slate-50 text-slate-900 px-4 py-6">
          <p className="font-display text-4xl leading-tight break-words">{priv.card.w}</p>
        </motion.div>
        <button type="button" className="btn w-full bg-emerald-500 hover:bg-emerald-600 text-white !text-3xl !py-8" onClick={() => act('found', { no: p.cardNo })}>Trouvé !</button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-ghost !py-4 disabled:opacity-30" disabled={p.passesLeft === 0} onClick={() => act('pass', { no: p.cardNo })}>{p.passesLeft === 0 ? 'Plus de passe' : `Il passe${p.passesLeft > 0 ? ` (${p.passesLeft})` : ''}`}</button>
          <button type="button" className="btn bg-rose-500 hover:bg-rose-600 text-white !py-4" onClick={() => act('fault', { no: p.cardNo })}>Faute !</button>
        </div>
        <Found p={p} />
      </div>
    );
  }
  return (
    <div className="space-y-5 text-center">
      <Chrono endsAt={p.endsAt} big />
      <p className={`font-display ${tv ? 'text-6xl' : 'text-4xl'} text-slate-50`}>{tv ? <><span className={T(p, p.turnTeam).text}>{a}</span> · {m.icon} {m.label}</> : priv.team === p.turnTeam ? 'Devine à voix haute !' : `${a} joue`}</p>
      {!tv && priv.team === p.turnTeam && <p className="text-lg text-slate-300">Regarde {a}, pas ton téléphone.</p>}
      <Found p={p} tv={tv} />
      <HostLink show={isHost && !tv} onClick={() => act('skip')}>Arrêter ce tour</HostLink>
    </div>
  );
}

const Found = ({ p, tv }) => (p.found.length ? <p className={`${tv ? 'text-3xl' : ''} text-emerald-200`}>✓ {p.found.join(' · ')}</p> : null);

function RoundEnd({ p, isHost, person, tv }) {
  const next = p.modes[p.roundIdx + 1];
  return (
    <div className="space-y-5 text-center">
      <p className="font-display text-4xl text-slate-50">Fin de la manche {p.roundIdx + 1}</p>
      {p.lastTurn && <LastTurn p={p} person={person} tv={tv} />}
      {next && <div><p className="text-slate-400">Prochaine manche{p.options.same ? ', mêmes cartes' : ''}</p><p className="font-display text-5xl text-token mt-1"><span aria-hidden="true">{next.icon}</span> {next.label}</p><p className="text-slate-300 mt-1">{next.rule}</p></div>}
      {isHost && <button type="button" className="btn btn-token w-full !py-4 !text-xl" onClick={() => act('next')}>Manche suivante</button>}
      <HostLink show={isHost} onClick={() => act('finish')}>Terminer la partie</HostLink>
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
        <thead><tr className="text-slate-400"><th />{p.modes.map((m) => <th key={m.id} className="px-2 font-medium">{m.icon}<span className="hidden sm:inline"> {m.label}</span></th>)}<th className="px-2 font-medium">Total</th></tr></thead>
        <tbody>{p.teams.map((team, i) => <tr key={team.color}><th className={`text-left pr-3 ${T(p, i).text}`}>{T(p, i).name}</th>{team.rounds.map((r, k) => <td key={k} className="px-2 py-1 tabular-nums">{r}</td>)}<td className="px-2 font-display text-2xl">{team.total}</td></tr>)}</tbody>
      </table>
      <EndButtons isHost={isHost} />
    </div>
  );
}

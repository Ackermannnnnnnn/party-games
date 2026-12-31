import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import { serverNow } from '../blindtest/audio.js';
import Avatar, { AvatarFace } from '../../components/Avatar.jsx';
import ForeheadScreen, { BigWord } from '../front/ForeheadScreen.jsx';
import { EndButtons, HostLink, Ranking, joinNames, useTable } from '../kit/kit.jsx';
import { TEAMS, teamName } from '../../lib/teams.js';

const act = (type, payload) => api.gameAction(type, payload);
const COLORS = [...TEAMS, { text: 'text-teal-300', soft: 'bg-teal-500/10 ring-teal-400/40', bg: 'bg-teal-600' }, { text: 'text-orange-300', soft: 'bg-orange-500/10 ring-orange-400/40', bg: 'bg-orange-600' }];
const color = (t) => COLORS[t % COLORS.length];
const LOG = { yes: 'Oui', no: 'Non', found: 'Trouvé !', swap: 'Carte changée' };
const LOG_STYLE = { yes: 'bg-emerald-500 text-white', no: 'bg-rose-500 text-white', found: 'bg-token text-slate-900', swap: 'bg-white/10 text-slate-300' };
const plain = (s) => ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const names = (ids, person) => joinNames(ids.map((id) => person(id).pseudo));
/** 0:48 — au dixième près quand ça départage. */
export const fmt = (ms, exact = false) => { const s = Math.max(0, ms) / 1000; const m = Math.floor(s / 60); const r = s - m * 60; return `${m}:${exact ? r.toFixed(1).padStart(4, '0') : String(Math.floor(r)).padStart(2, '0')}`; };
/** Deux temps qui se ressemblent à la seconde près s'affichent au dixième. */

export default function QuiSuisJeGame() {
  const t = useTable();
  const { p, priv, speaker, tv } = t;
  const [flash, setFlash] = useState(null);
  const guess = p?.phase === 'PLAY' ? priv.guess : null;
  const myTurn = guess !== null && guess !== undefined && p.options.pace === 'tour' && p.turn === guess;
  useEffect(() => { if (myTurn && !tv) { if (!p.options.oral) playTurnChime(); navigator.vibrate?.(150); } }, [myTurn]);
  useEffect(() => {
    let timer = null;
    const on = (e) => {
      if (e?.type === 'hint') { if (speaker) playTurnChime(); navigator.vibrate?.(60); }
      if (e?.type !== 'answer') return;
      const { t: team, v } = e.payload;
      if (speaker) (v === 'found' ? playBonus : v === 'yes' ? playSuccess : playFail)();
      if (team === guess) navigator.vibrate?.(v === 'no' ? [70, 80, 70] : v === 'time' ? [50, 60, 50, 60, 50] : 220);
      if (v === 'yes' || v === 'no') { setFlash({ team, v }); clearTimeout(timer); timer = setTimeout(() => setFlash(null), 1100); }
    };
    socket.on('game:event', on);
    return () => { clearTimeout(timer); socket.off('game:event', on); };
  }, [speaker, guess]);
  useEffect(() => { if (speaker && p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase]);
  if (!p) return null;
  const View = { PREP: Prep, READY: Ready, PLAY: Play, RESULT: Result, GAME_OVER: Over }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      {p.phase !== 'GAME_OVER' && <Head {...t} />}
      {View && <View {...t} flash={flash} key={p.phase === 'PLAY' ? `r${p.round}` : `${p.phase}${p.turn ?? ''}`} />}
    </div>
  );
}

/** Manche et points des équipes, toujours visibles. */
function Head({ p, tv, playerId }) {
  return (
    <div className="space-y-2">
      <p className={`${tv ? 'text-2xl' : 'text-sm'} text-slate-400`}>Manche {p.round} sur {p.total}</p>
      {p.fixed && p.phase !== 'RESULT' && p.fixed.some((x) => x.points > 0) && (
        <div className="flex flex-wrap justify-center gap-2">
          {p.fixed.map((x, i) => x.ids.length > 0 && <span key={i} className={`rounded-full ring-1 px-3 py-1 font-semibold ${tv ? 'text-2xl' : 'text-sm'} ${color(i).soft} ${x.ids.includes(playerId) ? '!ring-2' : ''}`}><span className={color(i).text}>{teamName(i)}</span> {x.points}</span>)}
        </div>
      )}
    </div>
  );
}

// ───────── Chrono ─────────
/** Le chrono d'une équipe : il tourne quand `since` est posé, sinon il est arrêté. */
function useClock(x) {
  const [, tick] = useState(0);
  useEffect(() => { if (!x || x.since === null) return undefined; const id = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(id); }, [x?.since]);
  return x ? x.used + (x.since === null ? 0 : Math.max(0, serverNow() - x.since)) : 0;
}

function Clock({ x, p, size = 'text-7xl' }) {
  const ms = useClock(x);
  const late = p.toBeat !== null && ms > p.toBeat;
  const end = p.maxMs && p.maxMs - ms < 10_000;
  return <span role="timer" className={`font-display tabular-nums leading-none ${size} ${x.state === 'found' ? 'text-emerald-300' : end ? 'text-rose-400' : late ? 'text-amber-200' : 'text-token'}`}>{fmt(ms, x.state === 'found')}</span>;
}

/** Le temps à battre, ou ce qu'il reste à gagner s'il est dépassé. */
function Target({ x, p, tv }) {
  const ms = useClock(x);
  if (x.state !== 'play') return null;
  const cls = tv ? 'text-3xl' : 'text-base';
  if (p.toBeat !== null) {
    const left = p.toBeat - ms;
    if (left > 0) return <p className={`${cls} text-slate-200`}>À battre : <strong className="tabular-nums text-token">{fmt(p.toBeat)}</strong></p>;
    return <p className={`${cls} text-amber-200`}>{p.options.points === 'premier' ? 'Temps battu dépassé.' : 'Plus lent que les autres, mais il reste des points à prendre.'}</p>;
  }
  return p.maxMs ? <p className={`${cls} text-slate-400`}>{fmt(p.maxMs)} maximum</p> : null;
}

function HintIn({ x, tv }) {
  const ms = useClock(x);
  if (x.nextHint === null || x.since === null) return null;
  return <p className={`${tv ? 'text-2xl' : 'text-sm'} text-slate-400`}>Prochain indice dans <span className="tabular-nums font-semibold text-slate-200">{fmt(Math.max(0, x.nextHint - ms) + 999)}</span></p>;
}

/** Les indices déjà tombés, les mêmes pour tout le monde. */
function Hints({ team, big, tv }) {
  return (
    <>
      {team.kind && <p className={tv ? 'text-4xl' : big ? 'text-2xl' : 'text-lg'}>{big ? 'Tu es ' : ''}<strong className="text-token">{team.kind}</strong></p>}
      {team.mask && <p className={`font-mono font-bold tracking-[0.15em] break-words text-slate-50 ${tv ? 'text-5xl' : big ? 'text-3xl' : 'text-xl'}`}>{team.mask}</p>}
    </>
  );
}

function CardFace({ card, small }) {
  if (!card) return null;
  return (
    <div className={`flex-1 min-w-0 flex items-center justify-center gap-3 rounded-2xl bg-slate-50 text-slate-900 ${small ? 'px-3 py-2' : 'px-4 py-5'}`}>
      {card.char && <AvatarFace id={card.char} className={small ? 'w-10 h-10 text-xl shrink-0' : 'w-20 h-20 text-4xl shrink-0'} />}
      <p className={`font-display leading-tight break-words min-w-0 ${small ? 'text-xl' : 'text-4xl'}`}>{card.w}</p>
    </div>
  );
}

const answerers = (p, team, person) => (p.solo || p.options.answerers === 'tous' || team.ids.length < 2 ? 'Tout le monde répond' : `${names(team.ids.filter((x) => x !== team.guesserId), person)} répond${team.ids.length > 2 ? 'ent' : ''}`);
const label = (p, team) => (p.fixed ? teamName(team.t) : null);

// ───────── On choisit les cartes ─────────
function Prep({ p, priv, person, tv, isHost, playerId }) {
  const picks = priv.picks || [];
  const done = picks.length > 0 && picks.every((i) => p.picked.includes(i));
  const by = p.chooser === 'maitre' ? person(p.masterId) : null;
  const waiting = p.teams.filter((_, i) => !p.picked.includes(i)).length;
  return (
    <>
      {!picks.length && (
        <div>
          <p className={`font-display ${tv ? 'text-5xl' : 'text-3xl'} text-slate-50`}>{by ? `${by.pseudo === '?' ? 'Le maître du jeu' : by.pseudo} choisit les cartes` : 'On choisit les cartes'}</p>
          <p className={`text-slate-300 mt-1 ${tv ? 'text-2xl' : ''}`}>{by ? 'Ça commence dès qu\'il a fini.' : 'Chaque équipe choisit la carte de celui d\'en face, sur son téléphone.'}</p>
        </div>
      )}
      {done && <p className="font-display text-3xl text-slate-50">C'est noté. On attend {waiting > 1 ? `${waiting} équipes` : 'l\'autre équipe'}.</p>}
      {!done && picks.map((i) => <MasterCard key={`${p.round}-${i}`} team={p.teams[i]} i={i} card={priv.cards?.[i]} person={person} />)}
      {!done && picks.length > 0 && <button type="button" className="btn btn-token w-full !text-xl" onClick={() => act('pickDone')}>{picks.length > 1 ? 'Les cartes sont prêtes' : 'C\'est cette carte'}</button>}
      {(done || !picks.length) && <Lineup p={p} person={person} tv={tv} />}
      <HostLink show={isHost && !tv && playerId !== p.masterId} onClick={() => act('ready')}>Commencer sans attendre</HostLink>
    </>
  );
}

function MasterCard({ team, i, card, person }) {
  const [text, setText] = useState('');
  const who = person(team.guesserId);
  return (
    <div className={`rounded-2xl p-3 ring-1 text-left space-y-3 ${color(team.t).soft}`}>
      <div className="flex items-center gap-2"><Avatar id={who.avatar} size="sm" /><p className="text-slate-200"><strong>{who.pseudo}</strong> devra trouver</p></div>
      <div className="flex items-center gap-3"><CardFace card={card} small /><button type="button" className="btn btn-ghost !min-h-0 !py-2 text-sm shrink-0" onClick={() => act('drawCard', { t: i })}>Une autre</button></div>
      <form className="gm-form flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { act('setCard', { t: i, w: text }); setText(''); } }}>
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 40))} placeholder="Ou écris la tienne" aria-label={`Carte de ${who.pseudo}`} autoComplete="off" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-base outline-none" />
        <button className="btn btn-ghost !py-2" disabled={!text.trim()}>OK</button>
      </form>
    </div>
  );
}

/** Qui devine, qui répond. */
function Lineup({ p, person, tv }) {
  return (
    <div className="grid gap-3 grid-cols-2">
      {p.teams.map((team, i) => (
        <div key={i} className={`rounded-2xl p-3 ring-1 ${color(team.t).soft} flex flex-col items-center gap-1`}>
          <Avatar id={person(team.guesserId).avatar} size={tv ? 'xl' : 'md'} />
          <p className={`font-semibold ${tv ? 'text-3xl' : ''}`}>{person(team.guesserId).pseudo} devine</p>
          <p className={`text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}>{answerers(p, team, person)}</p>
        </div>
      ))}
    </div>
  );
}

// ───────── Contre la montre : à qui le tour ─────────
/** Ce qui vient de se passer, avec de quoi corriger un « Trouvé » touché par erreur. */
function Last({ p, person, tv, canFix }) {
  const l = p.last; const x = l && p.teams[l.i];
  if (!x) return null;
  const who = person(x.guesserId).pseudo;
  return (
    <div className={`rounded-2xl px-3 py-2.5 ${l.how === 'found' ? 'bg-emerald-500/15 ring-1 ring-emerald-400/40' : 'bg-white/[0.05]'} ${tv ? 'text-2xl' : ''}`}>
      <p>{l.how === 'found' ? <><strong>{who}</strong> a trouvé en <strong className="tabular-nums">{fmt(x.ms, true)}</strong></> : <><strong>{who}</strong> n'a pas trouvé</>}{x.card ? <> : c'était <strong>{x.card.w}</strong></> : null}.</p>
      {canFix && l.how === 'found' && <button type="button" className="mt-1 text-sm text-slate-300 underline" style={{ minHeight: 0 }} onClick={() => act('undo')}>Erreur : ce n'était pas trouvé</button>}
    </div>
  );
}

function Ready({ p, priv, person, tv, playerId, isHost }) {
  const x = p.teams[p.turn]; const who = person(x.guesserId); const me = x.guesserId === playerId;
  const card = priv.cards?.[p.turn];
  return (
    <>
      <Last p={p} person={person} tv={tv} canFix={!tv && p.last && p.teams[p.last.i].guesserId !== playerId} />
      <div className={`rounded-3xl p-5 ring-2 space-y-3 ${color(x.t).soft}`}>
        {label(p, x) && <p className={`font-semibold ${tv ? 'text-3xl' : 'text-sm'} ${color(x.t).text}`}>{label(p, x)}</p>}
        <div className="flex justify-center"><Avatar id={who.avatar} size={tv ? 'xl' : 'lg'} /></div>
        <p className={`font-display text-slate-50 ${tv ? 'text-7xl' : 'text-4xl'}`}>{me ? 'À toi de deviner' : `À ${who.pseudo} de deviner`}</p>
        <p className={`text-slate-300 ${tv ? 'text-2xl' : ''}`}>{answerers(p, x, person)} par oui ou non.</p>
        {p.toBeat !== null && <p className={`font-semibold ${tv ? 'text-4xl' : 'text-xl'}`}>Temps à battre : <span className="tabular-nums text-token">{fmt(p.toBeat, true)}</span></p>}
        {card && <div className="space-y-1.5"><p className="text-sm text-slate-300">Sa carte. Il ne doit pas la voir.</p><div className="flex"><CardFace card={card} /></div></div>}
        {priv.canGo && <button type="button" className="btn btn-token w-full !text-2xl !py-5" onClick={() => act('go')}>Lancer le chrono</button>}
      </div>
      {!tv && !priv.canGo && <p className="text-sm text-slate-400">{who.pseudo} lance le chrono quand il est prêt.</p>}
      <div className="flex justify-center gap-5">
        <HostLink show={isHost && !tv} onClick={() => act('skip')}>Passer son tour</HostLink>
        <HostLink show={isHost && !tv} onClick={() => act('finish')}>Terminer la partie</HostLink>
      </div>
    </>
  );
}

// ───────── La manche ─────────
function Play(t) {
  const { p, priv, person, tv, isHost, flash, playerId } = t;
  const guessing = priv.guess !== null && priv.guess !== undefined && p.teams[priv.guess].state === 'play' ? priv.guess : null;
  if (tv) return <TvPlay p={p} person={person} flash={flash} />;
  const oral = p.options.oral; const chrono = p.options.pace === 'chrono';
  const list = p.teams.map((_, i) => i).filter((i) => (chrono ? i === p.turn : p.teams[i].state === 'play'));
  const mineFirst = [...list].sort((a, b) => p.teams[b].ids.includes(playerId) - p.teams[a].ids.includes(playerId) || (b === p.turn) - (a === p.turn));
  return (
    <>
      {!chrono && <Strip p={p} person={person} flash={flash} />}
      {guessing !== null && (!chrono || p.turn === guessing) && (oral ? <MyCard {...t} i={guessing} /> : <Guesser {...t} i={guessing} />)}
      {mineFirst.filter((i) => i !== guessing).map((i) => (!oral && priv.answer?.includes(i) ? <Answerer key={i} {...t} i={i} /> : <TheirCard key={i} {...t} i={i} main={i === p.turn || p.teams[i].ids.includes(playerId)} />))}
      {!chrono && p.teams.some((x) => x.state !== 'play') && <Done p={p} person={person} />}
      <div className="flex justify-center gap-5">
        <HostLink show={isHost && p.options.pace === 'tour'} onClick={() => act('skip')}>Passer la main</HostLink>
        <HostLink show={isHost} onClick={() => act('stop')}>Arrêter la manche</HostLink>
      </div>
    </>
  );
}

/** Pendule ou tous ensemble : le chrono de chaque équipe, celle qui a la main est entourée. */
function Strip({ p, person, flash }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(p.teams.length, 3)}, minmax(0, 1fr))` }}>
      {p.teams.map((team, i) => (
        <div key={i} className={`relative overflow-hidden rounded-xl px-2 py-2 ring-1 ${color(team.t).soft} ${p.turn === i ? '!ring-2' : p.turn === null || team.state !== 'play' ? '' : 'opacity-60'}`}>
          <div className="flex items-center justify-center gap-1.5"><Avatar id={person(team.guesserId).avatar} size="sm" /><p className="truncate text-sm font-semibold">{person(team.guesserId).pseudo}</p></div>
          <Clock x={team} p={p} size="text-3xl" />
          <p className="text-xs text-slate-300">{{ found: 'Trouvé !', lost: 'Pas trouvé' }[team.state] || (team.q ? `${team.q} question${team.q > 1 ? 's' : ''}` : 'cherche')}</p>
          <AnimatePresence>{flash?.team === i && <Flash v={flash.v} className="text-3xl" />}</AnimatePresence>
        </div>
      ))}
    </div>
  );
}

const GiveUp = ({ i, mine }) => (mine ? <button type="button" className="text-sm text-slate-400 underline" style={{ minHeight: 0 }} onClick={() => act('giveUp', { t: i })}>On abandonne</button> : null);

/** Réunis, pour celui qui devine. */
function MyCard({ p, priv, i, person }) {
  const team = p.teams[i]; const on = team.since !== null;
  const [show, setShow] = useState(false);
  if (show && priv.forehead) return createPortal(<OnForehead card={priv.forehead} team={team} onHide={() => setShow(false)} />, document.body);
  return (
    <div className={`rounded-3xl p-5 ring-2 space-y-3 ${color(team.t).soft} ${on ? '' : 'opacity-70'}`}>
      <p className="font-display text-5xl text-slate-50">Qui suis-je ?</p>
      {p.options.pace === 'chrono' && <div className="space-y-1"><Clock x={team} p={p} size="text-8xl" /><Target x={team} p={p} /></div>}
      <Hints team={team} big />
      <HintIn x={team} />
      <p className="text-slate-300">{answerers(p, team, person)} par oui ou non.</p>
      <button type="button" className="btn btn-ghost w-full" onClick={() => setShow(true)}>Montrer ma carte aux autres</button>
      <GiveUp i={i} mine />
    </div>
  );
}

/** Pour tous les autres : la carte, et les boutons pour valider. */
function TheirCard({ p, priv, i, person, main, playerId }) {
  const team = p.teams[i]; const card = priv.cards?.[i]; const who = person(team.guesserId).pseudo;
  const on = team.since !== null; const oral = p.options.oral; const tour = p.options.pace === 'tour';
  const can = priv.answer?.length > 0 || oral;
  if (!card) return null;
  return (
    <div className={`rounded-3xl p-4 ring-1 space-y-3 ${color(team.t).soft} ${main ? '!ring-2' : 'opacity-80'}`}>
      {p.options.pace === 'chrono' && <div className="space-y-1"><Clock x={team} p={p} /><Target x={team} p={p} /></div>}
      <p className="text-lg"><strong>{who}</strong> est</p>
      <div className="flex"><CardFace card={card} small={!main} /></div>
      {team.mask && <p className="text-sm text-slate-300">Il voit : <span className="font-mono tracking-widest text-slate-50">{team.mask}</span></p>}
      {main && <HintIn x={team} />}
      {team.pending && <p className="text-lg">« {team.pending.text} »</p>}
      {on && can && (oral || priv.answer?.includes(i)) && (
        <div className={tour ? 'grid grid-cols-2 gap-2' : ''}>
          {tour && <button type="button" onClick={() => act('answer', { t: i, n: team.q, v: 'no' })} className="btn !text-lg !py-4 bg-rose-500 hover:bg-rose-600 text-white">Non : aux autres</button>}
          <button type="button" onClick={() => act('answer', { t: i, n: team.q, v: 'found' })} className={`btn w-full ${main ? 'btn-token !text-2xl !py-5' : 'btn-ghost'} ${tour ? '!text-lg !py-4' : ''}`}>{tour ? 'Trouvé !' : `${who} a trouvé !`}</button>
        </div>
      )}
      {!oral && <Log log={team.log} limit={6} />}
      {on && oral && (
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          {team.swapsLeft > 0 && <button type="button" className="text-sm text-slate-400 underline" style={{ minHeight: 0 }} onClick={() => act('swap', { t: i })}>Carte inconnue : en changer (+10 s)</button>}
          <GiveUp i={i} mine={team.ids.includes(playerId)} />
        </div>
      )}
    </div>
  );
}

/** Les équipes qui ont fini pendant que les autres cherchent. */
function Done({ p, person }) {
  return (
    <ul className="space-y-1.5 text-left">
      {p.teams.filter((x) => x.state !== 'play' && x.card).map((x) => (
        <li key={x.guesserId} className={`flex items-center gap-2 rounded-xl px-3 py-2 ring-1 ${color(x.t).soft}`}><Avatar id={person(x.guesserId).avatar} size="sm" /><span className="flex-1 min-w-0 truncate"><strong>{person(x.guesserId).pseudo}</strong> : {x.card.w}</span><span className="tabular-nums font-semibold">{x.state === 'found' ? fmt(x.ms, true) : 'raté'}</span></li>
      ))}
    </ul>
  );
}

const Flash = ({ v, className }) => (
  <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={`absolute inset-0 flex items-center justify-center font-display text-white ${v === 'yes' ? 'bg-emerald-500' : 'bg-rose-500'} ${className}`}>{v === 'yes' ? 'OUI' : 'NON'}</motion.span>
);

function Log({ log, limit = 30 }) {
  if (!log.length) return null;
  return (
    <ul className="space-y-1 text-left max-h-56 overflow-y-auto scrollable">
      {log.slice(-limit).reverse().map((e, i) => (
        <li key={log.length - i} className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-sm">
          <span className="flex-1 min-w-0 text-slate-200 break-words">{e.text || (e.v === 'swap' ? '' : 'Question à voix haute')}</span>
          <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${LOG_STYLE[e.v]}`}>{LOG[e.v]}</span>
        </li>
      ))}
    </ul>
  );
}

/** À distance, celui qui devine : il ne voit jamais sa carte. */
function Guesser({ p, i }) {
  const team = p.teams[i]; const turn = team.since !== null;
  const [text, setText] = useState('');
  const ask = (e) => { e.preventDefault(); if (text.trim()) act('ask', { text }); setText(''); };
  return (
    <div className="space-y-4">
      {p.options.pace === 'chrono' && <div className="space-y-1"><Clock x={team} p={p} size="text-8xl" /><Target x={team} p={p} /></div>}
      <Hints team={team} big />
      <HintIn x={team} />
      {team.pending && <p className="rounded-xl bg-white/[0.05] px-3 py-2 text-lg">« {team.pending.text} »</p>}
      <form className="flex gap-2" onSubmit={ask}>
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} placeholder={turn ? 'Est-ce que je suis…' : 'Prépare ta question'} aria-label="Ta question" autoComplete="off" enterKeyHint="send" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-lg outline-none" />
        <button className="btn btn-token disabled:opacity-40" disabled={!text.trim() || !turn || !!team.pending}>Demander</button>
      </form>
      <p className="text-sm text-slate-400">En appel ? Pose-la à voix haute, ils peuvent répondre directement.</p>
      <Log log={team.log} />
      <GiveUp i={i} mine />
    </div>
  );
}

function OnForehead({ card, team, onHide }) {
  const [lead, setLead] = useState(3);
  useEffect(() => { if (lead <= 0) return undefined; const t = setTimeout(() => setLead(lead - 1), 1000); return () => clearTimeout(t); }, [lead]);
  return (
    <ForeheadScreen className={color(team.t).bg} onClick={onHide}>
      {(unit) => (lead > 0
        ? <><p className="text-2xl font-semibold">Tourne l'écran vers les autres</p><p className="font-display text-9xl">{lead}</p></>
        : <div className="flex flex-col items-center gap-3">{card?.char && <AvatarFace id={card.char} className="w-28 h-28 text-6xl" />}<BigWord word={card?.w || ''} unit={unit} /><p className="absolute bottom-3 text-sm text-white/80">Touche l'écran avant de le retourner : la carte se cache.</p></div>)}
    </ForeheadScreen>
  );
}

/** À distance, celui qui répond : oui, non, ou trouvé. */
function Answerer({ p, priv, i, person, playerId }) {
  const team = p.teams[i]; const card = priv.cards?.[i]; const who = person(team.guesserId).pseudo;
  const turn = team.since !== null;
  const say = (v) => act('answer', { t: i, n: team.q, v });
  // la question contient la carte : c'est sûrement la bonne réponse
  const near = !!team.pending && !!card && plain(team.pending.text).includes(plain(card.w));
  return (
    <div className="space-y-3">
      {p.options.pace === 'chrono' && <div className="space-y-1"><Clock x={team} p={p} /><Target x={team} p={p} /></div>}
      <p className="text-slate-300">Carte de <strong>{who}</strong> : garde-la pour toi</p>
      <div className="flex"><CardFace card={card} /></div>
      {team.pending && <p className="rounded-xl bg-token/15 ring-1 ring-token/40 px-3 py-2 text-lg font-semibold">« {team.pending.text} »</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!turn} onClick={() => say('yes')} className="btn !text-2xl !py-5 bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-30">Oui</button>
        <button type="button" disabled={!turn} onClick={() => say('no')} className="btn !text-2xl !py-5 bg-rose-500 hover:bg-rose-600 text-white disabled:opacity-30">Non</button>
      </div>
      <button type="button" disabled={!turn} onClick={() => say('found')} className={`btn btn-token w-full !text-xl disabled:opacity-30 ${near ? 'animate-pulse' : ''}`}>{who} a trouvé !</button>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
        {turn && team.swapsLeft > 0 && <button type="button" className="text-sm text-slate-400 underline" style={{ minHeight: 0 }} onClick={() => act('swap', { t: i })}>Trop dur : autre carte (+10 s)</button>}
        {turn && <GiveUp i={i} mine={team.ids.includes(playerId)} />}
      </div>
      <Log log={team.log} />
    </div>
  );
}

// ───────── Télé ─────────
function TvTeam({ p, team, i, person, flash, big }) {
  const typed = team.log.filter((e) => e.text).slice(-3);
  return (
    <div className={`relative overflow-hidden rounded-3xl p-6 ring-2 flex flex-col items-center gap-2 ${big ? 'min-h-[26rem]' : 'min-h-[18rem]'} ${color(team.t).soft} ${p.turn === i ? '!ring-4' : p.turn === null || flash?.team === i ? '' : 'opacity-55'}`}>
      <Avatar id={person(team.guesserId).avatar} size="xl" />
      <p className={`font-display text-slate-50 ${big ? 'text-6xl' : 'text-4xl'}`}>{person(team.guesserId).pseudo}</p>
      <Clock x={team} p={p} size={big ? 'text-[10rem]' : 'text-7xl'} />
      <Target x={team} p={p} tv />
      <p className="text-xl text-slate-300">{answerers(p, team, person)} par oui ou non</p>
      {team.state === 'play' && <div className="mt-1 text-center"><Hints team={team} tv /></div>}
      {team.state !== 'play' && team.card && <p className="text-3xl">C'était <strong>{team.card.w}</strong></p>}
      {big && <HintIn x={team} tv />}
      {team.pending ? <p className="text-2xl text-token font-semibold mt-1">« {team.pending.text} »</p> : typed.map((e, k) => <p key={k} className="text-lg text-slate-400">{e.text} {LOG[e.v]}</p>)}
      <AnimatePresence>{flash?.team === i && <Flash v={flash.v} className="text-9xl" />}</AnimatePresence>
    </div>
  );
}

function TvPlay({ p, person, flash }) {
  if (p.options.pace === 'chrono') return <TvTeam p={p} team={p.teams[p.turn]} i={p.turn} person={person} flash={flash} big />;
  return <div className={`grid gap-4 ${p.teams.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>{p.teams.map((team, i) => <TvTeam key={i} p={p} team={team} i={i} person={person} flash={flash} />)}</div>;
}

// ───────── Résultats ─────────
function Standing({ p, person, playerId, tv }) {
  if (!p.fixed) return <Ranking rows={p.ranking} playerId={playerId} />;
  const rows = p.fixed.map((x, t) => ({ ...x, t })).filter((x) => x.ids.length).sort((a, b) => b.points - a.points || a.ms - b.ms);
  return (
    <ol className="max-w-lg mx-auto w-full space-y-1.5 text-left">
      {rows.map((x) => (
        <li key={x.t} className={`flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ${color(x.t).soft} ${x.ids.includes(playerId) ? '!ring-2' : ''}`}>
          <span className="flex -space-x-2 shrink-0">{x.ids.map((id) => <Avatar key={id} id={person(id).avatar} size="sm" />)}</span>
          <span className="flex-1 min-w-0"><span className={`block font-semibold ${color(x.t).text} ${tv ? 'text-2xl' : ''}`}>{teamName(x.t)}</span><span className="block truncate text-sm text-slate-300">{names(x.ids, person)}</span></span>
          <span className="text-right"><span className={`block font-display tabular-nums leading-none ${tv ? 'text-5xl' : 'text-3xl'}`}>{x.points}</span><span className="block text-xs text-slate-400 tabular-nums">{fmt(x.ms, true)} en tout</span></span>
        </li>
      ))}
    </ol>
  );
}

const WHY = { time: 'temps écoulé', gaveUp: 'abandon', left: 'absent', stop: 'manche arrêtée' };
function Result({ p, playerId, person, isHost, tv }) {
  const rows = p.result.rows.map((r) => ({ ...r, x: p.teams[r.i] })); const top = rows[0];
  const all = rows.map((r) => r.ms); const last = p.round >= p.total;
  return (
    <>
      <p className={`font-display ${tv ? 'text-6xl' : 'text-4xl'} text-slate-50`}>{top.place === 1 ? `${person(top.x.guesserId).pseudo} est le plus rapide !` : 'Personne n\'a trouvé'}</p>
      <ol className="space-y-2 text-left">
        {rows.map(({ i, place, pts, ms, x }) => (
          <li key={i} className={`flex items-center gap-3 rounded-2xl p-3 ring-1 ${color(x.t).soft} ${x.ids.includes(playerId) ? '!ring-2' : ''} ${place === 1 ? '' : 'opacity-80'}`}>
            <Avatar id={person(x.guesserId).avatar} size={tv ? 'lg' : 'md'} />
            <span className="flex-1 min-w-0">
              <span className={`block truncate ${tv ? 'text-2xl' : ''}`}><strong>{person(x.guesserId).pseudo}</strong> était</span>
              <span className={`block font-display leading-tight break-words text-slate-50 ${tv ? 'text-4xl' : 'text-xl'}`}>{x.card?.w}</span>
            </span>
            <span className="text-right shrink-0">
              <span className={`block font-display tabular-nums leading-none ${tv ? 'text-5xl' : 'text-2xl'} ${place === 1 ? 'text-token' : ''}`}>{ms === null ? '—' : fmt(ms, true)}</span>
              <span className={`block ${tv ? 'text-xl' : 'text-xs'} text-slate-300`}>{ms === null ? WHY[x.how] || 'pas trouvé' : `+${pts} point${pts > 1 ? 's' : ''}`}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="space-y-2"><p className="text-sm text-slate-400">Classement</p><Standing p={p} person={person} playerId={playerId} tv={tv} /></div>
      {isHost && !tv ? <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{last ? 'Voir le résultat final' : 'Manche suivante'}</button> : !tv && <p className="text-sm text-slate-400">Le maître du jeu lance la suite.</p>}
      <div className="flex justify-center gap-5">
        <HostLink show={isHost && !tv && p.last?.how === 'found'} onClick={() => act('undo')}>Erreur : ce n'était pas trouvé</HostLink>
        <HostLink show={isHost && !tv && !last} onClick={() => act('finish')}>Terminer la partie</HostLink>
      </div>
    </>
  );
}

function Over({ p, playerId, isHost, person, tv }) {
  const best = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score && r.ms === p.ranking[0].ms).map((r) => r.id);
  const won = p.winners || [];
  const title = p.fixed ? (won.length === 1 ? `L'${teamName(won[0]).toLowerCase()} gagne !` : won.length ? 'Égalité parfaite !' : 'Partie terminée') : best.length ? `${names(best, person)} ${best.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée';
  return (
    <>
      <p className={`font-display text-slate-50 ${tv ? 'text-7xl' : 'text-5xl'}`}>{title}</p>
      {p.best && <p className={`text-slate-200 ${tv ? 'text-3xl' : ''}`}>Meilleur temps : <strong>{person(p.best.id).pseudo}</strong>, {fmt(p.best.ms, true)} pour trouver <strong>{p.best.w}</strong></p>}
      <Standing p={p} person={person} playerId={playerId} tv={tv} />
      <EndButtons isHost={isHost} />
    </>
  );
}

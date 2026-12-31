import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar, { AvatarFace } from '../../components/Avatar.jsx';
import ForeheadScreen, { BigWord } from '../front/ForeheadScreen.jsx';
import { Chrono, useSeconds, EndButtons, HostLink, Ranking, joinNames, useTable } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);
const COLORS = [
  { text: 'text-sky-300', soft: 'bg-sky-500/10 ring-sky-400/40', bg: 'bg-sky-600' },
  { text: 'text-rose-300', soft: 'bg-rose-500/10 ring-rose-400/40', bg: 'bg-rose-600' },
  { text: 'text-emerald-300', soft: 'bg-emerald-500/10 ring-emerald-400/40', bg: 'bg-emerald-600' },
  { text: 'text-amber-200', soft: 'bg-amber-500/10 ring-amber-300/40', bg: 'bg-amber-600' },
  { text: 'text-violet-300', soft: 'bg-violet-500/10 ring-violet-400/40', bg: 'bg-violet-600' },
  { text: 'text-teal-300', soft: 'bg-teal-500/10 ring-teal-400/40', bg: 'bg-teal-600' },
  { text: 'text-orange-300', soft: 'bg-orange-500/10 ring-orange-400/40', bg: 'bg-orange-600' },
];
const color = (t) => COLORS[t % COLORS.length];
const LOG = { yes: 'Oui', no: 'Non', found: 'Trouvé !', time: 'Temps écoulé', swap: 'Carte changée' };
const LOG_STYLE = { yes: 'bg-emerald-500 text-white', no: 'bg-rose-500 text-white', found: 'bg-token text-slate-900', time: 'bg-white/10 text-slate-300', swap: 'bg-white/10 text-slate-300' };
const plain = (s) => ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

export default function QuiSuisJeGame() {
  const t = useTable();
  const { p, priv, speaker, tv } = t;
  const [flash, setFlash] = useState(null);
  const guess = p?.phase === 'PLAY' ? priv.guess : null;
  const myTurn = guess !== null && guess !== undefined && p.turn === guess;
  useEffect(() => { if (myTurn && !tv) { if (!p.options.oral) playTurnChime(); navigator.vibrate?.(150); } }, [myTurn]);
  useEffect(() => {
    let timer = null;
    const on = (e) => {
      if (e?.type === 'hint') { if (speaker) playTurnChime(); navigator.vibrate?.(60); }
      if (e?.type !== 'answer') return;
      const { t: team, v } = e.payload;
      if (speaker) (v === 'found' ? playBonus : v === 'yes' ? playSuccess : playFail)();
      // sur le front, on sent la réponse : une vibration pour oui, deux pour non
      if (team === guess) navigator.vibrate?.(v === 'no' ? [70, 80, 70] : v === 'time' ? [50, 60, 50, 60, 50] : 220);
      if (v !== 'found') { setFlash({ team, v }); clearTimeout(timer); timer = setTimeout(() => setFlash(null), 1100); }
    };
    socket.on('game:event', on);
    return () => { clearTimeout(timer); socket.off('game:event', on); };
  }, [speaker, guess]);
  useEffect(() => { if (speaker && p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase]);
  if (!p) return null;
  const View = { TEAMS: Teams, PREP: Prep, PLAY: Play, RESULT: Result, GAME_OVER: Over }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      {['PREP', 'PLAY', 'RESULT'].includes(p.phase) && (
        <div className="flex items-center justify-between">
          <p className={`${tv ? 'text-2xl' : 'text-sm'} text-slate-400`}>{p.decisive ? 'Manche décisive' : `Manche ${p.round} sur ${p.total}`}</p>
          {p.phase !== 'RESULT' && <Chrono endsAt={p.endsAt} />}
        </div>
      )}
      {View && <View {...t} flash={flash} key={p.phase === 'PLAY' ? `r${p.round}` : p.phase} />}
    </div>
  );
}

const names = (ids, person) => joinNames(ids.map((id) => person(id).pseudo));

// ───────── Équipes fixes ─────────
function Teams({ p, playerId, person, isHost, tv }) {
  const mine = p.fixed.findIndex((x) => x.ids.includes(playerId));
  return (
    <>
      <div>
        <h2 className="font-display text-4xl text-slate-50">Les équipes</h2>
        <p className="text-slate-400 mt-1">{tv ? 'Pour changer d\'équipe, échangez vos places sur votre téléphone.' : 'Touche un joueur d\'une autre équipe pour échanger ta place avec lui.'}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {p.fixed.map((team, t) => (
          <div key={t} className={`rounded-2xl p-3 ring-1 ${color(t).soft} ${t === mine ? '!ring-2' : ''}`}>
            <p className={`font-display text-2xl ${color(t).text}`}>Équipe {t + 1}</p>
            <div className="mt-2 space-y-2">
              {team.ids.map((id) => (
                <button key={id} type="button" disabled={tv || mine < 0 || t === mine} onClick={() => act('swapWith', { id })} className="w-full flex items-center gap-2 rounded-xl bg-white/[0.05] px-2 py-1.5 text-left">
                  <Avatar id={person(id).avatar} size={tv ? 'md' : 'sm'} /><span className={`truncate font-semibold ${tv ? 'text-2xl' : ''}`}>{person(id).pseudo}{id === playerId ? ' (toi)' : ''}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {isHost ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <button type="button" className="btn btn-token flex-1" onClick={() => act('begin')}>Commencer</button>
          <button type="button" className="btn btn-ghost" onClick={() => act('shuffle')}>Mélanger les équipes</button>
        </div>
      ) : !tv && <p className="text-sm text-slate-400">L'hôte lance la partie.</p>}
    </>
  );
}

// ───────── Maître du jeu ─────────
function Prep({ p, priv, person, tv, isHost }) {
  if (!p.masterId) return <Pick p={p} priv={priv} person={person} tv={tv} isHost={isHost} />;
  const master = person(p.masterId);
  if (priv.master) {
    return (
      <>
        <div><p className="font-display text-4xl text-slate-50">Tu es maître du jeu</p><p className="text-slate-300 mt-1">Choisis la carte de chacun, ou garde celle du jeu.</p></div>
        {p.teams.map((team, i) => <MasterCard key={`${p.round}-${i}`} team={team} i={i} card={priv.cards?.[i]} person={person} />)}
        <button type="button" className="btn btn-token w-full !text-xl" onClick={() => act('ready')}>C'est parti</button>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col items-center gap-2"><Avatar id={master.avatar} size={tv ? 'xl' : 'lg'} /><p className={`font-display ${tv ? 'text-5xl' : 'text-3xl'} text-slate-50`}>{master.pseudo} est maître du jeu</p><p className={`text-slate-300 ${tv ? 'text-2xl' : ''}`}>et choisit les cartes de cette manche.</p></div>
      <Duos p={p} person={person} tv={tv} />
      <HostLink show={isHost} onClick={() => act('ready')}>Commencer sans attendre</HostLink>
    </>
  );
}

/** Chaque équipe choisit la carte de celui d'en face. */
function Pick({ p, priv, person, tv, isHost }) {
  const picks = priv.picks || [];
  const done = picks.length > 0 && picks.every((i) => p.picked.includes(i));
  const waiting = p.teams.filter((_, i) => !p.picked.includes(i)).length;
  return (
    <>
      <div>
        <p className={`font-display ${tv ? 'text-5xl' : 'text-4xl'} text-slate-50`}>{done ? 'C\'est noté' : tv || !picks.length ? 'On choisit les cartes' : 'Choisis leur carte'}</p>
        <p className={`text-slate-300 mt-1 ${tv ? 'text-2xl' : ''}`}>{done ? `On attend ${waiting > 1 ? `${waiting} équipes` : 'l\'autre équipe'}.` : tv ? 'Chaque équipe écrit la carte de celui d\'en face, sur son téléphone.' : picks.length ? 'Écris ce que tu veux, ou garde la carte du jeu. Décide avec ton équipe, à voix basse.' : 'Regarde la partie, tu joueras à la prochaine.'}</p>
      </div>
      {!done && picks.map((i) => <MasterCard key={`${p.round}-${i}`} team={p.teams[i]} i={i} card={priv.cards?.[i]} person={person} />)}
      {!done && picks.length > 0 && <button type="button" className="btn btn-token w-full !text-xl" onClick={() => act('pickDone')}>C'est cette carte</button>}
      {(done || tv) && <Duos p={p} person={person} tv={tv} />}
      <HostLink show={isHost && !tv} onClick={() => act('ready')}>Commencer sans attendre</HostLink>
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
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { act('setCard', { t: i, w: text }); setText(''); } }}>
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 40))} placeholder="Ou écris la tienne" aria-label={`Carte de ${who.pseudo}`} autoComplete="off" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-base outline-none" />
        <button className="btn btn-ghost !py-2" disabled={!text.trim()}>OK</button>
      </form>
    </div>
  );
}

/** Qui devine, qui répond. */
function Duos({ p, person, tv }) {
  return (
    <div className={`grid gap-3 ${p.teams.length > 1 ? 'grid-cols-2' : ''}`}>
      {p.teams.map((team, i) => (
        <div key={i} className={`rounded-2xl p-3 ring-1 ${color(team.t).soft} flex flex-col items-center gap-1`}>
          <Avatar id={person(team.guesserId).avatar} size={tv ? 'xl' : 'md'} />
          <p className={`font-semibold ${tv ? 'text-3xl' : ''}`}>{person(team.guesserId).pseudo} devine</p>
          <p className={`text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}>{names(team.ids.filter((x) => x !== team.guesserId), person)} répond{team.ids.length > 2 ? 'ent' : ''}</p>
        </div>
      ))}
    </div>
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

// ───────── La manche ─────────
function Play(t) {
  const { p, priv, person, tv, isHost, flash } = t;
  const guessing = priv.guess !== null && priv.guess !== undefined;
  const turns = p.turn !== null;
  const mine = !guessing && priv.answer?.length ? priv.answer.filter((i) => p.teams[i].ids.includes(t.playerId)) : [];
  // coéquipiers partis : les autres répondent à leur place
  const answerFor = mine.length ? mine : priv.answer || [];
  if (tv) return <TvPlay p={p} person={person} flash={flash} />;
  if (p.options.oral) return <Room {...t} />;
  return (
    <>
      <Strip p={p} person={person} flash={flash} />
      {guessing && <Guesser {...t} i={priv.guess} />}
      {answerFor.map((i) => <Answerer key={i} {...t} i={i} />)}
      {!guessing && !answerFor.length && <Watcher {...t} />}
      {(guessing || answerFor.length > 0) && <Others p={p} priv={priv} person={person} hide={guessing ? [priv.guess] : answerFor} />}
      <div className="flex justify-center gap-5">
        <HostLink show={isHost && turns} onClick={() => act('skip')}>Passer la main</HostLink>
        <HostLink show={isHost} onClick={() => act('stop')}>Arrêter la manche</HostLink>
      </div>
    </>
  );
}

/** Les équipes de la manche, celle qui a la main est entourée. */
function Strip({ p, person, flash }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(p.teams.length, 3)}, minmax(0, 1fr))` }}>
      {p.teams.map((team, i) => (
        <div key={i} className={`relative overflow-hidden rounded-xl px-2 py-2 ring-1 ${color(team.t).soft} ${p.turn === i ? '!ring-2' : p.turn === null || flash?.team === i ? '' : 'opacity-60'}`}>
          <div className="flex items-center justify-center gap-1.5"><Avatar id={person(team.guesserId).avatar} size="sm" /><p className="truncate text-sm font-semibold">{person(team.guesserId).pseudo}</p></div>
          <p className="text-xs text-slate-300 mt-0.5">{team.q} question{team.q > 1 ? 's' : ''}</p>
          <AnimatePresence>{flash?.team === i && <Flash v={flash.v} className="text-3xl" />}</AnimatePresence>
        </div>
      ))}
    </div>
  );
}

// ───────── La manche, tous dans la même pièce : on parle, l'écran ne fait que montrer ─────────
function Room(t) {
  const { p, priv, playerId, isHost } = t;
  const guessing = priv.guess !== null && priv.guess !== undefined;
  const mine = p.teams.findIndex((x) => x.ids.includes(playerId));
  const order = p.teams.map((_, i) => i).sort((a, b) => (b === mine) - (a === mine));
  return (
    <div className="space-y-4">
      {guessing && <MyCard {...t} i={priv.guess} />}
      {order.filter((i) => i !== priv.guess).map((i) => <TheirCard key={i} {...t} i={i} mate={i === mine} />)}
      <NextHint p={p} />
      <details className="text-left rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3 py-2.5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">Rappel des règles</summary>
        <ul className="mt-2 space-y-1 list-disc pl-5 text-sm text-slate-300">
          <li>Chaque équipe pose une question à son tour, à voix haute.</li>
          <li>Le coéquipier répond seulement par oui ou non. Oui : on rejoue. Non : c'est aux autres.</li>
          <li>Tu penses savoir ? Dis-le. Si c'est ça, n'importe qui appuie sur « a trouvé ».</li>
        </ul>
      </details>
      <HostLink show={isHost} onClick={() => act('stop')}>Arrêter la manche</HostLink>
    </div>
  );
}

function NextHint({ p, tv }) {
  const s = useSeconds(p.nextHintAt || p.endsAt);
  if (s === null) return null;
  return <p className={`${tv ? 'text-2xl' : 'text-sm'} text-slate-400`}>{p.nextHintAt ? 'Prochain indice' : 'On montre les cartes'} dans <span className="tabular-nums font-semibold text-slate-200">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span></p>;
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

function MyCard({ p, priv, i, person }) {
  const team = p.teams[i];
  const [show, setShow] = useState(false);
  const mates = team.ids.filter((x) => x !== team.guesserId);
  if (show) return createPortal(<OnForehead card={priv.forehead} team={team} turn onHide={() => setShow(false)} />, document.body);
  return (
    <div className={`rounded-3xl p-5 ring-2 space-y-3 ${color(team.t).soft}`}>
      <p className="font-display text-5xl text-slate-50">Qui suis-je ?</p>
      <Hints team={team} big />
      <p className="text-slate-300">Pose tes questions à voix haute. {names(mates, person)} te répond{mates.length > 1 ? 'ent' : ''} par oui ou non.</p>
      <button type="button" className="btn btn-ghost w-full" onClick={() => setShow(true)}>Montrer ma carte aux autres</button>
    </div>
  );
}

function TheirCard({ p, priv, i, person, mate }) {
  const team = p.teams[i];
  const card = priv.cards?.[i];
  const who = person(team.guesserId);
  return (
    <div className={`rounded-3xl p-4 ring-1 space-y-3 ${color(team.t).soft} ${mate ? '!ring-2' : ''}`}>
      <p className="flex items-center justify-center gap-2 text-lg"><Avatar id={who.avatar} size="sm" /><span><strong>{who.pseudo}</strong> est</span></p>
      <div className="flex"><CardFace card={card} small={!mate} /></div>
      {mate && <p className="text-slate-300">Réponds seulement par oui ou non.</p>}
      <button type="button" onClick={() => act('answer', { t: i, v: 'found' })} className={`btn w-full ${mate ? 'btn-token !text-2xl !py-5' : 'btn-ghost'}`}>{who.pseudo} a trouvé !</button>
      {team.swapsLeft > 0 && <button type="button" className="text-sm text-slate-400 underline" style={{ minHeight: 0 }} onClick={() => act('swap', { t: i })}>Personne ne connaît : changer de carte</button>}
    </div>
  );
}

const Flash = ({ v, className }) => (
  <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={`absolute inset-0 flex items-center justify-center font-display text-white ${{ yes: 'bg-emerald-500', no: 'bg-rose-500' }[v] || 'bg-slate-600'} ${className}`}>{{ yes: 'OUI', no: 'NON' }[v] || 'TEMPS'}</motion.span>
);

function Log({ log, limit = 30 }) {
  if (!log.length) return null;
  return (
    <ul className="space-y-1 text-left max-h-56 overflow-y-auto scrollable">
      {log.slice(-limit).reverse().map((e, i) => (
        <li key={log.length - i} className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-sm">
          <span className="flex-1 min-w-0 text-slate-200 break-words">{e.text || (['time', 'swap'].includes(e.v) ? '' : 'Question à voix haute')}</span>
          <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${LOG_STYLE[e.v]}`}>{LOG[e.v]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Celui qui devine : il ne voit jamais sa carte. */
function Guesser({ p, i, person }) {
  const team = p.teams[i];
  const [text, setText] = useState('');
  const mates = names(team.ids.filter((x) => x !== team.guesserId), person);
  const many = team.ids.length > 2;
  const turn = p.turn === null || p.turn === i;
  const ask = (e) => { e.preventDefault(); if (text.trim()) act('ask', { text }); setText(''); };
  return (
    <div className="space-y-4">
      <p className={`font-display text-4xl ${turn ? 'text-token' : 'text-slate-300'}`}>{turn ? (team.pending ? `${mates} répond${many ? 'ent' : ''}…` : 'Pose une question') : `Au tour de ${person(p.teams[p.turn].guesserId).pseudo}`}</p>
      {team.kind && <p className="text-lg">Tu es <strong className="text-token">{team.kind}</strong></p>}
          {team.pending && <p className="rounded-xl bg-white/[0.05] px-3 py-2 text-lg">« {team.pending.text} »</p>}
          <form className="flex gap-2" onSubmit={ask}>
            <input value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} placeholder={turn ? 'Est-ce que je suis…' : 'Prépare ta question'} aria-label="Ta question" autoComplete="off" enterKeyHint="send" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-lg outline-none" />
            <button className="btn btn-token disabled:opacity-40" disabled={!text.trim() || !turn || !!team.pending}>Demander</button>
          </form>
          <Log log={team.log} />
    </div>
  );
}

function OnForehead({ card, team, turn, onHide }) {
  const [lead, setLead] = useState(3);
  useEffect(() => { if (lead <= 0) return undefined; const t = setTimeout(() => setLead(lead - 1), 1000); return () => clearTimeout(t); }, [lead]);
  return (
    <ForeheadScreen className={turn ? color(team.t).bg : 'bg-slate-800'} onClick={onHide}>
      {(unit) => (lead > 0
        ? <><p className="text-2xl font-semibold">Tourne l'écran vers les autres</p><p className="font-display text-9xl">{lead}</p></>
        : <div className="flex flex-col items-center gap-3">{card?.char && <AvatarFace id={card.char} className="w-28 h-28 text-6xl" />}<BigWord word={card?.w || ''} unit={unit} /><p className="absolute bottom-3 text-sm text-white/80">Touche l'écran avant de le retourner : la carte se cache.</p></div>)}
    </ForeheadScreen>
  );
}

/** Son coéquipier : oui, non, ou trouvé. */
function Answerer({ p, priv, i, person }) {
  const team = p.teams[i];
  const card = priv.cards?.[i];
  const who = person(team.guesserId).pseudo;
  const turn = p.turn === null || p.turn === i;
  const say = (v) => act('answer', { t: i, n: team.q, v });
  // la question contient la carte : c'est sûrement la bonne réponse
  const near = !!team.pending && !!card && plain(team.pending.text).includes(plain(card.w));
  const ready = turn && !!team.pending;
  return (
    <div className="space-y-3">
      <p className="text-slate-300">Carte de <strong>{who}</strong> : garde-la pour toi</p>
      <div className="flex"><CardFace card={card} /></div>
      {team.pending && <p className="rounded-xl bg-token/15 ring-1 ring-token/40 px-3 py-2 text-lg font-semibold">« {team.pending.text} »</p>}
      <p className={`font-semibold ${turn ? 'text-token' : 'text-slate-400'}`}>{turn ? (team.pending ? 'Réponds par oui ou non' : `${who} prépare sa question…`) : `Au tour de ${person(p.teams[p.turn].guesserId).pseudo}`}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!ready} onClick={() => say('yes')} className="btn !text-2xl !py-5 bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-30">Oui</button>
        <button type="button" disabled={!ready} onClick={() => say('no')} className="btn !text-2xl !py-5 bg-rose-500 hover:bg-rose-600 text-white disabled:opacity-30">Non</button>
      </div>
      <button type="button" disabled={!turn} onClick={() => say('found')} className={`btn btn-token w-full !text-xl disabled:opacity-30 ${near ? 'animate-pulse' : ''}`}>{who} a trouvé !</button>
      {turn && team.swapsLeft > 0 && <button type="button" className="text-sm text-slate-400 underline" style={{ minHeight: 0 }} onClick={() => act('swap', { t: i })}>Trop dur : changer de carte{p.turn === null ? '' : ' (vous perdez la main)'}</button>}
      <Log log={team.log} />
    </div>
  );
}

/** Les cartes des autres équipes. */
function Others({ p, priv, person, hide }) {
  const list = p.teams.map((team, i) => ({ team, i })).filter(({ i }) => !hide.includes(i) && priv.cards?.[i]);
  if (!list.length) return null;
  return (
    <div className="border-t border-white/[0.06] pt-4 space-y-2">
      <p className="text-xs text-slate-400">La carte d'en face, ne dis rien</p>
      {list.map(({ team, i }) => (
        <div key={i} className="space-y-1.5">
          <div className="flex items-center gap-3"><Avatar id={person(team.guesserId).avatar} size="sm" /><CardFace card={priv.cards[i]} small /></div>
          {team.pending && <p className="text-sm text-slate-300">« {team.pending.text} »</p>}
        </div>
      ))}
    </div>
  );
}

function Watcher({ p, priv, person }) {
  return (
    <div className="space-y-4">
      {priv.master && <p className="text-slate-300">Tu es maître du jeu : surveille que personne ne réponde autre chose que oui ou non.</p>}
      {p.teams.map((team, i) => (
        <div key={i} className="space-y-2">
          <div className="flex items-center gap-3"><Avatar id={person(team.guesserId).avatar} size="sm" /><CardFace card={priv.cards?.[i]} small /></div>
          {team.pending && <p className="text-lg">« {team.pending.text} »</p>}
          <Log log={team.log} limit={6} />
        </div>
      ))}
    </div>
  );
}

function TvPlay({ p, person, flash }) {
  return (
    <>
    {p.options.oral && <NextHint p={p} tv />}
    <div className={`grid gap-4 ${p.teams.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {p.teams.map((team, i) => {
        const typed = team.log.filter((e) => e.text).slice(-3);
        return (
          <div key={i} className={`relative overflow-hidden rounded-3xl p-6 ring-2 flex flex-col items-center gap-2 min-h-[20rem] ${color(team.t).soft} ${p.turn === i ? '!ring-4' : p.turn === null || flash?.team === i ? '' : 'opacity-50'}`}>
            <Avatar id={person(team.guesserId).avatar} size="xl" />
            <p className="font-display text-5xl text-slate-50">{person(team.guesserId).pseudo}</p>
            <p className="text-xl text-slate-300">{names(team.ids.filter((x) => x !== team.guesserId), person)} répond{team.ids.length > 2 ? 'ent' : ''}</p>
            {p.options.oral && <div className="mt-2 text-center"><Hints team={team} tv /></div>}
            <div className="flex flex-wrap justify-center gap-1.5 mt-2" aria-label={`${team.q} questions`}>
              {team.log.map((e, k) => <span key={k} className={`rounded-md px-2 py-0.5 text-base font-semibold ${LOG_STYLE[e.v]}`}>{e.v === 'yes' ? 'Oui' : e.v === 'no' ? 'Non' : e.v === 'time' ? '⏱' : '↻'}</span>)}
            </div>
            {team.pending ? <p className="text-2xl text-token font-semibold mt-1">« {team.pending.text} »</p> : typed.map((e, k) => <p key={k} className="text-lg text-slate-400">{e.text}</p>)}
            <AnimatePresence>{flash?.team === i && <Flash v={flash.v} className="text-9xl" />}</AnimatePresence>
          </div>
        );
      })}
    </div>
    </>
  );
}

// ───────── Résultats ─────────
function Standing({ p, person, playerId }) {
  if (p.format !== 'fixe') return <Ranking rows={p.ranking} playerId={playerId} />;
  const rows = p.fixed.map((x, t) => ({ ...x, t })).filter((x) => x.ids.length).sort((a, b) => b.points - a.points);
  return (
    <ol className="max-w-lg mx-auto w-full space-y-1.5 text-left">
      {rows.map((x) => (
        <li key={x.t} className={`flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ${color(x.t).soft} ${x.ids.includes(playerId) ? '!ring-2' : ''}`}>
          <span className="flex -space-x-2">{x.ids.map((id) => <Avatar key={id} id={person(id).avatar} size="sm" />)}</span>
          <span className="flex-1 min-w-0 truncate font-semibold">{names(x.ids, person)}</span>
          <span className="font-display text-3xl tabular-nums">{x.points}</span>
        </li>
      ))}
    </ol>
  );
}

function Result({ p, playerId, person, isHost, tv }) {
  const win = p.result.winner === null ? null : p.teams[p.result.winner];
  const tiedAtEnd = p.format === 'fixe' && p.round >= p.total && p.fixed.filter((x) => x.points === Math.max(...p.fixed.map((y) => y.points))).length > 1 && p.round < p.total + 2;
  const last = p.round >= p.total && !tiedAtEnd;
  return (
    <>
      <div>
        <p className={`font-display ${tv ? 'text-6xl' : 'text-4xl'} text-slate-50`}>{win ? `${person(win.guesserId).pseudo} a trouvé !` : p.result.reason === 'time' ? 'Trop dur !' : 'Manche arrêtée'}</p>
        <p className={`text-slate-300 mt-1 ${tv ? 'text-2xl' : ''}`}>{win ? `Un point pour ${names(win.ids, person)}${p.options.oral ? '' : `, en ${win.q} question${win.q > 1 ? 's' : ''}`}.` : p.result.reason === 'left' ? 'Un joueur est parti : personne ne marque.' : p.result.reason === 'time' ? 'Personne n\'a trouvé à temps.' : 'Personne ne marque.'}</p>
      </div>
      <div className={`grid gap-3 ${tv ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
        {p.teams.map((team, i) => (
          <div key={i} className={`rounded-2xl p-3 ring-1 space-y-2 ${color(team.t).soft} ${win && i !== p.result.winner ? 'opacity-60' : ''}`}>
            <p className="flex items-center justify-center gap-2"><Avatar id={person(team.guesserId).avatar} size="sm" /><strong>{person(team.guesserId).pseudo}</strong> était</p>
            <div className="flex"><CardFace card={team.card} small={!tv} /></div>
          </div>
        ))}
      </div>
      <Standing p={p} person={person} playerId={playerId} />
      {isHost ? <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{last ? 'Voir le classement' : tiedAtEnd ? 'Manche décisive' : 'Manche suivante'}</button> : !tv && <p className="text-sm text-slate-400">L'hôte lance la suite.</p>}
      <HostLink show={isHost && !last} onClick={() => act('finish')}>Terminer la partie</HostLink>
    </>
  );
}

function Over({ p, playerId, isHost, person }) {
  const best = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score).map((r) => r.id);
  const ids = p.format === 'fixe' ? (p.winners || []).flatMap((t) => p.fixed[t].ids) : best;
  return (
    <>
      <p className="font-display text-5xl text-slate-50">{ids.length ? `${names(ids, person)} ${ids.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      <Standing p={p} person={person} playerId={playerId} />
      <EndButtons isHost={isHost} />
    </>
  );
}

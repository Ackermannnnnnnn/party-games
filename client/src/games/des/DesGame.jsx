import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, useTable, joinNames } from '../kit/kit.jsx';
import { teamTint } from '../../lib/teams.js';

const act = (type, payload) => api.gameAction(type, payload);
const PIPS = { 1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[27, 27], [73, 27], [27, 73], [73, 73]], 5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]], 6: [[27, 22], [73, 22], [27, 50], [73, 50], [27, 78], [73, 78]] };
const NAME = { 1: 'as', 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' };

/** Un dé. `hit` : il compte pour l'annonce. */
export function Die({ v, size = 44, hit, dim }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={NAME[v]} className={`shrink-0 transition ${dim ? 'opacity-30' : ''}`}>
      <rect x="4" y="4" width="92" height="92" rx="20" fill={hit ? '#ffc93c' : '#f8fafc'} />
      {PIPS[v].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="9.5" fill={v === 1 ? '#e11d48' : '#1e1b2e'} />)}
    </svg>
  );
}

const Bid = ({ b, size = 36, text = 'text-3xl' }) => <span className={`inline-flex items-center gap-2 font-display ${text}`}>{b.count} × <Die v={b.face} size={size} /></span>;

export default function DesGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const mine = p?.turnId === playerId;
  useEffect(() => { if (mine) { playTurnChime(); navigator.vibrate?.(120); } }, [mine, p?.round]);
  useEffect(() => { if (speaker && p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase]);
  if (!p) return null;
  if (p.phase === 'GAME_OVER') return <Over {...t} />;
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      <div className="flex items-center justify-between"><p className={`text-slate-400 ${t.tv ? 'text-xl' : 'text-sm'}`}>Manche {p.round} · {p.total} dés sur la table</p>{p.phase === 'BID' && <Chrono endsAt={p.endsAt} />}</div>
      {p.phase === 'BID' ? <Bidding {...t} mine={mine} /> : <Reveal key={p.round} {...t} />}
    </div>
  );
}

function Seats({ p, playerId, tv }) {
  return (
    <ul className={`grid gap-2 ${tv ? 'grid-cols-4 gap-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
      {p.players.map((x) => (
        <li key={x.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ring-1 ${p.turnId === x.id ? 'bg-token/15 ring-token' : 'bg-white/[0.04] ring-white/[0.06]'} ${x.dice ? '' : 'opacity-35'}`}>
          <Avatar id={x.avatar} size={tv ? 'md' : 'sm'} />
          <div className="min-w-0"><p className={`truncate font-semibold ${tv ? 'text-xl' : 'text-sm'} ${teamTint(p.lineup, x.id)}`}>{x.pseudo}{x.id === playerId ? ' (toi)' : ''}</p><p className="flex gap-1 mt-1" aria-label={`${x.dice} dés`}>{x.dice ? Array.from({ length: x.dice }, (_, i) => <span key={i} className={`${tv ? 'w-4 h-4' : 'w-2.5 h-2.5'} rounded-[3px] bg-slate-300`} />) : <span className="text-xs">plus de dés</span>}</p></div>
        </li>
      ))}
    </ul>
  );
}

function Bidding({ p, priv, person, mine, playerId, tv, isHost }) {
  const last = p.bid;
  return (
    <>
      <div className="text-center min-h-[6rem] flex flex-col items-center justify-center gap-1">
        {last ? <><p className={`${tv ? 'text-2xl' : ''} text-slate-300`}><strong>{person(last.id).pseudo}</strong> annonce au moins</p><motion.div key={`${last.count}-${last.face}`} initial={{ scale: 0.7 }} animate={{ scale: 1 }}><Bid b={last} size={tv ? 110 : 56} text={tv ? 'text-8xl' : 'text-5xl'} /></motion.div></> : <p className={`${tv ? 'text-3xl' : 'text-xl'} text-slate-200`}><strong>{person(p.turnId).pseudo}</strong> ouvre les annonces</p>}
        {last && tv && <p className="text-2xl text-slate-300">Au tour de <strong className="text-token">{person(p.turnId).pseudo}</strong></p>}
      </div>
      {priv.dice?.length > 0 && (
        <div className="rounded-2xl bg-white/[0.04] p-3 text-center"><p className="text-xs text-slate-400 mb-2">Tes dés, à ne montrer à personne</p><div className="flex flex-wrap justify-center gap-2">{priv.dice.map((d, i) => <Die key={i} v={d} size={52} />)}</div></div>
      )}
      {mine && <BidForm p={p} last={last} />}
      {priv.ghost && <Ghost p={p} ghost={priv.ghost} />}
      <Seats p={p} playerId={playerId} tv={tv} />
      <HostLink show={isHost && !mine} onClick={() => act('skip')}>Jouer à la place de {person(p.turnId).pseudo}</HostLink>
    </>
  );
}

function BidForm({ p, last }) {
  const wild = p.options.wild;
  const first = last ? (p.mins[last.face - 1] <= p.total ? last.face : 6) : 2;
  const [face, setFace] = useState(first);
  const min = p.mins[face - 1];
  const [count, setCount] = useState(min);
  useEffect(() => { setFace(first); setCount(p.mins[first - 1]); }, [last?.count, last?.face, p.round]);
  const pick = (f) => { setFace(f); setCount((c) => Math.max(p.mins[f - 1], Math.min(c, p.total))); };
  const can = count >= min && count <= p.total;
  return (
    <div className="space-y-3">
      <div className="flex justify-center gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((f) => {
          const off = p.mins[f - 1] > p.total || (!last && f === 1 && wild);
          return <button key={f} type="button" disabled={off} onClick={() => pick(f)} aria-pressed={face === f} className={`rounded-xl p-1.5 transition ${face === f ? 'ring-2 ring-token bg-token/20' : ''} disabled:opacity-25`} style={{ minHeight: 0 }}><Die v={f} size={40} /></button>;
        })}
      </div>
      <div className="flex items-center justify-center gap-4">
        <button type="button" aria-label="Un de moins" className="w-12 h-12 rounded-full bg-white/10 text-2xl font-bold disabled:opacity-30" disabled={count <= min} onClick={() => setCount(count - 1)}>−</button>
        <Bid b={{ count, face }} size={48} text="text-5xl" />
        <button type="button" aria-label="Un de plus" className="w-12 h-12 rounded-full bg-white/10 text-2xl font-bold disabled:opacity-30" disabled={count >= p.total} onClick={() => setCount(count + 1)}>+</button>
      </div>
      <button type="button" className="btn btn-token w-full !text-lg disabled:opacity-40" disabled={!can} onClick={() => act('bid', { count, face })}>{can ? 'Annoncer' : 'Impossible de monter plus haut'}</button>
      {last && (
        <div className={`grid gap-2 ${p.options.exact ? 'grid-cols-2' : ''}`}>
          <button type="button" className="btn bg-rose-500 hover:bg-rose-600 text-white" onClick={() => act('liar')}>Menteur !</button>
          {p.options.exact && <button type="button" className="btn btn-ghost" onClick={() => act('exact')}>Pile !</button>}
        </div>
      )}
      <p className="text-center text-xs text-slate-400">Repère : sur {p.total} dés, il y en a en moyenne {p.average} de chaque valeur{wild ? <>, avec les <span className="text-rose-300 font-semibold">1</span> qui comptent pour tout</> : ''}.</p>
    </div>
  );
}

/** Éliminé, mais pas endormi : on devine qui va perdre un dé. */
function Ghost({ p, ghost }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-3 space-y-2.5">
      <p className="text-center text-sm text-slate-300">👻 {ghost.canBack ? <>Bons paris : <strong className="text-token">{ghost.hits}</strong> sur {p.backAt} pour revenir</> : <>Bons paris : <strong className="text-token">{ghost.hits}</strong></>}</p>
      <div className="grid grid-cols-3 gap-2">
        {p.players.filter((x) => x.dice > 0).map((x) => (
          <button key={x.id} type="button" aria-pressed={ghost.bet === x.id} onClick={() => act('bet', { id: x.id })} className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 ring-1 transition ${ghost.bet === x.id ? 'bg-brand/40 ring-brand' : 'bg-white/[0.04] ring-white/[0.06]'}`}>
            <Avatar id={x.avatar} size="sm" /><span className="max-w-full truncate text-sm font-semibold">{x.pseudo}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const COUNT_MS = 420;
/** On ouvre les gobelets un par un : le compte monte, puis le verdict tombe. */
function Reveal({ p, person, playerId, tv, isHost, speaker }) {
  const r = p.result; const list = p.players.filter((x) => x.shown.length);
  const [open, setOpen] = useState(0); const done = open > list.length;
  useEffect(() => {
    if (done) { if (speaker) (r.loserId === r.callerId ? playFail : playSuccess)(); return undefined; }
    const id = setTimeout(() => setOpen((n) => n + 1), open ? COUNT_MS : 900);
    return () => clearTimeout(id);
  }, [open, done]);
  const counts = (d) => d === r.bid.face || (p.options.wild && r.bid.face !== 1 && d === 1);
  const sum = list.slice(0, open).reduce((n, x) => n + x.shown.filter(counts).length, 0);
  const caller = person(r.callerId).pseudo; const bidder = person(r.bid.id).pseudo;
  const lost = r.lost > 1 ? `${r.lost} dés` : 'un dé';
  const verdict = r.exact
    ? (r.loserId ? `Raté : ${caller} perd ${lost}.` : r.othersLose ? 'Pile ! Tous les autres perdent un dé.' : r.gainId ? `Pile ! ${caller} récupère un dé.` : `Pile ! Bien vu, ${caller}.`)
    : r.loserId === r.callerId ? `L'annonce était vraie : ${caller} perd ${lost}.` : `C'était un mensonge : ${bidder} perd ${lost}.`;
  const small = Math.max(...list.map((x) => x.shown.length)) <= 4; // deux colonnes, pour tout voir sans faire défiler
  const names = (ids) => joinNames(ids.map((id) => person(id).pseudo));
  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <p className={`${tv ? 'text-2xl' : ''} text-slate-300`}>{caller} {r.exact ? 'dit « Pile ! »' : 'crie « Menteur ! »'} sur l'annonce de {bidder}</p>
        <p className="flex flex-wrap items-center justify-center gap-3"><Bid b={r.bid} size={tv ? 64 : 40} text={tv ? 'text-6xl' : 'text-4xl'} /><span className={`font-display tabular-nums ${tv ? 'text-6xl' : 'text-4xl'} ${!done ? 'text-slate-200' : r.real >= r.bid.count ? 'text-emerald-300' : 'text-rose-300'}`}>→ {done ? `il y en a ${r.real}` : `${sum}…`}</span></p>
        <div className={tv ? 'min-h-[5rem]' : 'min-h-[3.5rem]'} aria-live="polite">
          {done && <motion.p initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} className={`font-semibold ${tv ? 'text-3xl' : 'text-xl'} text-token`}>{verdict}{r.eliminated ? ` ${person(r.loserId).pseudo} n'a plus de dés.` : ''}</motion.p>}
          {done && r.right?.length > 0 && <p className={`text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}>👻 {r.back.length ? <strong className="text-emerald-300">{names(r.back)} {r.back.length > 1 ? 'reviennent' : 'revient'} dans la partie !</strong> : `Bien deviné : ${names(r.right)}`}</p>}
        </div>
      </div>
      {done && (isHost || p.nextFirst === playerId) && <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>Manche suivante</button>}
      <ul className={`grid gap-2 ${small || tv ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
        {list.map((x, k) => (
          <li key={x.id} className={`flex rounded-xl px-2.5 py-2 transition ${small && !tv ? 'flex-col gap-1.5' : 'items-center gap-2'} ${k < open ? 'bg-white/[0.06]' : 'bg-white/[0.02]'}`}>
            <span className="flex items-center gap-2 min-w-0"><Avatar id={x.avatar} size={small && !tv ? 'xs' : 'sm'} /><span className={`truncate font-semibold ${tv ? 'w-28 text-xl' : 'text-sm'}`}>{x.pseudo}</span></span>
            <span className="flex flex-wrap gap-1">{x.shown.map((d, i) => (k < open ? <Die key={i} v={d} size={tv ? 48 : 30} hit={counts(d)} dim={!counts(d)} /> : <span key={i} className="shrink-0 rounded-md bg-white/10" style={{ width: tv ? 48 : 30, height: tv ? 48 : 30 }} />))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Over({ p, playerId, isHost, person, tv }) {
  const a = p.awards || {}; const who = (x) => <strong className="text-token">{joinNames(x.ids.map((id) => person(id).pseudo))}</strong>;
  const times = (n, w, ws = `${w}s`) => <span className="whitespace-nowrap">{n} {n > 1 ? ws : w}</span>;
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <Avatar id={p.ranking[0]?.avatar} size={tv ? 'xl' : 'lg'} className="mx-auto" />
      <p className={`font-display text-slate-50 ${p.lineup ? 'text-3xl' : 'text-5xl'}`}>{p.lineup ? 'Qui a tenu le plus longtemps' : `${p.ranking[0]?.pseudo} gagne !`}</p>
      <div className={`grid gap-1 text-slate-200 ${tv ? 'text-2xl' : ''}`}>
        {a.liar && <p>🤥 Menteur jamais pris : {who(a.liar)}, {times(a.liar.n, 'mensonge')}</p>}
        {a.hunter && <p>🔎 Chasseur de menteurs : {who(a.hunter)}, {times(a.hunter.n, 'attrapé')}</p>}
        {a.exact && <p>🎯 Pile dans le mille : {who(a.exact)}, {times(a.exact.n, 'fois', 'fois')}</p>}
        {a.ghost && <p>👻 Fantôme le plus malin : {who(a.ghost)}, {times(a.ghost.n, 'bon pari', 'bons paris')}</p>}
      </div>
      <ol className={`mx-auto text-left ${tv ? 'grid grid-cols-2 gap-2 text-2xl' : 'max-w-md space-y-1.5'}`}>
        {p.ranking.map((r, i) => <li key={r.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.id === playerId ? 'bg-brand/20' : 'bg-white/[0.04]'}`}><span className={`w-6 text-center font-bold ${i ? 'text-slate-400' : 'text-token'}`}>{i + 1}</span><Avatar id={r.avatar} size="sm" /><span className="font-semibold">{r.pseudo}</span></li>)}
      </ol>
      <EndButtons isHost={isHost} />
    </div>
  );
}

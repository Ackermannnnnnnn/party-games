import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, Ranking, useSeconds, useTable, joinNames } from '../kit/kit.jsx';
import { socket } from '../../lib/socket.js';
import { fr } from '../../lib/fr.js';

const act = (type, payload) => api.gameAction(type, payload);

export default function VeriteGame() {
  const t = useTable();
  const { p, playerId, isHost, person, speaker, tv } = t;
  const mine = p?.playerId === playerId;
  useEffect(() => {
    if (p?.phase !== 'CHOOSE') return;
    if (speaker) playBonus();
    if (mine) { playTurnChime(); navigator.vibrate?.(120); }
  }, [p?.phase, p?.turn]);
  useEffect(() => {
    if (!speaker) return undefined;
    const on = (e) => { if (e?.type === 'forgot') playFail(); if (e?.type === 'bravo') playSuccess(); };
    socket.on('game:event', on); return () => socket.off('game:event', on);
  }, [speaker]);
  if (!p) return null;
  const who = person(p.playerId);

  if (p.phase === 'GAME_OVER') {
    const best = p.ranking.filter((r) => r.score === p.ranking[0]?.score && r.score > 0);
    return (
      <div className="card !p-4 sm:!p-6 space-y-5 text-center">
        <p className="font-display text-5xl text-slate-50">{best.length ? `${joinNames(best.map((r) => r.pseudo))} ${best.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
        <Ranking rows={p.ranking} playerId={playerId} />
        <EndButtons isHost={isHost} />
      </div>
    );
  }

  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className="text-sm text-slate-400">Tour {p.turn}{p.total ? ` sur ${p.total}` : ''} · {p.level?.icon} {p.level?.label}</p>
      {p.phase === 'SPIN' && <><Last p={p} person={person} playerId={playerId} tv={tv} /><Spin p={p} /></>}
      {p.phase !== 'SPIN' && (
        <div className="flex flex-col items-center gap-2"><Avatar id={who.avatar} size={p.phase === 'CHOOSE' || tv ? 'xl' : 'lg'} /><p className="font-display text-4xl text-slate-50">{mine ? 'À toi !' : who.pseudo}</p></div>
      )}
      {p.phase === 'CHOOSE' && (mine || isHost ? (
        <div className="space-y-2">
          {!mine && <p className="text-sm text-slate-400">Choisis pour {who.pseudo} s'il ne répond pas</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={`btn bg-sky-500 hover:bg-sky-600 text-white ${mine ? '!text-2xl !py-8' : ''}`} onClick={() => act('choose', { kind: 'verite' })}>Vérité</button>
            <button type="button" className={`btn bg-rose-500 hover:bg-rose-600 text-white ${mine ? '!text-2xl !py-8' : ''}`} onClick={() => act('choose', { kind: 'action' })}>Action</button>
          </div>
          <button type="button" className="btn btn-ghost w-full" onClick={() => act('choose', { kind: 'hasard' })}>Au hasard</button>
          <HostLink show={isHost && !mine} onClick={() => act('skip')}>Passer ce joueur</HostLink>
        </div>
      ) : <p className={`${tv ? 'text-3xl' : 'text-lg'} text-slate-300`}>Action ou vérité ?</p>)}
      {p.phase === 'PROMPT' && (
        <>
          <motion.div key={p.prompt} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            className={`rounded-2xl p-5 sm:p-8 ring-1 ${p.kind === 'verite' ? 'bg-sky-500/15 ring-sky-400/40' : 'bg-rose-500/15 ring-rose-400/40'}`}>
            <p className={`font-semibold ${p.kind === 'verite' ? 'text-sky-200' : 'text-rose-200'}`}>{p.kind === 'verite' ? 'Vérité' : 'Action'}</p>
            <p className={`mt-2 font-display leading-snug text-slate-50 ${tv ? 'text-5xl' : 'text-2xl sm:text-3xl'}`}>{fr(p.prompt)}</p>
          </motion.div>
          <CardTimer p={p} tv={tv} speaker={speaker} can={mine || isHost} />
          <Cheer p={p} playerId={playerId} tv={tv} mine={mine} />
          {(mine || isHost) && (
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => act('done', { ok: false })}>Refuser{p.options.refusal ? ` (−${p.options.refusal})` : ''}</button>
                <button type="button" className="btn btn-token" onClick={() => act('done', { ok: true })}>C'est fait (+{p.kind === 'verite' ? 1 : 2})</button>
              </div>
              {p.canSwap && <button type="button" className="text-sm text-slate-300 underline" onClick={() => act('another')}>Une autre carte</button>}
            </div>
          )}
        </>
      )}
      <Running p={p} person={person} playerId={playerId} tv={tv} />
      <HostLink show={isHost} onClick={() => act('finish')}>Terminer la partie</HostLink>
    </div>
  );
}

/** Le public applaudit : si la moitié des autres le fait, la carte rapporte un point de plus. */
function Cheer({ p, playerId, tv, mine }) {
  if (!p.cheersNeeded) return null;
  const n = p.cheers.length; const won = n >= p.cheersNeeded; const on = p.cheers.includes(playerId);
  const plays = p.players.some((x) => x.id === playerId);
  const count = <p className={`${tv ? 'text-4xl' : ''} ${won ? 'text-emerald-300 font-semibold' : 'text-slate-300'}`}>👏 {n} sur {p.cheersNeeded}{won ? ', un point de plus !' : ''}</p>;
  if (tv || mine || !plays) return n || tv ? count : null;
  return (
    <div className="space-y-2">
      <button type="button" aria-pressed={on} className={`btn w-full !text-xl !py-4 ${on ? 'bg-emerald-500 text-white' : 'btn-token'}`} onClick={() => act('cheer')}>{on ? '👏 Tu applaudis' : '👏 Applaudir'}</button>
      {count}
    </div>
  );
}

/** Ce que vient de rapporter la carte d'avant, pendant que la roulette tourne. */
function Last({ p, person, playerId, tv }) {
  const l = p.last; if (!l) return null;
  const who = l.id === playerId ? 'Toi' : person(l.id).pseudo;
  return <p className={`${tv ? 'text-3xl' : ''} ${l.bravo ? 'text-emerald-300 font-semibold' : 'text-slate-300'}`}>{who} : {l.ok ? `${l.pts} point${l.pts > 1 ? 's' : ''}${l.bravo ? ', le public a adoré' : ''}` : `refusé${l.pts ? `, ${l.pts}` : ''}`}</p>;
}

/** Le temps écrit sur la carte : celui qui joue (ou le maître du jeu) lance le chrono quand il est prêt. */
function CardTimer({ p, tv, speaker, can }) {
  const left = useSeconds(p.timerEnds);
  useEffect(() => { if (speaker && p.timerEnds && left === 0) playSuccess(); }, [left === 0, p.timerEnds]);
  if (!p.sec) return null;
  if (!p.timerEnds) return can ? <button type="button" className="btn btn-ghost w-full" onClick={() => act('timer')}>Lancer le chrono, {p.sec} s</button> : tv ? <p className="text-2xl text-slate-300">Chrono : {p.sec} s</p> : null;
  return <div>{left ? <Chrono endsAt={p.timerEnds} big={tv} /> : <p className={`font-display text-emerald-300 ${tv ? 'text-7xl' : 'text-4xl'}`}>C'est bon !</p>}</div>;
}

/** Les gages qui durent encore : tout le monde les surveille. */
function Running({ p, person, playerId, tv }) {
  if (!p.running?.length) return null;
  return (
    <section className="space-y-2 text-left">
      <h3 className={`font-semibold text-slate-200 ${tv ? 'text-2xl' : 'text-sm'}`}>Gages en cours</h3>
      <ul className={tv ? 'grid grid-cols-2 gap-3' : 'space-y-1.5'}>
        {p.running.map((r) => (
          <li key={r.n} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2">
            <Avatar id={person(r.id).avatar} size={tv ? 'md' : 'sm'} />
            <p className={`flex-1 min-w-0 leading-snug text-slate-200 ${tv ? 'text-xl' : 'text-sm'}`}><b className="text-slate-50">{r.id === playerId ? 'Toi' : person(r.id).pseudo}</b> : {fr(r.text)}</p>
            {!tv && r.id !== playerId && <button type="button" className="btn btn-ghost !min-h-0 shrink-0 !px-3 !py-2 text-sm" title="Il ne le fait plus : un point en moins" onClick={() => act('forgot', { n: r.n })}>Oublié</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** La lumière tourne de joueur en joueur, ralentit, puis s'arrête sur l'élu. */
function Spin({ p }) {
  const ids = p.players.map((x) => x.id);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!p.spinMs) { setI(ids.indexOf(p.playerId)); return undefined; }
    const target = Math.max(0, ids.indexOf(p.playerId));
    const steps = ids.length * Math.max(2, Math.ceil(14 / ids.length)) + target;
    let k = 0; let timer;
    const total = Array.from({ length: steps }, (_, n) => 1 + (n / steps) ** 3 * 6).reduce((a, b) => a + b, 0);
    const next = () => { setI(k % ids.length); if (k >= steps) return; const w = 1 + (k / steps) ** 3 * 6; k += 1; timer = setTimeout(next, ((p.spinMs - 500) * w) / total); };
    next();
    return () => clearTimeout(timer);
  }, [p.turn]);
  return (
    <div className="flex flex-wrap justify-center gap-4 py-4">
      {p.players.map((x, k) => (
        <div key={x.id} className={`flex flex-col items-center gap-1 rounded-2xl p-2 transition ${k === i ? 'bg-token/20 ring-2 ring-token scale-110' : 'opacity-50'}`}><Avatar id={x.avatar} size="lg" /><span className="text-sm">{x.pseudo}</span></div>
      ))}
    </div>
  );
}

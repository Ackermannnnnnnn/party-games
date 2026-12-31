import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { useGameStore } from '../../store/gameStore.js';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { canLead } from '../../lib/lead.js';
import { teamName, teamStyle } from '../../lib/teams.js';
import { playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import { unlockAudio } from '../blindtest/audio.js';
import { fr } from '../../lib/fr.js';
import Avatar from '../../components/Avatar.jsx';
import { DIFF, SHAPES, TimeBar } from './QuizGame.jsx';

const pts = (n) => `${n}\u00a0point${n > 1 ? 's' : ''}`;

function useBuzzer() {
  const { gameState, room, playerId, tv } = useGameStore();
  const p = gameState?.public || {}; const v = gameState?.private || {};
  const names = new Map((p.leaderboard || []).map((x) => [x.playerId, x])); const person = (id) => names.get(id) || room.players.find((x) => x.id === id) || { pseudo: '?' };
  const teams = p.lineup?.n > 0;
  const side = (id) => (teams ? p.lineup.of[id] : id);
  const label = (s) => (teams ? teamName(s) : person(s).pseudo);
  const style = (s) => (teams ? teamStyle(s) : { text: 'text-token', soft: 'bg-white/[0.05] ring-white/15', bg: 'bg-brand' });
  return { p, v, room, playerId, tv, person, teams, side, label, style, master: !!v.ask || (v.gm && p.masterId === playerId), lead: !tv && canLead(room, playerId) };
}

/** Bruitages : la télé s'il y en a une, sinon le téléphone du maître du jeu ; le téléphone de celui qui buzze vibre. */
function useBuzzSounds({ tv, room, playerId }) {
  useEffect(() => {
    const speaker = tv || (playerId === room?.hostId && !room?.screens);
    const on = ({ type, payload }) => {
      if (type === 'buzz') { if (speaker) playTurnChime(); if (payload?.by === playerId) navigator.vibrate?.(150); }
      if (type === 'verdict' && speaker) (payload.ok ? playSuccess : playFail)();
    };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [tv, playerId, room?.hostId, room?.screens]);
}

function Head({ p, tv }) {
  const d = DIFF[p.difficulty] || DIFF[1];
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${tv ? 'text-2xl' : 'text-sm'}`}>
      <span className="flex items-center gap-2 text-slate-300"><span className={`qz-title ${tv ? 'text-5xl' : 'text-2xl'} text-white`}>{p.currentIdx + 1}<span className="text-slate-400">/{p.total}</span></span>{p.categoryLabel}</span>
      <span className="flex items-center gap-2"><span className={d.color}>{d.label}</span><strong className="rounded-full bg-token text-slate-900 px-3 py-0.5">{pts(p.worth)}</strong></span>
    </div>
  );
}

function Options({ list, correct = null, tv }) {
  return (
    <ul className={`grid gap-2 ${tv ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
      {list.map((a, i) => (
        <li key={i} className={`qz-answer qz-a${i} ${correct === null ? '' : i === correct ? 'qz-picked' : 'qz-dim'} !min-h-0 !py-2.5`}>
          <span className="qz-shape" aria-hidden="true">{SHAPES[i]}</span><span className={`flex-1 leading-tight ${tv ? 'text-3xl' : 'text-base'}`}>{a}</span>
        </li>
      ))}
    </ul>
  );
}

const Question = ({ text, tv, image }) => (
  <div className="rounded-2xl bg-white/[0.07] px-4 py-5 text-center">
    {image && <img src={image} alt="" className="mx-auto mb-3 max-h-48 rounded-xl" />}
    <p className={`font-bold leading-snug ${tv ? 'text-5xl' : 'text-2xl'}`} style={{ textWrap: 'balance' }}>{fr(text)}</p>
  </div>
);

/** Le téléphone du maître du jeu : il lit, il juge, il passe à la suite. */
function Master({ x }) {
  const { p, v, person, label, style } = x; const q = v.ask;
  if (p.phase === 'ANSWER') {
    const s = p.buzz.side;
    return (
      <div className="space-y-4">
        <div className={`rounded-2xl px-4 py-4 text-center text-white ${style(s).bg}`}>
          <p className="font-display text-4xl leading-tight">{label(s)}</p>
          {x.teams && <p className="text-lg">{person(p.buzz.by).pseudo} répond</p>}
        </div>
        <TimeBar endsAt={p.phaseEndsAt} totalMs={p.buzzMs} />
        <div className="rounded-2xl bg-white/[0.07] px-4 py-3 text-center"><p className="text-sm text-slate-300">{fr(q.question)}</p><p className="mt-2 text-sm text-slate-400">La bonne réponse</p><p className="font-display text-4xl leading-tight text-emerald-300">{q.answer}</p></div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="rounded-2xl bg-rose-600 text-white font-display !text-3xl !py-6" onClick={() => api.gameAction('judge', { ok: false, no: p.buzz.no })}>Faux</button>
          <button type="button" className="rounded-2xl bg-emerald-600 text-white font-display !text-3xl !py-6" onClick={() => api.gameAction('judge', { ok: true, no: p.buzz.no })}>Juste</button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Question text={q.question} image={q.image} />
      <div className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10 px-4 py-3">
        <p className="text-slate-300">Réponse : <strong className="text-emerald-300 text-xl">{q.answer}</strong></p>
        <p className="mt-1.5 text-sm text-slate-400">Propositions : {q.answers.join(', ')}</p>
      </div>
      {p.reading ? <button type="button" className="btn btn-token w-full !text-xl !py-4" onClick={() => api.gameAction('read')}>C'est lu, lancer le chrono</button> : <TimeBar endsAt={p.phaseEndsAt} totalMs={p.questionMs} />}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost disabled:opacity-40" disabled={p.choices} onClick={() => api.gameAction('choices')}>{p.choices ? 'Choix affichés' : 'Donner les 4 choix'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => api.gameAction('giveUp')}>Personne ne sait, on passe</button>
      </div>
      {!p.choices && p.worth > 1 && <p className="text-center text-sm text-slate-400">Avec les 4 choix, la question ne vaut plus que 1&nbsp;point.</p>}
    </div>
  );
}

function Out({ x }) {
  const { p, label, style, tv } = x;
  if (!p.out?.length) return null;
  return <p className={`text-center ${tv ? 'text-2xl' : 'text-sm'} text-slate-300`}>Déjà trompé : {p.out.map((s, i) => <span key={s} className={style(s).text}>{i ? ', ' : ''}{label(s)}</span>)}</p>;
}

/** Question en cours, vue par un joueur, un spectateur ou la télé. */
function Play({ x }) {
  const { p, v, person, label, style, side, playerId, tv, teams, lead } = x;
  const mine = v.side ?? side(playerId);
  if (p.phase === 'ANSWER') {
    const s = p.buzz.side; const me = p.buzz.by === playerId; const ours = !tv && !v.watching && s === mine;
    return (
      <div className="space-y-4">
        {p.question && <Question text={p.question} image={p.image} tv={tv} />}
        <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className={`rounded-3xl px-4 py-8 text-center text-white ${style(s).bg}`}>
          <Avatar id={person(p.buzz.by).avatar} size={tv ? 'xl' : 'lg'} className="mx-auto" />
          <p className={`mt-3 font-display leading-tight ${tv ? 'text-7xl' : 'text-4xl'}`}>{me ? 'À toi de répondre !' : label(s)}</p>
          <p className={tv ? 'text-3xl mt-2' : 'text-lg mt-1'}>{me ? 'Dis ta réponse à voix haute.' : teams ? `${person(p.buzz.by).pseudo} ${ours ? 'répond pour vous' : 'répond'}` : 'a buzzé'}</p>
        </motion.div>
        <TimeBar endsAt={p.phaseEndsAt} totalMs={p.buzzMs} />
        {p.answers && <Options list={p.answers} tv={tv} />}
        {v.judge && (
          <div className="rounded-2xl bg-white/[0.05] p-3 space-y-3 text-center">
            <p className="text-slate-300">La bonne réponse : <strong className="text-emerald-300 text-xl">{v.answer}</strong></p>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="rounded-xl bg-rose-600 text-white font-semibold text-xl py-4" onClick={() => api.gameAction('judge', { ok: false, no: p.buzz.no })}>Faux</button>
              <button type="button" className="rounded-xl bg-emerald-600 text-white font-semibold text-xl py-4" onClick={() => api.gameAction('judge', { ok: true, no: p.buzz.no })}>Juste</button>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {p.question ? <Question text={p.question} image={p.image} tv={tv} /> : v.locked ? null : (
        <div className="text-center py-2"><p className={`font-display leading-tight ${tv ? 'text-7xl' : 'text-4xl'}`}>Écoute la question</p><p className={`text-slate-300 ${tv ? 'text-3xl mt-3' : 'mt-1'}`}>{person(p.masterId).pseudo} la lit à voix haute.</p></div>
      )}
      {p.answers && <Options list={p.answers} tv={tv} />}
      {p.phaseEndsAt ? <TimeBar endsAt={p.phaseEndsAt} totalMs={p.questionMs} /> : null}
      {!tv && !v.watching && (v.locked ? (
        <div className="rounded-2xl bg-rose-500/10 ring-1 ring-rose-400/40 px-4 py-6 text-center"><p className="font-display text-3xl text-rose-200">Raté</p><p className="text-slate-300">{teams ? 'Ton équipe ne peut' : 'Tu ne peux'} plus buzzer sur cette question.</p></div>
      ) : (
        <div className="flex justify-center py-3">
          <button type="button" aria-label="Buzzer" disabled={!v.canBuzz} onPointerDown={() => { unlockAudio(); api.gameAction('buzz'); }} onClick={() => api.gameAction('buzz')} className="bt-buzzer bz-big" style={teams ? { '--bz': `var(--bz-${mine})` } : undefined}><span className="bt-buzzer-label">BUZZ</span></button>
        </div>
      ))}
      <Out x={x} />
      {lead && !p.masterId && <p className="text-center"><button type="button" className="text-sm text-slate-400 underline" onClick={() => api.gameAction('giveUp')}>Personne ne sait</button></p>}
    </div>
  );
}

function Reveal({ x }) {
  const { p, v, person, label, style, side, tv, teams, lead, playerId, room } = x; const r = p.reveal || {};
  const win = r.by ? side(r.by) : null; const last = p.currentIdx + 1 >= p.total;
  const boss = !tv && playerId === (p.masterId || room.hostId);
  const sides = teams ? [...new Set(Object.values(p.lineup.of))].sort() : (p.leaderboard || []).filter((l) => !l.left).map((l) => l.playerId);
  return (
    <div className="space-y-4">
      <p className={`text-center text-slate-300 ${tv ? 'text-3xl' : ''}`} style={{ textWrap: 'balance' }}>{fr(p.question)}</p>
      <div className="text-center"><p className={`text-slate-400 ${tv ? 'text-2xl' : 'text-sm'}`}>La bonne réponse</p><p className={`font-display leading-tight text-emerald-300 ${tv ? 'text-8xl' : 'text-5xl'}`}>{r.correctAnswer}</p></div>
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`rounded-2xl px-4 py-4 text-center ${r.by ? `text-white ${style(win).bg}` : 'bg-white/[0.05]'}`}>
        <p className={`font-display leading-tight ${tv ? 'text-6xl' : 'text-3xl'}`}>{r.by ? `${label(win)} +${r.points}` : 'Personne n\'a trouvé'}</p>
        {r.by && teams && <p className={tv ? 'text-3xl' : ''}>Bien joué {person(r.by).pseudo} !</p>}
      </motion.div>
      {(r.tried || []).some((t) => !t.ok) && <p className={`text-center text-slate-300 ${tv ? 'text-2xl' : 'text-sm'}`}>{'Se sont trompés\u00a0: '}{r.tried.filter((t) => !t.ok).map((t) => `${person(t.by).pseudo}${t.points ? ` (${t.points})` : ''}`).join(', ')}</p>}
      {!teams && <ol className="space-y-1">{(p.leaderboard || []).slice(0, 6).map((l, i) => <li key={l.playerId} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-1.5"><span className="w-5 text-slate-400">{i + 1}</span><Avatar id={l.avatar} size="xs" /><span className="flex-1 truncate font-semibold">{l.pseudo}</span><strong className="tabular-nums">{l.points}</strong></li>)}</ol>}
      {lead && <button type="button" className="btn btn-token w-full !text-xl !py-4" onClick={() => api.gameAction('next')}>{last ? 'Voir le résultat final' : 'Question suivante'}</button>}
      {boss && (
        <details className="rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3 py-2.5 gm-form">
          <summary className="cursor-pointer text-sm text-slate-300">Erreur d'arbitrage ? Donner les points à quelqu'un d'autre</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {sides.map((s) => <button key={s} type="button" disabled={s === win} className={`rounded-xl px-3 py-2 text-sm font-semibold ring-1 disabled:opacity-40 ${style(s).soft} ${style(s).text}`} onClick={() => api.gameAction('award', { side: s })}>{label(s)}</button>)}
            <button type="button" disabled={win === null} className="rounded-xl px-3 py-2 text-sm font-semibold bg-white/[0.05] ring-1 ring-white/10 disabled:opacity-40" onClick={() => api.gameAction('award', { side: null })}>Personne</button>
          </div>
        </details>
      )}
      {!lead && !tv && !v.watching && p.masterId && <p className="text-center text-sm text-slate-400">{person(p.masterId).pseudo} passe à la question suivante.</p>}
    </div>
  );
}

export default function Buzzer() {
  const x = useBuzzer(); const { p, v, tv } = x;
  useBuzzSounds(x);
  return (
    <div className="space-y-4">
      <Head p={p} tv={tv} />
      {p.phase === 'REVEAL' ? <Reveal x={x} /> : v.ask && !tv ? <><Master x={x} /><Out x={x} /></> : <Play x={x} />}
    </div>
  );
}

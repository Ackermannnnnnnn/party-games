import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playSuccess } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, Ranking, Waiting, useTable, joinNames } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);

export default function QuiDeNousGame() {
  const t = useTable();
  const { p, speaker, tv, isHost } = t;
  useEffect(() => { if (!speaker) return; if (p?.phase === 'RESULT') playSuccess(); if (p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase, p?.n]);
  if (!p) return null;
  if (p.phase === 'GAME_OVER') return <Over {...t} />;
  const q = p.question;
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      <div className="flex items-center justify-between"><p className="text-sm text-slate-400">Question {p.n} sur {p.total}</p>{p.phase === 'VOTE' && <Chrono endsAt={p.endsAt} />}</div>
      <p className={`text-center font-display leading-snug text-slate-50 ${tv ? 'text-5xl' : 'text-3xl'}`}>{q.t === 'qui' ? <><span className="text-token">Qui de nous</span> {q.text}</> : <span className="text-token">Tu préfères…</span>}</p>
      {q.t === 'qui' ? <People {...t} /> : <Two {...t} />}
      {p.phase === 'VOTE' && <Waiting players={p.players} doneIds={p.doneIds} label={tv ? 'Votez sur votre téléphone' : null} />}
      {p.phase === 'RESULT' && p.options.scoring !== 'aucun' && (!p.result.top.length ? <p className="text-center text-slate-300">Aucune majorité, personne ne marque.</p> : p.options.scoring === 'minorite' && <p className="text-center text-slate-300">{p.result.scored.length ? `Un point pour ${joinNames(p.result.scored.map((id) => t.person(id).pseudo))}.` : 'Tout le monde est d\'accord, personne ne marque.'}</p>)}
      {p.phase === 'RESULT' && isHost && <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.n >= p.total ? 'Voir le classement' : 'Question suivante'}</button>}
      <HostLink show={isHost && p.phase === 'VOTE'} onClick={() => act('next')}>Révéler sans attendre</HostLink>
      <HostLink show={isHost && p.phase === 'RESULT'} onClick={() => act('finish')}>Terminer la partie</HostLink>
    </div>
  );
}

const voters = (p, v, person) => Object.entries(p.result?.votes || {}).filter(([, x]) => x === v).map(([id]) => person(id));

function People({ p, priv, person, playerId, tv }) {
  const show = p.phase === 'RESULT';
  const list = p.targets.filter((id) => p.phase === 'RESULT' || p.options.self || id !== playerId).map(person);
  const ordered = show ? [...list].sort((a, b) => (p.result.tally[b.id] || 0) - (p.result.tally[a.id] || 0)) : list;
  return (
    <div className={`grid gap-2 ${tv ? 'grid-cols-5 gap-3' : 'grid-cols-3 sm:grid-cols-4'}`}>
      {ordered.map((x) => {
        const n = p.result?.tally[x.id] || 0;
        const top = show && p.result.top.includes(x.id);
        return (
          <motion.button layout key={x.id} type="button" disabled={show || tv || priv.watching} onClick={() => act('vote', { v: x.id })} aria-pressed={priv.myVote === x.id}
            className={`flex flex-col items-center gap-1.5 rounded-2xl p-2.5 ring-1 transition ${top ? 'bg-token/20 ring-token' : priv.myVote === x.id ? 'bg-brand/30 ring-brand' : 'bg-white/[0.04] ring-white/[0.06]'} ${show && !n ? 'opacity-40' : ''}`}>
            <Avatar id={x.avatar} size={tv || top ? 'lg' : 'md'} />
            <span className={`max-w-full truncate font-semibold ${tv ? 'text-xl' : 'text-sm'}`}>{x.pseudo}{x.id === playerId ? ' (toi)' : ''}</span>
            {show && n > 0 && <><span className="font-display text-2xl text-token leading-none">{n}</span><span className="flex flex-wrap justify-center gap-0.5">{voters(p, x.id, person).map((v) => <Avatar key={v.id} id={v.avatar} size="xs" />)}</span></>}
          </motion.button>
        );
      })}
    </div>
  );
}

function Two({ p, priv, person, tv }) {
  const show = p.phase === 'RESULT';
  const total = Object.values(p.result?.tally || {}).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="grid grid-cols-2 gap-3">
      {['a', 'b'].map((k) => {
        const n = p.result?.tally[k] || 0;
        const top = show && p.result.top.includes(k);
        return (
          <button key={k} type="button" disabled={show || tv || priv.watching} onClick={() => act('vote', { v: k })} aria-pressed={priv.myVote === k}
            className={`relative overflow-hidden rounded-2xl p-4 min-h-[9rem] flex flex-col items-center justify-center gap-2 text-center ring-2 transition ${k === 'a' ? 'bg-sky-500/15' : 'bg-rose-500/15'} ${priv.myVote === k ? 'ring-white' : top ? 'ring-token' : 'ring-transparent'}`}>
            {show && <span className={`absolute inset-x-0 bottom-0 ${k === 'a' ? 'bg-sky-500/30' : 'bg-rose-500/30'}`} style={{ height: `${(100 * n) / total}%` }} aria-hidden="true" />}
            <span className={`relative font-semibold leading-snug text-slate-50 ${tv ? 'text-3xl' : 'text-lg'}`}>{p.question[k]}</span>
            {show && <><span className="relative font-display text-4xl">{Math.round((100 * n) / total)} %</span><span className="relative flex flex-wrap justify-center gap-1">{voters(p, k, person).map((v) => <Avatar key={v.id} id={v.avatar} size="xs" />)}</span></>}
          </button>
        );
      })}
    </div>
  );
}

function Over({ p, playerId, isHost, person }) {
  const top = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score);
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className="font-display text-4xl text-slate-50">{top.length ? `${joinNames(top.map((r) => r.pseudo))} ${p.options.scoring === 'minorite' ? (top.length > 1 ? 'pensent' : 'pense') : top.length > 1 ? 'connaissent' : 'connaît'} ${p.options.scoring === 'minorite' ? 'le moins comme les autres' : 'le mieux le groupe'}` : 'Partie terminée'}</p>
      {p.named.length > 0 && (
        <div>
          <p className="text-slate-400 mb-2">Les plus désignés</p>
          <div className="flex justify-center gap-5">{p.named.map((x) => <div key={x.id} className="flex flex-col items-center gap-1"><Avatar id={person(x.id).avatar} size="lg" /><span className="font-semibold">{person(x.id).pseudo}</span><span className="text-sm text-token">{x.n} fois</span></div>)}</div>
        </div>
      )}
      {p.options.scoring !== 'aucun' && <Ranking rows={p.ranking} playerId={playerId} />}
      <EndButtons isHost={isHost} />
    </div>
  );
}

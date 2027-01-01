import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playFail, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, Ranking, Waiting, useTable, joinNames } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);

/** Le résultat tombe après une courte attente : les petits scores d'abord, le plus désigné en dernier. */
const DRUM = 1.6;

export default function QuiDeNousGame() {
  const t = useTable();
  const { p, speaker, tv, isHost, playerId, person } = t;
  useEffect(() => {
    if (!speaker || !p) return undefined;
    if (p.phase === 'GAME_OVER') playBonus();
    if (p.phase === 'VOTE') playTurnChime();
    if (p.phase !== 'RESULT') return undefined;
    const id = setTimeout(p.result.top.length ? playBonus : playFail, DRUM * 1000);
    return () => clearTimeout(id);
  }, [p?.phase, p?.n]);
  if (!p) return null;
  if (p.phase === 'GAME_OVER') return <Over {...t} />;
  const q = p.question; const show = p.phase === 'RESULT';
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      <div className="flex items-center justify-between"><p className={`text-slate-400 ${tv ? 'text-xl' : 'text-sm'}`}>Question {p.n} sur {p.total}</p>{!show && <Chrono endsAt={p.endsAt} />}</div>
      <p className={`text-center font-display leading-snug text-slate-50 ${tv ? 'text-5xl' : show ? 'text-2xl' : 'text-3xl'}`}>{q.t === 'qui' ? <><span className="text-token">Qui de nous</span> {q.text}</> : <span className="text-token">Tu préfères…</span>}</p>
      {q.t === 'prefere' ? <Two {...t} /> : show ? <Verdict key={`verdict${p.n}`} {...t} /> : <People {...t} />}
      {!show && <Waiting players={p.players} doneIds={p.doneIds} label={tv ? <span className="text-2xl text-token font-semibold">Votez sur votre téléphone</span> : null} />}
      {show && p.options.scoring !== 'aucun' && <motion.div key={`points${p.n}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: DRUM + 0.5 }}><Points p={p} playerId={playerId} person={person} tv={tv} /></motion.div>}
      {show && isHost && <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.n >= p.total ? 'Voir le classement' : 'Question suivante'}</button>}
      <HostLink show={isHost && !show} onClick={() => act('next')}>Révéler sans attendre</HostLink>
      <HostLink show={isHost && show && p.n < p.total} onClick={() => act('finish')}>Terminer la partie</HostLink>
    </div>
  );
}

function Points({ p, playerId, person, tv }) {
  const { top, scored, tie } = p.result;
  const size = tv ? 'text-2xl' : '';
  if (!top.length) return <p className={`text-center text-slate-300 ${size}`}>{tie ? 'Moitié-moitié ! Personne ne marque.' : 'Aucune majorité, personne ne marque.'}</p>;
  if (scored.includes(playerId)) return <p className="text-center text-xl font-semibold text-emerald-300">+1 pour toi</p>;
  if (p.options.scoring === 'minorite') return <p className={`text-center text-slate-300 ${size}`}>{scored.length ? `Un point pour ${joinNames(scored.map((id) => person(id).pseudo))}.` : 'Tout le monde a voté pareil : personne ne marque.'}</p>;
  return tv ? <p className="text-center text-2xl text-emerald-300">+1 pour {scored.length === Object.keys(p.result.votes).length && scored.length > 1 ? 'tout le monde' : joinNames(scored.map((id) => person(id).pseudo))}</p> : null;
}

const voters = (p, v, person) => Object.entries(p.result?.votes || {}).filter(([, x]) => x === v).map(([id]) => person(id));
const votes = (n) => `${n} voix`;

function People({ p, priv, person, playerId, tv }) {
  const list = p.targets.filter((id) => p.options.self || id !== playerId).map(person);
  return (
    <div className={`grid gap-2 ${tv ? 'grid-cols-5 gap-3' : list.length > 9 ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-4'}`}>
      {list.map((x) => (
        <button key={x.id} type="button" disabled={tv || priv.watching} onClick={() => act('vote', { v: x.id })} aria-pressed={priv.myVote === x.id}
          className={`flex flex-col items-center gap-1.5 rounded-2xl p-2.5 ring-1 transition ${priv.myVote === x.id ? 'bg-brand/30 ring-brand' : 'bg-white/[0.04] ring-white/[0.06]'}`}>
          <Avatar id={x.avatar} size={tv ? 'lg' : 'md'} />
          <span className={`max-w-full truncate font-semibold ${tv ? 'text-xl' : 'text-sm'}`}>{x.pseudo}{x.id === playerId ? ' (toi)' : ''}</span>
        </button>
      ))}
    </div>
  );
}

/** Le plus désigné en grand, les autres en dessous. Tout tient sur l'écran d'un téléphone. */
function Verdict({ p, person, playerId, tv }) {
  const { tally, top } = p.result;
  const rest = Object.keys(tally).filter((id) => !top.includes(id)).sort((a, b) => tally[b] - tally[a]);
  const Names = ({ id }) => voters(p, id, person).map((v) => <span key={v.id} className="inline-flex items-center gap-1"><Avatar id={v.avatar} size="xs" />{v.pseudo}</span>);
  if (!Object.keys(tally).length) return <p className="text-center text-slate-300">Personne n'a voté.</p>;
  return (
    <div className={tv && top.length && rest.length ? 'grid grid-cols-2 gap-6 items-center' : 'space-y-4'}>
      {top.length > 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: DRUM, type: 'spring', stiffness: 260, damping: 18 }} className={`grid gap-3 ${top.length > 1 ? 'grid-cols-2' : ''}`}>
          {top.map((id) => (
            <div key={id} className="flex flex-col items-center gap-1.5 rounded-2xl bg-token/15 ring-1 ring-token px-3 py-4 text-center">
              <Avatar id={person(id).avatar} size={tv && top.length === 1 ? 'xl' : 'lg'} />
              <p className={`font-display text-slate-50 ${tv ? 'text-5xl' : 'text-3xl'}`}>{id === playerId ? 'Toi !' : `${person(id).pseudo} !`}</p>
              <p className={`font-semibold text-token ${tv ? 'text-2xl' : ''}`}>{votes(tally[id])}</p>
              {p.options.open && <div className={`flex flex-wrap justify-center gap-x-2.5 gap-y-1 text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}><Names id={id} /></div>}
            </div>
          ))}
        </motion.div>
      )}
      {rest.length > 0 && (
        <ul className={`space-y-1.5 ${tv ? 'text-xl' : 'text-sm'}`}>
          {rest.map((id, i) => (
            <motion.li key={id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.max(0, DRUM - 0.35 * (i + 1)) }} className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] px-3 py-2">
              <Avatar id={person(id).avatar} size={tv ? 'sm' : 'xs'} />
              <span className="font-semibold">{id === playerId ? 'Toi' : person(id).pseudo}</span>
              <span className="text-token font-semibold shrink-0">{votes(tally[id])}</span>
              {p.options.open && <span className="flex-1 min-w-0 flex flex-wrap justify-end gap-x-2 text-slate-400"><Names id={id} /></span>}
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Two({ p, priv, person, tv }) {
  const show = p.phase === 'RESULT';
  const total = Object.values(p.result?.tally || {}).reduce((a, b) => a + b, 0) || 1;
  const late = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { delay: DRUM, duration: 0.3 } };
  return (
    <div className="grid grid-cols-2 gap-3">
      {['a', 'b'].map((k) => {
        const n = p.result?.tally[k] || 0;
        const top = show && p.result.top.includes(k);
        return (
          <button key={k + p.n} type="button" disabled={show || tv || priv.watching} onClick={() => act('vote', { v: k })} aria-pressed={priv.myVote === k}
            className={`relative overflow-hidden rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-center ring-2 transition ${tv ? 'min-h-[15rem]' : 'min-h-[11rem]'} ${k === 'a' ? 'bg-sky-500/15' : 'bg-rose-500/15'} ${priv.myVote === k ? 'ring-white' : top ? 'ring-token' : 'ring-transparent'}`}>
            {show && <motion.span initial={{ height: '0%' }} animate={{ height: `${(100 * n) / total}%` }} transition={{ duration: DRUM, ease: 'easeInOut' }} className={`absolute inset-x-0 bottom-0 ${k === 'a' ? 'bg-sky-500/30' : 'bg-rose-500/30'}`} aria-hidden="true" />}
            <span className={`relative font-semibold leading-snug text-slate-50 ${tv ? 'text-4xl' : 'text-lg'}`}>{p.question[k]}</span>
            {show ? <motion.span {...late} className="relative space-y-2"><span className={`block font-display ${tv ? 'text-6xl' : 'text-4xl'}`}>{Math.round((100 * n) / total)} %</span><span className={`flex flex-wrap justify-center gap-x-2 gap-y-1 ${tv ? 'text-xl' : 'text-xs'}`}>{voters(p, k, person).map((v) => <span key={v.id} className="inline-flex items-center gap-1"><Avatar id={v.avatar} size="xs" />{v.pseudo}</span>)}</span></motion.span>
              : priv.myVote === k && <span className="relative text-sm text-slate-200">ton choix</span>}
          </button>
        );
      })}
    </div>
  );
}

function Over({ p, playerId, isHost, person, tv }) {
  const top = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score);
  const pair = (x) => joinNames(x.ids.map((id) => person(id).pseudo));
  const titles = (id) => p.titles?.find((t) => t.id === id)?.list || [];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className={`font-display text-slate-50 ${tv ? 'text-5xl' : 'text-3xl'}`}>{top.length ? `${joinNames(top.map((r) => r.pseudo))} ${p.options.scoring === 'minorite' ? (top.length > 1 ? 'pensent' : 'pense') : top.length > 1 ? 'connaissent' : 'connaît'} ${p.options.scoring === 'minorite' ? 'le moins comme les autres' : 'le mieux la bande'} !` : 'Partie terminée'}</p>
      {p.named.length > 0 && <p className={`text-slate-400 ${tv ? 'text-xl' : 'text-sm'}`}>Les plus désignés</p>}
      {p.named.length > 0 && (
        <div className={`grid gap-2 text-left ${tv ? 'grid-cols-3 gap-4' : ''}`}>
          {p.named.map((x) => (
            <div key={x.id} className="flex items-start gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5">
              <Avatar id={person(x.id).avatar} size="md" />
              <div className="min-w-0">
                <p className={`font-semibold text-slate-50 ${tv ? 'text-2xl' : ''}`}>{person(x.id).pseudo}<span className="ml-2 font-normal text-token">{x.n} fois</span></p>
                <ul className={`text-slate-300 ${tv ? 'text-lg' : 'text-sm'}`}>{titles(x.id).slice(0, 2).map((w) => <li key={w}>… {w.replace(/\s*\?$/, '')}</li>)}</ul>
              </div>
            </div>
          ))}
        </div>
      )}
      {(p.twins || p.foes) && (
        <div className={`grid gap-1 text-slate-200 ${tv ? 'text-2xl' : ''}`}>
          {p.twins && <p>👯 Sur la même longueur d'onde : <strong className="text-token">{pair(p.twins)}</strong>, <span className="whitespace-nowrap">{p.twins.same} votes identiques</span></p>}
          {p.foes && <p>🥊 Rarement d'accord : <strong className="text-token">{pair(p.foes)}</strong>, <span className="whitespace-nowrap">{p.foes.same} vote{p.foes.same > 1 ? 's' : ''} sur {p.foes.n}</span></p>}
        </div>
      )}
      {p.options.scoring !== 'aucun' && <Ranking rows={p.ranking} playerId={playerId} />}
      <EndButtons isHost={isHost} />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, Ranking, Waiting, useTable, joinNames } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);

export default function BluffGame() {
  const t = useTable();
  const { p, priv, speaker, tv } = t;
  useEffect(() => {
    if (!p) return;
    if (p.phase === 'VOTE' && speaker) playTurnChime();
    if (p.phase === 'REVEAL' && !tv && priv.myVote !== null) { if (p.choices[priv.myVote]?.truth) playSuccess(); else playFail(); }
    if (p.phase === 'GAME_OVER' && speaker) playBonus();
  }, [p?.phase, p?.round]);
  if (!p) return null;
  if (p.phase === 'GAME_OVER') return <Over {...t} />;
  const View = { WRITE: Write, VOTE: Vote, REVEAL: Reveal }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      <div className="flex items-center justify-between"><p className="text-sm text-slate-400">Question {p.round} sur {p.rounds}</p>{p.phase !== 'REVEAL' && <Chrono endsAt={p.endsAt} />}</div>
      <Sentence p={p} tv={tv} />
      <View {...t} />
    </div>
  );
}

function Sentence({ p, tv }) {
  const [a, b] = p.text.split('___');
  return (
    <p className={`text-center font-display leading-snug text-slate-50 ${tv ? 'text-4xl' : 'text-2xl sm:text-3xl'}`}>
      {a}{p.answer ? <span className="text-token">{p.answer}</span> : <span className="inline-block align-baseline w-28 border-b-4 border-token" aria-label="mot manquant" />}{b}
    </p>
  );
}

function Write({ p, priv, isHost, tv }) {
  const [text, setText] = useState('');
  useEffect(() => { setText(priv.myLie || ''); }, [p.round]);
  return (
    <>
      {tv ? <p className="text-center text-2xl text-token font-semibold">Inventez une fausse réponse crédible sur votre téléphone</p> : priv.myLie ? (
        <div className="text-center space-y-2"><p className="text-slate-300">Ton bluff</p><p className="font-display text-3xl text-emerald-300">{priv.myLie}</p><button type="button" className="text-sm text-slate-300 underline" onClick={() => act('edit')}>Modifier</button></div>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act('lie', { text }); }}>
          <label htmlFor="lie" className="block text-center text-slate-300">Invente une fausse réponse que les autres pourront croire</label>
          <div className="flex gap-2">
            <input id="lie" value={text} onChange={(e) => setText(e.target.value.slice(0, 60))} autoComplete="off" enterKeyHint="send" placeholder="Ton bluff" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-lg outline-none" />
            <button className="btn btn-token" disabled={!text.trim()}>Valider</button>
          </div>
        </form>
      )}
      <Waiting players={p.players} doneIds={p.doneIds} />
      <HostLink show={isHost} onClick={() => act('next')}>Passer au vote sans attendre</HostLink>
    </>
  );
}

function Vote({ p, priv, isHost, tv }) {
  const voted = priv.myVote !== null && priv.myVote !== undefined;
  return (
    <>
      <p className={`text-center text-slate-300 ${tv ? 'text-2xl' : ''}`}>{tv ? 'Quelle est la vraie réponse ? Votez sur votre téléphone.' : voted ? 'Vote enregistré.' : 'Quelle est la vraie réponse ?'}</p>
      <div className={`grid gap-2 ${tv ? 'grid-cols-2 gap-3' : 'sm:grid-cols-2'}`}>
        {p.choices.map((c, i) => (
          <button key={i} type="button" disabled={tv || voted || priv.watching || priv.mine === i || priv.mates?.includes(i)} onClick={() => act('vote', { i })}
            className={`rounded-xl px-4 py-3 text-left font-semibold ring-1 transition ${tv ? 'text-2xl' : 'text-lg'} ${priv.myVote === i ? 'bg-brand text-white ring-brand' : 'bg-white/[0.05] ring-white/10 text-slate-100'} ${priv.mine === i || priv.mates?.includes(i) ? 'opacity-50' : ''}`}>
            {c.text}{priv.mine === i && <span className="block text-xs font-normal text-slate-400">ton bluff</span>}{priv.mates?.includes(i) && <span className="block text-xs font-normal text-slate-400">bluff de ton équipe</span>}
          </button>
        ))}
      </div>
      <Waiting players={p.players} doneIds={p.doneIds} />
      <HostLink show={isHost} onClick={() => act('next')}>Révéler sans attendre</HostLink>
    </>
  );
}

function Reveal({ p, playerId, person, isHost, tv }) {
  // les bluffs d'abord, la vérité en dernier
  const list = [...p.choices].sort((a, b) => a.truth - b.truth || a.votes.length - b.votes.length);
  const Faces = ({ ids }) => <span className="flex flex-wrap items-center gap-1.5">{ids.map((id) => <span key={id} className="flex items-center gap-1 text-sm"><Avatar id={person(id).avatar} size="xs" />{person(id).pseudo}</span>)}</span>;
  return (
    <>
      <ul className={`grid gap-2 ${tv ? 'grid-cols-2' : ''}`}>
        {list.map((c, i) => (
          <motion.li key={c.text} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.45 }}
            className={`rounded-xl px-4 py-3 ring-1 ${c.truth ? 'bg-emerald-500/20 ring-emerald-400/60' : 'bg-white/[0.04] ring-white/10'}`}>
            <p className={`font-semibold ${tv ? 'text-2xl' : 'text-lg'} ${c.truth ? 'text-emerald-200' : 'text-slate-100'}`}>{c.truth ? '✓ ' : ''}{c.text}</p>
            {!c.truth && <div className="text-xs text-slate-400 mt-0.5">{c.by.length ? <>Bluff de {joinNames(c.by.map((id) => person(id).pseudo))}</> : 'Fausse piste du jeu'}</div>}
            {c.votes.length > 0 && <div className="mt-1.5"><Faces ids={c.votes} /></div>}
          </motion.li>
        ))}
      </ul>
      {p.gains[playerId] ? <p className="text-center text-xl font-semibold text-emerald-300">+{p.gains[playerId]} pour toi</p> : null}
      <Ranking rows={p.ranking.slice(0, tv ? 5 : 20)} playerId={playerId} />
      {isHost ? <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.round >= p.rounds ? 'Voir le classement' : 'Question suivante'}</button> : !tv && <p className="text-center text-sm text-slate-400">Le maître du jeu lance la suite.</p>}
    </>
  );
}

function Over({ p, playerId, isHost, person }) {
  const top = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score);
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className="font-display text-5xl text-slate-50">{p.lineup ? 'Les points de chacun' : top.length ? `${joinNames(top.map((r) => r.pseudo))} ${top.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      {p.bestLiar && <p className="text-lg text-slate-200">🤥 Meilleur menteur : <strong className="text-token">{person(p.bestLiar.id).pseudo}</strong>, {p.bestLiar.n} piégé{p.bestLiar.n > 1 ? 's' : ''}</p>}
      <Ranking rows={p.ranking} playerId={playerId} />
      <EndButtons isHost={isHost} />
    </div>
  );
}

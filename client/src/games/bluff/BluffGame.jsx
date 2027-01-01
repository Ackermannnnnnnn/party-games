import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { Chrono, EndButtons, HostLink, Ranking, Waiting, useTable, joinNames } from '../kit/kit.jsx';

const act = (type, payload) => api.gameAction(type, payload);
// Tout en capitales : ni les majuscules ni les noms propres ne trahissent la vraie réponse.
const CAPS = 'uppercase break-words';

export default function BluffGame() {
  const t = useTable();
  const { p, priv, speaker, tv, playerId } = t;
  useEffect(() => {
    if (!p) return;
    if (p.phase === 'VOTE' && speaker) playTurnChime();
    if (p.phase === 'REVEAL' && p.spot && speaker) playFail(); // quelqu'un s'est fait avoir
    if (p.phase === 'REVEAL' && p.shown) { if (speaker) playBonus(); else if (!tv && p.choices[priv.myVote]?.truth) playSuccess(); }
    if (p.phase === 'GAME_OVER' && speaker) playBonus();
  }, [p?.phase, p?.round, p?.step]);
  if (!p) return null;
  if (p.phase === 'GAME_OVER') return <Over {...t} />;
  const View = { WRITE: Write, VOTE: Vote, REVEAL: p.shown ? Recap : Unmask }[p.phase];
  return (
    <div className="card !p-4 sm:!p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className={`text-slate-400 ${tv ? 'text-xl' : 'text-sm'}`}>Question {p.round} sur {p.rounds}{p.factor > 1 && <strong className="ml-2 text-token">Points doublés !</strong>}</p>
        {p.phase !== 'REVEAL' && <Chrono endsAt={p.endsAt} />}
      </div>
      <Sentence text={p.text} answer={p.answer} tv={tv} />
      <View key={playerId} {...t} />
    </div>
  );
}

function Sentence({ text, answer, tv }) {
  const [a, b] = text.split('___');
  return (
    <p className={`text-center font-display leading-snug text-slate-50 ${tv ? 'text-5xl' : 'text-2xl sm:text-3xl'}`}>
      {a}{answer ? <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} className="text-token">{answer}</motion.span> : <span className="inline-block align-baseline w-28 border-b-4 border-token" aria-label="mot manquant" />}{b}
    </p>
  );
}

/** Ceux qu'on attend encore : leurs noms, quand il n'en reste que quelques-uns. */
function Missing({ p, tv }) {
  const left = p.players.filter((x) => x.here !== false && !p.doneIds.includes(x.id));
  return <Waiting players={p.players} doneIds={p.doneIds} label={left.length && left.length <= 3 && p.doneIds.length ? <span className={tv ? 'text-2xl' : ''}>On attend {joinNames(left.map((x) => x.pseudo))}.</span> : null} />;
}

function Write({ p, priv, isHost, tv }) {
  const [text, setText] = useState('');
  useEffect(() => { setText(priv.myLie || ''); }, [p.round]);
  return (
    <>
      {tv ? <p className="text-center text-3xl text-token font-semibold">Inventez une fausse réponse crédible sur votre téléphone</p> : priv.watching ? null : priv.myLie ? (
        <div className="text-center space-y-2"><p className="text-slate-300">Ton bluff</p><p className={`font-display text-3xl text-emerald-300 ${CAPS}`}>{priv.myLie}</p><button type="button" className="text-sm text-slate-300 underline" onClick={() => act('edit')}>Modifier</button></div>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act('lie', { text }); }}>
          <label htmlFor="lie" className="block text-center text-slate-300">Dans ce genre-là : « {p.example} »</label>
          <div className="flex gap-2">
            <input id="lie" value={text} onChange={(e) => setText(e.target.value.slice(0, 60))} autoComplete="off" autoCapitalize="none" enterKeyHint="send" placeholder="Ton bluff" className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-lg text-slate-50" />
            <button className="btn btn-token" disabled={!text.trim()}>Valider</button>
          </div>
        </form>
      )}
      <Missing p={p} tv={tv} />
      <HostLink show={isHost} onClick={() => act('next')}>Passer au vote sans attendre</HostLink>
    </>
  );
}

function Vote({ p, priv, isHost, tv }) {
  const voted = priv.myVote !== null && priv.myVote !== undefined;
  const many = p.choices.length > 6;
  const short = many && p.choices.every((c) => c.text.length <= 20); // tout tient sur l'écran, sans faire défiler
  return (
    <>
      {tv && <p className="text-center text-3xl text-token font-semibold">Une seule est vraie. Votez sur votre téléphone.</p>}
      <div className={`grid ${tv ? `gap-3 ${p.choices.length > 8 ? 'grid-cols-3' : 'grid-cols-2'}` : `gap-2 ${short ? 'grid-cols-2' : 'sm:grid-cols-2'}`}`}>
        {p.choices.map((c, i) => (
          <button key={i} type="button" disabled={tv || voted || priv.watching || priv.mine === i || priv.mates?.includes(i)} onClick={() => act('vote', { i })}
            className={`rounded-xl text-left font-semibold ring-1 transition ${CAPS} ${tv ? 'px-4 py-3 text-2xl' : short ? 'px-3 py-2.5 text-[15px] leading-tight min-h-[3.5rem]' : many ? 'px-4 py-2.5' : 'px-4 py-3 text-lg'} ${priv.myVote === i ? 'bg-brand text-white ring-brand' : 'bg-white/[0.05] ring-white/10 text-slate-100'} ${priv.mine === i || priv.mates?.includes(i) ? 'opacity-50' : ''}`}>
            {c.text}{priv.authors && <span className={`block text-xs font-normal normal-case ${priv.authors[i].startsWith('LA ') ? 'text-emerald-300' : 'text-slate-400'}`}>{priv.authors[i]}</span>}{priv.mine === i && <span className="block text-xs font-normal normal-case text-slate-400">ton bluff</span>}{priv.mates?.includes(i) && <span className="block text-xs font-normal normal-case text-slate-400">bluff de ton équipe</span>}
          </button>
        ))}
      </div>
      <Missing p={p} tv={tv} />
      <HostLink show={isHost} onClick={() => act('next')}>Révéler sans attendre</HostLink>
    </>
  );
}

function Faces({ ids, person, big }) {
  return <span className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 ${big ? 'text-2xl' : 'text-sm'}`}>{ids.map((id) => <span key={id} className="flex items-center gap-1.5"><Avatar id={person(id).avatar} size={big ? 'sm' : 'xs'} />{person(id).pseudo}</span>)}</span>;
}

/** Un bluff à la fois : qui y a cru, puis qui l'a écrit. */
function Unmask({ p, playerId, person, isHost, tv }) {
  const c = p.spot;
  return (
    <>
      {!c ? <p className={`text-center text-slate-200 ${tv ? 'text-4xl' : 'text-xl'}`}>Qui s'est fait avoir ?</p> : (
        <motion.div key={p.step} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} className={`rounded-2xl bg-white/[0.05] ring-1 ring-white/10 text-center space-y-3 ${tv ? 'p-8 mx-auto max-w-4xl' : 'p-5'}`}>
          <p className={`font-display text-slate-50 ${CAPS} ${tv ? 'text-6xl' : 'text-3xl'}`}>{c.text}</p>
          <Faces ids={c.votes} person={person} big />
          <p className={`text-slate-300 ${tv ? 'text-2xl' : ''}`}>{c.votes.length === 1 && c.votes[0] === playerId ? 'Tu y as cru !' : c.votes.length > 1 ? 'y ont cru !' : 'y a cru !'}</p>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2 }} className={`font-display text-rose-300 ${tv ? 'text-4xl' : 'text-2xl'}`}>
            {c.by.includes(playerId) ? 'C\'est ton bluff !' : c.by.length ? `Un bluff de ${joinNames(c.by.map((id) => person(id).pseudo))} !` : 'Une fausse piste du jeu !'}
          </motion.p>
        </motion.div>
      )}
      <div className="flex justify-center gap-1.5" aria-hidden="true">{Array.from({ length: p.steps + 1 }, (_, i) => <span key={i} className={`h-2 rounded-full ${i < p.step ? 'w-5 bg-rose-300' : i === p.steps ? 'w-2 bg-emerald-400' : 'w-2 bg-white/20'}`} />)}</div>
      <HostLink show={isHost} onClick={() => act('next')}>Montrer la vérité tout de suite</HostLink>
    </>
  );
}

function Recap({ p, playerId, person, isHost, tv }) {
  const truth = p.choices.find((c) => c.truth);
  const lies = p.choices.filter((c) => !c.truth).sort((a, b) => b.votes.length - a.votes.length);
  return (
    <>
      <div className={`rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/50 px-4 py-3 text-center text-emerald-100 space-y-1.5 ${tv ? 'text-2xl' : ''}`}>
        {truth.votes.length ? <><p>{truth.votes.length > 1 ? 'Ils ont trouvé la vérité' : 'A trouvé la vérité'}</p><Faces ids={truth.votes} person={person} big /></> : <p>Personne n'a trouvé la vérité !</p>}
      </div>
      {p.gains[playerId] ? <p className="text-center text-xl font-semibold text-emerald-300">+{p.gains[playerId]} pour toi</p> : null}
      {isHost ? <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.round >= p.rounds ? 'Voir le classement' : 'Question suivante'}</button> : !tv && <p className="text-center text-sm text-slate-400">Le maître du jeu lance la suite.</p>}
      <ul className={`grid gap-1.5 ${tv ? 'grid-cols-2 gap-x-6 text-xl' : 'text-sm'}`}>
        {lies.map((c) => (
          <li key={c.text} className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-1.5">
            <span className={`min-w-0 font-semibold text-slate-100 ${CAPS}`}>{c.text}</span>
            <span className="shrink-0 max-w-[55%] text-right text-slate-400">{c.by.length ? joinNames(c.by.map((id) => person(id).pseudo)) : 'le jeu'}{c.votes.length > 0 && <strong className="ml-2 text-rose-300">{c.votes.length} piégé{c.votes.length > 1 ? 's' : ''}</strong>}</span>
          </li>
        ))}
      </ul>
      <Ranking rows={p.ranking.slice(0, tv ? 6 : 20)} playerId={playerId} />
    </>
  );
}

function Over({ p, playerId, isHost, person, tv }) {
  const top = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score);
  const names = (ids) => joinNames(ids.map((id) => person(id).pseudo));
  const big = tv ? 'text-2xl' : 'text-lg';
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className={`font-display text-slate-50 ${p.lineup ? 'text-3xl' : 'text-5xl'}`}>{p.lineup ? 'Les points de chacun' : top.length ? `${joinNames(top.map((r) => r.pseudo))} ${top.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      {p.best && (
        <div className="mx-auto max-w-2xl rounded-2xl bg-white/[0.05] ring-1 ring-white/10 px-4 py-3">
          <p className="text-sm text-slate-400">Le bluff de la partie, par {names(p.best.by)} : {p.best.n} piégé{p.best.n > 1 ? 's' : ''}</p>
          <p className={`font-display text-slate-50 ${tv ? 'text-3xl' : 'text-xl'}`}>{p.best.sentence.split('___')[0]}<span className="text-rose-300">{p.best.text}</span>{p.best.sentence.split('___')[1]}</p>
        </div>
      )}
      <div className={`grid gap-1 ${big} text-slate-200`}>
        {p.liars && <p>🤥 Roi du mensonge : <strong className="text-token">{names(p.liars.ids)}</strong>, <span className="whitespace-nowrap">{p.liars.n} piégé{p.liars.n > 1 ? 's' : ''}</span></p>}
        {p.finders && <p>🔎 Flair de détective : <strong className="text-token">{names(p.finders.ids)}</strong>, <span className="whitespace-nowrap">{p.finders.n} vérité{p.finders.n > 1 ? 's' : ''}</span></p>}
      </div>
      <Ranking rows={p.ranking} playerId={playerId} />
      <EndButtons isHost={isHost} />
    </div>
  );
}

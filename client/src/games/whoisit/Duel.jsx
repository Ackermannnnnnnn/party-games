import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Avatar, { AvatarFace } from '../../components/Avatar.jsx';
import { useTable, Chrono, EndButtons } from '../kit/kit.jsx';
import { fr, plural } from '../../lib/fr.js';
import { playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import { Board, charName, Face, send } from './bricks.jsx';
import { ANSWER_LABEL, ANSWER_STYLE } from './data.js';

const SIDE = {
  A: { name: 'Équipe rouge', of: 'de l\'équipe rouge', text: 'text-rose-300', ring: 'ring-rose-400/50', dot: 'bg-rose-400' },
  B: { name: 'Équipe bleue', of: 'de l\'équipe bleue', text: 'text-sky-300', ring: 'ring-sky-400/50', dot: 'bg-sky-400' },
};
const other = (s) => (s === 'A' ? 'B' : 'A');
const TINT = { yes: 'bg-emerald-600 hover:bg-emerald-500', no: 'bg-rose-600 hover:bg-rose-500' };

/** Deux camps, un plateau de visages, un personnage caché chacun. */
export default function Duel({ p, priv, person, isHost }) {
  const { tv, speaker, playerId } = useTable();
  const sides = useSides(p, person);
  const last = [...p.log].reverse().find((e) => (e.t === 'q' || e.t === 'guess' || e.t === 'time') && e.round === p.round);
  useNoises(p, priv, last, speaker, playerId);
  if (p.phase === 'RESULT') return <RoundEnd p={p} sides={sides} tv={tv} isHost={isHost} />;
  const props = { p, priv, person, sides, last };
  return tv ? <DuelTv {...props} /> : <DuelPhone {...props} isHost={isHost} />;
}

function useSides(p, person) {
  return Object.fromEntries(['A', 'B'].map((k) => {
    const solo = p.sides[k].members.length === 1 && !p.lineup;
    const who = person(p.sides[k].members[0]).pseudo;
    return [k, { ...SIDE[k], ...p.sides[k], solo, ...(solo ? { name: who, of: fr(`de ${who}`) } : {}) }];
  }));
}

/** Un seul appareil fait les bruits de la partie ; le téléphone de celui qui joue le prévient. */
function useNoises(p, priv, last, speaker, playerId) {
  useEffect(() => { if (speaker && last?.t === 'guess') (last.ok ? playSuccess : playFail)(); }, [last?.at]);
  useEffect(() => { if (p.phase === 'PLAY' && p.sides[p.turnId]?.asker === playerId) playTurnChime(); }, [p.turnId, p.round, p.phase, p.sides[p.turnId]?.asker]);
}

// ───────────────────────── Sur le téléphone ─────────────────────────
function DuelPhone({ p, priv, person, sides, last, isHost }) {
  const mine = priv.side;
  const asker = person(sides[p.turnId].asker);
  const canPlay = priv.canAsk && p.phase === 'PLAY';
  const [step, setStep] = useState(null); // 'name' : on montre un visage ; un personnage : on confirme
  const [list, setList] = useState(false);
  useEffect(() => { setStep(null); setList(false); }, [p.turnId, p.phase, p.round]);
  const picking = canPlay && step !== null;
  const chosen = picking && step !== 'name' ? step : null;
  return (
    <div className="space-y-3">
      {!p.lineup && <Strip p={p} sides={sides} mine={mine} />}
      <div className="flex items-center gap-3">
        {priv.mySecret ? (
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <AvatarFace id={priv.mySecret} className="w-11 h-11 text-xl shrink-0" />
            <p className="min-w-0 leading-tight"><span className="block text-xs text-slate-400">{sides[mine].solo ? 'Ton personnage' : 'Votre personnage'}, à cacher</span><b className="block truncate text-slate-50">{charName(priv.mySecret)}</b></p>
          </div>
        ) : <p className="flex-1 text-sm text-slate-300">Les deux personnages cachés sont sur le plateau.</p>}
        {p.endsAt && <Chrono endsAt={p.endsAt} />}
      </div>

      {last && <LastPlay e={last} person={person} sides={sides} p={p} />}
      {priv.canFix && last?.t === 'q' && (
        <p className="flex items-center gap-4 text-sm text-slate-300">
          Une erreur ?
          <button type="button" className="underline text-slate-100" style={{ minHeight: 0 }} onClick={() => send('fix')}>C'était {last.answer === 'yes' ? 'non' : 'oui'}</button>
          <button type="button" className="underline text-slate-100" style={{ minHeight: 0 }} onClick={() => send('fix', { cancel: true })}>Annuler</button>
        </p>
      )}

      <Board board={p.board} flips={priv.flips} mark={chosen} picking={picking}
        onPick={(id) => setStep(id)}
        onFlip={mine ? (id) => send('flip', { charId: id, down: !(priv.flips || []).includes(id) }) : undefined}
        hint={picking ? 'Touche le personnage que tu proposes.' : mine ? `Touche un visage pour l'abaisser. ${plural(sides[mine].up, 'visage')} debout chez vous, ${sides[other(mine)].up} en face.` : `Encore debout : ${sides.A.up} ${sides.A.solo ? `chez ${sides.A.name}` : 'chez les rouges'}, ${sides.B.up} ${sides.B.solo ? `chez ${sides.B.name}` : 'chez les bleus'}.`} />

      <div className="sticky bottom-2 z-20 space-y-2 empty:hidden">
        {canPlay && !picking && (
          <Dock>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost !px-1 !text-[15px] whitespace-nowrap bg-slate-800" onClick={() => setList(true)}>{p.options.oral ? 'Idées de questions' : 'Poser une question'}</button>
              <button type="button" className="btn btn-primary !px-1 !text-[15px] whitespace-nowrap" onClick={() => setStep('name')}>Proposer un nom</button>
            </div>
          </Dock>
        )}
        {picking && (
          <Dock>
            {chosen && <p className="text-center text-slate-100">C'est <b>{charName(chosen)}</b> ? <span className="text-slate-300">{p.options.wrongGuess === 'lose' ? 'Si c\'est faux, la manche est perdue.' : 'Si c\'est faux, le tour est perdu.'}</span></p>}
            <div className={`grid gap-2 ${chosen ? 'grid-cols-2' : ''}`}>
              <button type="button" className="btn btn-ghost bg-slate-800" onClick={() => setStep(null)}>Annuler</button>
              {chosen && <button type="button" className="btn btn-primary" onClick={() => { send('guess', { charId: chosen }); setStep(null); }}>Oui, c'est lui</button>}
            </div>
          </Dock>
        )}
        {priv.canAnswer && <Answers p={p} asker={asker} watching={!mine} target={sides[other(p.turnId)]} />}
      </div>
      <History p={p} person={person} />
      {isHost && <p className="text-center"><button type="button" onClick={() => send('skip')} className="text-sm text-slate-400 underline" style={{ minHeight: 0 }}>{fr(`Passer le tour de ${asker.pseudo}`)}</button></p>}
      <AnimatePresence>{list && canPlay && <Questions p={p} useful={priv.useful} onClose={() => setList(false)} />}</AnimatePresence>
    </div>
  );
}

const Dock = ({ children }) => <div className="rounded-2xl bg-slate-900 ring-1 ring-white/15 p-2.5 space-y-2 shadow-2xl">{children}</div>;

/** À deux : qui joue, combien de manches, combien de visages debout. */
function Strip({ p, sides, mine }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {['A', 'B'].map((k) => (
        <div key={k} className={`rounded-xl px-3 py-1.5 bg-white/[0.04] ring-1 ${p.turnId === k ? 'ring-token' : 'ring-white/[0.06]'}`}>
          <p className="truncate text-xs text-slate-300">{sides[k].name}{k === mine ? ' (toi)' : ''}</p>
          <p className="font-display text-xl text-slate-50">{plural(sides[k].wins, 'manche')}</p>
        </div>
      ))}
    </div>
  );
}

/** Ce qui vient de se passer : la question et sa réponse, un nom proposé, ou le temps écoulé. */
function LastPlay({ e, person, sides, p, big = false }) {
  const by = person(e.by);
  const side = ['A', 'B'].find((k) => p.sides[k].members.includes(e.by));
  const verdict = e.t === 'q' ? [ANSWER_LABEL[e.answer], ANSWER_STYLE[e.answer]] : e.t === 'guess' ? [e.ok ? 'Trouvé !' : 'Raté', ANSWER_STYLE[e.ok ? 'yes' : 'no']] : null;
  return (
    <motion.div key={`${e.at}${e.answer}`} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      className={`flex items-center gap-3 rounded-2xl bg-white/[0.04] ${big ? 'px-5 py-4' : 'px-3 py-2'}`}>
      <Avatar id={by.avatar} size={big ? 'lg' : 'sm'} />
      <p className={`flex-1 min-w-0 leading-snug text-slate-200 ${big ? 'text-2xl' : 'text-sm'}`}>
        <b className={side ? sides[side].text : ''}>{by.pseudo}</b>{' '}
        {e.t === 'time' ? 'n\'a rien demandé à temps.' : e.t === 'guess' ? <>propose <b className="text-slate-50">{charName(e.char)}</b></> : e.answeredBy && e.text === 'Question posée à voix haute' ? 'a posé sa question' : <>: {e.text}</>}
      </p>
      {verdict && <span className={`shrink-0 rounded-lg font-bold ring-1 ${big ? 'px-4 py-2 text-4xl' : 'px-3 py-1 text-lg'} ${verdict[1]}`}>{verdict[0]}</span>}
    </motion.div>
  );
}

/** L'autre camp répond, dès qu'il a entendu la question. */
function Answers({ p, asker, watching, target }) {
  const free = p.phase === 'WAIT_ANSWER' && !p.pending?.oral;
  return (
    <Dock>
      <p className="text-center text-sm text-slate-200">
        {free ? <><b className="text-slate-50">{asker.pseudo}</b> demande : « {p.pending.text} »</> : watching ? `Tu peux répondre à la place ${target.of}.` : target.solo ? 'Réponds pour ton personnage.' : 'Un seul de vous répond, pour votre personnage.'}
      </p>
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
        {['yes', 'no'].map((a) => <button key={a} type="button" className={`btn text-xl text-white ${TINT[a]}`} onClick={() => send('answer', { answer: a })}>{ANSWER_LABEL[a]}</button>)}
        <button type="button" className="btn btn-ghost bg-slate-800 text-sm !px-3" onClick={() => send('answer', { answer: 'idk' })} title="La question ne compte pas, il en pose une autre">On ne sait pas</button>
      </div>
    </Dock>
  );
}

/** Les questions toutes prêtes : l'appli répond et abaisse les visages. On montre celles qui servent encore. */
function Questions({ p, useful, onClose }) {
  const [all, setAll] = useState(false);
  const [text, setText] = useState('');
  const { oral, questions, autoFlip } = p.options;
  const groups = useMemo(() => {
    const keep = new Set(useful || []); const g = {};
    for (const q of p.questions || []) if (all || !useful || keep.has(q.id)) (g[q.group] = g[q.group] || []).push(q);
    return Object.entries(g);
  }, [p.questions, useful, all]);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <motion.div initial={{ y: 40 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Questions" className="bg-slate-900 ring-1 ring-white/10 rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[85vh] flex flex-col">
        <div className="p-4 pb-3 border-b border-white/[0.06] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="font-display text-2xl text-slate-50">Choisis ta question</h3>
              {questions !== 'free' && <p className="text-sm text-slate-300">{oral ? 'Lis-la à voix haute. L\'appli répond toute seule' : 'L\'appli répond toute seule'}{autoFlip ? ' et abaisse les visages.' : '.'}</p>}</div>
            <button type="button" onClick={onClose} className="w-9 h-9 !min-h-0 shrink-0 rounded-full bg-white/[0.06] text-slate-300" aria-label="Fermer">✕</button>
          </div>
          {!oral && questions !== 'ready' && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { send('ask', { text }); onClose(); } }}>
              <input value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} placeholder="Écris ta question" aria-label="Ta question" className="flex-1 min-w-0 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 outline-none" />
              <button className="btn btn-primary !py-2" disabled={!text.trim()}>Demander</button>
            </form>
          )}
        </div>
        {questions !== 'free' && (
          <div className="flex-1 overflow-y-auto scrollable p-4 space-y-4">
            {groups.map(([group, qs]) => (
              <section key={group}>
                <h4 className="text-sm font-semibold text-slate-300 mb-1.5">{group}</h4>
                <ul className="space-y-1.5">{qs.map((q) => <li key={q.id}><button type="button" onClick={() => { send('ask', { qid: q.id }); onClose(); }} className="w-full text-left rounded-xl bg-white/[0.06] px-3 py-2 text-slate-100 active:bg-white/15">{q.text}</button></li>)}</ul>
              </section>
            ))}
            {!groups.length && <p className="text-slate-300">Aucune question toute prête ne sépare les visages encore debout. Propose un nom, ou invente une question.</p>}
            {useful && <button type="button" className="text-sm text-slate-300 underline" onClick={() => setAll(!all)}>{all ? 'Montrer seulement les questions utiles' : 'Montrer toutes les questions'}</button>}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function History({ p, person }) {
  const items = p.log.filter((e) => ['q', 'guess'].includes(e.t) && e.round === p.round);
  if (items.length < 2) return null;
  return (
    <details className="rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
      <summary className="cursor-pointer text-slate-200">Toutes les questions de la manche ({items.length})</summary>
      <ul className="mt-2 space-y-1">
        {[...items].reverse().map((e) => (
          <li key={e.at} className="flex items-center gap-2"><Avatar id={person(e.by).avatar} size="xs" /><span className="flex-1 min-w-0 text-slate-300">{e.t === 'guess' ? `Propose ${charName(e.char)}` : e.text}</span>
            <b className={e.t === 'guess' ? (e.ok ? 'text-emerald-300' : 'text-rose-300') : e.answer === 'yes' ? 'text-emerald-300' : e.answer === 'no' ? 'text-rose-300' : 'text-slate-400'}>{e.t === 'guess' ? (e.ok ? 'Trouvé' : 'Raté') : ANSWER_LABEL[e.answer]}</b></li>
        ))}
      </ul>
    </details>
  );
}

// ───────────────────────── Sur la télé ─────────────────────────
function DuelTv({ p, person, sides, last }) {
  const cols = { 16: 4, 24: 6, 32: 8 }[p.board.length] || 6;
  const face = { 16: 'w-20 h-20 text-4xl', 24: 'w-[4.5rem] h-[4.5rem] text-3xl', 32: 'w-14 h-14 text-2xl' }[p.board.length] || 'w-16 h-16 text-3xl';
  const asker = person(sides[p.turnId].asker);
  return (
    <div className="grid gap-8 items-start" style={{ gridTemplateColumns: cols > 6 ? '3fr 2fr' : '1fr 1fr' }}>
      <div className="grid gap-x-2 gap-y-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {p.board.map((id) => (
          <div key={id} className="flex flex-col items-center gap-1 min-w-0"><AvatarFace id={id} className={face} /><span className={`max-w-full truncate text-slate-100 ${cols > 6 ? 'text-sm' : 'text-lg'}`}>{charName(id)}</span></div>
        ))}
      </div>
      <div className="space-y-5">
        <div className="flex items-center gap-5">
          <Avatar id={asker.avatar} size="lg" />
          <p className="flex-1 min-w-0 text-3xl leading-tight"><b className={sides[p.turnId].text}>{asker.pseudo}</b>{p.options.oral ? ' pose sa question à voix haute.' : ' cherche une question.'}</p>
          {p.endsAt && <Chrono endsAt={p.endsAt} big />}
        </div>
        {last && <LastPlay e={last} person={person} sides={sides} p={p} big />}
        <div className="grid grid-cols-2 gap-3">
          {['A', 'B'].map((k) => (
            <div key={k} className={`rounded-2xl bg-white/[0.04] ring-1 px-4 py-3 ${sides[k].ring}`}>
              <p className={`truncate text-xl font-semibold ${sides[k].text}`}>{sides[k].solo ? sides[k].name : k === 'A' ? 'Chez les rouges' : 'Chez les bleus'}</p>
              <p className="text-2xl text-slate-100"><span className="font-display text-5xl tabular-nums">{sides[k].up}</span> {sides[k].up > 1 ? 'visages debout' : 'visage debout'}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Fin de manche, fin de partie ─────────────────────────
function Secrets({ p, sides, tv }) {
  const s = p.result?.secrets; if (!s) return null;
  return (
    <div className={`flex justify-center ${tv ? 'gap-24' : 'gap-8'}`}>
      {['A', 'B'].map((k, i) => (
        <motion.div key={k} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.25 * i }} className="text-center min-w-0">
          <AvatarFace id={s[k]} className={`mx-auto ${tv ? 'w-44 h-44 text-8xl' : 'w-24 h-24 text-5xl'} ring-4 ${sides[k].ring}`} />
          <p className={`mt-2 font-semibold text-slate-50 ${tv ? 'text-3xl' : 'text-base'}`}>{charName(s[k])}</p>
          <p className={`${tv ? 'text-xl' : 'text-xs'} ${sides[k].text}`}>{sides[k].solo ? sides[k].of.replace(/^d/, 'D') : sides[k].name}</p>
        </motion.div>
      ))}
    </div>
  );
}

function RoundEnd({ p, sides, tv, isHost }) {
  const w = p.result?.winnerSide; const need = p.options.wins;
  const lead = Math.max(sides.A.wins, sides.B.wins);
  return (
    <div className={`text-center ${tv ? 'space-y-8 py-6' : 'space-y-4 py-2'}`}>
      <p className={`font-display text-slate-50 ${tv ? 'text-6xl' : 'text-3xl'}`}>{w && <>Manche pour <span className={sides[w].text}>{sides[w].solo ? sides[w].name : sides[w].name.replace('É', 'l\'é')}</span></>}</p>
      <Secrets p={p} sides={sides} tv={tv} />
      <p className={`text-slate-200 ${tv ? 'text-2xl' : ''}`}>{sides.A.solo ? sides.A.name : 'Rouges'} {sides.A.wins}, {sides.B.solo ? sides.B.name : 'bleus'} {sides.B.wins}. {lead === need - 1 && sides.A.wins === sides.B.wins ? 'La prochaine manche décide de tout.' : `Il faut ${need} manches pour gagner.`}</p>
      {isHost && <button type="button" onClick={() => send('next')} className="btn btn-primary">Manche suivante</button>}
    </div>
  );
}

export function DuelOver({ p, playerId, person, isHost }) {
  const { tv, priv } = useTable();
  const sides = useSides(p, person);
  const r = p.result || {};
  const mine = priv.side;
  return (
    <div className={`text-center ${tv ? 'space-y-8 py-2' : 'space-y-5 py-2'}`}>
      {!p.lineup && <p className="font-display text-4xl text-slate-50">{r.winnerSide === mine ? 'Gagné !' : `${sides[r.winnerSide]?.name || ''} gagne`}</p>}
      <p className={`text-slate-200 ${tv ? 'text-2xl' : ''}`}>{r.text?.replace(/^./, (c) => c.toUpperCase())}</p>
      <Secrets p={p} sides={sides} tv={tv} />
      <EndButtons isHost={isHost} />
    </div>
  );
}

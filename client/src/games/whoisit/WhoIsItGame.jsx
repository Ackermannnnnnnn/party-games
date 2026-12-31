import { plural } from '../../lib/fr.js';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore } from '../../store/gameStore.js';
import Avatar, { AvatarFace } from '../../components/Avatar.jsx';
import { MODES, ANSWER_LABEL } from './data.js';
import { AnswerPanel, AskPanel, Board, charName, Face, LastAnswer, Log, Picker, send, Waiting } from './bricks.jsx';
import Duel, { DuelOver } from './Duel.jsx';
import { canLead } from '../../lib/lead.js';

export default function WhoIsItGame() {
  const gameState = useGameStore((s) => s.gameState);
  const playerId = useGameStore((s) => s.playerId);
  const room = useGameStore((s) => s.room);
  const p = gameState?.public;
  const priv = gameState?.private || {};
  if (!p) return null;
  const isHost = canLead(room, playerId);
  const ctx = { p, priv, playerId, isHost, person: (id) => p.players.find((x) => x.id === id) || { pseudo: '?' } };
  const mode = MODES.find((m) => m.id === p.mode);

  return (
    <div className="card !p-3 sm:!p-5 space-y-4">
      {p.mode !== 'duel' && <header className="tv-hide flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl" aria-hidden="true">{mode?.icon}</span>
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl text-slate-50 leading-tight">Qui est-ce ?</h2>
            <p className="text-xs text-slate-400 truncate">{mode?.label}{p.round && p.mode !== 'duel' && p.mode !== 'postit' ? ` · manche ${p.round}` : ''}</p>
          </div>
        </div>
        {isHost && ['PLAY', 'WAIT_ANSWER', 'PICK'].includes(p.phase) && (
          <button type="button" onClick={() => send('skip')} className="text-xs text-slate-400 hover:text-white underline" style={{ minHeight: 0 }} title="Si un joueur ne répond plus">
            Passer ce tour
          </button>
        )}
      </header>}

      {p.phase === 'GAME_OVER' ? <GameOver {...ctx} />
        : p.mode === 'duel' ? <Duel {...ctx} />
          : p.mode === 'meneur' ? <Meneur {...ctx} />
            : p.mode === 'postit' ? <Postit {...ctx} />
              : <Akinator {...ctx} />}
    </div>
  );
}

// ───────────────────────── Un meneur, tous devinent ─────────────────────────
function Meneur({ p, priv, playerId, person, isHost }) {
  const [picking, setPicking] = useState(false);
  useEffect(() => setPicking(false), [p.turnId, p.phase, p.round]);
  const meneur = p.meneurId ? person(p.meneurId).pseudo : "L'app";
  const myTurn = p.turnId === playerId && p.phase === 'PLAY';
  const out = new Set(p.out);
  const lastQ = [...(p.log || [])].reverse().find((e) => e.t === 'q' && e.round === p.round);

  if (p.phase === 'PICK') {
    return priv.isMeneur
      ? <Picker ids={p.board} title="Choisis le personnage à faire deviner" onPick={(id) => send('pick', id ? { charId: id } : { random: true })} randomLabel="Au hasard" />
      : <Waiting>{meneur} choisit le personnage à faire deviner…</Waiting>;
  }
  if (p.phase === 'RESULT') return <RoundResult p={p} person={person} isHost={isHost} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-white/[0.05] px-3 py-1 text-slate-300">🎩 Meneur : <b className="text-slate-100">{meneur}</b></span>
        {priv.isMeneur && priv.secret && <span className="flex items-center gap-2 rounded-full bg-teal-400/10 ring-1 ring-teal-300/40 px-2 py-0.5 text-teal-100"><AvatarFace id={priv.secret} className="w-7 h-7" />Ton perso : <b>{charName(priv.secret)}</b></span>}
        {out.has(playerId) && <span className="rounded-full bg-rose-500/15 px-3 py-1 text-rose-200">Tu t'es trompé : éliminé pour cette manche</span>}
      </div>
      <Scores p={p} person={person} />

      {p.phase === 'WAIT_ANSWER' && priv.canAnswer && <AnswerPanel p={p} person={person} secretId={priv.secret} />}
      {p.phase === 'WAIT_ANSWER' && !priv.canAnswer && <Waiting>{meneur} réfléchit à la réponse…</Waiting>}
      {myTurn && !picking && <AskPanel p={p} onGuess={() => setPicking(true)} readyOnly={!p.meneurId} />}
      {myTurn && picking && (
        <div className="flex items-center justify-between rounded-2xl bg-amber-400/10 ring-1 ring-amber-300/30 px-3 py-2">
          <p className="text-sm text-amber-100">Attention : si tu te trompes, tu es éliminé pour la manche.</p>
          <button type="button" onClick={() => setPicking(false)} className="text-sm underline text-amber-200" style={{ minHeight: 0 }}>Annuler</button>
        </div>
      )}
      {p.phase === 'PLAY' && !myTurn && <Waiting>Au tour de {person(p.turnId).pseudo}…</Waiting>}
      {lastQ && <LastAnswer e={lastQ} person={person} />}

      <Board board={p.board} flips={priv.flips} onFlip={!priv.isMeneur ? (id) => send('flip', { charId: id }) : undefined} mark={priv.secret}
        picking={picking} onPick={(id) => { send('guess', { charId: id }); setPicking(false); }} />
      <Log p={p} person={person} filter={(e) => e.round === p.round} />
    </div>
  );
}

function Scores({ p, person }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...p.players].sort((a, b) => b.score - a.score).map((pl) => (
        <span key={pl.id} className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${p.turnId === pl.id ? 'bg-teal-300 text-slate-900 font-semibold' : 'bg-white/[0.05] text-slate-300'} ${pl.present ? '' : 'opacity-40'}`}>
          <Avatar id={pl.avatar} size="xs" />{pl.pseudo} · {pl.score}
        </span>
      ))}
    </div>
  );
}

function RoundResult({ p, person, isHost }) {
  const r = p.result || {};
  const secret = r.secret || p.secretRevealed;
  return (
    <div className="text-center space-y-3 py-4">
      <p className="text-sm text-slate-400">C'était…</p>
      {secret && <motion.div initial={{ scale: 0.6, rotateY: 90 }} animate={{ scale: 1, rotateY: 0 }} className="flex justify-center"><Face id={secret} size="lg" /></motion.div>}
      <p className="font-display text-3xl text-slate-50">{charName(secret)}</p>
      <p className="text-slate-200">
        {r.winnerId ? <><b>{person(r.winnerId).pseudo}</b> l'a trouvé ! +3 points</> : r.meneurId ? <>Personne n'a trouvé : <b>{person(r.meneurId).pseudo}</b> marque 2 points</> : 'Personne ne l\'a trouvé.'}
      </p>
      <Scores p={p} person={person} />
      {isHost && <button type="button" onClick={() => send('next')} className="btn btn-primary">Manche suivante</button>}
    </div>
  );
}

// ───────────────────────── Qui suis-je ? (post-it) ─────────────────────────
function Postit({ p, priv, playerId, person }) {
  const [picking, setPicking] = useState(false);
  useEffect(() => setPicking(false), [p.turnId, p.phase]);
  const myTurn = p.turnId === playerId && p.phase === 'PLAY';
  const meFound = p.found?.[playerId];
  const lastQ = [...(p.log || [])].reverse().find((e) => e.t === 'q');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {p.players.map((pl) => {
          const mine = pl.id === playerId;
          const c = priv.secrets?.[pl.id];
          const f = p.found?.[pl.id];
          return (
            <div key={pl.id} className={`relative rounded-2xl p-2.5 text-center ${p.turnId === pl.id ? 'ring-2 ring-teal-300 bg-teal-400/10' : 'bg-white/[0.04] ring-1 ring-white/[0.06]'} ${pl.present ? '' : 'opacity-40'}`}>
              <div className="mx-auto w-fit -rotate-3 rounded-md bg-amber-200 px-2 pt-2 pb-1 shadow-lg">
                {c && (!mine || f) ? <AvatarFace id={c} className="w-14 h-14 sm:w-16 sm:h-16 text-2xl" /> : <span className="flex w-14 h-14 sm:w-16 sm:h-16 items-center justify-center text-4xl text-amber-900/60 font-display">?</span>}
                <p className="text-[11px] font-semibold text-amber-950 mt-1 max-w-[4.5rem] truncate">{c && (!mine || f) ? charName(c) : mine ? 'Toi ?' : 'Secret'}</p>
              </div>
              <p className="mt-2 flex items-center justify-center gap-1 text-sm text-slate-100 truncate"><Avatar id={pl.avatar} size="xs" />{pl.pseudo}{mine ? ' (toi)' : ''}</p>
              <p className="text-[11px] text-slate-400">{f ? `✅ trouvé ${f.rank === 1 ? 'en premier' : `(${f.rank}ᵉ)`}` : plural(p.qcount?.[pl.id] || 0, 'question')}</p>
            </div>
          );
        })}
      </div>

      {p.phase === 'WAIT_ANSWER' && priv.canAnswer && <AnswerPanel p={p} person={person} secretId={priv.secrets?.[p.pending.by]} hint="à propos de son personnage" />}
      {p.phase === 'WAIT_ANSWER' && !priv.canAnswer && <Waiting>{p.pending?.by === playerId ? 'Les autres répondent à ta question…' : `On répond à ${person(p.pending?.by).pseudo}…`}</Waiting>}
      {myTurn && <AskPanel p={p} onGuess={() => setPicking(true)} guessLabel="Je sais qui je suis !" />}
      {p.phase === 'PLAY' && !myTurn && <Waiting>{meFound ? 'Tu as trouvé ! ' : ''}Au tour de {person(p.turnId).pseudo}…</Waiting>}
      {lastQ && <LastAnswer e={lastQ} person={person} />}
      <Log p={p} person={person} filter={(e) => e.by === playerId} title="Tes questions" />
      <AnimatePresence>
        {picking && <Picker ids={p.pool} title="Qui es-tu ?" onPick={(id) => { if (id) send('guess', { charId: id }); setPicking(false); }} onClose={() => setPicking(false)} />}
      </AnimatePresence>
    </div>
  );
}

// ───────────────────────── L'app devine (Akinator) ─────────────────────────
function Akinator({ p, playerId, person, isHost }) {
  const a = p.aki || {};
  const thinker = a.thinker === playerId;
  const q = (p.questions || []).find((x) => x.id === a.current);
  if (p.phase === 'PICK') {
    return thinker
      ? <Picker ids={p.pool} title="Choisis un personnage : l'app va essayer de le deviner" onPick={(id) => send('pick', id ? { charId: id } : { random: true })} randomLabel="Au hasard" />
      : <Waiting>{person(a.thinker).pseudo} choisit un personnage en secret…</Waiting>;
  }
  if (p.phase === 'RESULT') {
    const r = p.result || {};
    return (
      <div className="text-center space-y-3 py-4">
        <motion.p initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-4xl text-slate-50">
          {r.appWon ? "🧞 L'app a trouvé !" : `🎉 ${person(r.thinker).pseudo} a battu l'app !`}
        </motion.p>
        {r.secret && <div className="flex justify-center"><Face id={r.secret} size="lg" /></div>}
        <p className="text-slate-300">{charName(r.secret)} · {plural(r.questions, 'question')}</p>
        <p className="text-sm text-slate-400">App {p.akiStats.app} – {p.akiStats.players} Joueurs</p>
        {isHost && <button type="button" onClick={() => send('next')} className="btn btn-primary">Au suivant</button>}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 text-slate-300"><Avatar id={person(a.thinker).avatar} size="xs" />{person(a.thinker).pseudo} pense à un personnage</span>
        <span className="text-slate-400">Question {a.count} · App {p.akiStats.app} – {p.akiStats.players} Joueurs</span>
      </div>
      <div className="grid sm:grid-cols-[1fr_auto] gap-4 items-center rounded-3xl bg-gradient-to-br from-indigo-500/15 via-teal-400/10 to-transparent ring-1 ring-white/10 p-4 sm:p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <motion.span key={a.count} initial={{ rotate: -12, scale: 0.8 }} animate={{ rotate: 0, scale: 1 }} className="text-5xl" aria-hidden="true">🧞</motion.span>
            <AnimatePresence mode="wait">
              <motion.p key={`${p.phase}-${a.current}-${a.guess}`} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
                className="relative rounded-2xl rounded-tl-sm bg-slate-100 text-slate-900 px-4 py-3 text-lg sm:text-xl font-semibold leading-snug">
                {p.phase === 'AKI_GUESS' ? <>Je pense à… <b>{charName(a.guess)}</b> !</> : q?.text || '…'}
              </motion.p>
            </AnimatePresence>
          </div>
          {thinker && p.phase === 'AKI' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {['yes', 'probably', 'idk', 'probably_not', 'no'].map((ans) => (
                <button key={ans} type="button" onClick={() => send('akiAnswer', { answer: ans })}
                  className={`btn !py-2 text-sm ${ans === 'yes' ? 'bg-emerald-500 hover:bg-emerald-600 text-white' : ans === 'no' ? 'bg-rose-500 hover:bg-rose-600 text-white' : 'btn-ghost'}`}>
                  {ANSWER_LABEL[ans]}
                </button>
              ))}
            </div>
          )}
          {thinker && p.phase === 'AKI_GUESS' && (
            <div className="flex gap-2">
              <button type="button" onClick={() => send('akiConfirm', { yes: true })} className="btn flex-1 bg-emerald-500 hover:bg-emerald-600 text-white">Oui, bravo !</button>
              <button type="button" onClick={() => send('akiConfirm', { yes: false })} className="btn flex-1 bg-rose-500 hover:bg-rose-600 text-white">Non, raté</button>
            </div>
          )}
          {!thinker && <p className="text-sm text-slate-400">{person(a.thinker).pseudo} répond aux questions de l'app.</p>}
        </div>
        {p.phase === 'AKI_GUESS'
          ? <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Face id={a.guess} size="lg" /></motion.div>
          : a.secret && !thinker && <div className="text-center"><p className="text-[11px] text-slate-400 mb-1">Le perso choisi</p><Face id={a.secret} size="md" /></div>}
        {thinker && a.secret && p.phase === 'AKI' && <div className="text-center"><p className="text-[11px] text-slate-400 mb-1">Ton perso</p><Face id={a.secret} size="md" /></div>}
      </div>
      <Log p={p} person={person} filter={(e) => e.round === p.round} title="Les questions de l'app" />
    </div>
  );
}

// ───────────────────────── Fin de partie ─────────────────────────
function GameOver({ p, playerId, person, isHost }) {
  if (p.mode === 'duel') return <DuelOver p={p} playerId={playerId} person={person} isHost={isHost} />;
  return (
    <div className="space-y-5 text-center py-2">
      <p className="font-display text-4xl text-slate-50">Fin de la partie</p>
      {p.mode === 'akinator' && <p className="text-slate-300">Score final : l'app {p.akiStats.app} – {p.akiStats.players} les joueurs</p>}
      <ol className="max-w-sm mx-auto space-y-1 text-left">
        {(p.ranking || []).map((row, i) => (
          <li key={row.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${row.id === playerId ? 'bg-teal-400/15' : 'bg-white/[0.04]'}`}>
            <span className="w-5 text-center font-bold text-teal-200">{i + 1}</span>
            <Avatar id={row.avatar} size="xs" />
            <span className="flex-1 truncate">{row.pseudo}</span>
            <span className="text-sm text-slate-300">
              {p.mode === 'postit' ? (row.found ? `trouvé en ${plural(row.questions, 'question')}` : 'pas trouvé') : `${row.score} pt${row.score > 1 ? 's' : ''}`}
            </span>
            {p.mode === 'postit' && p.result?.secrets?.[row.id] && <AvatarFace id={p.result.secrets[row.id]} className="w-7 h-7" />}
          </li>
        ))}
      </ol>
      {isHost && (
        <div className="flex justify-center gap-2">
          <button type="button" onClick={() => send('restart')} className="btn btn-token">Rejouer</button>
          <button type="button" onClick={() => send('endGame')} className="btn btn-ghost">Retour au salon</button>
        </div>
      )}
    </div>
  );
}

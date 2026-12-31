import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import DrawingCanvas from '../telephone/DrawingCanvas.jsx';
import DrawingView from '../telephone/DrawingView.jsx';
import { useTouchLayout } from '../telephone/useTouchLayout.js';
import { Chrono, EndButtons, HostLink, Ranking, useSeconds, useTable, joinNames } from '../kit/kit.jsx';
import { teamName, teamStyle } from '../../lib/teams.js';
import { LiveView, useDrawing } from './LiveDrawing.jsx';

const act = (type, payload) => api.gameAction(type, payload);

export default function DessinGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const mine = p?.drawerId === playerId;
  useEffect(() => { if (mine && p.phase === 'CHOOSE') { playTurnChime(); navigator.vibrate?.(120); } }, [mine, p?.phase]);
  useEffect(() => {
    const on = (e) => { if (e?.type === 'found' && (speaker || e.payload.id === playerId)) playSuccess(); if (e?.type === 'steal' && speaker) playTurnChime(); };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [speaker, playerId]);
  useEffect(() => { if (speaker && p?.phase === 'GAME_OVER') playBonus(); }, [p?.phase]);
  if (!p) return null;
  return <Table {...t} mine={mine} />;
}

function Table(t) {
  const { p, priv, mine } = t;
  const drawing = useDrawing(p, priv);
  if (p.phase === 'CHOOSE') return <Choose {...t} />;
  if (p.phase === 'DRAW') return mine ? <Draw {...t} key={p.key} drawing={drawing} /> : <Guess {...t} drawing={drawing} />;
  if (p.phase === 'REVEAL') return <Reveal {...t} drawing={drawing} />;
  return <Over {...t} />;
}

function Choose({ p, priv, mine, person, isHost, tv }) {
  const who = person(p.drawerId);
  return (
    <div className="card !p-4 sm:!p-6 space-y-5 text-center">
      <p className="text-sm text-slate-400">Dessin {p.turn} · encore {p.turnsLeft} après celui-ci</p>
      <div className="flex flex-col items-center gap-2"><Avatar id={who.avatar} size="xl" /><p className="font-display text-4xl text-slate-50">{mine ? 'À toi de dessiner' : `${who.pseudo} va dessiner`}</p></div>
      {mine && priv.choices ? (
        <div className="space-y-2">
          <p className="text-slate-300">{priv.choices.length > 1 ? 'Choisis ton mot' : 'Ton mot'}{p.options.tools === 'mono' ? ' · une seule couleur' : p.options.tools === 'trait' ? ' · sans gomme ni retour' : ''}</p>
          {priv.choices.map((c, i) => <button key={c.w} type="button" className="btn btn-token w-full !text-xl !py-4" onClick={() => act('choose', { i })}><span aria-hidden="true">{c.icon}</span> {c.w}</button>)}
        </div>
      ) : <p className={`${tv ? 'text-2xl' : ''} text-slate-300`}>{p.options.oral ? 'Criez la réponse dès que vous reconnaissez le dessin.' : 'Tape ta réponse dès que tu reconnais le dessin.'}</p>}
      <p><Chrono endsAt={p.endsAt} /></p>
      <HostLink show={isHost && !mine} onClick={() => act('skip')}>Passer ce joueur</HostLink>
    </div>
  );
}

/** Le dessinateur. */
function Draw({ p, priv, drawing, person }) {
  const touch = useTouchLayout();
  const [strokes, setStrokes] = useState(drawing.ops);
  const ref = useRef(strokes);
  // page rechargée en plein dessin : on reprend celui du serveur
  useEffect(() => { if (!ref.current.length && drawing.ops.length) { ref.current = drawing.ops; setStrokes(drawing.ops); } }, [drawing.ops]);
  const change = (next) => {
    const prev = ref.current;
    ref.current = next; setStrokes(next);
    if (next.length === prev.length + 1 && prev.every((o, i) => o === next[i])) act('op', { key: p.key, op: next.at(-1) });
    else act('set', { key: p.key, ops: next });
  };
  const live = (op) => act('live', { op });
  const early = useSeconds(p.stealAt) > 0;
  const guessers = p.players.filter((x) => x.here && x.id !== p.drawerId && (!p.lineup || !early || p.lineup.of[x.id] === p.lineup.of[p.drawerId]));
  const ally = (x) => (!p.lineup || p.lineup.of[x.id] === p.lineup.of[p.drawerId] ? 1 : 0);
  const header = (
    <div className="flex items-center gap-3 w-full">
      <Chrono endsAt={p.endsAt} />
      <div className="flex-1 min-w-0"><p className="text-xs text-slate-300">À dessiner</p><p className="font-display text-xl sm:text-2xl leading-[1.05] text-white break-words">{priv.word}</p></div>
      {!p.options.oral && <span className="text-sm text-emerald-200 shrink-0">{p.foundIds.length}/{guessers.length}<span className="hidden sm:inline"> trouvé{p.foundIds.length > 1 ? 's' : ''}</span></span>}
      <button type="button" className="btn btn-ghost !min-h-0 !py-2 !px-3 text-sm shrink-0" onClick={() => act('skip')}>{p.options.oral ? 'Personne' : 'Fini'}</button>
    </div>
  );
  const side = p.options.oral ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm text-slate-300 shrink-0">Trouvé par</span>
      {[...guessers].sort((a, b) => ally(b) - ally(a)).map((g) => (
        <button key={g.id} type="button" style={{ minHeight: 0 }} onClick={() => act('award', { id: g.id })} className={`flex items-center gap-1.5 shrink-0 rounded-full text-white pl-1 pr-3 py-1 text-sm font-semibold ${ally(g) ? 'bg-emerald-600' : teamStyle(p.lineup.of[g.id]).bg}`}><Avatar id={g.avatar} size="xs" />{g.pseudo}</button>
      ))}
    </div>
  ) : (
    <p className="text-sm text-slate-300 truncate min-h-[1.25rem]">{p.feed.slice(-3).map((f) => `${person(f.id).pseudo} : ${f.text}`).join('   ·   ')}</p>
  );
  if (touch) {
    return createPortal(
      <div className="gp-studio gp-nosel" role="dialog" aria-label="Dessine">
        <div className="shrink-0 px-3 py-2 border-b border-white/10 space-y-2">{header}{side}</div>
        <div className="flex-1 min-h-0"><DrawingCanvas strokes={strokes} onChange={change} onLive={live} challenge={p.options.tools} layout="mobile" /></div>
      </div>, document.body);
  }
  return <div className="card !p-4 space-y-3">{header}{side}<DrawingCanvas strokes={strokes} onChange={change} onLive={live} challenge={p.options.tools} /></div>;
}

/** Le mot caché : traits, espaces, lettres révélées. */
function Mask({ mask, big }) {
  const words = mask.join('').split(' ');
  return (
    <p className={`flex flex-wrap justify-center gap-x-5 gap-y-1 font-mono font-bold ${big ? 'text-5xl' : 'text-2xl'} text-slate-50`} aria-label={`${mask.length} caractères`}>
      {words.map((w, i) => <span key={i} className="flex gap-1.5">{[...w].map((c, k) => <span key={k}>{c}</span>)}</span>)}
    </p>
  );
}

function Guess({ p, priv, playerId, person, drawing, tv, isHost }) {
  const [text, setText] = useState('');
  const box = useRef(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [p.feed.length]);
  const found = p.foundIds.includes(playerId);
  const who = person(p.drawerId);
  // en équipes : les autres attendent la moitié du temps pour voler le mot
  const wait = useSeconds(p.stealAt);
  const foe = !!p.lineup && p.lineup.of[playerId] !== p.lineup.of[p.drawerId] && !priv.watching;
  const blocked = foe && wait > 0;
  const feed = (
    <ul ref={box} className={`space-y-1 overflow-y-auto scrollable ${tv ? 'text-lg' : 'text-sm max-h-28'}`}>
      {p.foundIds.map((id) => <li key={id} className="text-emerald-300 font-semibold">✓ {person(id).pseudo} a trouvé</li>)}
      {p.feed.map((f, i) => <li key={i} className="text-slate-300"><span className="text-slate-400">{person(f.id).pseudo} :</span> {f.text}</li>)}
    </ul>
  );
  const head = (
    <div className="flex items-center gap-3">
      <Avatar id={who.avatar} size={tv ? 'md' : 'sm'} /><p className={`flex-1 truncate ${tv ? 'text-2xl' : ''}`}><strong>{who.pseudo}</strong> dessine</p><Chrono endsAt={p.endsAt} />
    </div>
  );
  if (tv) {
    return (
      <div className="card !p-4 grid grid-cols-[1fr_230px] gap-5">
        <div className="space-y-3"><LiveView drawing={drawing} />{p.mask && <Mask mask={p.mask} big />}</div>
        <div className="space-y-5 text-center">
          <p><Chrono endsAt={p.endsAt} big /></p>
          <div className="flex flex-col items-center gap-2"><Avatar id={who.avatar} size="lg" /><p className="text-2xl"><strong>{who.pseudo}</strong> dessine</p></div>
          {p.options.oral ? <p className="text-2xl text-token font-semibold">{!p.lineup ? 'Criez la réponse !' : wait > 0 ? <><span className={teamStyle(p.lineup.of[p.drawerId]).text}>Son équipe cherche.</span> Les autres pourront voler le mot dans {wait} s.</> : <span className="text-4xl font-display text-rose-300">Volez le mot !</span>}</p> : <div className="text-left">{feed}</div>}</div>
      </div>
    );
  }
  return (
    <div className="card !p-3 sm:!p-5 space-y-3">
      {head}
      <LiveView drawing={drawing} />
      {found ? <p className="text-center text-lg font-semibold text-emerald-300">Trouvé : {priv.word}</p> : p.mask && <Mask mask={p.mask} />}
      {blocked ? <p className="text-center text-slate-300">Vous pourrez voler le mot dans <strong className="text-token tabular-nums">{wait} s</strong></p> : p.options.oral && priv.watching ? (isHost && (
        <div className="space-y-2">
          <p className="text-center text-slate-300">Quelqu'un a crié le mot ? Touche son nom.</p>
          <div className="flex flex-wrap justify-center gap-2">
            {p.players.filter((x) => x.here && x.id !== p.drawerId && (!p.lineup || !(wait > 0) || p.lineup.of[x.id] === p.lineup.of[p.drawerId])).map((g) => (
              <button key={g.id} type="button" onClick={() => act('award', { id: g.id })} className="flex items-center gap-1.5 rounded-full bg-emerald-600 text-white pl-1 pr-3 py-1 font-semibold"><Avatar id={g.avatar} size="xs" />{g.pseudo}</button>
            ))}
          </div>
        </div>
      )) : p.options.oral ? <p className="text-center text-lg text-token font-semibold">{foe ? 'Volez le mot : criez la réponse !' : 'Crie la réponse !'}</p> : !found && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act('guess', { text }); setText(''); }}>
          <input value={text} onChange={(e) => setText(e.target.value.slice(0, 50))} placeholder="Ta réponse" aria-label="Ta réponse" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send"
            className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-lg outline-none" />
          <button className="btn btn-token" disabled={!text.trim()}>OK</button>
        </form>
      )}
      {!p.options.oral && feed}
      <HostLink show={isHost} onClick={() => act('skip')}>Passer ce dessin</HostLink>
    </div>
  );
}

function Reveal({ p, playerId, person, drawing, isHost, tv }) {
  const gains = Object.entries(p.gains).sort((a, b) => b[1] - a[1]);
  return (
    <div className={`card !p-4 sm:!p-6 text-center ${tv ? 'grid grid-cols-[1fr_1fr] gap-6 items-center' : 'space-y-4'}`}>
      <LiveView drawing={drawing} className="max-w-xl mx-auto" />
      <div className="space-y-4">
        {typeof p.stolen === 'number' && <p className={`font-display ${tv ? 'text-4xl' : 'text-2xl'} ${teamStyle(p.stolen).text}`}>Volé par l'{teamName(p.stolen).toLowerCase()} !</p>}
        <div><p className="text-slate-400">C'était</p><p className="font-display text-5xl text-token">{p.word}</p></div>
        {gains.length ? (
          <ul className="max-w-xs mx-auto space-y-1">{gains.map(([id, n]) => <li key={id} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 ${id === playerId ? 'bg-brand/20' : 'bg-white/[0.04]'}`}><Avatar id={person(id).avatar} size="xs" /><span className="flex-1 text-left truncate">{person(id).pseudo}{id === p.drawerId ? ' (dessin)' : ''}</span><strong className="text-emerald-300">+{n}</strong></li>)}</ul>
        ) : <p className="text-slate-300">Personne n'a trouvé.</p>}
        {p.nextId && <p className="text-sm text-slate-400">Ensuite : {person(p.nextId).pseudo}</p>}
        <HostLink show={isHost} onClick={() => act('skip')}>Continuer</HostLink>
      </div>
    </div>
  );
}

function Over({ p, playerId, isHost, person, tv }) {
  const top = p.ranking.filter((r) => r.score > 0 && r.score === p.ranking[0].score);
  return (
    <div className="card !p-4 sm:!p-6 space-y-6 text-center">
      <p className={`font-display text-slate-50 ${p.lineup ? 'text-2xl' : 'text-5xl'}`}>{p.lineup ? 'Les points de chacun' : top.length ? `${joinNames(top.map((r) => r.pseudo))} ${top.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      <Ranking rows={p.ranking} playerId={playerId} />
      <EndButtons isHost={isHost} />
      {p.gallery.length > 0 && (
        <div>
          <p className="font-display text-2xl text-slate-200 mb-3">La galerie</p>
          <div className={`grid gap-3 ${tv ? 'grid-cols-6' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {p.gallery.slice(tv ? -6 : 0).map((g, i) => (
              <figure key={i} className="rounded-xl overflow-hidden bg-white/[0.04]"><DrawingView strokes={g.ops} /><figcaption className="px-2 py-1.5 text-sm"><strong>{g.word}</strong><span className="block text-xs text-slate-400">{person(g.by).pseudo}</span></figcaption></figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

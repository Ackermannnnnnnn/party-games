import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { serverNow } from '../blindtest/audio.js';
import { Chrono, EndButtons, HostLink, Ranking, useSeconds, useTable, joinNames } from '../kit/kit.jsx';
import { askTilt, useTilt } from './tilt.js';

const act = (type, payload) => api.gameAction(type, payload);

export default function FrontGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const mine = p?.holderId === playerId;
  useEffect(() => { if (mine && p.phase === 'READY') { playTurnChime(); navigator.vibrate?.(120); } }, [mine, p?.phase]);
  useEffect(() => {
    const on = (e) => { if (e?.type === 'card' && speaker) (e.payload.ok ? playSuccess : playFail)(); };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [speaker]);
  useEffect(() => { if (speaker && (p?.phase === 'RECAP' || p?.phase === 'GAME_OVER')) playBonus(); }, [p?.phase]);
  if (!p) return null;
  if (p.phase === 'TURN' && mine) return createPortal(<Forehead {...t} />, document.body);
  const View = { READY: Ready, TURN: Watch, RECAP: Recap, GAME_OVER: Over }[p.phase];
  return <div className="card !p-4 sm:!p-6 space-y-5 text-center">{View && <View {...t} />}</div>;
}

function Ready({ p, playerId, person, isHost, tv }) {
  const mine = p.holderId === playerId;
  const who = person(p.holderId);
  const go = async () => { await askTilt(); act('go'); };
  return (
    <>
      <div className="flex flex-col items-center gap-3"><Avatar id={who.avatar} size="xl" /><p className="font-display text-4xl text-slate-50">{mine ? 'À toi de deviner' : `${who.pseudo} va deviner`}</p></div>
      {mine ? (
        <>
          <ol className="mx-auto max-w-sm text-left space-y-1.5 text-slate-200 list-decimal pl-5">
            <li>Touche le bouton, puis pose le téléphone sur ton front, écran vers les autres.</li>
            <li>Mot trouvé : penche l'écran vers le <strong>sol</strong>.</li>
            <li>Mot trop dur : penche l'écran vers le <strong>plafond</strong>.</li>
          </ol>
          <button type="button" className="btn btn-token w-full !text-2xl !py-6" onClick={go}>C'est parti</button>
        </>
      ) : <p className={`${tv ? 'text-2xl' : ''} text-slate-300`}>Vous lui ferez deviner le mot affiché sur son front : parlez, mimez, tout est permis sauf le mot.</p>}
      <HostLink show={isHost && !mine} onClick={() => act('skip')}>Passer ce joueur</HostLink>
    </>
  );
}

/** Plein écran, posé sur le front : le mot en énorme pour les autres. */
function Forehead({ p, priv }) {
  const [flash, setFlash] = useState(null);
  const lead = useSeconds(p.startsAt);
  const started = serverNow() >= p.startsAt;
  const left = useSeconds(p.endsAt);
  const timer = useRef(null);
  const mark = (ok) => {
    if (serverNow() < p.startsAt) return;
    act('mark', { ok, no: p.cardNo });
    navigator.vibrate?.(ok ? 80 : [40, 60, 40]);
    setFlash(ok ? 'ok' : 'pass');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 700);
  };
  const works = useTilt(true, (dir) => mark(dir === 'down'));
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight);
  useEffect(() => {
    const on = () => setWide(window.innerWidth > window.innerHeight);
    window.addEventListener('resize', on);
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { window.removeEventListener('resize', on); lock?.release?.().catch?.(() => {}); };
  }, []);
  const bg = flash === 'ok' ? 'bg-emerald-500' : flash === 'pass' ? 'bg-amber-500' : 'bg-[#4b35d6]';
  const word = priv.card?.w || '';
  const longest = Math.max(...word.split(' ').map((x) => x.length), 5);
  // Téléphone tenu en largeur même si la rotation de l'écran est bloquée
  const box = wide ? { inset: 0 } : { width: '100vh', height: '100vw', top: '50%', left: '50%', transform: 'translate(-50%, -50%) rotate(90deg)' };
  const unit = wide ? 'vw' : 'vh';
  return (
    <div className={`fixed inset-0 z-[70] overflow-hidden transition-colors ${bg} text-white select-none`}>
      <div className="absolute flex flex-col items-center justify-center text-center p-4" style={box}>
        {!started ? (
          <><p className="text-2xl font-semibold">Pose le téléphone sur ton front</p><p className="font-display text-9xl">{lead || 1}</p></>
        ) : flash ? <p className="font-display text-8xl">{flash === 'ok' ? 'Trouvé !' : 'Passé'}</p> : (
          <>
            <p className="absolute top-3 right-5 font-display text-4xl tabular-nums">{left}</p>
            <p className="font-display leading-[1.02]" style={{ fontSize: `min(13${unit}, ${(150 / longest).toFixed(1)}${unit})` }}>{word}</p>
          </>
        )}
        {started && !works && !flash && (
          <div className="absolute bottom-3 inset-x-4 grid grid-cols-2 gap-3">
            <button type="button" className="btn bg-black/25 text-white" onClick={() => mark(false)}>Passer</button>
            <button type="button" className="btn bg-white text-slate-900" onClick={() => mark(true)}>Trouvé</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Watch({ p, priv, person, tv, isHost }) {
  const who = person(p.holderId);
  const found = p.done.filter((d) => d.ok).length;
  const lead = useSeconds(p.startsAt);
  const waiting = serverNow() < p.startsAt;
  return (
    <>
      <div className="flex items-center justify-center gap-4"><Avatar id={who.avatar} size={tv ? 'xl' : 'md'} /><p className={`${tv ? 'text-4xl' : 'text-xl'} font-display`}>{who.pseudo} devine</p></div>
      {waiting ? <p className="font-display text-7xl text-token">{lead}</p> : <div><Chrono endsAt={p.endsAt} big={tv} /></div>}
      {!tv && priv.card && !waiting && (
        <>
          <div className="rounded-2xl bg-slate-50 text-slate-900 px-4 py-8"><p className="text-sm text-slate-500">Fais-lui deviner</p><p className="font-display text-4xl leading-tight break-words">{priv.card.w}</p></div>
          <div className="grid grid-cols-[1fr_2fr] gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => act('mark', { ok: false, no: p.cardNo })}>Passer</button>
            <button type="button" className="btn bg-emerald-500 hover:bg-emerald-600 text-white" onClick={() => act('mark', { ok: true, no: p.cardNo })}>Trouvé</button>
          </div>
          <p className="text-xs text-slate-400">Utile si le téléphone de {who.pseudo} ne détecte pas l'inclinaison.</p>
        </>
      )}
      <p className={`${tv ? 'text-3xl' : ''} text-emerald-200`}>{found} trouvé{found > 1 ? 's' : ''}</p>
      {tv && p.done.length > 0 && <p className="text-xl text-slate-300">{p.done.slice(-6).map((d) => `${d.ok ? '✓' : '✗'} ${d.w}`).join('  ·  ')}</p>}
      <HostLink show={isHost} onClick={() => act('skip')}>Arrêter ce tour</HostLink>
    </>
  );
}

function Recap({ p, playerId, person, isHost, tv }) {
  const who = person(p.holderId);
  const mine = p.holderId === playerId;
  const found = p.done.filter((d) => d.ok).length;
  return (
    <>
      <p className="font-display text-4xl text-slate-50">{mine ? 'Tu as' : `${who.pseudo} a`} trouvé {found} mot{found > 1 ? 's' : ''}</p>
      <ul className="flex flex-wrap justify-center gap-2">
        {p.done.map((d, i) => (
          <li key={i}>
            <button type="button" disabled={mine || tv || d.ok === null} onClick={() => act('fix', { i })} title="Corriger" style={{ minHeight: 0 }}
              className={`rounded-full px-3 py-1.5 ${tv ? 'text-xl' : 'text-sm'} ${d.ok ? 'bg-emerald-500/25 text-emerald-100' : 'bg-white/[0.06] text-slate-300'}`}>{d.ok ? '✓' : d.ok === null ? '⏱' : '✗'} {d.w}</button>
          </li>
        ))}
      </ul>
      {!mine && !tv && p.done.some((d) => d.ok !== null) && <p className="text-xs text-slate-400">Une erreur ? Touche le mot pour corriger.</p>}
      <Ranking rows={p.ranking} playerId={playerId} />
      {(isHost || mine) && <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.nextId ? `Au tour de ${person(p.nextId).pseudo}` : 'Voir le classement'}</button>}
    </>
  );
}

function Over({ p, playerId, isHost }) {
  const top = p.ranking[0];
  const w = p.ranking.filter((r) => r.score === top?.score && r.score > 0);
  return (
    <>
      <p className="font-display text-5xl text-slate-50">{w.length ? `${joinNames(w.map((r) => r.pseudo))} ${w.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      <Ranking rows={p.ranking} playerId={playerId} />
      <EndButtons isHost={isHost} />
    </>
  );
}

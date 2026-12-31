import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '../lib/socket.js';
import { useGameStore } from '../store/gameStore.js';
import { getGame } from '../games/registry.js';
import { unlockAudio } from '../games/blindtest/audio.js';
import Avatar from '../components/Avatar.jsx';
import QrCode from '../components/QrCode.jsx';
import { PartyBoard } from '../components/Party.jsx';
import Briefing from '../components/Briefing.jsx';
import Rescue from '../components/Rescue.jsx';
import NowBar from '../components/NowBar.jsx';
import TeamScores from '../components/TeamScores.jsx';

const STAGE_W = 1040;

/** Agrandit ou réduit le contenu pour qu'il tienne en entier sur l'écran : personne ne peut faire défiler une télé. */
function Fit({ children, width = STAGE_W }) {
  const inner = useRef(null);
  const [f, setF] = useState({ scale: 1, x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = inner.current;
    const fit = () => {
      const w = window.innerWidth; const h = window.innerHeight - 64;
      const scale = Math.max(0.5, Math.min((w - 32) / width, (h - 16) / Math.max(1, el.offsetHeight)));
      setF({ scale, x: (w - width * scale) / 2, y: Math.max(8, (h - el.offsetHeight * scale) / 2) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [width]);
  return (
    <div className="absolute inset-x-0 bottom-0 top-16 overflow-hidden">
      <div ref={inner} className="tv-stage" style={{ width, position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${f.x}px, ${f.y}px) scale(${f.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** Son : le navigateur exige un premier geste (clic ou touche de la télécommande). */
function useSoundUnlock() {
  const [ok, setOk] = useState(() => !!navigator.userActivation?.hasBeenActive);
  useEffect(() => {
    if (ok) return undefined;
    const go = () => { unlockAudio(); setOk(true); };
    window.addEventListener('pointerdown', go); window.addEventListener('keydown', go);
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); };
  }, [ok]);
  return ok;
}

/** La télé ne doit pas se mettre en veille pendant la partie. */
function useAwake() {
  useEffect(() => {
    let lock = null;
    const ask = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* refusé : tant pis */ } };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); lock?.release?.().catch?.(() => {}); };
  }, []);
}

export default function Tv() {
  const { code } = useParams();
  const room = useGameStore((s) => s.room);
  const gameState = useGameStore((s) => s.gameState);
  const connected = useGameStore((s) => s.connected);
  const soundOk = useSoundUnlock();
  useAwake();

  // Adresse directe /tv/CODE
  useEffect(() => {
    if (connected && code?.length === 6 && !room) socket.emit('screen:join', { code: code.toUpperCase() });
  }, [connected, code]);

  if (!room) return <Start />;
  const game = gameState ? getGame(room.gameId) : null;
  const Game = game?.Component;
  return (
    <div className="fixed inset-0 app-bg overflow-hidden">
      <header className="h-16 px-6 flex items-center justify-between gap-4">
        <p className="font-display text-3xl text-slate-50 truncate">{game ? `${game.icon} ${game.label}` : 'Party Games'}</p>
        <div className="flex items-center gap-3">
          {!soundOk && <button type="button" className="btn btn-token !min-h-0 !py-2 animate-pulse">Activer le son</button>}
          {!connected && <span className="text-amber-200">Connexion perdue…</span>}
          {game && <span className="text-slate-300 text-lg">Pour rejoindre : <span className="ticket-code text-2xl text-token">{room.code}</span></span>}
          <button type="button" className="btn btn-ghost !min-h-0 !py-2 text-sm" onClick={() => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }}>Plein écran</button>
        </div>
      </header>
      <Fit width={!game && room.briefing ? 1440 : STAGE_W}>
        {!game && (room.briefing ? <Briefing tv key={room.briefing.gameId} /> : <Lobby room={room} />)}
        {game && (game.noTv ? <NoTv room={room} game={game} /> : Game && <div className="space-y-4"><NowBar tv /><TeamScores tv /><Rescue id={`${game.id}-${gameState.public?.phase}`}><Game /></Rescue></div>)}
      </Fit>
    </div>
  );
}

/** Première page : créer une room depuis la télé, ou afficher une room existante. */
function Start() {
  const connected = useGameStore((s) => s.connected);
  const [code, setCode] = useState('');
  return (
    <div className="fixed inset-0 app-bg flex items-center justify-center p-6">
      <div className="card max-w-xl w-full space-y-6 text-center" style={{ zoom: Math.max(1, Math.min(window.innerWidth / 1100, window.innerHeight / 620)) }}>
        <div>
          <h1 className="font-display text-5xl text-slate-50">Grand écran</h1>
          <p className="mt-2 text-slate-300">Cet écran affiche la partie. Les téléphones servent de manettes.</p>
        </div>
        <button type="button" className="btn btn-token w-full text-xl py-4 disabled:opacity-40" disabled={!connected} onClick={() => socket.emit('screen:create')}>
          {connected ? 'Créer une room ici' : 'Connexion au serveur…'}
        </button>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) socket.emit('screen:join', { code }); }}>
          <label htmlFor="tvcode" className="block text-sm text-slate-400">Une room existe déjà ? Tape son code</label>
          <div className="flex gap-2">
            <input id="tvcode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ABC123" autoComplete="off"
              className="ticket-code flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 uppercase text-center text-2xl outline-none" />
            <button className="btn btn-ghost disabled:opacity-40" disabled={!connected || code.length !== 6}>Afficher</button>
          </div>
        </form>
        {!connected && <p className="text-xs text-slate-400">Si le serveur dormait, ça peut prendre jusqu'à une minute.</p>}
      </div>
    </div>
  );
}

function Lobby({ room }) {
  const link = `${window.location.origin}/room/${room.code}`;
  const game = getGame(room.selectedGameId);
  const party = room.party;
  const board = party && (party.finished || party.steps[party.index].status === 'done' || party.ranking.length > 0);
  return (
    <div className="grid grid-cols-[360px_1fr] gap-6 items-start">
      <section className="card text-center space-y-3">
        <p className="font-display text-3xl text-slate-50">Scanne pour jouer</p>
        <QrCode text={link} className="mx-auto w-[290px] rounded-2xl" />
        <p className="text-slate-300">ou tape ce code</p>
        <p className="ticket-code text-6xl text-token">{room.code}</p>
        <p className="text-sm text-slate-400 break-all">{window.location.host}</p>
      </section>
      <div className="space-y-6">
        <section className="card">
          <p className="font-display text-3xl text-slate-50 mb-4">{room.players.length ? `${room.players.length} joueur${room.players.length > 1 ? 's' : ''}` : 'Le premier qui scanne sera l\'hôte'}</p>
          <ul className="grid grid-cols-4 gap-4">
            {room.players.map((p) => (
              <li key={p.id} className={`flex flex-col items-center gap-2 text-center ${p.connected ? '' : 'opacity-40'}`}>
                <Avatar id={p.avatar} size="lg" />
                <span className="text-lg font-semibold truncate max-w-full">{p.pseudo}</span>
                {p.id === room.hostId && <span className="text-xs text-token -mt-1">Hôte</span>}
              </li>
            ))}
          </ul>
        </section>
        {board ? <PartyBoard party={party} isHost={false} /> : room.players.length > 0 && game && (
          <section className="card flex items-center gap-5">
            <span className="text-6xl leading-none" aria-hidden="true">{game.icon}</span>
            <div>
              <p className="font-display text-4xl text-slate-50">{game.label}</p>
              <p className="text-lg text-slate-300 mt-1">{game.together || game.description}</p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function NoTv({ room, game }) {
  return (
    <div className="card text-center space-y-5 py-10">
      <p className="text-8xl">{game.icon}</p>
      <p className="font-display text-5xl text-slate-50">Ça se passe sur vos écrans</p>
      <div className="flex flex-wrap justify-center gap-4">{room.players.map((p) => <Avatar key={p.id} id={p.avatar} size="lg" />)}</div>
    </div>
  );
}

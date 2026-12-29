import { useEffect, useState } from 'react';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { useGameStore } from '../../store/gameStore.js';
import { roughSync, serverNow, syncClock } from '../blindtest/audio.js';
import Avatar from '../../components/Avatar.jsx';

/** Briques communes aux jeux faits pour se jouer réunis. */

export function useTable() {
  const { gameState, playerId, room, tv } = useGameStore();
  const p = gameState?.public;
  useEffect(() => { syncClock(); }, []);
  useEffect(() => { roughSync(p?.serverNow); }, [p?.serverNow]);
  const person = (id) => p?.players.find((x) => x.id === id) || { pseudo: '?' };
  const isHost = playerId === room?.hostId;
  // Un seul appareil fait les bruitages : la télé, sinon l'hôte
  const speaker = tv || (isHost && !room?.screens);
  return { p, priv: gameState?.private || {}, playerId, room, tv, isHost, person, speaker };
}

export function useSeconds(endsAt) {
  const [, tick] = useState(0);
  useEffect(() => { if (!endsAt) return undefined; const id = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(id); }, [endsAt]);
  return endsAt ? Math.max(0, Math.ceil((endsAt - serverNow()) / 1000)) : null;
}

export function Chrono({ endsAt, big = false }) {
  const s = useSeconds(endsAt);
  if (s === null) return null;
  return <span className={`font-display tabular-nums leading-none ${big ? 'text-9xl' : 'text-5xl'} ${s <= 5 ? 'text-rose-400' : 'text-token'}`} aria-label={`${s} secondes`}>{s}</span>;
}

/** Récupère la liste des réglages possibles auprès du serveur. */
export function useManifest(gameId) {
  const [m, setM] = useState(null);
  useEffect(() => {
    const on = ({ gameId: g, manifest }) => { if (g === gameId && manifest) setM(manifest); };
    socket.on('game:options', on);
    socket.emit('game:options', { gameId });
    return () => socket.off('game:options', on);
  }, [gameId]);
  return m;
}

export function Choices({ label, value, items, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm text-slate-300 mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {items.map((it) => {
          const on = Array.isArray(value) ? value.includes(it.id) : value === it.id;
          return (
            <button key={it.id} type="button" aria-pressed={on} onClick={() => onChange(it.id)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${on ? 'bg-brand text-white' : 'bg-white/[0.05] text-slate-300 ring-1 ring-white/[0.06]'} ${disabled ? 'cursor-default' : ''}`}>
              {it.icon && <span aria-hidden="true">{it.icon} </span>}{it.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Categories({ list, value, onChange, disabled }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return <Choices label={value.length ? 'Catégories' : 'Catégories (aucune choisie : toutes)'} value={value} items={list} onChange={toggle} disabled={disabled} />;
}

export function Ranking({ rows, playerId, unit = '' }) {
  return (
    <ol className="max-w-lg mx-auto w-full space-y-1.5 text-left">
      {rows.map((r) => {
        const rank = 1 + rows.filter((o) => o.score > r.score).length;
        return (
          <li key={r.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.id === playerId ? 'bg-brand/20 ring-1 ring-brand/50' : 'bg-white/[0.04]'}`}>
            <span className={`w-6 text-center font-bold ${rank === 1 ? 'text-token' : 'text-slate-400'}`}>{rank}</span>
            <Avatar id={r.avatar} size="sm" />
            <span className="flex-1 min-w-0 truncate font-semibold">{r.pseudo}</span>
            <span className="font-display text-2xl tabular-nums">{r.score}{unit}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function EndButtons({ isHost }) {
  if (!isHost) return null;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <button type="button" className="btn btn-token" onClick={() => api.gameAction('restart')}>Rejouer</button>
      <button type="button" className="btn btn-ghost" onClick={() => api.gameAction('endGame')}>Retour au salon</button>
    </div>
  );
}

export function HostLink({ show, onClick, children }) {
  return show ? <div className="text-center"><button type="button" className="text-xs text-slate-400 underline" style={{ minHeight: 0 }} onClick={onClick}>{children}</button></div> : null;
}

export function Start({ isHost, disabled, onClick, children }) {
  return isHost ? <button type="button" className="btn btn-token w-full text-lg disabled:opacity-40" disabled={disabled} onClick={onClick}>{children}</button> : null;
}

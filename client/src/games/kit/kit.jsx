import { useEffect, useState } from 'react';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { useGameStore } from '../../store/gameStore.js';
import { roughSync, serverNow, syncClock } from '../blindtest/audio.js';
import { SETTINGS, itemsOf, visible } from '../settings.js';
import Avatar from '../../components/Avatar.jsx';
import { canLead } from '../../lib/lead.js';

/** Briques communes aux jeux faits pour se jouer réunis. */

export function useTable() {
  const { gameState, playerId, room, tv } = useGameStore();
  const p = gameState?.public;
  useEffect(() => { syncClock(); }, []);
  useEffect(() => { roughSync(p?.serverNow); }, [p?.serverNow]);
  const person = (id) => p?.players.find((x) => x.id === id) || { pseudo: '?' };
  const isHost = canLead(room, playerId);
  // Un seul appareil fait les bruitages : la télé, sinon l'hôte
  const speaker = tv || (playerId === room?.hostId && !room?.screens);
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

export function Categories({ label, list, value, onChange, disabled }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return <Choices label={label || (value.length ? 'Catégories' : 'Catégories (aucune choisie : toutes)')} value={value} items={list} onChange={toggle} disabled={disabled} />;
}

// ───────── Réglages décrits dans games/settings.js ─────────
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Field({ f, o, ctx, onChange, disabled }) {
  return (
    <div>
      <Choices label={f.label} value={o[f.k]} items={itemsOf(f, ctx).map(([id, label]) => ({ id, label }))} onChange={onChange} disabled={disabled} />
      {f.note && <p className="mt-1.5 text-xs text-slate-400">{f.note}</p>}
    </div>
  );
}

/** Réglages principaux d'un jeu. */
export function Fields({ game, o, setO, isHost, ctx }) {
  const all = { ...SETTINGS[game].defaults, ...o };
  const list = visible(game, o, ctx, (f) => !f.more && !f.own);
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      {list.map((f) => <Field key={f.k} f={f} o={all} ctx={ctx} disabled={!isHost} onChange={(v) => setO((c) => ({ ...c, [f.k]: v }))} />)}
    </div>
  );
}

/** Le reste, replié : combien ont été changés, et un retour aux réglages d'origine. */
export function More({ game, o, setO, isHost, ctx }) {
  const { defaults } = SETTINGS[game];
  const all = { ...defaults, ...o };
  const list = visible(game, o, ctx, (f) => f.more);
  const changed = list.filter((f) => !same(all[f.k], defaults[f.k])).length;
  if (!list.length) return null;
  return (
    <details className="rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3 py-2.5">
      <summary className="cursor-pointer text-sm font-semibold text-slate-200">Plus de réglages {changed > 0 && <span className="font-normal text-token">· {changed} modifié{changed > 1 ? 's' : ''}</span>}</summary>
      <div className="mt-3 grid sm:grid-cols-2 gap-4">
        {list.map((f) => <Field key={f.k} f={f} o={all} ctx={ctx} disabled={!isHost} onChange={(v) => setO((c) => ({ ...c, [f.k]: v }))} />)}
      </div>
      {isHost && changed > 0 && <button type="button" className="mt-3 text-sm text-slate-300 underline" style={{ minHeight: 0 }} onClick={() => setO((c) => ({ ...c, ...Object.fromEntries(list.map((f) => [f.k, defaults[f.k]])) }))}>Remettre comme au début</button>}
    </details>
  );
}

/** Pendant la partie : ce que l'hôte peut changer sans l'arrêter. */
export function LiveFields({ game, o, ctx, onChange }) {
  const all = { ...SETTINGS[game]?.defaults, ...o };
  return (
    <div className="space-y-4">
      {visible(game, o, ctx, (f) => f.live).map((f) => <Field key={f.k} f={f} o={all} ctx={ctx} onChange={(v) => onChange(f.k, v)} />)}
    </div>
  );
}

/** Cartes écrites par l'hôte : gardées sur son appareil, envoyées au lancement de la partie. */
export function useCustomCards(gameId) {
  const key = `cartes:${gameId}`;
  const [state, setState] = useState(() => { try { return { text: '', only: false, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { text: '', only: false }; } });
  const save = (next) => { setState(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* stockage plein */ } };
  const count = state.text.split('\n').filter((l) => l.trim()).length;
  return { ...state, count, save, payload: { custom: state.text, customOnly: state.only } };
}

export function CustomCards({ cards, isHost, help, placeholder, min = 1 }) {
  if (!isHost) return null;
  const missing = cards.only && cards.count < min;
  return (
    <details className="rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3 py-2.5">
      <summary className="cursor-pointer text-sm font-semibold text-slate-200">Mes cartes{cards.count > 0 ? ` (${cards.count})` : ''}</summary>
      <div className="mt-2 space-y-2">
        <p className="text-xs text-slate-400">{help}</p>
        <textarea value={cards.text} onChange={(e) => cards.save({ text: e.target.value.slice(0, 20000), only: cards.only })} rows={5} placeholder={placeholder} aria-label="Mes cartes, une par ligne"
          className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-base outline-none" />
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={cards.only} onChange={(e) => cards.save({ text: cards.text, only: e.target.checked })} className="w-5 h-5 accent-brand" /> Jouer seulement avec mes cartes
        </label>
        {missing && <p className="text-xs text-amber-200">Il en faut au moins {min} pour jouer sans les cartes du jeu.</p>}
      </div>
    </details>
  );
}

/** « Moh, Lina et Yanis » */
export const joinNames = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} et ${list.at(-1)}` : list[0] || '');

/** Rangée d'avatars : qui a déjà répondu. */
export function Waiting({ players, doneIds, label }) {
  const done = new Set(doneIds);
  const list = players.filter((p) => p.here !== false);
  return (
    <div className="text-center">
      {label && <p className="text-sm text-slate-400 mb-2">{label}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {list.map((p) => <span key={p.id} title={p.pseudo} className={`rounded-full transition ${done.has(p.id) ? 'ring-2 ring-emerald-400' : 'opacity-35'}`}><Avatar id={p.avatar} size="sm" /></span>)}
      </div>
    </div>
  );
}

export function Ranking({ rows, playerId, unit = '' }) {
  const tv = useGameStore((s) => s.tv); // vu de loin : deux colonnes, en grand
  return (
    <ol className={`mx-auto w-full text-left ${tv ? `grid gap-2 text-2xl ${rows.length > 4 ? 'grid-cols-2' : 'max-w-2xl'}` : 'max-w-lg space-y-1.5'}`}>
      {rows.map((r) => {
        const rank = 1 + rows.filter((o) => o.score > r.score).length;
        return (
          <li key={r.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.id === playerId ? 'bg-brand/20 ring-1 ring-brand/50' : 'bg-white/[0.04]'}`}>
            <span className={`w-6 text-center font-bold ${rank === 1 ? 'text-token' : 'text-slate-400'}`}>{rank}</span>
            <Avatar id={r.avatar} size="sm" />
            <span className="flex-1 min-w-0 truncate font-semibold">{r.pseudo}</span>
            <span className={`font-display tabular-nums ${tv ? 'text-4xl' : 'text-2xl'}`}>{r.score}{unit}</span>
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
  return isHost ? <button type="button" className="btn btn-token w-full text-lg disabled:opacity-40 sticky bottom-3 z-10" disabled={disabled} onClick={onClick}>{children}</button> : null;
}

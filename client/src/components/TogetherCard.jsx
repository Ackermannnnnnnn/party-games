import { useState } from 'react';
import { api } from '../hooks/useSocket.js';
import Avatar from './Avatar.jsx';
import { canLead } from '../lib/lead.js';
import { useGameStore } from '../store/gameStore.js';

/** Première question de la salle : dans la même pièce ou à distance ? Les jeux ne se jouent pas de la même façon. */
export default function TogetherCard({ room, isHost }) {
  const [help, setHelp] = useState(false);
  const playerId = useGameStore((s) => s.playerId);
  const on = !!room.together;
  if (!isHost && !on) return null;
  const Option = ({ value, icon, title, text }) => (
    <button type="button" aria-pressed={on === value} onClick={() => on !== value && api.setTogether(value)}
      className={`rounded-2xl p-3 text-left transition ${on === value ? 'bg-token/15 ring-2 ring-token' : 'bg-white/[0.03] ring-1 ring-white/[0.08]'}`}>
      <span className="text-3xl leading-none" aria-hidden="true">{icon}</span>
      <span className="block mt-1.5 font-semibold text-slate-50 leading-tight">{title}</span>
      <span className="block text-xs text-slate-400 mt-0.5">{text}</span>
    </button>
  );
  return (
    <section className="card !py-4">
      {isHost ? (
        <>
          <h2 className="font-display text-2xl text-slate-50 mb-2.5">Vous êtes où ?</h2>
          <div className="grid grid-cols-2 gap-2">
            <Option value icon="🛋️" title="Dans la même pièce" text="On parle, les téléphones aident" />
            <Option value={false} icon="🌍" title="À distance" text="Tout se passe à l'écran" />
          </div>
        </>
      ) : <p className="flex items-center gap-2 font-semibold text-slate-50"><span className="text-2xl" aria-hidden="true">🛋️</span> Vous jouez dans la même pièce</p>}
      {on && (
        <div className="mt-3 space-y-3">
          <Guests room={room} canEdit={canLead(room, playerId)} />
          {room.screens > 0
            ? <p className="text-sm text-emerald-300">✓ Grand écran connecté</p>
            : isHost && (
              <div>
                <button type="button" className="text-sm font-semibold text-brand-light" style={{ minHeight: 0 }} aria-expanded={help} onClick={() => setHelp((h) => !h)}>Ajouter une télé ou un PC</button>
                {help && (
                  <ol className="mt-1.5 list-decimal pl-5 text-sm text-slate-300 space-y-1">
                    <li>Sur la télé ou le PC, ouvre <strong className="break-all">{window.location.host}/tv</strong></li>
                    <li>Tape le code <span className="ticket-code text-token">{room.code}</span></li>
                    <li>La télé n'a pas de navigateur ? Branche un PC dessus, ou partage l'écran de ton PC vers la télé.</li>
                  </ol>
                )}
              </div>
            )}
        </div>
      )}
    </section>
  );
}

/** Batterie à plat, pas envie d'installer… : on ajoute un prénom, il jouera avec le téléphone d'un autre. */
function Guests({ room, canEdit }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const guests = room.guests || [];
  if (!canEdit && !guests.length) return null;
  const add = (e) => { e.preventDefault(); if (name.trim()) api.addGuest(name.trim()); setName(''); };
  return (
    <div>
      {guests.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 mb-2">
          {guests.map((g) => (
            <li key={g.id} className="flex items-center gap-1.5 rounded-full bg-white/[0.06] pl-1 pr-2.5 py-1 text-sm">
              <Avatar id={g.avatar} size="xs" />{g.pseudo}
              {canEdit && <button type="button" aria-label={`Retirer ${g.pseudo}`} className="text-slate-400 px-1" style={{ minHeight: 0 }} onClick={() => api.removeGuest(g.id)}>✕</button>}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (open ? (
        <form className="flex gap-2" onSubmit={add}>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 20))} placeholder="Son prénom" aria-label="Prénom du joueur sans téléphone" autoComplete="off" autoFocus className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-base outline-none" />
          <button className="btn btn-ghost !py-2" disabled={!name.trim()}>Ajouter</button>
        </form>
      ) : <button type="button" className="text-sm font-semibold text-brand-light" style={{ minHeight: 0 }} onClick={() => setOpen(true)}>Ajouter quelqu'un sans téléphone</button>)}
      {open && <p className="mt-1.5 text-xs text-slate-400">Pour Mimes, Sur le front, Action ou vérité et Qui suis-je ? : on lui prête un téléphone quand c'est à lui.</p>}
    </div>
  );
}

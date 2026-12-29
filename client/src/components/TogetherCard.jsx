import { useState } from 'react';
import { api } from '../hooks/useSocket.js';

/** Mode Réunis : tout le monde dans la même pièce, avec un grand écran si on veut. */
export default function TogetherCard({ room, isHost }) {
  const [help, setHelp] = useState(false);
  const on = !!room.together;
  if (!isHost && !on) return null;
  return (
    <section className={`card !py-3 ${on ? '!ring-token/40' : ''}`}>
      <div className="flex items-center gap-3">
        <span className="text-3xl leading-none" aria-hidden="true">🛋️</span>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-50">Mode Réunis</p>
          <p className="text-sm text-slate-400">{on ? 'On joue à voix haute, le son sort d\'un seul appareil.' : 'Vous êtes tous dans la même pièce ?'}</p>
        </div>
        {isHost ? (
          <button type="button" role="switch" aria-checked={on} aria-label="Mode Réunis" onClick={() => api.setTogether(!on)} style={{ minHeight: 0 }}
            className={`relative w-14 h-8 rounded-full shrink-0 transition ${on ? 'bg-token' : 'bg-slate-600'}`}>
            <span className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${on ? 'left-7' : 'left-1'}`} />
          </button>
        ) : <span className="text-sm font-semibold text-token">Activé</span>}
      </div>
      {on && (room.screens > 0
        ? <p className="mt-2 text-sm text-emerald-300">✓ Grand écran connecté</p>
        : isHost && (
          <div className="mt-2">
            <button type="button" className="text-sm font-semibold text-brand-light" style={{ minHeight: 0 }} aria-expanded={help} onClick={() => setHelp((h) => !h)}>Ajouter une télé ou un PC</button>
            {help && (
              <ol className="mt-1.5 list-decimal pl-5 text-sm text-slate-300 space-y-1">
                <li>Sur la télé ou le PC, ouvre <strong className="break-all">{window.location.host}/tv</strong></li>
                <li>Tape le code <span className="ticket-code text-token">{room.code}</span></li>
                <li>La télé n'a pas de navigateur ? Branche un PC dessus, ou partage l'écran de ton PC vers la télé.</li>
              </ol>
            )}
          </div>
        ))}
    </section>
  );
}

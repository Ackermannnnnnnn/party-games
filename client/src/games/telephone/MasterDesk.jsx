import { useState } from 'react';
import { api } from '../../hooks/useSocket.js';
import { useGameStore } from '../../store/gameStore.js';
import Avatar from '../../components/Avatar.jsx';
import { fr } from '../../lib/fr.js';
import { RingTimer } from './GarticHeader.jsx';

const TITLE = { WRITE: 'Ils écrivent une phrase', DRAW: 'Ils dessinent', GUESS: 'Ils devinent le dessin' };

/** Le maître du jeu qui regarde : qui a fini, ce que chacun a sous les yeux, et de quoi presser les autres. */
export default function MasterDesk() {
  const { gameState } = useGameStore();
  const pub = gameState?.public || {}; const desk = gameState?.private?.desk;
  const [seen, setSeen] = useState(false); // la surprise d'abord : il choisit de regarder
  const done = new Set(pub.doneIds || []); const need = pub.requiredIds || []; const left = need.filter((id) => !done.has(id)).length;
  const of = Object.fromEntries((desk || []).map((d) => [d.id, d]));
  const line = (id) => { const d = of[id]; if (!d?.text) return null; if (pub.phase === 'GUESS') return d.sent ? `« ${d.text} » est devenu « ${d.sent} »` : `Phrase de départ : « ${d.text} »`; return `« ${d.text} »`; };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-300">Étape {pub.step + 1} sur {pub.totalSteps}</p>
          <h2 className="text-2xl font-semibold text-slate-50 leading-tight">{TITLE[pub.phase]}</h2>
          <p className="text-base text-slate-200 mt-1">{left ? `On attend encore ${left} joueur${left > 1 ? 's' : ''}.` : 'Tout le monde a fini.'}</p>
        </div>
        <RingTimer endsAt={pub.stepEndsAt} durationSec={pub.stepDurationSec} />
      </div>
      <ul className="divide-y divide-white/10">
        {(pub.players || []).map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2">
            <Avatar id={p.avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-100">{p.pseudo}</p>
              {seen && line(p.id) && <p className="text-sm text-slate-300 break-words">{fr(line(p.id))}</p>}
            </div>
            <span className={`shrink-0 text-sm font-semibold ${done.has(p.id) ? 'text-emerald-300' : need.includes(p.id) ? 'text-amber-200' : 'text-slate-400'}`}>{done.has(p.id) ? 'A fini' : need.includes(p.id) ? 'En cours' : 'Absent'}</span>
          </li>
        ))}
      </ul>
      {desk && pub.phase !== 'WRITE' && <button type="button" className="underline text-slate-200" aria-expanded={seen} onClick={() => setSeen((v) => !v)}>{seen ? 'Cacher les phrases' : 'Voir les phrases avant l\'album'}</button>}
      <button type="button" className="gp-btn-ghost w-full" onClick={() => api.gameAction('forceNext', {})}>Ne plus attendre, dans 3 secondes</button>
    </div>
  );
}

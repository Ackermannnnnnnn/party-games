import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getGame } from '../games/registry.js';
import { guideOf } from '../games/guides.js';
import { SETTINGS } from '../games/settings.js';
import { fr } from '../lib/fr.js';

/** Règles d'un jeu avec les réglages en vigueur. */
export function useGuide(gameId, ctx) { return guideOf(gameId, SETTINGS[gameId]?.defaults, ctx); }

/** Le but, les étapes numérotées, comment on gagne, un exemple. */
export default function Guide({ gameId, ctx, tv = false }) {
  const g = useGuide(gameId, ctx);
  if (!g) return null;
  return (
    <div className={tv ? 'space-y-5' : 'space-y-4'}>
      <p className={`font-semibold text-slate-50 ${tv ? 'text-3xl' : 'text-lg leading-snug'}`}>{fr(g.goal)}</p>
      <ol className={tv ? 'space-y-3.5' : 'space-y-3'}>
        {g.steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span aria-hidden="true" className={`shrink-0 rounded-full bg-brand text-white font-bold flex items-center justify-center ${tv ? 'w-10 h-10 text-xl' : 'w-7 h-7 text-sm mt-0.5'}`}>{i + 1}</span>
            <span className="min-w-0">
              <span className={`block font-semibold text-slate-50 leading-snug ${tv ? 'text-2xl' : ''}`}>{fr(title)}</span>
              <span className={`block text-slate-300 ${tv ? 'text-xl' : 'text-sm'}`}>{fr(text)}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className={`rounded-xl bg-token/10 ring-1 ring-token/30 px-3 py-2.5 text-slate-100 ${tv ? 'text-xl' : 'text-sm'}`}><strong className="text-token">Pour gagner.</strong> {fr(g.win)}</p>
      {g.ex && !tv && <p className={`rounded-xl bg-white/[0.04] px-3 py-2.5 text-slate-300 ${tv ? 'text-lg' : 'text-sm'}`}><strong className="text-slate-100">Exemple.</strong> {fr(g.ex)}</p>}
    </div>
  );
}

/** Rappel des règles pendant la partie, à tout moment. */
export function GuideModal({ gameId, ctx, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const game = getGame(gameId);
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/70 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Règles de ${game?.label}`} onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-md max-h-[88vh] flex flex-col !rounded-b-none sm:!rounded-b-3xl !p-0">
        <h2 className="px-4 pt-4 pb-3 border-b border-white/[0.06] font-display text-2xl text-slate-50"><span aria-hidden="true">{game?.icon}</span> {game?.label}</h2>
        <div className="flex-1 overflow-y-auto scrollable px-4 py-4"><Guide gameId={gameId} ctx={ctx} /></div>
        <div className="p-4 border-t border-white/[0.06]" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
          <button type="button" className="btn btn-token w-full" onClick={onClose}>J'ai compris</button>
        </div>
      </div>
    </div>, document.body);
}

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../hooks/useSocket.js';
import { LiveFields } from '../games/kit/kit.jsx';
import { getGame } from '../games/registry.js';
import { fieldsOf } from '../games/settings.js';

export const hasLiveSettings = (gameId) => fieldsOf(gameId).some((f) => f.live);

/** Réglages de la partie en cours : l'hôte ajuste sans rien arrêter. */
export default function LiveSettings({ room, options, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const game = getGame(room.gameId);
  // les réglages en vigueur : ceux de la partie, sinon ceux du salon
  const o = { ...room.gameOptions?.[room.gameId], ...options };
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/70 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Réglages de la partie" onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-md max-h-[85vh] flex flex-col !rounded-b-none sm:!rounded-b-3xl !p-0">
        <div className="px-4 pt-4 pb-3 border-b border-white/[0.06]">
          <h2 className="font-display text-2xl text-slate-50">Réglages · {game?.label}</h2>
          <p className="text-sm text-slate-400">La partie continue. Les temps changent dès le prochain tour.</p>
        </div>
        <div className="flex-1 overflow-y-auto scrollable px-4 py-4">
          <LiveFields game={room.gameId} o={o} ctx={{ together: !!room.together, n: room.players.length }} onChange={(k, v) => api.tuneGame({ [k]: v })} />
        </div>
        <div className="p-4 border-t border-white/[0.06]" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
          <button type="button" className="btn btn-token w-full" onClick={onClose}>Reprendre la partie</button>
        </div>
      </div>
    </div>, document.body);
}

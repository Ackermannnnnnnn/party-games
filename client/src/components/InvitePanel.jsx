import { useEffect, useState } from 'react';
import QrCode from './QrCode.jsx';

/** Invitation : QR code à scanner, lien à copier ou à partager. */
export default function InvitePanel({ code, onClose }) {
  const link = `${window.location.origin}/room/${code}`;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('Copie le lien :', link); }
  };
  const share = async () => {
    try { await navigator.share({ title: 'Party Games', text: `Rejoins ma room ${code} !`, url: link }); } catch { /* partage annulé */ }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Inviter des joueurs" className="card w-full max-w-sm text-center space-y-4" onClick={(e) => e.stopPropagation()}>
        <div>
          <h2 className="font-display text-2xl text-slate-50">Scanne pour rejoindre</h2>
          <p className="text-sm text-slate-400 mt-1">Avec l'appareil photo du téléphone.</p>
        </div>
        <QrCode text={link} className="w-full max-w-[260px] mx-auto rounded-xl" label={`QR code pour rejoindre la room ${code}`} />
        <p className="text-sm text-slate-300">Ou avec le code <span className="ticket-code text-lg text-token">{code}</span></p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-token flex-1" onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
          {typeof navigator.share === 'function' && <button type="button" className="btn btn-ghost flex-1" onClick={share}>Partager</button>}
        </div>
        <button type="button" className="text-xs text-slate-400 underline" style={{ minHeight: 0 }} onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}

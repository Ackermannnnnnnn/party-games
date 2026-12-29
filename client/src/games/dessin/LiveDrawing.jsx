import { useEffect, useRef, useState } from 'react';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { CANVAS_H, CANVAS_W, createCanvas, drawOp, drawStroke, renderAll } from '../telephone/drawing.js';

/**
 * Le dessin de la manche, reçu trait par trait. S'il manque un morceau (réseau coupé, page rechargée),
 * on redemande le dessin complet. L'écran de télé le reçoit directement dans son état.
 */
export function useDrawing(p, priv) {
  const [d, setD] = useState({ key: 0, ops: [], live: null });
  const ref = useRef(d);
  const put = (next) => { ref.current = next; setD(next); };

  useEffect(() => {
    const on = (e) => {
      if (e?.type !== 'draw') return;
      const m = e.payload;
      const cur = ref.current.key === m.key ? ref.current : { key: m.key, ops: [], live: null };
      if (m.ops) put({ key: m.key, ops: m.ops, live: null });
      else if (m.live) put({ ...cur, live: m.live });
      else if (m.op && m.n === cur.ops.length + 1) put({ key: m.key, ops: [...cur.ops, m.op], live: null });
      else if (m.op && m.n > cur.ops.length) api.gameAction('sync');
    };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, []);

  useEffect(() => { if (priv.screen && priv.ops && (priv.key !== ref.current.key || priv.ops.length !== ref.current.ops.length)) put({ key: priv.key, ops: priv.ops, live: null }); }, [priv.ops, priv.key]);

  // Filet de sécurité : il nous manque des traits que le serveur a déjà
  const mine = d.key === p.key ? d : { key: p.key, ops: [], live: null };
  useEffect(() => {
    if (priv.screen || mine.ops.length >= p.opCount) return undefined;
    const t = setTimeout(() => { if ((ref.current.key === p.key ? ref.current.ops.length : 0) < p.opCount) api.gameAction('sync'); }, 900);
    return () => clearTimeout(t);
  }, [p.key, p.opCount, mine.ops.length]);
  return mine;
}

/** Affichage en direct : on n'ajoute que le nouveau trait (repeindre les remplissages à chaque fois serait lent). */
export function LiveView({ drawing, className = '' }) {
  const canvas = useRef(null);
  const base = useRef(null);
  const painted = useRef(null);
  useEffect(() => {
    if (!base.current) base.current = createCanvas();
    const b = base.current.getContext('2d', { willReadFrequently: true });
    const prev = painted.current;
    const { ops, key, live } = drawing;
    if (prev && prev.key === key && ops.length >= prev.ops.length && prev.ops.every((o, i) => o === ops[i])) for (const op of ops.slice(prev.ops.length)) drawOp(b, op);
    else renderAll(b, ops);
    painted.current = { key, ops };
    const ctx = canvas.current.getContext('2d');
    ctx.drawImage(base.current, 0, 0);
    if (live) drawStroke(ctx, live);
  }, [drawing]);
  return <canvas ref={canvas} width={CANVAS_W} height={CANVAS_H} role="img" aria-label="Dessin en cours" className={`block w-full h-auto rounded-2xl bg-white ${className}`} style={{ aspectRatio: '4 / 3' }} />;
}

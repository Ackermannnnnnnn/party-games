import { useEffect, useState } from 'react';

/** Écran d'un téléphone posé sur le front : plein écran, en largeur même si la rotation est bloquée, sans mise en veille. */
export default function ForeheadScreen({ className = '', onClick, children }) {
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight);
  useEffect(() => {
    const on = () => setWide(window.innerWidth > window.innerHeight);
    window.addEventListener('resize', on);
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { window.removeEventListener('resize', on); lock?.release?.().catch?.(() => {}); };
  }, []);
  const box = wide ? { inset: 0 } : { width: '100vh', height: '100vw', top: '50%', left: '50%', transform: 'translate(-50%, -50%) rotate(90deg)' };
  return (
    <div onClick={onClick} className={`fixed inset-0 z-[70] overflow-hidden transition-colors ${className} text-white select-none`}>
      <div className="absolute flex flex-col items-center justify-center text-center p-4" style={box}>{children(wide ? 'vw' : 'vh')}</div>
    </div>
  );
}

/** Le mot, aussi grand que possible. */
export function BigWord({ word, unit }) {
  const longest = Math.max(...word.split(' ').map((x) => x.length), 5);
  return <p className="font-display leading-[1.02]" style={{ fontSize: `min(13${unit}, ${(150 / longest).toFixed(1)}${unit})` }}>{word}</p>;
}

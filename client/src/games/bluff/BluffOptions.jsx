import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Fields, More, Start, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function BluffOptions({ playerCount, together, onStart }) {
  const m = useManifest('bluff');
  const [o, setO, isHost] = useGameOptions('bluff', SETTINGS.bluff.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'bluff', o, setO, isHost, ctx: { together, n: playerCount } };
  const pts = (n) => `${n} point${n > 1 ? 's' : ''}`;
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      <p className="text-xs text-slate-400">{m.facts} faits vrais, tous plus bizarres les uns que les autres. Trouver la vérité : {pts(o.truthPts)}. Piéger quelqu'un : {pts(o.trapPts)}.</p>
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>Lancer la partie</Start>
    </div>
  );
}

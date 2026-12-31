import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Fields, Start } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function CemantixOptions({ playerCount, together, onStart }) {
  const [o, setO, isHost] = useGameOptions('cemantix', SETTINGS.cemantix.defaults);
  const p = { game: 'cemantix', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <p className="text-xs text-slate-400">Propose des mots pour trouver le mot secret. Plus le sens est proche, plus il fait chaud. Dans les 1000 mots les plus proches, une jauge en ‰ indique si tu brûles.</p>
      <Start isHost={isHost} onClick={() => onStart(o)}>Lancer la partie</Start>
    </div>
  );
}

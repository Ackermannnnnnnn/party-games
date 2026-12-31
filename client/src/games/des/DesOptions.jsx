import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Fields, More, Start, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function DesOptions({ playerCount, together, onStart }) {
  const m = useManifest('des');
  const [o, setO, isHost] = useGameOptions('des', SETTINGS.des.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'des', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      {playerCount > m.maxPlayers && <p className="text-xs text-amber-200">{m.maxPlayers} joueurs au maximum : les autres regarderont.</p>}
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>Lancer les dés</Start>
    </div>
  );
}

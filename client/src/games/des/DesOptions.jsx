import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Choices, Start, useManifest } from '../kit/kit.jsx';

const YES = [{ id: true, label: 'Oui' }, { id: false, label: 'Non' }];

export default function DesOptions({ playerCount, onStart }) {
  const m = useManifest('des');
  const [o, setO, isHost] = useGameOptions('des', { dice: 0, turnSec: 45, wild: true, exact: true });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Dés par joueur" value={o.dice} items={[{ id: 0, label: `Auto (${playerCount <= 3 ? 5 : playerCount <= 5 ? 4 : 3})` }, ...[3, 4, 5, 6].map((n) => ({ id: n, label: n }))]} onChange={set('dice')} disabled={!isHost} />
        <Choices label="Temps par tour" value={o.turnSec} items={m.turnSecs.map((n) => ({ id: n, label: n ? `${n} s` : 'Sans limite' }))} onChange={set('turnSec')} disabled={!isHost} />
        <Choices label="Les 1 sont des jokers" value={o.wild} items={YES} onChange={set('wild')} disabled={!isHost} />
        <Choices label="Annonce « Pile ! » autorisée" value={o.exact} items={YES} onChange={set('exact')} disabled={!isHost} />
      </div>
      {playerCount > m.maxPlayers && <p className="text-xs text-amber-200">{m.maxPlayers} joueurs au maximum : les autres regarderont.</p>}
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>Lancer les dés</Start>
    </div>
  );
}

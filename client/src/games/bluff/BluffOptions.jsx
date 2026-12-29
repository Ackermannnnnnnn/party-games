import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Choices, Start, useManifest } from '../kit/kit.jsx';

export default function BluffOptions({ playerCount, onStart }) {
  const m = useManifest('bluff');
  const [o, setO, isHost] = useGameOptions('bluff', { rounds: 8, writeSec: 60 });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Manches" value={o.rounds} items={m.rounds.map((n) => ({ id: n, label: n }))} onChange={set('rounds')} disabled={!isHost} />
        <Choices label="Temps pour inventer" value={o.writeSec} items={m.writeSecs.map((n) => ({ id: n, label: `${n} s` }))} onChange={set('writeSec')} disabled={!isHost} />
      </div>
      <p className="text-xs text-slate-400">{m.facts} faits vrais, tous plus bizarres les uns que les autres. Trouver la vérité : 2 points. Piéger quelqu'un : 1 point.</p>
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>Lancer la partie</Start>
    </div>
  );
}

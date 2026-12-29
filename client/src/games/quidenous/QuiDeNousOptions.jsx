import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

export default function QuiDeNousOptions({ playerCount, onStart }) {
  const m = useManifest('quidenous');
  const cards = useCustomCards('quidenous');
  const [o, setO, isHost] = useGameOptions('quidenous', { mode: 'mix', count: 15 });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Questions" value={o.mode} items={[{ id: 'mix', label: 'Les deux' }, { id: 'qui', label: 'Qui de nous… ?' }, { id: 'prefere', label: 'Tu préfères…' }]} onChange={set('mode')} disabled={!isHost} />
        <Choices label="Nombre" value={o.count} items={m.counts.map((n) => ({ id: n, label: n }))} onChange={set('count')} disabled={!isHost} />
      </div>
      <CustomCards cards={cards} isHost={isHost} help="Une question par ligne. Pour un « Tu préfères », sépare les deux choix par une barre |" placeholder={'Qui de nous ronfle le plus ?\nSoirée ciné | Soirée jeux'} />
      <Start isHost={isHost} disabled={playerCount < 3} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

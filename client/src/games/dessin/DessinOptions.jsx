import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

export default function DessinOptions({ playerCount, onStart }) {
  const m = useManifest('dessin');
  const cards = useCustomCards('dessin');
  const [o, setO, isHost] = useGameOptions('dessin', { laps: 1, drawSec: 80, hints: true, categories: [] });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-4">
        <Choices label="Dessins par joueur" value={o.laps} items={[1, 2, 3, 4].map((n) => ({ id: n, label: n }))} onChange={set('laps')} disabled={!isHost} />
        <Choices label="Temps par dessin" value={o.drawSec} items={m.drawSecs.map((n) => ({ id: n, label: `${n} s` }))} onChange={set('drawSec')} disabled={!isHost} />
        <Choices label="Lettres révélées peu à peu" value={o.hints} items={[{ id: true, label: 'Oui' }, { id: false, label: 'Non' }]} onChange={set('hints')} disabled={!isHost} />
      </div>
      <Categories list={m.categories} value={o.categories} onChange={set('categories')} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={3} help="Un mot à dessiner par ligne." placeholder={'La voiture en panne\nNotre salon'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

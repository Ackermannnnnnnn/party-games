import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

export default function FrontOptions({ playerCount, onStart }) {
  const m = useManifest('front');
  const cards = useCustomCards('front');
  const [o, setO, isHost] = useGameOptions('front', { turnSec: 60, laps: 1, categories: [] });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Temps par tour" value={o.turnSec} items={m.turnSecs.map((n) => ({ id: n, label: `${n} s` }))} onChange={set('turnSec')} disabled={!isHost} />
        <Choices label="Tours par joueur" value={o.laps} items={[1, 2, 3].map((n) => ({ id: n, label: n }))} onChange={set('laps')} disabled={!isHost} />
      </div>
      <Categories list={m.categories} value={o.categories} onChange={set('categories')} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={10} help="Un mot ou une expression par ligne : prénoms de la bande, souvenirs, blagues entre vous…" placeholder={'Le chat des voisins\nLa soirée au bord du lac'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

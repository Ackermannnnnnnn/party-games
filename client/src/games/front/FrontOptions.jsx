import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function FrontOptions({ playerCount, together, onStart }) {
  const m = useManifest('front');
  const cards = useCustomCards('front');
  const [o, setO, isHost] = useGameOptions('front', SETTINGS.front.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'front', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      <Categories list={m.categories} value={o.categories} onChange={(v) => setO((c) => ({ ...c, categories: v }))} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={10} help="Un mot ou une expression par ligne : prénoms de la bande, souvenirs, blagues entre vous…" placeholder={'Le chat des voisins\nLa soirée au bord du lac'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

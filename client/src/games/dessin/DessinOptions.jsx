import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function DessinOptions({ playerCount, together, onStart }) {
  const m = useManifest('dessin');
  const cards = useCustomCards('dessin');
  const [o, setO, isHost] = useGameOptions('dessin', SETTINGS.dessin.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'dessin', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      <Categories list={m.categories} value={o.categories} onChange={(v) => setO((c) => ({ ...c, categories: v }))} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={3} help="Un mot à dessiner par ligne." placeholder={'La voiture en panne\nNotre salon'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

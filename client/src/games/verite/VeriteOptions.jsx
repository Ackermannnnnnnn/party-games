import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

export default function VeriteOptions({ playerCount, onStart }) {
  const m = useManifest('verite');
  const cards = useCustomCards('verite');
  const [o, setO, isHost] = useGameOptions('verite', { level: 'amis', order: 'random', turns: 20 });
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  return (
    <div className="space-y-4">
      <div>
        <Choices label="Ambiance" value={o.level} items={m.levels} onChange={set('level')} disabled={!isHost} />
        <p className="text-xs text-slate-400 mt-1.5">{m.levels.find((l) => l.id === o.level)?.desc}</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Qui joue ?" value={o.order} items={[{ id: 'random', label: 'Au hasard' }, { id: 'turn', label: 'Chacun son tour' }]} onChange={set('order')} disabled={!isHost} />
        <Choices label="Nombre de tours" value={o.turns} items={m.turns.map((n) => ({ id: n, label: n }))} onChange={set('turns')} disabled={!isHost} />
      </div>
      <p className="text-xs text-slate-400">Vérité : 1 point. Action : 2 points. On peut toujours refuser, sans point.</p>
      <CustomCards cards={cards} isHost={isHost} min={1} help="Une carte par ligne. Commence par « A: » pour une action, par « V: » pour une vérité. Écris {x} pour tirer un joueur au hasard." placeholder={'V: Quel est ton pire souvenir avec {x} ?\nA: Imite le rire de {x}.'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

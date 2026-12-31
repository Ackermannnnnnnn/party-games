import { useGameOptions } from '../../hooks/useGameOptions.js';
import { CustomCards, Fields, More, Start, useCustomCards } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function QuiDeNousOptions({ playerCount, together, onStart }) {
  const cards = useCustomCards('quidenous');
  const [o, setO, isHost] = useGameOptions('quidenous', SETTINGS.quidenous.defaults);
  const p = { game: 'quidenous', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      <CustomCards cards={cards} isHost={isHost} help="Une question par ligne. Pour un « Tu préfères », sépare les deux choix par une barre |" placeholder={'Qui de nous ronfle le plus ?\nSoirée ciné | Soirée jeux'} />
      <Start isHost={isHost} disabled={playerCount < 3} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

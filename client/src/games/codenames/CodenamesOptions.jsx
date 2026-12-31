import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Fields, More, Start } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function CodenamesOptions({ playerCount, together, onStart }) {
  const [o, setO, isHost] = useGameOptions('codenames', SETTINGS.codenames.defaults);
  const p = { game: 'codenames', o, setO, isHost, ctx: { together, n: playerCount } };
  const coop = playerCount < 4 || o.mode === 'ensemble';
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">
        {coop
          ? 'Vous jouez tous ensemble contre le jeu : un espion fait deviner les cartes rouges aux autres. À la fin de chaque tour, le jeu découvre une carte bleue. Trouvez tout avant lui.'
          : 'Deux équipes. L\'espion de chacune voit quelles cartes sont les siennes et les fait deviner avec un seul mot et un nombre.'}
        {playerCount < 4 && ' À partir de quatre, vous pourrez faire deux équipes.'}
      </p>
      <Fields {...p} />
      <More {...p} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>{coop ? 'Choisir l\'espion' : 'Faire les équipes'}</Start>
    </div>
  );
}

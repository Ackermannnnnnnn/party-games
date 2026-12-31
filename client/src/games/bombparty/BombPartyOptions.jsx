import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Fields, More, Start } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function BombPartyOptions({ playerCount, together, onStart }) {
  const [o, setO, isHost] = useGameOptions('bombparty', SETTINGS.bombparty.defaults);
  const p = { game: 'bombparty', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <Fields {...p} />
      <More {...p} />
      <p className="text-xs text-slate-400">
        Trouve vite un mot qui contient la syllabe affichée (<strong>AIL</strong> → travail). Si la bombe explose entre tes mains, tu perds une vie.
        {!together && ' Plus de 500 000 mots acceptés, accents et tirets facultatifs.'}
      </p>
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart(o)}>Lancer la partie</Start>
    </div>
  );
}

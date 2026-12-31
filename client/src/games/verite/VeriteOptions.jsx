import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Choices, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function VeriteOptions({ playerCount, together, onStart }) {
  const m = useManifest('verite');
  const cards = useCustomCards('verite');
  const [o, setO, isHost] = useGameOptions('verite', SETTINGS.verite.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'verite', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <div>
        <Choices label="Ambiance" value={o.level} items={m.levels} onChange={(v) => setO((c) => ({ ...c, level: v }))} disabled={!isHost} />
        <p className="text-xs text-slate-400 mt-1.5">{m.levels.find((l) => l.id === o.level)?.desc}</p>
      </div>
      <Fields {...p} />
      <More {...p} />
      <p className="text-xs text-slate-400">Vérité : 1 point. Action : 2 points. On peut toujours refuser{o.refusal ? `, mais ça coûte ${o.refusal} point${o.refusal > 1 ? 's' : ''}` : ', sans point'}.</p>
      <CustomCards cards={cards} isHost={isHost} min={1} help="Une carte par ligne. Commence par « A: » pour une action, par « V: » pour une vérité. Écris {x} pour tirer un joueur au hasard." placeholder={'V: Quel est ton pire souvenir avec {x} ?\nA: Imite le rire de {x}.'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Lancer la partie</Start>
    </div>
  );
}

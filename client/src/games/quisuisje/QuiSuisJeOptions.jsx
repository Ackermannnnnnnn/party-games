import { useEffect } from 'react';
import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { explain, formatFor, roundsFor } from './plan.js';
import { SETTINGS } from '../settings.js';

export default function QuiSuisJeOptions({ playerCount, together, onStart }) {
  const m = useManifest('quisuisje');
  const cards = useCustomCards('quisuisje');
  const [o, setO, isHost] = useGameOptions('quisuisje', SETTINGS.quisuisje.defaults);
  useEffect(() => { if (m && isHost && !o.decks.length) setO((c) => ({ ...c, decks: m.defaults.decks })); }, [m, o.decks.length]);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  const n = Math.max(4, playerCount);
  const odd = n % 2 === 1;
  const p = { game: 'quisuisje', o, setO, isHost, ctx: { together, n: playerCount } };
  return (
    <div className="space-y-4">
      <div>
        <Choices label={`Équipes à ${n}`} value={formatFor(o.format, n)} onChange={set('format')} disabled={!isHost}
          items={[
            { id: 'fixe', label: n === 4 ? '2 contre 2' : n === 5 ? '2 contre 3' : odd ? 'Équipes fixes, une de trois' : 'Équipes de deux fixes' },
            { id: 'tournant', label: odd ? 'Maître du jeu qui tourne' : 'Duos qui changent' },
          ]} />
        <p className="mt-2 text-sm text-slate-400">{explain(o.format, n)}</p>
      </div>
      <Choices label="Manches" value={o.laps} items={[1, 2, 3, 4].map((l) => ({ id: l, label: roundsFor(o.format, n, l) }))} onChange={set('laps')} disabled={!isHost} />
      <Fields {...p} />
      <More {...p} />
      <Categories label="Cartes (ne coche que ce que tout le monde connaît)" list={m.decks} value={o.decks} onChange={set('decks')} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={8} help="Une carte par ligne : une personne, un personnage, un animal, un objet…" placeholder={'Notre prof de maths\nLe chat des voisins'} />
      <Start isHost={isHost} disabled={playerCount < 4} onClick={() => onStart({ ...o, ...cards.payload })}>{playerCount < 4 ? 'Il faut 4 joueurs' : 'Lancer la partie'}</Start>
    </div>
  );
}

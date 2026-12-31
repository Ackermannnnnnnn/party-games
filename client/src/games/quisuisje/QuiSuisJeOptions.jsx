import { useEffect } from 'react';
import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { explain, formatFor, roundsFor } from './plan.js';

const YES = [{ id: true, label: 'Oui' }, { id: false, label: 'Non' }];

export default function QuiSuisJeOptions({ playerCount, together, onStart }) {
  const m = useManifest('quisuisje');
  const cards = useCustomCards('quisuisje');
  const [o, setO, isHost] = useGameOptions('quisuisje', { format: 'auto', laps: 1, pace: 'tour', again: true, turnSec: 45, decks: [] });
  useEffect(() => { if (m && isHost && !o.decks.length) setO((c) => ({ ...c, decks: m.defaults.decks })); }, [m, o.decks.length]);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  const n = Math.max(4, playerCount);
  const odd = n % 2 === 1;
  const turns = !together && o.pace !== 'ensemble'; // réunis : on se parle, l'appli ne compte pas les tours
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
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Manches" value={o.laps} items={[1, 2, 3].map((l) => ({ id: l, label: roundsFor(o.format, n, l) }))} onChange={set('laps')} disabled={!isHost} />
        {!together && <Choices label="Rythme" value={o.pace} items={[{ id: 'tour', label: 'Chacun son tour' }, { id: 'ensemble', label: 'Tous en même temps' }]} onChange={set('pace')} disabled={!isHost} />}
        {turns && <Choices label="Un « oui » fait rejouer" value={o.again} items={YES} onChange={set('again')} disabled={!isHost} />}
        {turns && <Choices label="Temps par question" value={o.turnSec} items={m.turnSecs.map((s) => ({ id: s, label: s ? `${s} s` : 'Sans limite' }))} onChange={set('turnSec')} disabled={!isHost} />}
      </div>
      <Categories label="Cartes (ne coche que ce que tout le monde connaît)" list={m.decks} value={o.decks} onChange={set('decks')} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={8} help="Une carte par ligne : une personne, un personnage, un animal, un objet…" placeholder={'Notre prof de maths\nLe chat des voisins'} />
      <Start isHost={isHost} disabled={playerCount < 4} onClick={() => onStart({ ...o, ...cards.payload })}>{playerCount < 4 ? 'Il faut 4 joueurs' : 'Lancer la partie'}</Start>
    </div>
  );
}

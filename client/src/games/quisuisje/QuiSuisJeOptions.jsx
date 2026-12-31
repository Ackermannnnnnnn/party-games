import { useEffect } from 'react';
import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { roundsFor } from './plan.js';
import { SETTINGS, itemsOf } from '../settings.js';

const PACES = {
  chrono: 'Une équipe passe, son temps est noté, puis l\'autre essaie de faire mieux. Tout le monde regarde.',
  tour: 'Une question chacun son tour. Oui : on rejoue. Non : c\'est aux autres. Ton chrono ne tourne que quand c\'est à toi.',
  ensemble: 'Chaque équipe cherche dans son coin, en même temps. Le plus rapide gagne la manche. Idéal quand vous êtes nombreux.',
};

export default function QuiSuisJeOptions({ playerCount, together, onStart }) {
  const m = useManifest('quisuisje');
  const cards = useCustomCards('quisuisje');
  const [o, setO, isHost] = useGameOptions('quisuisje', SETTINGS.quisuisje.defaults);
  useEffect(() => { if (m && isHost && !o.decks?.length) setO((c) => ({ ...c, decks: m.defaults.decks })); }, [m, o.decks?.length]);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  const p = { game: 'quisuisje', o, setO, isHost, ctx: { together, n: playerCount } };
  const n = Math.max(2, playerCount);
  // durée : on trouve en général vers la moitié du temps, plus vingt secondes entre deux passages
  const turn = ((o.maxSec || 240) * 0.55 + 20) / 60;
  const turns = o.format === 'tournant' ? roundsFor('tournant', n, 2, o.laps) * (o.pace === 'ensemble' ? 1 : Math.floor(n / 2)) : o.pace === 'ensemble' ? o.laps * 2 : n * o.laps;
  const paces = itemsOf(SETTINGS.quisuisje.fields.find((f) => f.k === 'pace'), p.ctx);
  return (
    <div className="space-y-4">
      <fieldset disabled={!isHost}>
        <legend className="text-sm text-slate-300 mb-1.5">Déroulement</legend>
        <div className="space-y-2">
          {paces.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={o.pace === id} onClick={() => set('pace')(id)} className={`w-full text-left rounded-xl px-3 py-2.5 transition ${o.pace === id ? 'bg-brand/20 ring-2 ring-brand' : 'bg-white/[0.04] ring-1 ring-white/[0.06]'}`}>
              <span className="block font-semibold text-slate-50">{label}</span><span className="block text-sm text-slate-300">{PACES[id]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-slate-400">Environ {Math.max(3, Math.round(turns * turn))} minutes à {n}. Les équipes se choisissent à l'écran suivant.</p>
      <Fields {...p} />
      <More {...p} />
      <Categories label="Cartes (ne coche que ce que tout le monde connaît)" list={m.decks} value={o.decks || []} onChange={set('decks')} disabled={!isHost} />
      <CustomCards cards={cards} isHost={isHost} min={8} help="Une carte par ligne : une personne, un personnage, un animal, un objet…" placeholder={'Notre prof de maths\nLe chat des voisins'} />
      <Start isHost={isHost} disabled={playerCount < 2} onClick={() => onStart({ ...o, ...cards.payload })}>Continuer</Start>
    </div>
  );
}

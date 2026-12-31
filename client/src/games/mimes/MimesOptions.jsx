import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

const DEFAULTS = { teams: 2, turnSec: 45, modes: ['decrire', 'mot', 'mime'], same: false, cards: 15, categories: [] };

export default function MimesOptions({ playerCount, onStart }) {
  const m = useManifest('mimes');
  const cards = useCustomCards('mimes');
  const [o, setO, isHost] = useGameOptions('mimes', DEFAULTS);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  const toggleMode = (id) => setO((c) => { const next = c.modes.includes(id) ? c.modes.filter((x) => x !== id) : [...c.modes, id]; return next.length ? { ...c, modes: next } : c; });
  // durée : chacun joue une fois par manche, avec une quinzaine de secondes entre deux tours
  const n = Math.max(4, playerCount); const teams = Math.min(o.teams, Math.floor(n / 2));
  const turns = Math.ceil(n / teams) * teams;
  const minutes = Math.round(o.modes.reduce((t, id) => t + turns * (o.turnSec + (id === 'mime' ? m.mimeBonus : 0) + 15), 0) / 60);
  return (
    <div className="space-y-4">
      <Choices label="Manches" value={o.modes} items={m.modes} onChange={toggleMode} disabled={!isHost} />
      {!o.same && <p className="text-sm text-slate-400">Chacun joue une fois par manche, avec de nouvelles cartes : environ {minutes} minutes à {n}.</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        <Choices label="Équipes" value={o.teams} items={[2, 3, 4].map((x) => ({ id: x, label: x }))} onChange={set('teams')} disabled={!isHost} />
        <Choices label={`Temps par tour (+${m.mimeBonus} s pour mimer)`} value={o.turnSec} items={m.turnSecs.map((x) => ({ id: x, label: `${x} s` }))} onChange={set('turnSec')} disabled={!isHost} />
        <Choices label="D'une manche à l'autre" value={o.same === true} items={[{ id: false, label: 'Nouvelles cartes' }, { id: true, label: 'Les mêmes cartes' }]} onChange={set('same')} disabled={!isHost} />
        {o.same && <Choices label="Cartes dans le paquet" value={o.cards} items={m.decks.map((x) => ({ id: x, label: x }))} onChange={set('cards')} disabled={!isHost} />}
      </div>
      {o.same && <p className="text-sm text-slate-400">La manche dure jusqu'à la fin du paquet, puis on recommence avec les mêmes cartes : il faut s'en souvenir.</p>}
      <Categories list={m.categories} value={o.categories} onChange={set('categories')} disabled={!isHost} />
      {o.teams > Math.floor(playerCount / 2) && playerCount >= 4 && <p className="text-xs text-amber-200">Il faut deux joueurs par équipe : vous jouerez à {Math.floor(playerCount / 2)} équipes.</p>}
      <CustomCards cards={cards} isHost={isHost} min={10} help="Un mot ou une expression par ligne : prénoms de la bande, souvenirs, blagues entre vous…" placeholder={'Le chat des voisins\nLa soirée au bord du lac'} />
      <Start isHost={isHost} disabled={playerCount < 4} onClick={() => onStart({ ...o, ...cards.payload })}>Faire les équipes</Start>
    </div>
  );
}

import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Fields, More, Start, useCustomCards, useManifest } from '../kit/kit.jsx';
import { SETTINGS } from '../settings.js';

export default function MimesOptions({ playerCount, together, onStart }) {
  const m = useManifest('mimes');
  const cards = useCustomCards('mimes');
  const [o, setO, isHost] = useGameOptions('mimes', SETTINGS.mimes.defaults);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const p = { game: 'mimes', o, setO, isHost, ctx: { together, n: playerCount } };
  const toggleMode = (id) => setO((c) => { const next = c.modes.includes(id) ? c.modes.filter((x) => x !== id) : [...c.modes, id]; return next.length ? { ...c, modes: next } : c; });
  // durée : une quinzaine de secondes entre deux tours
  const n = Math.max(4, playerCount); const teams = Math.min(o.teams, Math.floor(n / 2));
  const turns = Math.ceil(n / teams) * teams * o.laps;
  const slow = (id) => m.modes.find((x) => x.id === id)?.slow;
  const minutes = Math.round(o.modes.reduce((t, id) => t + turns * (o.turnSec + (slow(id) ? o.bonus : 0) + 15), 0) / 60);
  return (
    <div className="space-y-4">
      <Choices label="Manches" value={o.modes} items={m.modes} onChange={toggleMode} disabled={!isHost} />
      <p className="text-sm text-slate-400">{o.same ? 'La manche dure jusqu\'à la fin du paquet, puis on recommence avec les mêmes cartes : il faut s\'en souvenir.' : `Chacun joue ${o.laps > 1 ? `${o.laps} fois` : 'une fois'} par manche, avec de nouvelles cartes : environ ${minutes} minutes à ${n}.`}</p>
      <Fields {...p} />
      <More {...p} />
      <Categories list={m.categories} value={o.categories} onChange={(v) => setO((c) => ({ ...c, categories: v }))} disabled={!isHost} />
      {o.teams > Math.floor(playerCount / 2) && playerCount >= 4 && <p className="text-xs text-amber-200">Il faut deux joueurs par équipe : vous jouerez à {Math.floor(playerCount / 2)} équipes.</p>}
      <CustomCards cards={cards} isHost={isHost} min={10} help="Un mot ou une expression par ligne : prénoms de la bande, souvenirs, blagues entre vous…" placeholder={'Le chat des voisins\nLa soirée au bord du lac'} />
      <Start isHost={isHost} disabled={playerCount < 4} onClick={() => onStart({ ...o, ...cards.payload })}>Faire les équipes</Start>
    </div>
  );
}

import { useGameOptions } from '../../hooks/useGameOptions.js';
import { Categories, Choices, CustomCards, Start, useCustomCards, useManifest } from '../kit/kit.jsx';

const DEFAULTS = { teams: 2, turnSec: 45, cards: 30, modes: ['decrire', 'mot', 'mime'], same: false, categories: [] };

export default function MimesOptions({ playerCount, onStart }) {
  const m = useManifest('mimes');
  const cards = useCustomCards('mimes');
  const [o, setO, isHost] = useGameOptions('mimes', DEFAULTS);
  if (!m) return <p className="text-sm text-slate-400">Chargement des options…</p>;
  const set = (k) => (v) => setO((c) => ({ ...c, [k]: v }));
  const toggleMode = (id) => setO((c) => { const next = c.modes.includes(id) ? c.modes.filter((x) => x !== id) : [...c.modes, id]; return next.length ? { ...c, modes: next } : c; });
  // même calcul que le serveur (cardsPerRound) : moins de cartes plutôt que des répétitions
  const pool = (cards.only && cards.count >= 10 ? 0 : m.categories.reduce((n, c) => n + (!o.categories.length || o.categories.includes(c.id) ? c.count : 0), 0)) + cards.count;
  const per = Math.min(o.cards, pool, o.same ? o.cards : Math.max(10, Math.floor(pool / o.modes.length)));
  return (
    <div className="space-y-4">
      <Choices label="Manches" value={o.modes} items={m.modes} onChange={toggleMode} disabled={!isHost} />
      <div className="grid sm:grid-cols-3 gap-4">
        <Choices label="Équipes" value={o.teams} items={[2, 3, 4].map((n) => ({ id: n, label: n }))} onChange={set('teams')} disabled={!isHost} />
        <Choices label="Temps par tour" value={o.turnSec} items={m.turnSecs.map((n) => ({ id: n, label: `${n} s` }))} onChange={set('turnSec')} disabled={!isHost} />
        <Choices label="Cartes par manche" value={o.cards} items={m.decks.map((n) => ({ id: n, label: n }))} onChange={set('cards')} disabled={!isHost} />
      </div>
      {o.modes.length > 1 && (
        <div>
          <Choices label="À la manche suivante" value={o.same === true} items={[{ id: false, label: 'Nouvelles cartes' }, { id: true, label: 'Les mêmes cartes' }]} onChange={set('same')} disabled={!isHost} />
          {o.same && <p className="mt-2 text-sm text-slate-400">On a déjà vu les cartes : il faut s'en souvenir pour deviner avec un seul mot ou un mime.</p>}
        </div>
      )}
      {per < o.cards && <p className="text-xs text-amber-200">Avec ce choix de cartes : {per} par manche{o.same ? '' : ', pour ne pas répéter les mots'}.</p>}
      <Categories list={m.categories} value={o.categories} onChange={set('categories')} disabled={!isHost} />
      {o.teams > Math.floor(playerCount / 2) && playerCount >= 4 && <p className="text-xs text-amber-200">Il faut deux joueurs par équipe : vous jouerez à {Math.floor(playerCount / 2)} équipes.</p>}
      <CustomCards cards={cards} isHost={isHost} min={10} help="Un mot ou une expression par ligne : prénoms de la bande, souvenirs, blagues entre vous…" placeholder={'Le chat des voisins\nLa soirée au bord du lac'} />
      <Start isHost={isHost} disabled={playerCount < 4} onClick={() => onStart({ ...o, ...cards.payload })}>Faire les équipes</Start>
    </div>
  );
}

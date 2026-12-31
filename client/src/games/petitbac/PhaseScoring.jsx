import { useGameStore } from '../../store/gameStore.js';
import { api } from '../../hooks/useSocket.js';
import Avatar from '../../components/Avatar.jsx';
import { motion } from 'framer-motion';
import { canLead } from '../../lib/lead.js';

const REASON_LABELS = {
  empty: 'vide',
  'too-short': 'trop court',
  'wrong-letter': 'mauvaise lettre',
  'challenged': 'refusé',
  'host-rejected': 'refusé',
};

export default function PhaseScoring() {
  const { gameState, room, playerId } = useGameStore();
  const p = gameState?.public || {};
  const isHost = canLead(room, playerId);
  const r = p.result;
  if (!r) return null;
  const categories = p.categories || [];

  const ranked = room.players.filter((x) => p.scores?.[x.id] !== undefined)
    .map(pl => ({
      ...pl,
      total: r.result[pl.id]?.total || 0,
      cumul: p.scores?.[pl.id] || 0,
      perCategory: r.result[pl.id]?.perCategory || {},
      fullClear: r.result[pl.id]?.fullClear,
      isMe: pl.id === playerId,
    }))
    .sort((a, b) => b.cumul - a.cumul || b.total - a.total);

  return (
    <div className="card space-y-5">
      <div className="text-center">
        <p className="text-xs sm:text-sm text-slate-400">Manche {r.round} / {p.totalRounds}</p>
        <h2 className="font-display text-2xl sm:text-3xl text-brand-light">
          Lettre {r.letter} : les scores
        </h2>
      </div>

      {/* Classement : le détail de chacun s'ouvre en touchant son nom */}
      <ol className="space-y-2">
        {ranked.map((pl, i) => (
          <motion.li key={pl.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
            <details open={pl.isMe} className={`rounded-xl px-3 py-2.5 ${pl.isMe ? 'bg-brand/20 ring-1 ring-brand/50' : 'bg-white/[0.04]'}`}>
              <summary className="flex items-center gap-2.5 cursor-pointer list-none">
                <span className="w-5 shrink-0 text-slate-400">{i + 1}</span>
                <Avatar id={pl.avatar} size="sm" />
                <span className="flex-1 min-w-0">
                  <span className="block truncate font-semibold">{pl.pseudo}{pl.isMe && ' (toi)'}</span>
                  {pl.fullClear && <span className="block text-xs text-amber-300">Grille complète</span>}
                </span>
                <span className="shrink-0 text-emerald-300 font-semibold">+{pl.total}</span>
                <span className="shrink-0 w-12 text-right font-display text-2xl tabular-nums">{pl.cumul}</span>
              </summary>
              <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm">
                {categories.map((cat) => {
                  const c = pl.perCategory[cat.id] || {};
                  const why = !c.valid ? REASON_LABELS[c.reason] : c.duplicate ? 'déjà pris' : '';
                  return (
                    <li key={cat.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${c.valid ? (c.duplicate ? 'bg-amber-500/10 text-amber-200' : 'bg-emerald-500/10 text-emerald-200') : 'bg-rose-500/10 text-rose-200'}`}>
                      <span aria-hidden="true">{cat.icon}</span><strong className="flex-1 min-w-0 truncate">{c.value || '—'}</strong>
                      {why && <span className="text-xs opacity-70">{why}</span>}<span className="shrink-0 font-semibold">{c.points || 0}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          </motion.li>
        ))}
      </ol>

      {isHost && (
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
          {p.canContinue ? (
            <button onClick={() => api.gameAction('nextRound', {})} className="btn btn-primary">
              ▶ Manche suivante
            </button>
          ) : (
            <p className="text-slate-300 italic self-center">
              Dernière manche jouée — le podium arrive…
            </p>
          )}
          <button onClick={() => api.gameAction('endGame', {})} className="btn btn-ghost">
            🏁 Voir le podium final
          </button>
        </div>
      )}
      {!isHost && (
        <p className="text-center text-slate-400 italic text-sm">En attente du maître du jeu…</p>
      )}
    </div>
  );
}

import { motion } from 'framer-motion';
import Avatar from '../../components/Avatar.jsx';
import { formatTemp, scoreIcon, tempColor } from './scale.js';

/** Sur la télé, quand on cherche tous ensemble : les mots les plus chauds en grand, les derniers essais à côté. */
export default function TvBoard({ guesses, players, children }) {
  const best = [...guesses].sort((a, b) => b.temp - a.temp).slice(0, 7);
  const last = [...guesses].sort((a, b) => b.n - a.n).slice(0, 6);
  const who = (id) => players.find((p) => p.id === id);
  if (!guesses.length) return <div className="space-y-6 py-8 text-center"><p className="text-5xl font-display text-slate-50">Proposez un premier mot</p><p className="text-2xl text-slate-300">Plus son sens est proche du mot secret, plus il fait chaud.</p>{children}</div>;
  return (
    <div className="grid gap-8" style={{ gridTemplateColumns: '3fr 2fr' }}>
      <section className="space-y-2">
        <h3 className="text-xl text-slate-300">Les mots les plus chauds</h3>
        <ol className="space-y-2">
          {best.map((g, i) => (
            <motion.li key={g.index} layout transition={{ type: 'spring', stiffness: 260, damping: 28 }} className={`flex items-center gap-4 rounded-2xl bg-white/[0.06] px-4 ${i === 0 ? 'py-3' : 'py-1.5'}`}>
              <span className={`flex-1 min-w-0 truncate font-semibold ${i === 0 ? 'text-5xl' : 'text-3xl'}`}>{g.word}</span>
              <span className={`tabular-nums font-bold ${i === 0 ? 'text-4xl' : 'text-2xl'}`} style={{ color: tempColor(g.temp) }}>{formatTemp(g.temp)}</span>
              <span className="text-2xl w-9 text-center">{scoreIcon(g)}</span>
            </motion.li>
          ))}
        </ol>
      </section>
      <section className="space-y-5">
        {children}
        <div className="space-y-2">
          <h3 className="text-xl text-slate-300">Derniers essais, {guesses.length} en tout</h3>
          <ul className="space-y-1.5">
            {last.map((g) => (
              <li key={g.index} className="flex items-center gap-3 text-2xl"><Avatar id={who(g.by)?.avatar} size="sm" /><span className="flex-1 min-w-0 truncate">{g.word}</span><span className="tabular-nums text-xl" style={{ color: tempColor(g.temp) }}>{formatTemp(g.temp)}</span></li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

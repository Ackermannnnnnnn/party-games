import { motion } from 'framer-motion';
import Avatar from '../../components/Avatar.jsx';
import DrawingView from './DrawingView.jsx';

const verb = (e, i) => (e.type === 'drawing' ? 'a dessiné' : i === 0 ? 'a écrit' : 'a deviné');

function Page({ entry, index, big }) {
  return (
    <div className="min-w-0 flex flex-col gap-3">
      <p className="flex items-center gap-2 text-xl text-slate-200"><Avatar id={entry.author.avatar} size="sm" /><span><strong>{entry.author.pseudo}</strong> {verb(entry, index)}</span></p>
      {entry.type === 'text'
        ? <p className={`gp-hand bg-white text-slate-800 rounded-3xl px-7 py-6 leading-tight break-words ${big ? 'text-6xl' : 'text-4xl'}`}>{entry.text}</p>
        : entry.strokes.length ? <div className="gp-polaroid w-full"><DrawingView strokes={entry.strokes} animate={big} className="rounded" /></div>
          : <p className="gp-hand text-4xl px-6 py-16 rounded-2xl border-2 border-dashed border-white/20 text-slate-300 text-center">Pas de dessin</p>}
    </div>
  );
}

/** Sur la télé : la page du moment en grand, celle d'avant à côté, et le chemin parcouru en petit. */
export default function TvAlbum({ pub }) {
  const entries = pub.entries || []; const n = entries.length; const last = entries[n - 1]; const prev = entries[n - 2];
  if (!last) return null;
  const drawing = last.type === 'drawing';
  return (
    <div className="space-y-5" style={{ minHeight: 560 }}>
      <div className="flex items-center gap-4">
        <Avatar id={pub.owner?.avatar} size="md" />
        <p className="font-display text-4xl text-slate-50">L'album de {pub.owner?.pseudo}</p>
        <p className="ml-auto text-xl text-slate-300">{pub.finished ? 'Tous les albums sont lus' : `Page ${n} sur ${pub.total}`}</p>
      </div>
      <div className="grid items-center gap-8" style={{ gridTemplateColumns: !prev ? '1fr' : drawing ? '2fr 3fr' : '1fr 1fr' }}>
        {prev && <div className="opacity-80"><Page entry={prev} index={n - 2} /></div>}
        <motion.div key={`${pub.albumIdx}-${n}`} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 24 }}>
          <Page entry={last} index={n - 1} big />
        </motion.div>
      </div>
      {n > 2 && (
        <ol className="flex flex-wrap items-center gap-2" aria-label="Pages déjà vues">
          {entries.slice(0, -2).map((e, i) => (
            <li key={i} className="shrink-0">{e.type === 'text' ? <span className="gp-hand block max-w-[13rem] truncate rounded-xl bg-white/90 text-slate-800 text-lg px-3 py-1">{e.text}</span> : <div className="w-20 rounded-md overflow-hidden bg-white"><DrawingView strokes={e.strokes} /></div>}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

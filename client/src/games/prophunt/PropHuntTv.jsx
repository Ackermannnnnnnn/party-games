import { AnimatePresence, motion } from 'framer-motion';
import Avatar from '../../components/Avatar.jsx';
import { useSeconds } from '../kit/kit.jsx';
import { teamStyle } from '../../lib/teams.js';
import { getMap, MODELS } from './shared.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Prop Hunt sur la télé : le chrono, qui est encore en jeu, et ce qui vient d'arriver. Jamais où sont les cachés, ni en quoi. */
export default function PropHuntTv({ p }) {
  const s = useSeconds(p.endsAt) ?? 0;
  const person = (id) => p.players.find((x) => x.id === id) || { pseudo: '?' };
  const props = p.players.filter((x) => x.role === 'prop'); const hunters = p.players.filter((x) => x.role === 'hunter');
  const left = props.filter((x) => x.alive).length;
  const end = p.phase === 'ROUND_END' && p.result;
  const title = end ? (p.result.winner === 'hunters' ? 'Tous trouvés !' : `${p.result.survivors.length} ${p.result.survivors.length > 1 ? 'cachés ont' : 'caché a'} tenu`)
    : p.phase === 'HIDE' ? 'Les cachés se cachent' : `${left} ${left > 1 ? 'cachés' : 'caché'} à trouver`;
  return (
    <div className="card space-y-7 py-8">
      <div className="flex items-center justify-between gap-8">
        <div>
          <p className="text-2xl text-slate-300">Manche {p.round} sur {p.totalRounds}, {getMap(p.mapId).name}</p>
          <p className="font-display text-6xl text-slate-50">{title}</p>
        </div>
        <p className={`font-display text-9xl leading-none tabular-nums ${p.phase === 'HUNT' && s <= 30 ? 'text-rose-400' : 'text-token'}`}>{clock(s)}</p>
      </div>
      <div className="grid grid-cols-2 gap-6">
        <Side title="Cachés" list={props} p={p} tint="text-teal-200" note={(x) => (p.result?.fell || {})[x.id] ? `trouvé à ${clock(p.result.fell[x.id].sec)}` : x.alive ? (end ? 'jamais trouvé' : 'en jeu') : 'trouvé'} />
        <Side title="Chasseurs" list={hunters} p={p} tint="text-rose-300" note={(x) => (x.alive ? `${x.hp} de vie` : 'plus de vie')} />
      </div>
      <ul className="space-y-2 min-h-[6.5rem]">
        <AnimatePresence initial={false}>
          {(p.feed || []).slice(-2).reverse().map((f) => (
            <motion.li key={f.id} layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-white/[0.06] px-5 py-2.5 text-2xl text-slate-100">
              {f.kind === 'kill' ? <><b className="text-rose-300">{person(f.by).pseudo}</b> a trouvé <b className="text-teal-200">{person(f.target).pseudo}</b>{f.model && MODELS[f.model] ? `, déguisé en ${MODELS[f.model].name.toLowerCase()}` : ''}</>
                : f.kind === 'infected' ? <><b>{person(f.target).pseudo}</b> rejoint les chasseurs</> : <><b className="text-rose-300">{person(f.target).pseudo}</b> a trop tiré à côté : hors jeu</>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function Side({ title, list, p, tint, note }) {
  return (
    <section className="space-y-2">
      <h3 className={`text-2xl font-semibold ${tint}`}>{title}</h3>
      <ul className="grid grid-cols-2 gap-2">
        {list.map((x) => (
          <li key={x.id} className={`flex items-center gap-3 rounded-2xl bg-white/[0.05] px-3 py-2 ${x.alive ? '' : 'opacity-45'}`}>
            <Avatar id={x.avatar} size="md" />
            <span className="min-w-0"><b className={`block truncate text-2xl ${p.lineup?.of?.[x.id] !== undefined ? teamStyle(p.lineup.of[x.id]).text : 'text-slate-50'}`}>{x.pseudo}</b><span className="block text-lg text-slate-300">{note(x)}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

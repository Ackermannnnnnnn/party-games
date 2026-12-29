import Avatar from './Avatar.jsx';

/** Écran de télé : « ça se passe sur vos téléphones », avec qui est prêt. */
export default function TvWait({ icon, title, players = [], doneIds = [], children }) {
  const done = new Set(doneIds);
  return (
    <div className="flex flex-col items-center gap-6 py-8 text-center">
      {icon && <span className="text-8xl leading-none" aria-hidden="true">{icon}</span>}
      <p className="font-display text-4xl text-slate-50">{title}</p>
      {children}
      <ul className="flex flex-wrap justify-center gap-4">
        {players.map((p) => (
          <li key={p.id} className={`flex flex-col items-center gap-1 transition ${done.has(p.id) ? '' : 'opacity-40'}`}>
            <Avatar id={p.avatar} size="md" className={done.has(p.id) ? 'ring-4 ring-emerald-400' : ''} />
            <span className="text-base">{p.pseudo}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

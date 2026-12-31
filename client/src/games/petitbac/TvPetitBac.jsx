import { useGameStore } from '../../store/gameStore.js';
import Timer from '../../components/Timer.jsx';
import Avatar from '../../components/Avatar.jsx';
import TvWait from '../../components/TvWait.jsx';
import { Ranking } from '../kit/kit.jsx';

/** Petit Bac sur la télé : la lettre en énorme pendant l'écriture, puis toutes les réponses dans un tableau. */
export function TvWriting() {
  const { gameState, room } = useGameStore();
  const p = gameState.public;
  const stopper = room.players.find((x) => x.id === p.stopperId);
  return (
    <div className="card text-center">
      <div className="flex items-center justify-between text-lg text-slate-300"><span>Manche {p.round} / {p.totalRounds}</span>{p.writingEndsAt && <Timer endsAt={p.writingEndsAt} />}</div>
      <p className="font-display text-[12rem] leading-none text-token">{p.currentLetter}</p>
      {stopper && <p className="text-2xl font-bold text-rose-300">{stopper.pseudo} a appuyé sur STOP !</p>}
      <p className="mt-4 text-2xl text-slate-200">{(p.categories || []).map((c) => `${c.icon} ${c.label}`).join('  ·  ')}</p>
      <TvWait title="Écrivez sur vos téléphones" players={room.players.filter((x) => p.scores?.[x.id] !== undefined)} doneIds={p.submittedIds || []} />
    </div>
  );
}

export function TvValidating() {
  const { gameState, room } = useGameStore();
  const p = gameState.public;
  const letter = (p.currentLetter || '').toLowerCase();
  const players = room.players.filter((x) => p.allAnswers?.[x.id]);
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rejected = (id, cat, text) => {
    if (p.hostJudgments?.[id]?.[cat] || plain(text)[0] !== plain(letter)) return true;
    return (p.challenges?.[id]?.[cat] || []).length >= (p.challengeThreshold || 1);
  };
  return (
    <div className="card space-y-4">
      <p className="font-display text-4xl text-slate-50 text-center">Lettre {p.currentLetter} : on débat des réponses</p>
      <table className="w-full table-fixed text-base">
        <thead><tr><th className="w-36" />{players.map((x) => <th key={x.id} className="px-1 pb-2 font-semibold"><span className="flex flex-col items-center gap-1"><Avatar id={x.avatar} size="sm" /><span className="truncate max-w-full">{x.pseudo}</span></span></th>)}</tr></thead>
        <tbody>
          {(p.categories || []).map((c) => (
            <tr key={c.id} className="border-t border-white/10">
              <th className="py-2 pr-2 text-left font-semibold text-slate-300">{c.icon} {c.label}</th>
              {players.map((x) => {
                const text = (p.allAnswers[x.id]?.[c.id] || '').trim();
                const n = (p.challenges?.[x.id]?.[c.id] || []).length;
                const no = text && rejected(x.id, c.id, text);
                return <td key={x.id} className={`px-1 py-2 text-center break-words ${!text ? 'text-slate-600' : no ? 'text-rose-300 line-through' : 'text-slate-50'}`}>{text || '—'}{n > 0 && !no && <span className="ml-1 text-xs text-amber-200">⚠{n}</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-center text-slate-400">Touchez une réponse sur votre téléphone pour la contester.</p>
    </div>
  );
}

export function TvScoring() {
  const { gameState, room } = useGameStore();
  const p = gameState.public;
  const rows = room.players.filter((x) => p.scores?.[x.id] !== undefined).map((x) => ({ ...x, score: p.scores[x.id] })).sort((a, b) => b.score - a.score);
  return (
    <div className="card space-y-5 text-center">
      <p className="font-display text-4xl text-slate-50">Après la manche {p.round} sur {p.totalRounds}</p>
      <Ranking rows={rows} />
      <p className="text-slate-400">Le détail des points est sur vos téléphones.</p>
    </div>
  );
}

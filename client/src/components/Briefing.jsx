import { useEffect, useState } from 'react';
import { api } from '../hooks/useSocket.js';
import { useGameStore } from '../store/gameStore.js';
import { getGame } from '../games/registry.js';
import { canLead } from '../lib/lead.js';
import { planLabel, teamName, teamStyle } from '../lib/teams.js';
import { Choices } from '../games/kit/kit.jsx';
import Avatar from './Avatar.jsx';
import Guide from './Guide.jsx';

/**
 * Avant chaque partie, sur tous les écrans : les règles, qui joue et qui regarde, et les équipes.
 * L'hôte lance quand il veut ; les autres peuvent dire qu'ils ont compris.
 */
export default function Briefing({ tv = false }) {
  const { room, playerId } = useGameStore();
  const b = room.briefing;
  const game = getGame(b.gameId);
  const isHost = playerId === room.hostId;
  const lead = !tv && canLead(room, playerId) && (isHost || !room.watchers.includes(playerId));
  const everyone = [...room.players, ...(game.guests ? room.guests || [] : [])];
  const person = (id) => everyone.find((x) => x.id === id) || { pseudo: '?' };
  const ctx = { options: room.gameOptions?.[b.gameId], together: !!room.together, n: b.seated.length, teams: b.teams?.n || 0 };
  const missing = b.minPlayers - b.seated.length;
  const problem = missing > 0 ? `Il manque ${missing} joueur${missing > 1 ? 's' : ''}` : b.teams && !b.teams.ok ? `Il faut ${b.teams.minSize} joueurs par équipe` : null;
  const ready = b.ready.includes(playerId);
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);

  const rules = <section className="card"><h3 className={`font-display text-slate-50 mb-3 ${tv ? 'text-4xl' : 'text-2xl'}`}>Comment on joue</h3><Guide gameId={b.gameId} ctx={ctx} tv={tv} /></section>;
  const table = <Table {...{ b, room, everyone, person, playerId, isHost, lead, tv }} />;
  const teams = b.teams && b.teams.choices.length > 0 && <Teams {...{ b, person, playerId, lead, tv }} />;
  const title = (
    <div className="flex items-center gap-3">
      <span className={`leading-none ${tv ? 'text-6xl' : 'text-4xl'}`} aria-hidden="true">{game.icon}</span>
      <h2 className={`flex-1 min-w-0 font-display text-slate-50 leading-tight ${tv ? 'text-6xl' : 'text-3xl'}`}>{game.label}</h2>
      {isHost && !tv && <button type="button" className="btn btn-ghost text-sm !px-3 !py-2 !min-h-0 shrink-0" onClick={() => api.closeBriefing()}>Changer</button>}
    </div>
  );
  if (tv) return <div className="space-y-4">{title}<div className="grid grid-cols-[1.25fr_1fr] gap-4 items-start">{rules}{b.teams?.n ? teams : table}</div></div>;
  return (
    <div className="space-y-4 pb-20">
      {title}
      {isHost ? <>{teams}{table}{rules}</> : <>{rules}{teams}{table}</>}
      <div className="fixed z-40 inset-x-0 bottom-0 px-3 pt-6 bg-gradient-to-t from-[var(--bg,#0e0d14)] via-[var(--bg,#0e0d14)]/90 to-transparent" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
        <div className="max-w-3xl mx-auto">
          {isHost ? (
            <button type="button" className="btn btn-token w-full text-lg disabled:opacity-60" disabled={!!problem} onClick={() => api.goBriefing()}>
              {problem || (b.ready.length > 0 && b.seated.length > 1 ? `C'est parti (${b.ready.filter((id) => id !== playerId).length} sur ${b.seated.filter((id) => id !== playerId).length} prêts)` : 'C\'est parti')}
            </button>
          ) : room.watchers.includes(playerId) ? (
            <p className="text-center text-slate-300 pb-2">Tu regardes. {person(room.hostId).pseudo} lance la partie.</p>
          ) : (
            <button type="button" aria-pressed={ready} className={`btn w-full text-lg ${ready ? 'btn-ghost' : 'btn-token'}`} onClick={() => api.brief('ready')}>{ready ? `Prêt. ${person(room.hostId).pseudo} lance la partie` : 'J\'ai compris, je suis prêt'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Qui joue, qui regarde. Le maître du jeu décide pour tout le monde, chacun pour soi-même. */
function Table({ b, room, everyone, playerId, isHost, tv }) {
  const [ask, setAsk] = useState(false);
  const watch = new Set(room.watchers);
  return (
    <section className="card">
      <h3 className={`font-display text-slate-50 ${tv ? 'text-4xl mb-4' : 'text-2xl mb-1'}`}>Qui joue ?</h3>
      {!tv && <p className="text-sm text-slate-400 mb-3">{isHost ? 'Touche « Joue » pour mettre quelqu\'un spectateur. Toi aussi, tu peux animer sans jouer.' : 'Tu peux jouer ou seulement regarder.'}</p>}
      <ul className={tv ? 'grid grid-cols-2 gap-2.5' : 'space-y-1.5'}>
        {everyone.map((p) => {
          const off = watch.has(p.id); const can = !tv && !p.guest && (isHost || p.id === playerId);
          return (
            <li key={p.id} className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] px-2.5 py-2">
              <span className={`rounded-full ${b.ready.includes(p.id) ? 'ring-2 ring-emerald-400' : ''} ${p.connected === false ? 'opacity-40' : ''}`}><Avatar id={p.avatar} size={tv ? 'md' : 'sm'} /></span>
              <span className={`flex-1 min-w-0 ${tv ? 'text-2xl' : ''}`}>
                <span className="block truncate font-semibold">{p.pseudo}{p.id === playerId ? ' (toi)' : ''}</span>
                {p.id === room.hostId && <span className="block text-xs text-token">Maître du jeu</span>}
              </span>
              {can ? (
                <span className="flex rounded-lg bg-black/25 p-0.5 text-sm font-semibold" role="group" aria-label={`${p.pseudo} : joue ou regarde`}>
                  {[[false, 'Joue'], [true, 'Regarde']].map(([v, l]) => <button key={l} type="button" aria-pressed={off === v} style={{ minHeight: 0 }} onClick={() => off !== v && api.watch(p.id, v)} className={`rounded-md px-2.5 py-1.5 ${off === v ? (v ? 'bg-sky-500 text-white' : 'bg-emerald-600 text-white') : 'text-slate-400'}`}>{l}</button>)}
                </span>
              ) : <span className={`${tv ? 'text-xl' : 'text-sm'} ${off ? 'text-sky-300' : 'text-slate-400'}`}>{off ? 'Regarde' : p.connected === false ? 'Absent' : 'Joue'}</span>}
            </li>
          );
        })}
      </ul>
      {isHost && !tv && watch.has(playerId) && (
        <label className="mt-3 flex items-center gap-2.5 text-sm text-slate-300">
          <input type="checkbox" checked={room.masterSees} onChange={(e) => api.masterSees(e.target.checked)} className="w-5 h-5 accent-brand" /> Me montrer les réponses et les rôles pendant la partie
        </label>
      )}
      {isHost && !tv && room.players.length > 1 && (
        <div className="mt-3">
          <button type="button" className="text-sm text-brand-light font-semibold" style={{ minHeight: 0 }} aria-expanded={ask} onClick={() => setAsk((a) => !a)}>Nommer un autre maître du jeu</button>
          {ask && <div className="mt-2 flex flex-wrap gap-2">{room.players.filter((p) => p.id !== playerId && p.connected).map((p) => <button key={p.id} type="button" className="btn btn-ghost !min-h-0 !py-1.5 text-sm" onClick={() => { api.giveHost(p.id); setAsk(false); }}>{p.pseudo}</button>)}</div>}
        </div>
      )}
    </section>
  );
}

/** Composition : on touche un joueur, puis l'équipe où il doit aller. */
function Teams({ b, person, playerId, lead, tv }) {
  const [held, setHeld] = useState(null);
  const { n, of, choices } = b.teams;
  const groups = Array.from({ length: n }, (_, t) => b.seated.filter((id) => of[id] === t));
  const who = held && of[held] !== undefined ? held : null;
  const move = (t) => { api.brief('move', { id: who, t }); setHeld(null); };
  return (
    <section className="card space-y-3">
      <h3 className={`font-display text-slate-50 ${tv ? 'text-4xl' : 'text-2xl'}`}>{n ? 'Les équipes' : 'Équipes'}</h3>
      {!tv && lead && choices.length > 1 && <Choices label={`À ${b.seated.length} joueurs`} value={n} items={choices.map((c) => ({ id: c.n, label: planLabel(c.n, c.sizes) }))} onChange={(v) => api.brief('plan', { n: v })} />}
      {!n && (tv || !lead) && <p className={`text-slate-300 ${tv ? 'text-2xl' : ''}`}>Chacun joue pour soi.</p>}
      {n > 0 && !tv && <p className="text-sm text-slate-400">{who ? `Où va ${person(who).pseudo} ?` : lead ? 'Touche un joueur pour le changer d\'équipe.' : 'Touche ton nom pour changer d\'équipe.'}</p>}
      {n > 0 && (
        <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(2, minmax(0, 1fr))` }}>
          {groups.map((ids, t) => (
            <div key={t} className={`rounded-2xl p-2.5 ring-1 ${teamStyle(t).soft} ${of[playerId] === t ? '!ring-2' : ''}`}>
              <p className={`font-display ${tv ? 'text-3xl' : 'text-xl'} ${teamStyle(t).text}`}>{teamName(t)}</p>
              <div className="mt-1.5 space-y-1.5">
                {ids.map((id) => {
                  const can = !tv && (lead || id === playerId);
                  return (
                    <button key={id} type="button" disabled={!can} aria-pressed={who === id} onClick={() => setHeld(who === id ? null : id)}
                      className={`w-full flex items-center gap-2 rounded-xl px-2 py-1.5 text-left ${who === id ? 'bg-token text-slate-900' : 'bg-white/[0.06]'}`}>
                      <Avatar id={person(id).avatar} size={tv ? 'md' : 'sm'} /><span className={`truncate font-semibold ${tv ? 'text-2xl' : 'text-sm'}`}>{person(id).pseudo}{id === playerId ? ' (toi)' : ''}</span>
                    </button>
                  );
                })}
                {who && of[who] !== t && <button type="button" className="w-full rounded-xl border-2 border-dashed border-token/60 px-2 py-2 text-sm font-semibold text-token" onClick={() => move(t)}>Mettre ici</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {n > 0 && lead && !tv && <button type="button" className="btn btn-ghost w-full text-sm" onClick={() => { setHeld(null); api.brief('shuffle'); }}>Mélanger au hasard</button>}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../hooks/useSocket.js';
import { socket } from '../../lib/socket.js';
import { playBonus, playFail, playSuccess, playTurnChime } from '../../hooks/useSounds.js';
import Avatar from '../../components/Avatar.jsx';
import { serverNow } from '../blindtest/audio.js';
import { Chrono, EndButtons, HostLink, Ranking, useSeconds, useTable, joinNames } from '../kit/kit.jsx';
import { teamStyle } from '../../lib/teams.js';
import { askTilt, useTilt } from './tilt.js';
import ForeheadScreen, { BigWord } from './ForeheadScreen.jsx';

const act = (type, payload) => api.gameAction(type, payload);

export default function FrontGame() {
  const t = useTable();
  const { p, playerId, speaker } = t;
  const mine = p?.holderId === playerId;
  useEffect(() => { if (mine && p.phase === 'READY') { playTurnChime(); navigator.vibrate?.(120); } }, [mine, p?.phase]);
  useEffect(() => {
    const on = (e) => { if (e?.type === 'card' && speaker) (e.payload.ok ? playSuccess : playFail)(); };
    socket.on('game:event', on);
    return () => socket.off('game:event', on);
  }, [speaker]);
  useEffect(() => { if (speaker && (p?.phase === 'RECAP' || p?.phase === 'GAME_OVER')) playBonus(); }, [p?.phase]);
  if (!p) return null;
  if (p.phase === 'TURN' && p.screenId === playerId) return createPortal(<Forehead {...t} />, document.body);
  const View = { READY: Ready, TURN: Watch, RECAP: Recap, GAME_OVER: Over }[p.phase];
  return <div className="card !p-4 sm:!p-6 space-y-5 text-center">{View && <View {...t} />}</div>;
}

/** Qui fait quoi pendant ce tour. */
function useRoles({ p, playerId, person, priv }) {
  const teams = !!p.lineup;
  const givers = (p.givers || []).map((id) => person(id).pseudo);
  return { teams, givers, giver: !teams || (p.givers || []).includes(playerId), foe: teams && !priv.watching && !(p.givers || []).includes(playerId), tint: teams ? teamStyle(p.lineup.of[p.holderId]).text : 'text-slate-50' };
}

function Ready(t) {
  const { p, playerId, person, isHost, tv } = t;
  const mine = p.holderId === playerId;
  const who = person(p.holderId);
  const { teams, givers, giver, foe, tint } = useRoles(t);
  const go = async () => { if (p.options.tilt) await askTilt(); act('go'); };
  const lend = !mine && p.starters.includes(playerId); // il n'a pas de téléphone sous la main
  const duo = givers.length > 0 && <>{joinNames(givers)} {givers.length > 1 ? 'font' : 'fait'} deviner</>;
  return (
    <>
      {p.tie && <p className={`font-display text-token ${tv ? 'text-5xl' : 'text-2xl'}`}>Égalité ! Tour décisif de {p.turnSec} s</p>}
      <div className="flex flex-col items-center gap-3"><Avatar id={who.avatar} size="xl" />
        <p className={`font-display ${tv ? 'text-6xl' : 'text-4xl'} ${mine ? 'text-slate-50' : tint}`}>{mine ? 'À toi de deviner' : `${who.pseudo} va deviner`}</p>
        {teams && duo && (!giver || mine) && <p className={`${tv ? 'text-3xl' : 'text-lg'} text-slate-200`}>{duo}</p>}
      </div>
      {mine ? (
        <>
          <button type="button" className="btn btn-token w-full !text-2xl !py-6" onClick={go}>C'est parti</button>
          {p.options.tilt ? (
            <ol className="mx-auto max-w-sm text-left space-y-1.5 text-slate-200 list-decimal pl-5">
              <li>Touche le bouton, puis pose le téléphone sur ton front, écran vers les autres.</li>
              <li>Mot trouvé : penche l'écran vers le <strong>sol</strong>.</li>
              <li>Mot trop dur : penche l'écran vers le <strong>plafond</strong>.</li>
            </ol>
          ) : <p className="text-slate-200">Touche le bouton, puis pose le téléphone sur ton front, écran vers les autres. Ils valident depuis leur téléphone.</p>}
        </>
      ) : (
        <p className={`${tv ? 'text-2xl' : ''} text-slate-300`}>
          {tv || (teams && !giver && !foe) ? 'On parle, on mime, tout est permis sauf dire le mot.'
            : foe ? 'Vous verrez le mot. Si quelqu\'un le dit, touche « Il a dit le mot ».'
              : 'Parle, mime, tout est permis sauf dire le mot.'}
        </p>
      )}
      {lend && <button type="button" className="btn btn-token w-full !text-lg !py-5" onClick={go}>Lancer ici et prêter mon téléphone à {who.pseudo}</button>}
      <HostLink show={isHost && !tv} onClick={() => act('skip')}>{mine ? 'Passer mon tour' : `${who.pseudo} n'est pas là : au suivant`}</HostLink>
    </>
  );
}

/** Plein écran, posé sur le front : le mot en énorme pour les autres. */
function Forehead({ p, priv }) {
  const [flash, setFlash] = useState(null);
  const lead = useSeconds(p.startsAt);
  const started = serverNow() >= p.startsAt;
  const left = useSeconds(p.endsAt);
  const timer = useRef(null);
  const mark = (ok) => {
    if (serverNow() < p.startsAt || (!ok && p.passesLeft === 0)) return;
    act('mark', { ok, no: p.cardNo });
    navigator.vibrate?.(ok ? 80 : [40, 60, 40]);
  };
  const works = useTilt(p.options.tilt, (dir) => mark(dir === 'down'));
  const hurry = started && left <= 10; // les autres voient l'écran virer au rouge
  const bg = flash === 'ok' ? 'bg-emerald-500' : flash === 'pass' ? 'bg-amber-500' : flash === 'fault' ? 'bg-rose-600' : hurry ? 'bg-[#a01246]' : 'bg-[#4b35d6]';
  useEffect(() => { // validé ou annulé depuis un autre téléphone : on le montre aussi ici
    const on = (e) => { if (e?.type !== 'card') return; const k = e.payload.ok ? 'ok' : e.payload.fault ? 'fault' : 'pass'; setFlash(k); clearTimeout(timer.current); timer.current = setTimeout(() => setFlash(null), 700); };
    socket.on('game:event', on); return () => { socket.off('game:event', on); clearTimeout(timer.current); };
  }, []);
  const word = priv.card?.w || '';
  return (
    <ForeheadScreen className={bg}>
      {(unit) => (<>
        {!started ? (
          <><p className="text-2xl font-semibold">Pose le téléphone sur ton front</p><p className="font-display text-9xl">{lead || 1}</p></>
        ) : flash ? <p className="font-display text-8xl">{flash === 'ok' ? 'Trouvé !' : flash === 'fault' ? 'Mot dit !' : 'Passé'}</p> : (
          <>
            <p className="absolute top-3 right-5 font-display text-4xl tabular-nums">{left}</p>
            <BigWord word={word} unit={unit} />
          </>
        )}
        {started && !works && !flash && (
          <div className="absolute bottom-3 inset-x-4 grid grid-cols-2 gap-3">
            <button type="button" className="btn bg-black/25 text-white disabled:opacity-30" disabled={p.passesLeft === 0} onClick={() => mark(false)}>Passer</button>
            <button type="button" className="btn bg-white text-slate-900" onClick={() => mark(true)}>Trouvé</button>
          </div>
        )}
      </>)}
    </ForeheadScreen>
  );
}

function Watch(t) {
  const { p, priv, person, tv, isHost } = t;
  const who = person(p.holderId);
  const { teams, givers, foe, tint } = useRoles(t);
  const found = p.done.filter((d) => d.ok).length;
  const lead = useSeconds(p.startsAt);
  const waiting = serverNow() < p.startsAt;
  const fault = () => act('fault', { no: p.cardNo });
  return (
    <>
      <div className="flex items-center justify-center gap-4 text-left"><Avatar id={who.avatar} size={tv ? 'xl' : 'md'} />
        <div><p className={`${tv ? 'text-5xl' : 'text-xl'} font-display ${tint}`}>{who.pseudo} devine</p>
          {teams && givers.length > 0 && <p className={`${tv ? 'text-2xl' : 'text-sm'} text-slate-300`}>{givers.length === 1 && !foe && !tv && !priv.watching ? 'Tu fais deviner' : <>{joinNames(givers)} {givers.length > 1 ? 'font' : 'fait'} deviner</>}</p>}</div>
        {!tv && !waiting && <span className="ml-auto"><Chrono endsAt={p.endsAt} /></span>}
      </div>
      {waiting ? <p className="font-display text-7xl text-token">{lead}</p> : tv && <div><Chrono endsAt={p.endsAt} big /></div>}
      {!tv && priv.card && !waiting && (
        <>
          <div className="rounded-2xl bg-slate-50 text-slate-900 px-4 py-8"><p className="font-display text-4xl leading-tight">{priv.card.w}</p></div>
          {priv.canMark && (
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <button type="button" className="btn btn-ghost disabled:opacity-30" disabled={p.passesLeft === 0} onClick={() => act('mark', { ok: false, no: p.cardNo })}>Passer{p.passesLeft > 0 ? ` (${p.passesLeft})` : ''}</button>
              <button type="button" className="btn bg-emerald-500 hover:bg-emerald-600 text-white" onClick={() => act('mark', { ok: true, no: p.cardNo })}>Trouvé</button>
            </div>
          )}
          {(foe || priv.watching || !teams) && <button type="button" className={`btn w-full ${foe ? 'bg-rose-600 hover:bg-rose-500 text-white !py-4' : 'btn-ghost'}`} onClick={fault}>{foe ? 'Il a dit le mot' : 'Le mot a été dit'}</button>}
          {priv.canMark && p.options.tilt && <p className="text-sm text-slate-400">{who.pseudo} valide en penchant son téléphone. Ces boutons servent si ça ne marche pas.</p>}
        </>
      )}
      <p className={`${tv ? 'text-4xl' : ''} text-emerald-200`}>{found} trouvé{found > 1 ? 's' : ''}</p>
      {tv && p.done.length > 0 && <p className="text-2xl text-slate-300">{p.done.slice(-5).map((d) => `${d.ok ? '✓' : '✗'} ${d.w}`).join('  ·  ')}</p>}
      <HostLink show={isHost} onClick={() => act('skip')}>Arrêter ce tour</HostLink>
    </>
  );
}

function Recap({ p, playerId, person, isHost, tv }) {
  const who = person(p.holderId);
  const mine = p.holderId === playerId;
  const found = p.done.filter((d) => d.ok).length;
  return (
    <>
      <p className="font-display text-4xl text-slate-50">{mine ? 'Tu as' : `${who.pseudo} a`} trouvé {found} mot{found > 1 ? 's' : ''}</p>
      <ul className="flex flex-wrap justify-center gap-2">
        {p.done.map((d, i) => (
          <li key={i}>
            <button type="button" disabled={tv || d.ok === null} onClick={() => act('fix', { i })} title="Corriger" style={{ minHeight: 0 }}
              className={`rounded-full px-3 py-1.5 ${tv ? 'text-xl' : 'text-sm'} ${d.ok ? 'bg-emerald-500/25 text-emerald-100' : 'bg-white/[0.06] text-slate-300'}`}>{d.ok ? '✓' : d.ok === null ? '⏱' : '✗'} {d.w}{d.fault ? ' (mot dit)' : ''}</button>
          </li>
        ))}
      </ul>
      {!tv && p.done.some((d) => d.ok !== null) && <p className="text-sm text-slate-300">Une erreur ? Touche le mot pour corriger.</p>}
      {!p.lineup && <Ranking rows={p.ranking} playerId={playerId} />}
      {tv && <p className="text-3xl text-slate-200">{p.nextId ? <>Ensuite : <b className={p.lineup ? teamStyle(p.lineup.of[p.nextId]).text : ''}>{person(p.nextId).pseudo}</b></> : 'C\'était le dernier tour.'}</p>}
      {(isHost || mine) && <button type="button" className="btn btn-token w-full" onClick={() => act('next')}>{p.nextId ? `Au tour de ${person(p.nextId).pseudo}` : 'Voir le résultat'}</button>}
    </>
  );
}

function Over({ p, playerId, isHost }) {
  const top = p.ranking[0];
  const w = p.ranking.filter((r) => r.score === top?.score && r.score > 0);
  return (
    <>
      <p className={`font-display text-slate-50 ${p.lineup ? 'text-2xl' : 'text-5xl'}`}>{p.lineup ? 'Les points de chacun' : w.length ? `${joinNames(w.map((r) => r.pseudo))} ${w.length > 1 ? 'gagnent' : 'gagne'} !` : 'Partie terminée'}</p>
      <Ranking rows={p.ranking} playerId={playerId} />
      <EndButtons isHost={isHost} />
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { api } from '../../hooks/useSocket.js';
import { Highlight } from './Arena.jsx';

/** On dit le mot à voix haute, puis on passe la bombe. Le maître du jeu ou les autres peuvent refuser le mot. */
function OralTurn({ state, playerId, isMyTurn, holder }) {
  const last = state.lastSaid;
  const speaker = last && state.players.find((p) => p.id === last.playerId);
  const judge = last && (last.judge ? last.judge === playerId : state.players.some((p) => p.id === playerId) && last.playerId !== playerId);
  const refused = last?.against.includes(playerId);
  return (
    <div className="space-y-3 text-center max-w-md mx-auto w-full">
      {isMyTurn ? (
        <button type="button" className="bp-btn w-full !flex !flex-col !py-6 !text-3xl" onClick={() => api.gameAction('said', {})}>
          <span className="block text-sm font-semibold opacity-80">Dis un mot avec « {state.syllable.toUpperCase()} », puis touche ici</span>
          Mot dit !
        </button>
      ) : (
        <p className="text-lg text-slate-200"><strong className="text-orange-300">{holder?.pseudo || '…'}</strong>, dis un mot avec <strong className="uppercase text-white">{state.syllable}</strong></p>
      )}
      {judge && (
        <button type="button" className={`gm-ok ${last.judge ? 'bp-btn w-full' : 'bp-btn-ghost text-sm'}`} disabled={refused} onClick={() => api.gameAction('refuse', {})}>
          {refused ? 'Refusé' : `Refuser le mot de ${speaker?.pseudo} (${last.syllable.toUpperCase()})`}{last.needed > 1 ? ` · ${last.against.length}/${last.needed}` : ''}
        </button>
      )}
      {last && !judge && last.against.length > 0 && last.needed > 1 && <p className="text-rose-200">{last.against.length} refus sur {last.needed} pour le mot de {speaker?.pseudo}</p>}
    </div>
  );
}

/**
 * Zone de saisie. Le champ reste affiché entre deux tours : le clavier du téléphone ne se ferme pas,
 * et on peut taper dès que la bombe arrive. Hors de son tour, ce qu'on y écrit ne part pas.
 */
export default function WordInput({ state, playerId, lastEvent, gm }) {
  const isMyTurn = state.holderId === playerId && state.phase === 'PLAYING';
  const holder = state.players.find((p) => p.id === state.holderId);
  const me = state.players.find((p) => p.id === playerId);
  const [text, setText] = useState('');
  const [shake, setShake] = useState(0);
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const sendTimer = useRef(null);

  // Nouveau tour : champ vide et focus
  useEffect(() => {
    setText('');
    if (isMyTurn) inputRef.current?.focus({ preventScroll: true });
  }, [isMyTurn, state.turnStartedAt]);

  // Mot refusé : on secoue le champ (le texte reste pour pouvoir corriger)
  useEffect(() => {
    if (lastEvent?.type === 'fail' && lastEvent.playerId === playerId) setShake((s) => s + 1);
  }, [lastEvent?.seq]);

  const onChange = (e) => {
    const value = e.target.value.slice(0, 30);
    setText(value);
    clearTimeout(sendTimer.current);
    if (!isMyTurn) return;
    // Envoi de la saisie en direct, au plus toutes les 60 ms
    sendTimer.current = setTimeout(() => api.gameAction('typing', { text: value }), 60);
  };

  const submit = (e) => {
    e.preventDefault();
    if (!isMyTurn) { setText(''); return; }
    if (!text.trim()) return;
    clearTimeout(sendTimer.current);
    api.gameAction('submitWord', { word: text.trim() });
  };
  // Le clavier prend la moitié de l'écran : on remonte la syllabe et le champ tout en haut
  const onFocus = () => setTimeout(() => boxRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);

  if (state.options?.oral) return <OralTurn state={state} playerId={playerId} isMyTurn={isMyTurn} holder={holder} />;

  const fail = lastEvent?.type === 'fail' && lastEvent.playerId === state.holderId ? lastEvent : null;
  const myFail = isMyTurn && fail;

  return (
    <div ref={boxRef} className="space-y-2.5 max-w-md mx-auto w-full" style={{ scrollMarginTop: '4.5rem' }}>
      <div className="flex items-center justify-center gap-3 min-h-[3.5rem]">
        <span className="tv-hide shrink-0 rounded-2xl bg-orange-500 text-slate-950 font-black uppercase text-3xl tracking-wide px-4 py-1.5">{state.syllable}</span>
        <div className="min-w-0">
          <p className={`text-base font-semibold ${isMyTurn ? 'text-orange-200' : 'text-slate-200'}`}>{isMyTurn ? 'À toi, vite !' : <><strong className="text-orange-300">{holder?.pseudo || '…'}</strong> cherche un mot</>}</p>
          {!isMyTurn && <p className="font-mono text-2xl font-bold text-white truncate"><Highlight text={state.input} syllable={state.syllable} /></p>}
        </div>
      </div>
      {me?.alive && (
        <form onSubmit={submit} key="saisie">
          <div key={isMyTurn ? shake : 0} className={`flex gap-2 ${myFail && shake ? 'bp-shake' : ''}`}>
            <input
              ref={inputRef}
              value={text}
              onChange={onChange}
              onFocus={onFocus}
              maxLength={30}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              aria-label="Ton mot"
              aria-invalid={!!myFail}
              placeholder={isMyTurn ? 'Ton mot…' : 'Garde ton clavier ouvert'}
              className={`flex-1 min-w-0 rounded-2xl px-4 py-3 font-bold bg-black/40 border-2 outline-none transition-colors ${isMyTurn ? 'text-2xl font-mono placeholder:text-slate-400' : 'text-base placeholder:text-slate-300 placeholder:font-normal'} ${
                myFail ? 'border-rose-500 text-rose-100' : isMyTurn ? 'border-orange-400 focus:border-orange-300 text-white' : 'border-white/15 text-slate-400'
              }`}
            />
            {isMyTurn && <button type="submit" onMouseDown={(e) => e.preventDefault()} className="bp-btn px-5" disabled={!text.trim()}>Envoyer</button>}
          </div>
        </form>
      )}
      <p className={`text-center text-sm min-h-[1.25rem] ${fail ? 'text-rose-300' : 'text-slate-400'}`} role="status">
        {fail ? `« ${fail.word} » : ${fail.message}` : isMyTurn ? `${state.syllableCount?.toLocaleString('fr-FR')} mots possibles` : ''}
      </p>
      {gm && fail?.reason === 'UNKNOWN' && <button type="button" className="gm-ok bp-btn w-full" onClick={() => api.gameAction('accept', {})}>Accepter « {fail.word} » quand même</button>}
    </div>
  );
}

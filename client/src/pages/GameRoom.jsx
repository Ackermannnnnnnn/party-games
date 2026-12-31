import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGameStore } from '../store/gameStore.js';
import { api } from '../hooks/useSocket.js';
import PlayerList from '../components/PlayerList.jsx';
import Chat from '../components/Chat.jsx';
import { GAMES, GAME_LIST, getGame } from '../games/registry.js';
import { Identity } from './Home.jsx';
import Avatar from '../components/Avatar.jsx';
import InvitePanel from '../components/InvitePanel.jsx';
import { FILTERS } from '../games/library.js';
import Briefing from '../components/Briefing.jsx';
import Guide, { GuideModal } from '../components/Guide.jsx';
import MasterPanel from '../components/MasterPanel.jsx';
import Rescue from '../components/Rescue.jsx';
import NowBar from '../components/NowBar.jsx';
import TeamScores from '../components/TeamScores.jsx';
import TogetherCard from '../components/TogetherCard.jsx';
import { useWakeLock } from '../hooks/useWakeLock.js';
import LiveSettings, { hasLiveSettings } from '../components/LiveSettings.jsx';
import MatchProgress from '../components/MatchProgress.jsx';
import { PartyBar, PartyBoard, PartyBuilder } from '../components/Party.jsx';

export default function GameRoom() {
  const navigate = useNavigate();
  const { room, playerId, gameState, resetRoom, connected } = useGameStore();
  const [inviting, setInviting] = useState(false);
  const [tuning, setTuning] = useState(false);
  const [rules, setRules] = useState(false);
  useEffect(() => { if (!gameState) { setTuning(false); setRules(false); } }, [!gameState]);
  const [mobileTab, setMobileTab] = useState('game');
  // un téléphone qui se verrouille perd la partie : on garde l'écran allumé
  useWakeLock(!!room && (!!gameState || !!room.together));

  if (!room) return <JoinFromLink />;

  const isHost = playerId === room.hostId;
  const inGame = !!gameState;
  // dans la même pièce, pas besoin de chat : toute la place est pour le jeu
  const compact = (inGame || !!room.briefing) && !!room.together;
  const tab = compact ? 'game' : mobileTab;
  const ActiveGame = inGame ? getGame(room.gameId)?.Component : null;

  const leave = () => {
    api.leaveRoom();
    resetRoom();
    navigate('/');
  };

  // Ces jeux ont déjà leur propre écran « spectateur »
  const spectator = !!gameState?.private?.spectator && !gameState.private.watching && !['imposter', 'telephone', 'bombparty', 'petitbac'].includes(room.gameId);

  return (
    <div className="mt-2 sm:mt-4 lg:grid lg:grid-cols-[1fr_300px] lg:gap-4">
      {/* Bandeau de la room : code à partager, joueurs, quitter */}
      <div className={`${compact ? 'px-1 lg:card lg:!py-3' : `card !py-3 ${inGame && isHost ? '!px-2' : '!px-3'}`} sm:!px-4 flex items-center gap-2 sm:gap-3 mb-3 lg:mb-4 lg:col-span-2`}>
        <button onClick={() => setInviting(true)} className="ticket group" style={{ minHeight: 0 }} title="Inviter : QR code et lien">
          <span className={`ticket-code sm:text-2xl ${inGame && isHost ? 'text-base pr-1 sm:pr-0' : 'text-xl'}`}>{room.code}</span>
          <span className={`${inGame && isHost ? 'hidden sm:inline' : ''} rounded-lg bg-black/10 px-2 py-1 text-xs font-semibold group-hover:bg-black/15 transition`}>
            Inviter
          </span>
        </button>
        <div className="hidden sm:flex items-center -space-x-2 ml-1 min-w-0" aria-label={`${room.players.length} joueurs`}>
          {room.players.slice(0, 7).map((p) => (
            <Avatar key={p.id} id={p.avatar} size="sm" className={`ring-2 ring-[var(--surface)] ${p.connected ? '' : 'opacity-40'}`} />
          ))}
          {room.players.length > 7 && <span className="w-8 h-8 rounded-full bg-slate-800 ring-2 ring-[var(--surface)] text-xs flex items-center justify-center text-slate-300">+{room.players.length - 7}</span>}
        </div>
        <p className="hidden md:block text-sm text-slate-400 truncate">
          {inGame ? `${getGame(room.gameId)?.icon || ''} ${getGame(room.gameId)?.label || ''}` : `${room.players.length} joueur${room.players.length > 1 ? 's' : ''} dans la room`}
        </p>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {inGame && (
            <button type="button" onClick={() => setRules(true)} aria-label="Règles du jeu" title="Règles du jeu" className="btn btn-ghost text-sm !px-2.5 sm:!px-3 !py-2 !min-h-0">
              <span className="font-bold text-base leading-none" aria-hidden="true">?</span><span className="hidden sm:inline">Règles</span>
            </button>
          )}
          {inGame && isHost && hasLiveSettings(room.gameId) && (
            <button type="button" onClick={() => setTuning(true)} aria-label="Réglages de la partie" title="Réglages de la partie" className="btn btn-ghost text-sm !px-2.5 sm:!px-3 !py-2 !min-h-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg>
              <span className="hidden sm:inline">Réglages</span>
            </button>
          )}
          {inGame && isHost && <StopGameButton />}
          <button onClick={leave} className="btn btn-ghost text-sm !px-2.5 sm:!px-3 !py-2 !min-h-0">
            Quitter
          </button>
        </div>
      </div>

      {!connected && (
        <div className="mb-3 lg:col-span-2 rounded-xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5 text-sm text-amber-100 flex items-center gap-2" role="status">
          <span className="inline-block w-3 h-3 rounded-full border-2 border-amber-200 border-t-transparent animate-spin" aria-hidden="true" />
          Connexion perdue… reconnexion automatique en cours, ta place est gardée.
        </div>
      )}
      {inGame && spectator && (
        <div className="mb-3 lg:col-span-2 rounded-xl bg-sky-500/15 border border-sky-400/40 px-4 py-2.5 text-sm text-sky-100" role="status">
          👀 Une partie est en cours : tu la regardes, et tu joueras dès la prochaine manche.
        </div>
      )}

      {inGame && room.party && <PartyBar party={room.party} isHost={isHost} me={room.players.find((p) => p.id === playerId)?.pseudo} />}
      {inviting && <InvitePanel code={room.code} onClose={() => setInviting(false)} />}
      {tuning && inGame && isHost && <LiveSettings room={room} options={gameState.public?.options} onClose={() => setTuning(false)} />}
      {rules && inGame && <GuideModal gameId={room.gameId} onClose={() => setRules(false)} ctx={{ options: { ...room.gameOptions?.[room.gameId], ...gameState.public?.options }, together: !!room.together, n: Math.max(2, room.players.length - (room.watchers?.length || 0)), teams: gameState.public?.lineup?.n || gameState.public?.fixed?.length || gameState.public?.teams?.length * (room.gameId === 'mimes') || 0 }} />}
      <MatchProgress />

      {/* Tabs mobile */}
      <div className={`${compact ? 'hidden' : 'flex'} gap-1 p-1 mb-3 rounded-xl bg-white/[0.04] ring-1 ring-white/[0.06] lg:hidden`} role="tablist">
        <TabBtn active={mobileTab === 'game'} onClick={() => setMobileTab('game')}>
          {inGame ? 'Partie' : 'Salle d\'attente'}
        </TabBtn>
        <TabBtn active={mobileTab === 'chat'} onClick={() => setMobileTab('chat')}>
          Joueurs ({room.players.length}) et chat
        </TabBtn>
      </div>

      {/* Zone principale */}
      <div className={`space-y-3 sm:space-y-4 ${tab === 'game' ? '' : 'hidden'} lg:block`}>
        {!inGame && (room.briefing ? <Briefing key={room.briefing.gameId} /> : <Lobby room={room} isHost={isHost} />)}
        {inGame && <MasterPanel />}
        {inGame && room.gameId !== 'prophunt' && <NowBar />}
        {inGame && <TeamScores />}
        {inGame && ActiveGame && <div className={gameState.private?.watching ? 'watching' : ''}><Rescue id={`${room.gameId}-${gameState.public?.phase}`}><ActiveGame /></Rescue></div>}
        {inGame && !ActiveGame && (
          <div className="card text-center text-rose-300">
            Jeu inconnu : <code>{room.gameId}</code>
          </div>
        )}
      </div>

      {/* Sidebar */}
      <aside className={`space-y-3 sm:space-y-4 ${tab === 'chat' ? '' : 'hidden'} lg:block lg:max-h-[calc(100vh-180px)] lg:flex lg:flex-col lg:sticky lg:top-20`}>
        <div className="card !p-4">
          <h3 className="panel-title mb-3">Joueurs <span className="text-slate-500 font-sans font-medium text-sm">{room.players.length}</span></h3>
          <PlayerList />
        </div>
        <div className="card !p-4 flex flex-col h-[50vh] lg:h-auto lg:flex-1 lg:min-h-[260px]">
          <h3 className="panel-title mb-2">Chat</h3>
          <div className="flex-1 min-h-0">
            <Chat />
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Hôte : arrête la partie en cours et ramène tout le monde à la salle d'attente (avec confirmation). */
function StopGameButton() {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return undefined;
    const t = setTimeout(() => setConfirm(false), 4000);
    return () => clearTimeout(t);
  }, [confirm]);
  return (
    <button
      type="button"
      onClick={() => { if (confirm) { api.stopGame(); setConfirm(false); } else setConfirm(true); }}
      className={`btn text-sm !px-2.5 sm:!px-3 !py-2 !min-h-0 whitespace-nowrap ${confirm ? 'bg-rose-500 hover:bg-rose-600 text-white' : 'btn-ghost'}`}
      title="Arrêter la partie pour tout le monde et revenir à la salle d'attente"
    >
      {confirm ? 'Confirmer ?' : <><span className="sm:hidden">Arrêter</span><span className="hidden sm:inline">Arrêter la partie</span></>}
    </button>
  );
}

function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      role="tab"
      aria-selected={active}
      className={`flex-1 px-3 py-2 rounded-lg text-sm font-semibold transition ${
        active ? 'bg-slate-100 text-slate-900 shadow' : 'text-slate-300 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function Lobby({ room, isHost }) {
  const [building, setBuilding] = useState(false);
  const setup = useRef(null);
  const [filter, setFilter] = useState('tous');
  useEffect(() => { setFilter(room.together ? 'reunis' : 'tous'); }, [room.together]);
  const party = room.party;
  const selectedId = room.selectedGameId || 'imposter';
  const selected = getGame(selectedId);
  const OptionsComp = selected?.OptionsComp;

  const shown = GAME_LIST.filter((g) => filter === 'tous' || g.tags.includes(filter));
  const surprise = () => {
    const ok = shown.filter((g) => g.id !== selectedId && seats(g) >= g.minPlayers);
    const pick = ok[Math.floor(Math.random() * ok.length)];
    if (pick) api.setGame(pick.id);
  };

  const guests = room.together ? room.guests || [] : [];
  const playing = room.players.length - (room.watchers?.length || 0);
  const seats = (g) => playing + (g?.guests ? guests.length : 0);
  const enoughPlayers = selected ? seats(selected) >= selected.minPlayers : false;

  // Soirée terminée, ou jeu en cours déjà joué : seul le tableau de la soirée compte
  if (party && (party.finished || party.steps[party.index].status === 'done')) return <PartyBoard party={party} isHost={isHost} />;
  if (building && isHost && !party) return <PartyBuilder playerCount={room.players.length} onClose={() => setBuilding(false)} />;

  return (
    <div className="space-y-4">
      <TogetherCard room={room} isHost={isHost} />
      {party && <PartyBoard party={party} isHost={isHost} />}
      {isHost && !party && (
      <section className="card">
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl text-slate-50">Choisis le jeu</h2>
            <p className="text-sm text-slate-400 mt-1">
              Tout le monde voit ton choix en direct.
            </p>
          </div>
          <button type="button" className="btn btn-ghost shrink-0 text-sm !px-3 !py-2 !min-h-0" onClick={() => setBuilding(true)}>🎉 Mode soirée</button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-3 -mx-1 px-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Filtrer les jeux">
          <button type="button" onClick={surprise} style={{ minHeight: 0 }} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-token ring-1 ring-token/40 hover:bg-token/10">Au hasard</button>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} style={{ minHeight: 0 }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === f.id ? 'bg-slate-100 text-slate-900' : 'bg-white/[0.05] text-slate-300 hover:text-white'}`}>{f.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {shown.map((g) => {
            const active = g.id === selectedId;
            const tooFew = seats(g) < g.minPlayers;
            return (
              <button
                key={g.id}
                disabled={!isHost}
                onClick={() => api.setGame(g.id)}
                aria-pressed={active}
                className={`relative text-left rounded-xl p-3 transition ${
                  active
                    ? 'bg-brand/15 ring-2 ring-brand shadow-[0_10px_30px_-18px_rgba(123,97,255,0.9)]'
                    : 'bg-white/[0.03] ring-1 ring-white/[0.06] hover:bg-white/[0.06]'
                } ${!isHost ? 'cursor-default' : ''} ${!isHost && !active ? 'opacity-60' : ''}`}
              >
                <span className="block text-3xl leading-none mb-2" aria-hidden="true">{g.icon}</span>
                <span className="block font-semibold text-slate-50 leading-tight">{g.label}</span>
                <span className={`block text-[11px] mt-0.5 ${tooFew ? 'text-rose-300/80' : 'text-slate-400'}`}>
                  {g.minPlayers > 1 ? `dès ${g.minPlayers} joueurs` : 'dès 1 joueur'}{g.inPerson ? ' · réunis' : ''}
                </span>
                {active && (
                  <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center" aria-hidden="true">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      )}

      {selected && isHost && !party && <JumpToGame target={setup} game={selected} />}
      {selected && (
        <section className="card scroll-mt-20" ref={setup}>
          {!isHost && !party && <p className="text-sm text-slate-400 mb-3">Le maître du jeu a choisi :</p>}
          <div className="flex items-center gap-3 mb-4">
            <span className="text-4xl leading-none" aria-hidden="true">{selected.icon}</span>
            <div className="min-w-0">
              <h3 className="font-display text-2xl text-slate-50 leading-tight">{selected.label}</h3>
              <p className="text-sm text-slate-400">{selected.description}</p>
              {room.together && selected.together && <p className="mt-1.5 text-sm text-token">{selected.together}</p>}
            </div>
          </div>
          {guests.length > 0 && !selected.guests && (
            <p className="mb-4 rounded-xl bg-amber-500/10 ring-1 ring-amber-400/30 px-3 py-2 text-sm text-amber-100">Ce jeu demande un téléphone par personne : {guests.map((g) => g.pseudo).join(', ')} ne {guests.length > 1 ? 'joueront' : 'jouera'} pas.</p>
          )}
          <details key={selected.id} className="mb-4 rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-semibold text-slate-200">Comment jouer <span className="font-normal text-slate-400">· {selected.time}</span></summary>
            <div className="mt-3"><Guide gameId={selected.id} ctx={{ options: room.gameOptions?.[selected.id], together: !!room.together, n: Math.max(2, seats(selected)), teams: room.teamPlans?.[selected.id] ?? (selected.id === 'quisuisje' && seats(selected) >= 4 ? 2 : 0) }} /></div>
          </details>
          {OptionsComp && (
            <OptionsComp
              isHost={isHost}
              playerCount={seats(selected)}
              together={!!room.together}
              onStart={(opts) => api.openBriefing(selected.id, opts)}
            />
          )}
          {!isHost && (
            <p className="mt-4 flex items-center justify-center gap-2 text-slate-400 text-sm">
              <span className="w-2 h-2 rounded-full bg-token animate-pulse" aria-hidden="true" />
              En attente que le maître du jeu lance la partie
            </p>
          )}
          {!enoughPlayers && (
            <p className="mt-3 text-center text-rose-300 text-sm">
              Il faut au moins {selected.minPlayers} joueurs pour ce jeu{room.watchers?.length ? ` (${playing} jouent, ${room.watchers.length} regarde${room.watchers.length > 1 ? 'nt' : ''})` : ''}.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/** Sur téléphone, les réglages sont sous la liste des jeux : une barre y mène directement. */
function JumpToGame({ target, game }) {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    if (!target.current) return undefined;
    const io = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > 0), { rootMargin: '0px 0px -120px 0px' });
    io.observe(target.current);
    return () => io.disconnect();
  }, []);
  if (!below) return null;
  return (
    <button type="button" onClick={() => target.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      className="lg:hidden fixed z-40 bottom-3 inset-x-3 btn btn-token shadow-xl" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
      <span aria-hidden="true">{game.icon}</span> <span className="truncate">Régler et lancer {game.label}</span>
    </button>
  );
}

/** Arrivée par un lien d'invitation (ou session perdue) : on choisit pseudo + avatar et on rejoint. */
function JoinFromLink() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { pseudo, avatarChosen, connected } = useGameStore();
  const roomCode = (code || '').toUpperCase();
  const resuming = localStorage.getItem('roomCode') === roomCode && !!localStorage.getItem('playerId');
  const [waited, setWaited] = useState(!resuming);
  useEffect(() => {
    if (!resuming) return undefined;
    const t = setTimeout(() => setWaited(true), 6000);
    return () => clearTimeout(t);
  }, [resuming]);

  if (!waited) {
    return (
      <div className="card text-center mt-10 space-y-2">
        <span className="inline-block w-6 h-6 rounded-full border-2 border-brand-light border-t-transparent animate-spin" aria-hidden="true" />
        <p>{connected ? 'Retour dans la room…' : 'Connexion au serveur…'}</p>
        <p className="text-xs text-slate-400">Si le serveur dormait, ça peut prendre jusqu'à une minute.</p>
      </div>
    );
  }
  const canJoin = pseudo.trim().length >= 1 && avatarChosen && roomCode.length === 6;
  return (
    <div className="max-w-md mx-auto mt-6 sm:mt-10 card space-y-4">
      <div className="text-center">
        <p className="text-sm text-slate-400 mb-2">On t'invite à jouer dans la room</p>
        <span className="ticket" style={{ '--notch': 'var(--surface)' }}><span className="ticket-code text-3xl pr-2">{roomCode}</span></span>
      </div>
      <Identity compact />
      <button type="button" className="btn btn-token w-full disabled:opacity-40" disabled={!canJoin || !connected}
        onClick={() => api.joinRoom(roomCode, pseudo)}>
        {connected ? 'Rejoindre la partie' : 'Connexion au serveur…'}
      </button>
      <p className="text-[11px] text-slate-500 text-center">Partie déjà lancée ? Tu joueras à la manche suivante.</p>
      <button type="button" className="text-xs text-slate-400 underline w-full" style={{ minHeight: 0 }} onClick={() => navigate('/')}>Retour à l'accueil</button>
    </div>
  );
}

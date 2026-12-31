import { useEffect } from 'react';
import { socket } from '../lib/socket.js';
import { useGameStore } from '../store/gameStore.js';
import { getProfileKey } from '../lib/profile.js';
import { CLIENT_VERSION, reloadForUpdate } from '../lib/version.js';

/** Codes d'erreur qui invalident notre session de room (clean + redirect home). */
const FATAL_ROOM_ERRORS = new Set(['ROOM_NOT_FOUND', 'PLAYER_NOT_FOUND', 'KICKED']);

/** Ce qu'on envoie au serveur pour l'avatar : la photo perso, ou l'id de l'avatar choisi. */
export function avatarPayload() {
  const avatar = useGameStore.getState().avatar;
  if (avatar === 'photo:local') {
    let photo = null;
    try { photo = localStorage.getItem('avatarPhoto'); } catch {}
    if (photo) return { photo };
    return { avatar: 'face_grin' };
  }
  return { avatar };
}

/** Code affiché par cet écran de télé (gardé pour reprendre après une coupure). */
const tvCode = { get: () => { try { return sessionStorage.getItem('tvCode'); } catch { return null; } }, set: (c) => { try { if (c) sessionStorage.setItem('tvCode', c); else sessionStorage.removeItem('tvCode'); } catch { /* navigation privée */ } } };

function rejoinIfNeeded() {
  if (useGameStore.getState().tv) {
    const c = tvCode.get();
    if (c) socket.emit('screen:join', { code: c });
    return;
  }
  const code = localStorage.getItem('roomCode');
  const playerId = localStorage.getItem('playerId');
  if (code && playerId) {
    const pseudo = useGameStore.getState().pseudo?.trim();
    socket.emit('room:rejoin', { code, playerId, ...(pseudo ? { pseudo } : {}), ...avatarPayload() });
  }
}

/**
 * Hook unique : connecte le socket et branche tous les events sur le store.
 * À utiliser une seule fois au niveau de <App />.
 *
 * Reconnexion : à chaque (re)connexion du socket on reprend sa place dans la room ;
 * quand l'appli revient au premier plan (écran déverrouillé, onglet réactivé),
 * on relance la connexion si besoin et on redemande l'état à jour.
 */
export function useSocket() {
  const setConnected   = useGameStore((s) => s.setConnected);
  const setRoom        = useGameStore((s) => s.setRoom);
  const setGameState   = useGameStore((s) => s.setGameState);
  const appendChat     = useGameStore((s) => s.appendChat);
  const setError       = useGameStore((s) => s.setError);
  const setNotice      = useGameStore((s) => s.setNotice);
  const setPlayerId    = useGameStore((s) => s.setPlayerId);
  const resetRoom      = useGameStore((s) => s.resetRoom);
  const triggerRedirect = useGameStore((s) => s.triggerRedirectHome);

  useEffect(() => {
    socket.connect();

    const onConnect = () => {
      setConnected(true);
      rejoinIfNeeded();
    };
    const onDisconnect = () => setConnected(false);

    const onRoomJoined = ({ code, playerId }) => {
      localStorage.setItem('roomCode', code);
      setPlayerId(playerId);
      const key = getProfileKey();
      socket.emit('profile:hello', { key: key || '', v: CLIENT_VERSION });
    };
    const onRoomState  = (room) => setRoom(room);
    const onScreenJoined = ({ code }) => tvCode.set(code);
    const onRoomClosed = ({ reason }) => {
      if (useGameStore.getState().tv) { tvCode.set(null); useGameStore.setState({ room: null, gameState: null }); return; }
      resetRoom();
      triggerRedirect(reason || 'ROOM_CLOSED');
    };
    const onChatMsg    = (msg)  => appendChat(msg);
    const onGameState  = (g)    => setGameState(g);
    const onGameEnd    = ()     => setGameState(null);
    const onProgress   = (p)    => useGameStore.getState().setMatchProgress(p);
    const onNotice     = (n)    => setNotice(n);

    const onError = (e) => {
      setError(e);
      if (useGameStore.getState().tv) {
        if (e?.code === 'SCREEN_ROOM_NOT_FOUND') { tvCode.set(null); useGameStore.setState({ room: null, gameState: null }); }
        return;
      }
      // Si l'erreur vient d'une tentative de rejoin invalide → cleanup + redirect
      if (FATAL_ROOM_ERRORS.has(e?.code) && localStorage.getItem('roomCode')) {
        resetRoom();
        triggerRedirect(e.code);
      }
    };

    // Retour au premier plan : le téléphone a pu couper la connexion en arrière-plan
    const onWake = () => {
      if (document.visibilityState === 'hidden') return;
      if (!socket.connected) socket.connect();
      else if (useGameStore.getState().tv ? tvCode.get() : localStorage.getItem('roomCode')) socket.emit('room:sync');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:joined', onRoomJoined);
    socket.on('room:state', onRoomState);
    socket.on('screen:joined', onScreenJoined);
    socket.on('room:closed', onRoomClosed);
    socket.on('room:notice', onNotice);
    socket.on('chat:message', onChatMsg);
    socket.on('game:state', onGameState);
    socket.on('game:end', onGameEnd);
    socket.on('match:progress', onProgress);
    socket.on('error', onError);
    const onOutdated = () => reloadForUpdate();
    socket.on('client:outdated', onOutdated);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:joined', onRoomJoined);
      socket.off('room:state', onRoomState);
      socket.off('screen:joined', onScreenJoined);
      socket.off('room:closed', onRoomClosed);
      socket.off('room:notice', onNotice);
      socket.off('chat:message', onChatMsg);
      socket.off('game:state', onGameState);
      socket.off('game:end', onGameEnd);
      socket.off('match:progress', onProgress);
      socket.off('error', onError);
      socket.off('client:outdated', onOutdated);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
    };
  }, []);
}

// API helpers (encapsule les emits)
export const api = {
  createRoom: (pseudo) => socket.emit('room:create', { pseudo, ...avatarPayload() }),
  joinRoom:   (code, pseudo) => socket.emit('room:join', { code: code.toUpperCase(), pseudo, ...avatarPayload() }),
  /** Envoie l'avatar courant (photo ou avatar de la liste) aux autres joueurs. */
  syncAvatar: () => socket.emit('player:setAvatar', avatarPayload()),
  leaveRoom:  () => {
    socket.emit('room:leave');
    localStorage.removeItem('roomCode');
    localStorage.removeItem('playerId');
  },
  sendChat:   (text) => socket.emit('chat:send', { text }),
  setGame:    (gameId) => socket.emit('room:setGame', { gameId }),
  startGame:  (gameId = 'imposter', options = {}) => socket.emit('game:start', { gameId, options }),
  // Préparation d'une partie : règles, joueurs, équipes
  openBriefing: (gameId, options = {}) => socket.emit('briefing:open', { gameId, options }),
  brief: (type, data = {}) => socket.emit('briefing:do', { type, ...data }),
  closeBriefing: () => socket.emit('briefing:close'),
  goBriefing: () => socket.emit('briefing:go'),
  watch: (id, on) => socket.emit('room:watch', { id, on }),
  giveHost: (id) => socket.emit('room:giveHost', { id }),
  masterSees: (on) => socket.emit('room:masterSees', { on }),
  gameAction: (type, payload) => socket.emit('game:action', { type, payload }),
  stopGame:   () => socket.emit('game:stop'),
  tuneGame:   (options) => socket.emit('game:tune', { options }),
  startParty: (games) => socket.emit('party:start', { games }),
  nextParty:  () => socket.emit('party:next'),
  setTogether: (on) => socket.emit('room:setTogether', { on }),
  addGuest: (pseudo) => socket.emit('room:addGuest', { pseudo }),
  removeGuest: (id) => socket.emit('room:removeGuest', { id }),
  stopParty:  () => socket.emit('party:stop'),
  kickPlayer: (playerId) => socket.emit('room:kick', { playerId }),
};

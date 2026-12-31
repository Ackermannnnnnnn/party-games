import { roomManager } from '../core/RoomManager.js';
import { Player } from '../core/Player.js';
import { schemas, validate } from '../utils/schemas.js';
import { getGameClass, listGames } from '../games/registry.js';
import { logger } from '../utils/logger.js';
import { storePhoto } from '../utils/photos.js';
import { profileStore, KEY_RE, SKIN_LEVELS, levelOf } from '../profiles/profiles.js';

/** Version du code client attendue (à monter quand le protocole Prop Hunt change). */
const CLIENT_VERSION = 4;
const KICK_BAN_MS = 10 * 60 * 1000;

/** Temps laissé à un joueur déconnecté pour revenir (écran verrouillé, réseau qui saute…). */
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 2 * 60_000;
/** Si l'hôte reste déconnecté aussi longtemps, quelqu'un d'autre devient hôte. */
const PRESENCE_MS = 8_000;
const HOST_HANDOVER_MS = Number(process.env.HOST_HANDOVER_MS) || 45_000;

/**
 * Inscrit tous les handlers sur un socket nouvellement connecté.
 *
 * Chaque socket porte une référence au playerId/roomCode pour les opérations rapides.
 *   socket.data = { playerId, roomCode }
 *
 * Tous les handlers passent par `on()` : une erreur dans un jeu est journalisée
 * et signalée au joueur, mais ne fait jamais tomber le serveur.
 */
export function registerSocketHandlers(io, socket) {
  roomManager.attachIo(io);

  const on = (event, handler) => {
    socket.on(event, (...args) => {
      try {
        handler(...args);
      } catch (e) {
        logger.error({ event, socketId: socket.id, err: e?.stack || String(e) }, 'Socket handler error');
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Oups, petit souci technique… la partie continue.' });
        // On renvoie l'état à jour pour que l'écran ne reste pas figé
        try {
          const { room, player } = _getContext(socket);
          if (room && player) { room.emitRoomState(); room.emitGameStateTo(player.id); }
        } catch {}
      }
    });
  };

  /** Avatar choisi : une photo envoyée (stockée) ou un avatar de la liste. */
  const resolveAvatar = (parsed, fallback = null) => {
    if (parsed.photo) {
      const id = storePhoto(parsed.photo);
      if (id) return id;
      socket.emit('error', { code: 'BAD_PHOTO', message: 'Photo refusée (format ou taille). Essaie une autre image.' });
    }
    if (parsed.avatar && parsed.avatar !== 'photo:local') return parsed.avatar;
    return fallback;
  };

  // ───────── PROFIL (progression) ─────────
  // Le navigateur envoie sa clé de profil après avoir rejoint une room
  on('profile:hello', (data) => {
    const key = typeof data?.key === 'string' ? data.key.toLowerCase() : '';
    const { room, player } = _getContext(socket);
    if (player) player.clientV = Number(data?.v) || 0; // version du code client (onglets restés ouverts)
    if (!KEY_RE.test(key) || !player) return;
    player.profileKey = key;
    profileStore.get(key).then((p) => {
      player.skin = p.skin || 'survivorMaleB';
      player.level = levelOf(p.xp);
      room?.emitRoomState(); // niveau affiché dans la liste des joueurs
      if (room?.gameInstance) room.emitGameState();
    }).catch(() => {});
  });
  on('profile:set', (data) => {
    const { room, player } = _getContext(socket);
    if (!player?.profileKey) return;
    const skin = typeof data?.skin === 'string' ? data.skin : null;
    profileStore.get(player.profileKey).then(async (p) => {
      if (skin && SKIN_LEVELS[skin] && levelOf(p.xp) >= SKIN_LEVELS[skin]) {
        await profileStore.update(player.profileKey, (pr) => { pr.skin = skin; });
        player.skin = skin;
        socket.emit('profile:updated', { skin });
        if (room?.gameInstance) room.emitGameState();
      }
    }).catch(() => {});
  });

  // ───────── ROOMS ─────────
  on('room:create', (data) => {
    const parsed = validate(socket, schemas.roomCreate, data);
    if (!parsed) return;
    _leaveCurrentRoom(socket);
    try {
      const room = roomManager.createRoom();
      const player = new Player({ pseudo: parsed.pseudo, avatar: resolveAvatar(parsed), socketId: socket.id });
      room.addPlayer(player);
      _attachSocketToRoom(socket, room, player);
      socket.emit('room:joined', { code: room.code, playerId: player.id });
      room.emitRoomState();
    } catch (e) {
      socket.emit('error', { code: e.message });
    }
  });

  on('room:join', (data) => {
    const parsed = validate(socket, schemas.roomJoin, data);
    if (!parsed) return;
    const room = roomManager.get(parsed.code.toUpperCase());
    if (!room) return socket.emit('error', { code: 'ROOM_NOT_FOUND', message: "Cette room n'existe pas (ou plus)." });
    _joinRoom(socket, room, parsed, resolveAvatar(parsed));
  });

  on('room:rejoin', (data) => {
    const parsed = validate(socket, schemas.roomRejoin, data);
    if (!parsed) return;
    const room = roomManager.get(parsed.code.toUpperCase());
    if (!room) return socket.emit('error', { code: 'ROOM_NOT_FOUND' });
    if (room.isKicked({ playerId: parsed.playerId })) return socket.emit('error', { code: 'KICKED', message: 'Tu as été expulsé de cette room.' });
    const player = room.players.get(parsed.playerId);
    if (!player) {
      // Session expirée mais la room existe toujours : on revient avec le même pseudo
      if (parsed.pseudo) return _joinRoom(socket, room, parsed, resolveAvatar(parsed));
      return socket.emit('error', { code: 'PLAYER_NOT_FOUND' });
    }
    // Un ancien onglet resté ouvert pour ce joueur ? Il est détaché.
    if (player.socketId && player.socketId !== socket.id) {
      const old = io.sockets.sockets.get(player.socketId);
      if (old) { old.leave(room.code); old.data.roomCode = null; old.data.playerId = null; }
    }
    player.socketId = socket.id;
    player.connected = true;
    const avatar = resolveAvatar(parsed);
    if (avatar) player.avatar = avatar;
    _attachSocketToRoom(socket, room, player);
    socket.emit('room:joined', { code: room.code, playerId: player.id, reconnected: true });
    // L'hôte était parti trop longtemps et la room est restée sans hôte valide
    if (!room.players.has(room.hostId)) room.transferHost();
    room.emitRoomState();
    room.emitGameStateTo(player.id);
    if (!room.watchers.has(player.id)) room.gameInstance?.onPlayerReconnected?.(player.id);
    logger.info({ room: room.code, pseudo: player.pseudo }, 'Player rejoined');
  });

  on('room:leave', () => _leaveRoom(socket));

  // L'hôte expulse un joueur (il ne peut pas revenir dans cette room pendant 10 minutes)
  on('room:kick', (data) => {
    const parsed = validate(socket, schemas.roomKick, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST', message: 'Seul l\'hôte peut expulser un joueur.' });
    const target = room.players.get(parsed.playerId);
    if (!target || target.id === player.id) return;
    const until = Date.now() + KICK_BAN_MS;
    room.kicked.set(`id:${target.id}`, until);
    room.kicked.set(`p:${target.pseudo.trim().toLowerCase()}`, until);
    const s = target.socketId ? io.sockets.sockets.get(target.socketId) : null;
    if (s) {
      s.emit('room:closed', { reason: 'KICKED' });
      s.leave(room.code);
      s.data.roomCode = null;
      s.data.playerId = null;
    }
    _removePlayer(room, target.id);
    room.broadcast('room:notice', { message: `${target.pseudo} a été expulsé de la room.` });
    logger.info({ room: room.code, by: player.id, kicked: target.pseudo }, 'Player kicked');
  });

  // Change l'avatar (photo ou avatar de la liste), même en cours de partie
  on('player:setAvatar', (data) => {
    const parsed = validate(socket, schemas.setAvatar, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    const avatar = resolveAvatar(parsed);
    if (!avatar) return;
    player.avatar = avatar;
    room.emitRoomState();
    if (room.gameInstance) room.emitGameState(); // les jeux recopient parfois l'avatar dans leur état
  });

  // ───────── CHAT ─────────
  on('chat:send', (data) => {
    const parsed = validate(socket, schemas.chatSend, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });

    // Le jeu peut décider de mute un joueur (Loup-Garou : la nuit, ou si mort)
    if (room.gameInstance?.isMuted?.(player.id)) {
      return socket.emit('error', { code: 'MUTED', message: 'Tu ne peux pas parler maintenant.' });
    }

    const msg = {
      from: player.id,
      pseudo: player.pseudo,
      text: parsed.text,
      ts: Date.now(),
    };
    room.addChat(msg);
    room.broadcast('chat:message', msg);
  });

  // ───────── GAME ─────────
  on('game:list', () => socket.emit('game:list', listGames()));

  // Horloge du serveur : sert à lancer les extraits audio au même moment sur tous les appareils
  on('time:sync', (_data, ack) => { if (typeof ack === 'function') ack(Date.now()); });

  on('room:setGame', (data) => {
    const parsed = validate(socket, schemas.setGame, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST' });
    if (!getGameClass(parsed.gameId)) return socket.emit('error', { code: 'UNKNOWN_GAME' });
    if (room.party?.current) return; // pendant une soirée, c'est le programme qui décide
    if (room.gameInstance) return; // réglage envoyé juste avant le départ : sans effet
    room.selectedGameId = parsed.gameId;
    room.emitRoomState();
  });

  // ───────── MODE RÉUNIS ─────────
  on('room:setTogether', (data) => {
    const parsed = validate(socket, schemas.together, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST' });
    if (room.gameInstance) return socket.emit('error', { code: 'GAME_IN_PROGRESS', message: 'Change ce réglage entre deux parties.' });
    room.setTogether(parsed.on);
  });

  // Joueurs sans téléphone (réunis) : on se prête un téléphone quand vient leur tour
  on('room:addGuest', (data) => {
    const parsed = validate(socket, schemas.guestAdd, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (!room.together || !room.canLead(player.id)) return socket.emit('error', { code: 'NOT_HOST' });
    const norm = parsed.pseudo.toLowerCase();
    if ([...room.players.values(), ...room.guests.values()].some((p) => p.pseudo.trim().toLowerCase() === norm)) return socket.emit('error', { code: 'PSEUDO_TAKEN', message: 'Ce prénom est déjà pris.' });
    if (!room.addGuest(parsed.pseudo)) socket.emit('error', { code: 'ROOM_FULL', message: 'Trop de joueurs sans téléphone.' });
  });

  on('room:removeGuest', (data) => {
    const parsed = validate(socket, schemas.guestRemove, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (room && player && room.canLead(player.id)) room.removeGuest(parsed.id);
  });

  // Écran (télé, PC) : affiche la room sans être un joueur
  const attachScreen = (room) => {
    _leaveScreen(socket);
    _leaveCurrentRoom(socket);
    socket.join(room.code);
    socket.data.screenOf = room.code;
    socket.emit('screen:joined', { code: room.code });
    room.addScreen(socket.id);
  };
  on('screen:join', (data) => {
    const parsed = validate(socket, schemas.screenJoin, data);
    if (!parsed) return;
    const room = roomManager.get(parsed.code.toUpperCase());
    if (!room) return socket.emit('error', { code: 'SCREEN_ROOM_NOT_FOUND', message: "Cette room n'existe pas (ou plus)." });
    attachScreen(room);
  });
  // La télé crée la room : le premier qui scanne le QR code devient l'hôte
  on('screen:create', () => {
    try {
      const room = roomManager.createRoom();
      room.emptySince = Date.now();
      attachScreen(room);
    } catch (e) {
      socket.emit('error', { code: e.message, message: 'Trop de rooms ouvertes, réessaie plus tard.' });
    }
  });

  // ───────── MODE SOIRÉE ─────────
  const hostOnly = (fn) => () => {
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST', message: 'Seul l\'hôte gère la soirée.' });
    return fn(room);
  };
  on('party:start', (data) => {
    const parsed = validate(socket, schemas.partyStart, data);
    if (!parsed) return;
    if (!parsed.games.every((id) => getGameClass(id))) return socket.emit('error', { code: 'UNKNOWN_GAME' });
    hostOnly((room) => {
      if (room.gameInstance) return socket.emit('error', { code: 'GAME_IN_PROGRESS', message: 'Termine la partie en cours avant de lancer une soirée.' });
      room.startParty(parsed.games);
    })();
  });
  on('party:next', hostOnly((room) => room.nextPartyStep()));
  on('party:stop', hostOnly((room) => room.stopParty()));

  // Synchronisation temps réel des options du jeu sélectionné (lobby uniquement)
  on('room:setOptions', (data) => {
    const parsed = validate(socket, schemas.setOptions, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST' });
    if (room.gameInstance) return; // réglage envoyé juste avant le départ : sans effet
    room.gameOptions[parsed.gameId] = parsed.options;
    room.emitRoomState();
  });

  on('game:options', ({ gameId } = {}) => {
    const GameClass = getGameClass(gameId);
    if (!GameClass || typeof GameClass.getOptionsManifest !== 'function') {
      return socket.emit('game:options', { gameId, manifest: null });
    }
    socket.emit('game:options', { gameId, manifest: GameClass.getOptionsManifest() });
  });

  // ───────── Qui joue, qui regarde, qui mène ─────────
  on('room:watch', (data) => {
    const parsed = validate(socket, schemas.watch, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (parsed.id !== player.id && player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST' });
    room.setWatching(parsed.id, parsed.on);
  });
  on('room:giveHost', (data) => {
    const parsed = validate(socket, schemas.giveHost, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (room && player && player.id === room.hostId) room.giveHost(parsed.id);
  });
  on('room:masterSees', (data) => {
    const parsed = validate(socket, schemas.masterSees, data);
    const { room, player } = _getContext(socket);
    if (!parsed || !room || player?.id !== room.hostId) return;
    room.masterSees = parsed.on;
    room.gameInstance?.onHostChanged?.();
    room.emitRoomState();
    if (room.gameInstance) room.emitGameState();
  });

  /** Vérifie que la partie peut démarrer ; renvoie la classe du jeu. */
  const canStart = (room, player, gameId) => {
    const no = (code, message) => { socket.emit('error', { code, message }); return null; };
    if (player.id !== room.hostId) return no('NOT_HOST');
    if (room.gameInstance) return no('GAME_IN_PROGRESS', 'Une partie est déjà en cours.');
    const GameClass = getGameClass(gameId);
    if (!GameClass) return no('UNKNOWN_GAME');
    return GameClass;
  };
  const launch = (room, GameClass, options) => {
    const gameId = GameClass.id;
    if (room.seated(GameClass).length < GameClass.minPlayers) {
      return socket.emit('error', { code: 'NOT_ENOUGH_PLAYERS', message: `Il faut au moins ${GameClass.minPlayers} joueurs qui jouent.` });
    }
    // Prop Hunt : tout le monde doit avoir le même code (maps, règles) — sinon chacun joue sur une map différente
    if (gameId === 'prophunt') {
      const old = [...room.players.values()].filter((p) => p.connected && (p.clientV || 0) < CLIENT_VERSION);
      if (old.length) {
        for (const p of old) if (p.socketId) socket.nsp.to(p.socketId).emit('client:outdated');
        return socket.emit('error', { code: 'CLIENT_OUTDATED', message: `${old.map((p) => p.pseudo).join(', ')} ${old.length > 1 ? 'ont' : 'a'} une ancienne version du jeu : recharge la page (F5) puis relance.` });
      }
    }
    if (GameClass.inPerson && !room.together) room.setTogether(true); // ces jeux ne se jouent que dans la même pièce
    return room.startGame(GameClass, options);
  };

  // L'hôte a choisi le jeu et ses réglages : règles, joueurs et équipes s'affichent pour tout le monde
  on('briefing:open', (data) => {
    const parsed = validate(socket, schemas.gameStart, data || {});
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    const GameClass = canStart(room, player, parsed.gameId);
    if (!GameClass) return;
    if (GameClass.inPerson && !room.together) room.together = true;
    const { custom: _c, customOnly: _o, ...kept } = parsed.options || {}; // les cartes écrites par l'hôte restent chez lui
    room.gameOptions[GameClass.id] = kept;
    room.openBriefing(GameClass, parsed.options || {});
  });
  on('briefing:do', (data) => {
    const parsed = validate(socket, schemas.brief, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (room && player) room.brief(player.id, parsed.type, parsed);
  });
  on('briefing:close', () => {
    const { room, player } = _getContext(socket);
    if (room && player && player.id === room.hostId) room.closeBriefing();
  });
  on('briefing:go', () => {
    const { room, player } = _getContext(socket);
    if (!room?.briefing || !player) return;
    const { GameClass, options } = room.briefing;
    if (!canStart(room, player, GameClass.id)) return;
    const l = room._briefingState().teams;
    if (l && !l.ok) { socket.emit('error', { code: 'TEAMS', message: `Il faut au moins ${l.minSize} joueur${l.minSize > 1 ? 's' : ''} par équipe.` }); return; }
    launch(room, GameClass, options);
  });

  on('game:start', (data) => {
    const parsed = validate(socket, schemas.gameStart, data || {});
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    const GameClass = canStart(room, player, parsed.gameId || 'imposter');
    if (!GameClass) return;
    const { custom: _c, customOnly: _o, ...kept } = parsed.options || {};
    room.gameOptions[GameClass.id] = kept;
    launch(room, GameClass, parsed.options);
  });

  on('game:action', (data) => {
    const parsed = validate(socket, schemas.gameAction, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (!room.gameInstance) return socket.emit('error', { code: 'NO_GAME' });
    try {
      room.act(player.id, parsed.type, parsed.payload);
    } catch (e) {
      logger.error({ room: room.code, game: room.gameId, type: parsed.type, err: e?.stack || String(e) }, 'Game action error');
      socket.emit('error', { code: 'SERVER_ERROR', message: 'Action impossible pour le moment, réessaie.' });
      room.emitGameState();
    }
  });

  // L'hôte change un réglage sans arrêter la partie (temps, points…)
  on('game:tune', (data) => {
    const parsed = validate(socket, schemas.gameTune, data);
    if (!parsed) return;
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST', message: 'Seul l\'hôte peut changer les réglages.' });
    if (!room.gameInstance) return socket.emit('error', { code: 'NO_GAME' });
    room.tune(parsed.options);
  });

  // L'hôte arrête la partie en cours : tout le monde revient ensemble à la salle d'attente
  on('game:stop', () => {
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    if (player.id !== room.hostId) return socket.emit('error', { code: 'NOT_HOST', message: 'Seul l\'hôte peut arrêter la partie.' });
    if (!room.gameInstance) return room.emitRoomState();
    try { room.gameInstance.cleanup?.(); } catch { /* le jeu s'arrête quand même */ }
    room.endGame({ stopped: true });
    room.broadcast('room:notice', { message: `${player.pseudo} a arrêté la partie. Retour à la salle d'attente.` });
    logger.info({ room: room.code, by: player.id }, 'Game stopped by host');
  });

  // Le client demande l'état à jour (retour au premier plan, écran figé…)
  on('room:sync', () => {
    const shown = socket.data.screenOf && roomManager.get(socket.data.screenOf);
    if (shown) return shown.emitScreenSync(socket.id);
    const { room, player } = _getContext(socket);
    if (!room || !player) return socket.emit('error', { code: 'NOT_IN_ROOM' });
    socket.emit('room:state', room.toPublicState());
    if (room.gameInstance) room.emitGameStateTo(player.id);
    else socket.emit('game:end', { sync: true });
  });

  // ───────── DISCONNECT ─────────
  on('disconnect', (reason) => {
    logger.info({ socketId: socket.id, reason }, 'Socket disconnected');
    _leaveScreen(socket);
    const { room, player } = _getContext(socket);
    if (!player || player.socketId !== socket.id) return; // déjà repris par un autre onglet
    player.connected = false;
    const since = Date.now();
    player.disconnectedAt = since;
    room.emitRoomState(); // immédiat : montre "déconnecté"
    // s'il ne revient pas tout de suite, la partie ne l'attend plus
    setTimeout(() => { if (!player.connected && player.disconnectedAt === since) _presence(room, player.id); }, PRESENCE_MS);

    // L'hôte ne revient pas vite : on passe la main pour que la partie ne bloque pas
    setTimeout(() => {
      if (!player.connected && player.disconnectedAt === since && room.hostId === player.id && room.players.get(player.id) === player) {
        if (room.humans().some((p) => p.connected)) room.transferHost(player.id);
      }
    }, HOST_HANDOVER_MS);

    // Après le délai de grâce, le joueur quitte vraiment la room
    const check = () => {
      if (player.connected || player.disconnectedAt !== since || room.players.get(player.id) !== player) return;
      const wait = room.graceMs(RECONNECT_GRACE_MS) - (Date.now() - since);
      if (wait > 0) setTimeout(check, Math.min(wait, 60_000)); else _removePlayer(room, player.id);
    };
    setTimeout(check, RECONNECT_GRACE_MS);
  });
}

// ───────── Helpers ─────────
function _presence(room, playerId) {
  if (room.watchers.has(playerId)) { if (playerId === room.hostId) room.gameInstance?.onHostChanged?.(); return; }
  try { room.gameInstance?.onPresence(playerId); } catch (e) { logger.error({ room: room.code, err: e?.stack || String(e) }, 'onPresence failed'); }
}

function _attachSocketToRoom(socket, room, player) {
  socket.data.roomCode = room.code;
  socket.data.playerId = player.id;
  socket.join(room.code);
}

function _getContext(socket) {
  const room = socket.data.roomCode ? roomManager.get(socket.data.roomCode) : null;
  const player = room && socket.data.playerId ? room.players.get(socket.data.playerId) : null;
  return { room, player };
}

/** Rejoint une room : reprise de la place d'un déconnecté du même pseudo, ou nouveau joueur. */
function _joinRoom(socket, room, parsed, avatar) {
  if (room.isKicked({ pseudo: parsed.pseudo })) {
    return socket.emit('error', { code: 'KICKED', message: 'Tu as été expulsé de cette room. Réessaie plus tard.' });
  }
  _leaveCurrentRoom(socket, room.code);
  // 1) Quelqu'un de DÉCONNECTÉ avait ce pseudo -> on reprend sa place
  const existing = room.findDisconnectedByPseudo(parsed.pseudo);
  if (existing) {
    existing.socketId = socket.id;
    existing.connected = true;
    existing.disconnectedAt = null;
    if (avatar) existing.avatar = avatar;
    _attachSocketToRoom(socket, room, existing);
    socket.emit('room:joined', { code: room.code, playerId: existing.id, reconnected: true });
    if (!room.players.has(room.hostId)) room.transferHost();
    room.emitRoomState();
    room.emitGameStateTo(existing.id);
    logger.info({ room: room.code, pseudo: existing.pseudo }, 'Player reconnected by pseudo');
    return;
  }
  // Ajouté comme joueur sans téléphone : il reprend sa place avec le sien
  const guest = room.claimGuest(parsed.pseudo, socket.id);
  if (guest) {
    if (avatar) guest.avatar = avatar;
    _attachSocketToRoom(socket, room, guest);
    socket.emit('room:joined', { code: room.code, playerId: guest.id, reconnected: !!room.gameInstance });
    room.emitRoomState();
    if (room.gameInstance) room.emitGameState();
    return;
  }
  // 2) Pseudo déjà pris par quelqu'un de connecté -> refus
  if (room.isPseudoTaken(parsed.pseudo)) {
    return socket.emit('error', { code: 'PSEUDO_TAKEN', message: 'Ce pseudo est déjà pris dans la room.' });
  }
  // 3) Nouveau joueur (même en pleine partie : il joue tout de suite ou à la prochaine manche, selon le jeu)
  try {
    const player = new Player({ pseudo: parsed.pseudo, avatar, socketId: socket.id });
    room.addPlayer(player);
    _attachSocketToRoom(socket, room, player);
    socket.emit('room:joined', { code: room.code, playerId: player.id, midGame: !!room.gameInstance });
    room.emitRoomState();
    if (room.gameInstance) room.emitGameState();
  } catch (e) {
    socket.emit('error', { code: e.message, message: e.message === 'ROOM_FULL' ? 'La room est pleine.' : undefined });
  }
}

/** Ce socket n'affiche plus la room. */
function _leaveScreen(socket) {
  const code = socket.data.screenOf;
  if (!code) return;
  socket.data.screenOf = null;
  socket.leave(code);
  roomManager.get(code)?.removeScreen(socket.id);
}

/** Si ce socket était déjà dans une autre room, il la quitte proprement. */
function _leaveCurrentRoom(socket, exceptCode = null) {
  if (socket.data.roomCode && socket.data.roomCode !== exceptCode) _leaveRoom(socket);
}

function _leaveRoom(socket) {
  const { room, player } = _getContext(socket);
  socket.data.roomCode = null;
  socket.data.playerId = null;
  if (!room) return;
  socket.leave(room.code);
  if (player) _removePlayer(room, player.id);
}

/** Retire définitivement un joueur : l'hôte passe la main, le jeu continue sans lui. */
function _removePlayer(room, playerId) {
  const played = !room.watchers.has(playerId);
  const wasHost = room.removePlayer(playerId);
  if (room.humans().length === 0) {
    try { room.gameInstance?.cleanup?.(); } catch {}
    room.gameInstance = null;
    room.gameId = null;
    return;
  }
  if (wasHost) room.transferHost(playerId);
  if (played) _notifyPlayerLeft(room, playerId);
  else { room.emitRoomState(); room.emitGameState(); }
}

/**
 * Un joueur a quitté définitivement la room : on met à jour la liste des joueurs,
 * puis on prévient le jeu en cours pour qu'il continue sans lui (tour de parole, votes...).
 */
function _notifyPlayerLeft(room, playerId) {
  room.emitRoomState();
  if (room.gameInstance && typeof room.gameInstance.onPlayerLeft === 'function') {
    try {
      room.gameInstance.onPlayerLeft(playerId);
    } catch (e) {
      logger.error({ room: room.code, err: e?.stack || String(e) }, 'onPlayerLeft failed');
      room.emitGameState();
    }
  }
}

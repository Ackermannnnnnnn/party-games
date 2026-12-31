import { useEffect, useState, useRef } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { socket } from '../lib/socket.js';

/** Réglages gardés sur l'appareil de l'hôte : la prochaine soirée reprend les mêmes. Le Loup-Garou se compose selon le nombre de joueurs. */
const NOT_KEPT = { werewolf: ['wolves', 'roles', 'lead', 'own'] };
/** Réglages refaits : on repart des nouvelles valeurs au lieu de reprendre les anciennes. */
const REMADE = { quisuisje: 2, imposter: 2, petitbac: 3, blindtest: 3, dessin: 2 };
/** Ce qu'on garde des anciens réglages d'un jeu refait. */
const CARRY = { dessin: ({ kind, ...o }) => o, blindtest: ({ malus, nbRounds, ...o }) => o, petitbac: ({ timePerRoundSec, stopSec, ...o }) => o };
const keyOf = (gameId) => `reglages:${gameId}${REMADE[gameId] || ''}`;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const saved = (gameId) => read(keyOf(gameId)) || (CARRY[gameId] ? CARRY[gameId](read(`reglages:${gameId}`) || {}) : {});
function keep(gameId, opts) {
  const kept = Object.fromEntries(Object.entries(opts).filter(([k]) => !(NOT_KEPT[gameId] || []).includes(k)));
  try { localStorage.setItem(keyOf(gameId), JSON.stringify(kept)); } catch { /* stockage plein */ }
}

/**
 * Sync les options d'un jeu côté lobby entre l'hôte et les autres joueurs.
 *
 *  - Si tu es HOST : tu peux modifier `opts` librement, les changements sont
 *    debouncés (250 ms) et envoyés au serveur via `room:setOptions`.
 *  - Si tu n'es pas HOST : `opts` reflète en temps réel ce que l'hôte a choisi.
 *
 * @param {string} gameId
 * @param {object} defaults  valeurs par défaut si rien côté serveur
 * @returns {[opts, setOpts, isHost]}
 */
export function useGameOptions(gameId, defaults) {
  const room = useGameStore((s) => s.room);
  const playerId = useGameStore((s) => s.playerId);
  const isHost = !!(playerId && room?.hostId === playerId);
  const serverOpts = room?.gameOptions?.[gameId];

  const [opts, setOpts] = useState(() => ({ ...defaults, ...(serverOpts || (isHost ? saved(gameId) : {})) }));
  const isFirstSync = useRef(true);

  // Non-host : recopier ce que dit le serveur
  useEffect(() => {
    if (!isHost && serverOpts) {
      setOpts({ ...defaults, ...serverOpts });
    }
    // Host : on peut aussi se synchroniser au PREMIER chargement seulement,
    // pour récupérer ses options précédentes après un game:end
    if (isHost && isFirstSync.current && serverOpts) {
      setOpts({ ...defaults, ...serverOpts });
      isFirstSync.current = false;
    }
  }, [serverOpts, isHost]);

  // Host : émettre les changements (debouncé)
  const emitTimer = useRef(null);
  useEffect(() => {
    if (!isHost) return;
    clearTimeout(emitTimer.current);
    emitTimer.current = setTimeout(() => {
      socket.emit('room:setOptions', { gameId, options: opts });
      keep(gameId, opts);
    }, 250);
    return () => clearTimeout(emitTimer.current);
  }, [opts, isHost, gameId]);

  return [opts, setOpts, isHost];
}

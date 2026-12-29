import { useGameStore } from '../store/gameStore.js';

/** Identifiant de l'écran de télé, à la place d'un identifiant de joueur (même valeur côté serveur). */
export const TV_ID = '__tv__';

/** Mode Réunis : un seul appareil fait les sons (la télé si elle est là, sinon l'hôte). */
export function isQuiet() {
  const { room, playerId, tv } = useGameStore.getState();
  if (tv || !room?.together) return false;
  return room.screens > 0 || playerId !== room.hostId;
}

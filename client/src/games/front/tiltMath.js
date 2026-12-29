/**
 * Inclinaison de l'écran : 1 = vers le plafond, 0 = face aux autres (posé sur le front), −1 = vers le sol.
 * Marche en portrait comme en paysage, sur Android comme sur iPhone.
 */
export const facing = (beta, gamma) => Math.cos((beta * Math.PI) / 180) * Math.cos((gamma * Math.PI) / 180);

const FIRE = 0.62;   // il faut vraiment pencher
const REARM = 0.35;  // puis revenir sur le front avant de recommencer

/** Machine à états pure : renvoie 'down', 'up' ou null. */
export function createTilt() {
  let armed = false;
  return (z) => {
    if (Math.abs(z) < REARM) { armed = true; return null; }
    if (!armed || Math.abs(z) < FIRE) return null;
    armed = false;
    return z < 0 ? 'down' : 'up';
  };
}

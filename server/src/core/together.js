/**
 * Mode « Réunis » : tout le monde est dans la même pièce.
 *   - les jeux se jouent à voix haute quand c'est possible (réglages forcés ci-dessous)
 *   - un écran (télé, PC) peut afficher la partie : il reçoit l'état public, jamais les secrets
 */

/** Identifiant de l'écran, à la place d'un identifiant de joueur. */
export const TV_ID = '__tv__';

const FORCED = {
  imposter: { clueMode: 'oral' },
  blindtest: { playMode: 'local', oral: true },
  bombparty: (o) => ({ oral: ['maitre', 'autres'].includes(o.check) }), // sinon on écrit, et le dictionnaire vérifie
  codenames: { oral: true },
  dessin: { oral: true },
  quisuisje: { oral: true },
  whoisit: { oral: true, questions: 'both' },
};

export function togetherOptions(gameId, options = {}, together = false) {
  const { oral: _ignored, ...rest } = options || {};
  const forced = FORCED[gameId];
  return together ? { ...rest, ...((typeof forced === 'function' ? forced(rest) : forced) || {}) } : rest;
}

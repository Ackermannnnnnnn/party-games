/**
 * Résultat d'une partie sous une forme commune à tous les jeux :
 *   [{ id, rank, win }]  (rank 1 = premier ; les ex æquo partagent leur rang)
 *
 * Trois familles :
 *   - 'score'  classement aux points (quiz, blind test, petit bac…)
 *   - 'order'  classement par ordre d'arrivée ou de survie (BombParty, Liar's Bar, Cémantix)
 *   - 'camp'   un camp gagne (Loup-Garou, Codenames, Imposteur)
 *   - 'coop'   personne ne gagne contre les autres (Gartic Phone, Cémantix en équipe)
 */
const KIND = {
  quiz: 'score', blindtest: 'score', petitbac: 'score', prophunt: 'score', whoisit: 'score', front: 'score', verite: 'score', dessin: 'score', bluff: 'score', quidenous: 'score', quisuisje: 'score',
  bombparty: 'order', des: 'order', liarsbar: 'order', cemantix: 'order',
  werewolf: 'camp', codenames: 'camp', imposter: 'camp', mimes: 'camp',
  telephone: 'coop',
};

export function standingKind(game) {
  if (game.id === 'cemantix' && game.options?.mode === 'equipe') return 'coop';
  if (game.id === 'quiz' && game.options?.battleRoyaleMode) return 'order';
  if (game.id === 'whoisit' && ['duel', 'postit'].includes(game.options?.mode)) return game.options.mode === 'duel' ? 'camp' : 'order';
  if (game.id === 'whoisit' && game.options?.mode === 'akinator') return 'coop';
  if (game.id === 'quisuisje' && game.format === 'fixe' && !game.solo) return 'camp';
  return KIND[game.id] || 'score';
}

/** Partie en équipes : chaque joueur a la place de son équipe (board : [{ t, ids, score }]). */
export function teamStandings(board) {
  const best = Math.max(...board.map((x) => x.score));
  return board.flatMap((x) => x.ids.map((id) => ({ id, rank: 1 + board.filter((y) => y.score > x.score).length, win: x.score === best && best > 0 }))).sort((a, b) => a.rank - b.rank);
}

/** ranking : [{ id, score, win }] dans l'ordre du jeu ; winnerIds : vainqueurs désignés par le jeu (null = non précisé). */
export function computeStandings(kind, ranking, winnerIds = null) {
  const winners = new Set(winnerIds || []);
  const list = ranking.filter((r, i) => r.id && ranking.findIndex((x) => x.id === r.id) === i);
  if (kind === 'coop') return list.map((r) => ({ id: r.id, rank: 1, win: false }));
  if (kind === 'camp') return list.map((r) => { const win = winners.has(r.id) || r.win === true; return { id: r.id, rank: win ? 1 : 2, win }; });
  if (kind === 'order') return list.map((r, i) => ({ id: r.id, rank: i + 1, win: winnerIds ? winners.has(r.id) : i === 0 }));
  const val = (r) => Number(r.score) || 0;
  return list.map((r) => {
    const rank = 1 + list.filter((o) => val(o) > val(r)).length;
    return { id: r.id, rank, win: rank === 1 && val(r) > 0 };
  });
}

/**
 * Réglages de chaque jeu, décrits une seule fois : le salon, « Plus de réglages » et le panneau en cours de partie
 * s'en servent. Un test côté serveur vérifie que chaque choix proposé ici est accepté par le jeu.
 *
 *   k      nom du réglage            label  question posée à l'hôte
 *   items  [[valeur, texte], …]      note   précision, si le nom ne suffit pas
 *   more   rangé sous « Plus de réglages »
 *   live   peut changer pendant la partie
 *   own    déjà affiché par l'écran d'options du jeu : on ne le montre que pendant la partie
 *   when   (réglages, { together, n }) → affiché ou non
 */
const sec = (...l) => l.map((n) => [n, n ? `${n} s` : 'Sans limite']);
const num = (...l) => l.map((n) => [n, String(n)]);
const YES = [[true, 'Oui'], [false, 'Non']];
const KIND = { k: 'kind', label: 'Sorte de cartes', items: [['tout', 'Tout'], ['simple', 'Un seul mot'], ['phrase', 'Expressions']], more: true };
const PASSES = { k: 'passes', label: 'Mots qu\'on peut passer par tour', items: [[-1, 'Sans limite'], [3, '3'], [1, '1'], [0, 'Aucun']], more: true, live: true };
const TOOLS = { k: 'tools', label: 'Défi de dessin', items: [['tout', 'Aucun'], ['mono', 'Une seule couleur'], ['trait', 'Sans gomme ni retour']], more: true, live: true };
const together = (_o, c) => c.together;
const remote = (_o, c) => !c.together;
const typed = (o, c) => !c.together || !['maitre', 'autres'].includes(o.check);
const buzzer = (o) => !!o.buzzer;
const classic = (o) => !o.buzzer;

export const SETTINGS = {
  mimes: {
    defaults: { turnSec: 45, modes: ['decrire', 'mot', 'mime'], same: false, cards: 15, categories: [], laps: 1, bonus: 15, passes: -1, faults: 'rien', judge: 'adverse', kind: 'tout' },
    fields: [
      { k: 'turnSec', label: 'Temps par tour', items: sec(30, 45, 60, 90, 120), live: true },
      { k: 'same', label: 'D\'une manche à l\'autre', items: [[false, 'Nouvelles cartes'], [true, 'Les mêmes cartes']] },
      { k: 'cards', label: 'Cartes dans le paquet', items: num(10, 15, 20, 30), when: (o) => o.same },
      { k: 'laps', label: 'Passages de chacun par manche', items: num(1, 2, 3), more: true, when: (o) => !o.same },
      { k: 'bonus', label: 'Temps en plus quand on ne parle pas', note: 'Mimer, bruitages et statue.', items: [[0, 'Aucun'], [15, '15 s'], [30, '30 s']], more: true, live: true, when: (o) => o.modes.some((m) => ['mime', 'bruit', 'statue'].includes(m)) },
      { k: 'judge', label: 'Qui valide les mots ?', items: [['adverse', 'L\'équipe d\'en face'], ['joueur', 'Celui qui joue'], ['maitre', 'Le maître du jeu']], more: true, live: true },
      { k: 'faults', label: 'Mot interdit prononcé', items: [['rien', 'Carte perdue'], ['moins', 'Un point en moins']], more: true, live: true },
      PASSES, KIND,
    ],
  },
  quisuisje: {
    defaults: { format: 'fixe', pace: 'chrono', laps: 1, decks: [], picker: 'app', maxSec: 180, hints: 'normal', points: 'places', answerers: 'equipe', swaps: 2, showKind: true },
    fields: [
      { k: 'pace', label: 'Déroulement', own: true, items: [['chrono', 'Contre la montre'], ['tour', 'Question par question'], ['ensemble', 'Tous en même temps']] },
      { k: 'format', label: 'Équipes', items: [['fixe', 'Les mêmes toute la partie'], ['tournant', 'Des duos qui changent à chaque manche']], when: (_o, c) => c.n >= 4 },
      { k: 'laps', label: 'Chacun devine', items: [[1, '1 fois'], [2, '2 fois'], [3, '3 fois'], [4, '4 fois']] },
      { k: 'maxSec', label: 'Temps maximum pour trouver', items: [[60, '1 min'], [90, '1 min 30'], [120, '2 min'], [180, '3 min'], [240, '4 min'], [300, '5 min'], [420, '7 min'], [0, 'Sans limite']], live: true },
      { k: 'picker', label: 'Qui choisit les cartes ?', items: [['app', 'Le jeu'], ['adverse', 'L\'équipe d\'en face'], ['maitre', 'Le maître du jeu']], note: 'Le maître du jeu choisit quand il anime sans jouer. Sinon, c\'est le jeu.', when: (o, c) => !(o.format === 'tournant' && c.n % 2) },
      { k: 'hints', label: 'Indices', items: [['aucun', 'Aucun'], ['lent', 'Un seul'], ['normal', 'Peu'], ['rapide', 'Beaucoup']], live: true },
      { k: 'points', label: 'Points par manche', items: [['places', 'Selon le temps de chacun'], ['premier', 'Un seul, pour le plus rapide']], more: true, live: true },
      { k: 'answerers', label: 'Qui répond aux questions ?', items: [['equipe', 'Son équipe'], ['tous', 'Tout le monde']], more: true, live: true },
      { k: 'showKind', label: 'Dire la catégorie au départ', note: '« Tu es un animal ».', items: YES, more: true, live: true },
      { k: 'swaps', label: 'Changements de carte par manche', note: 'Changer coûte 10 secondes.', items: [[0, 'Aucun'], [1, '1'], [2, '2'], [3, '3']], more: true, live: true },
    ],
  },
  front: {
    defaults: { turnSec: 60, laps: 1, categories: [], passes: -1, malus: false, bonus: 0, tilt: true, kind: 'tout', tie: true },
    fields: [
      { k: 'turnSec', label: 'Temps par tour', items: sec(30, 45, 60, 90, 120), live: true },
      { k: 'laps', label: 'Tours par joueur', items: num(1, 2, 3, 4, 5) },
      { k: 'tie', label: 'Égalité à la fin : un tour décisif', note: '30 secondes pour chaque ex æquo.', items: YES, more: true, live: true },
      { k: 'bonus', label: 'Un mot trouvé rallonge le tour', note: 'Jusqu\'au double du temps, pas plus.', items: [[0, 'Non'], [2, '+2 s'], [5, '+5 s']], more: true, live: true },
      { k: 'malus', label: 'Passer coûte un point', items: YES, more: true, live: true },
      { k: 'tilt', label: 'Pencher le téléphone pour valider', note: 'Mets « Non » s\'il valide tout seul : il reste les boutons.', items: YES, more: true, live: true },
      PASSES, KIND,
    ],
  },
  verite: {
    defaults: { level: 'amis', order: 'random', turns: 20, choice: 'libre', swaps: 1, refusal: 0, spin: true, cheer: true },
    fields: [
      { k: 'level', label: 'Ambiance', items: [['famille', 'En famille'], ['amis', 'Entre amis'], ['gene', 'La gêne']], live: true, own: true },
      { k: 'order', label: 'Qui joue ?', items: [['random', 'Au hasard'], ['turn', 'Chacun son tour']], live: true },
      { k: 'turns', label: 'Nombre de tours', note: 'Arrondi pour que chacun passe autant de fois.', items: [...num(10, 20, 30, 50), [0, 'Sans fin']], live: true },
      { k: 'choice', label: 'Action ou vérité ?', items: [['libre', 'Le joueur choisit'], ['hasard', 'Au hasard'], ['verite', 'Que des vérités'], ['action', 'Que des actions']], live: true },
      { k: 'cheer', label: 'Le public peut donner un point', note: 'La moitié des autres applaudit : un point de plus.', items: YES, more: true, live: true },
      { k: 'refusal', label: 'Refuser coûte', items: [[0, 'Rien'], [1, '1 point'], [2, '2 points']], more: true, live: true },
      { k: 'swaps', label: 'Changer de carte', items: [[0, 'Jamais'], [1, '1 fois'], [3, '3 fois']], more: true, live: true },
      { k: 'spin', label: 'Suspense de la roulette', items: YES, more: true, live: true, when: (o) => o.order !== 'turn' },
    ],
  },
  dessin: {
    defaults: { laps: 1, drawSec: 80, hints: 1, categories: [], choices: 3, stop: 'tous', tools: 'tout', kind: 'simple' },
    fields: [
      { k: 'laps', label: 'Dessins par joueur', items: num(1, 2, 3, 4, 5) },
      { k: 'drawSec', label: 'Temps par dessin', items: sec(40, 60, 80, 100, 120, 180), live: true },
      { k: 'kind', label: 'Mots', items: [['simple', 'Faciles à dessiner'], ['tout', 'Tous les mots'], ['phrase', 'Expressions']] },
      { k: 'hints', label: 'Lettres révélées peu à peu', items: [[0, 'Aucune'], [1, 'Quelques-unes'], [2, 'Beaucoup']], live: true, when: remote },
      { k: 'choices', label: 'Mots au choix', items: num(1, 2, 3, 4, 5), more: true, live: true },
      { k: 'stop', label: 'Le dessin s\'arrête quand', items: [['tous', 'Tout le monde a trouvé'], ['premier', 'Quelqu\'un a trouvé']], more: true, live: true, when: remote },
      TOOLS,
    ],
  },
  bluff: {
    defaults: { rounds: 8, writeSec: 60, voteSec: 45, fill: 4, truthPts: 2, trapPts: 1, final: 1 },
    fields: [
      { k: 'rounds', label: 'Manches', items: num(3, 5, 8, 12, 20) },
      { k: 'writeSec', label: 'Temps pour inventer', items: sec(30, 45, 60, 90, 120), live: true },
      { k: 'voteSec', label: 'Temps pour voter', items: sec(20, 30, 45, 60, 90), live: true },
      { k: 'fill', label: 'Réponses proposées au minimum', note: 'Le jeu ajoute de fausses réponses pour y arriver.', items: [[0, 'Que les nôtres'], [4, '4'], [5, '5'], [6, '6']], more: true, live: true },
      { k: 'truthPts', label: 'Trouver la vérité', items: [[1, '1 point'], [2, '2 points'], [3, '3 points']], more: true, live: true },
      { k: 'trapPts', label: 'Piéger quelqu\'un', items: [[1, '1 point'], [2, '2 points'], [3, '3 points']], more: true, live: true },
      { k: 'final', label: 'Dernière question', items: [[1, 'Normale'], [2, 'Points doublés']], more: true, live: true },
    ],
  },
  quidenous: {
    defaults: { mode: 'mix', count: 15, voteSec: 40, open: true, self: true, scoring: 'majorite' },
    fields: [
      { k: 'mode', label: 'Questions', items: [['mix', 'Les deux'], ['qui', 'Qui de nous… ?'], ['prefere', 'Tu préfères…']] },
      { k: 'count', label: 'Nombre', items: num(5, 10, 15, 20, 30, 50) },
      { k: 'voteSec', label: 'Temps pour voter', items: sec(15, 25, 40, 60), live: true },
      { k: 'open', label: 'On voit qui a voté quoi', items: YES, live: true },
      { k: 'self', label: 'On peut voter pour soi', items: YES, more: true, live: true, when: (o) => o.mode !== 'prefere' },
      { k: 'scoring', label: 'Un point pour ceux qui votent', items: [['majorite', 'Comme la majorité'], ['minorite', 'Autrement que les autres'], ['aucun', 'Pas de points']], more: true, live: true },
    ],
  },
  des: {
    defaults: { dice: 0, turnSec: 45, wild: true, exact: true, loss: 'un', gain: 'reprend', memory: true, ghosts: 'reviennent' },
    fields: [
      { k: 'dice', label: 'Dés par joueur', items: (c) => [[0, `Auto (${c.n <= 3 ? 5 : c.n <= 5 ? 4 : c.n <= 8 ? 3 : 2})`], ...num(2, 3, 4, 5, 6)] },
      { k: 'turnSec', label: 'Temps par tour', items: sec(0, 20, 30, 45, 60, 90), live: true },
      { k: 'wild', label: 'Les 1 sont des jokers', items: YES },
      { k: 'exact', label: 'Annonce « Pile ! » autorisée', items: YES, live: true },
      { k: 'ghosts', label: 'Les éliminés', note: 'Ils parient sur celui qui va perdre un dé. Deux bons paris : ils reviennent avec un dé, une seule fois, tant qu\'il reste plus de trois joueurs.', items: [['reviennent', 'Parient et reviennent'], ['parient', 'Parient seulement'], ['regardent', 'Regardent']], live: true },
      { k: 'loss', label: 'Celui qui se trompe perd', items: [['un', 'Un dé'], ['ecart', 'Un dé par dé d\'écart']], more: true, live: true },
      { k: 'gain', label: '« Pile ! » réussi', items: [['reprend', 'On reprend un dé'], ['autres', 'Les autres en perdent un']], more: true, live: true, when: (o) => o.exact },
      { k: 'memory', label: 'Annonces précédentes affichées', items: YES, more: true, live: true },
    ],
  },
  codenames: {
    defaults: { mode: 'duel', turnSec: 0, grid: 25, assassins: 1, extra: 1, rotate: true },
    fields: [
      { k: 'mode', label: 'Comment jouer ?', items: [['duel', 'Deux équipes'], ['ensemble', 'Tous contre le jeu']], when: (_o, c) => c.n >= 4 },
      { k: 'turnSec', label: 'Temps pour chaque étape', items: sec(0, 45, 60, 90, 120, 180), live: true },
      { k: 'grid', label: 'Cartes sur la table', items: num(16, 20, 25, 30) },
      { k: 'assassins', label: 'Assassins', items: [[0, 'Aucun'], [1, '1'], [2, '2'], [3, '3']] },
      { k: 'extra', label: 'Essais en plus du nombre annoncé', items: [[0, 'Aucun'], [1, '1'], [2, '2']], more: true, live: true },
      { k: 'rotate', label: 'Changer d\'espion à chaque grille', items: YES, more: true, live: true },
    ],
  },
  cemantix: {
    defaults: { mode: 'course', durationMin: 0, hintMin: 0, stop: 'tous' },
    fields: [
      { k: 'mode', label: 'Comment jouer ?', items: [['course', 'Chacun pour soi'], ['equipe', 'Tous ensemble']] },
      { k: 'durationMin', label: 'Durée', items: [[0, 'Sans limite'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']] },
      { k: 'hintMin', label: 'Un mot proche offert toutes les', items: [[0, 'Jamais'], [1, '1 min'], [2, '2 min'], [3, '3 min'], [5, '5 min']], live: true },
      { k: 'stop', label: 'On s\'arrête quand', items: [['tous', 'Tout le monde a trouvé'], ['premier', 'Quelqu\'un a trouvé']], live: true, when: (o) => o.mode !== 'equipe' },
    ],
  },
  bombparty: {
    defaults: { lives: 2, difficulty: 'normal', fuse: 'normal', minTurn: 5, promptLife: 2, minLen: 0, bonus: true, order: 'cercle', shrink: false, check: 'ecrit' },
    fields: [
      { k: 'lives', label: 'Vies au départ', items: num(1, 2, 3, 4, 5, 6, 7, 8) },
      { k: 'difficulty', label: 'Syllabes', items: [['facile', 'Faciles'], ['normal', 'Normales'], ['difficile', 'Difficiles']], live: true },
      { k: 'fuse', label: 'Mèche de la bombe', items: [['court', '7 à 14 s'], ['normal', '10 à 22 s'], ['long', '15 à 32 s'], ['xl', '25 à 50 s']], live: true },
      { k: 'check', label: 'Qui valide les mots', items: [['ecrit', 'On écrit, l\'appli vérifie'], ['maitre', 'À voix haute, le maître du jeu'], ['autres', 'À voix haute, les autres joueurs']], when: together },
      { k: 'minTurn', label: 'Temps minimum pour répondre', items: sec(3, 5, 8), more: true, live: true },
      { k: 'order', label: 'La bombe passe', items: [['cercle', 'Au suivant'], ['hasard', 'À n\'importe qui']], more: true, live: true },
      { k: 'promptLife', label: 'La même syllabe explose', items: [[1, '1 fois'], [2, '2 fois'], [3, '3 fois'], [4, '4 fois']], more: true, live: true },
      { k: 'shrink', label: 'La mèche raccourcit au fil des explosions', items: YES, more: true, live: true },
      { k: 'minLen', label: 'Longueur minimum des mots', items: [[0, 'Aucune'], [4, '4 lettres'], [5, '5 lettres'], [6, '6 lettres'], [7, '7 lettres']], more: true, live: true, when: typed },
      { k: 'bonus', label: 'Une vie avec toutes les lettres', items: YES, more: true, live: true, when: typed },
    ],
  },
  liarsbar: {
    defaults: { accuseMode: 'next', devilCard: false, turnSec: 30, view: '2d', hand: 5, jokers: -1, bullets: 1 },
    fields: [
      { k: 'accuseMode', label: 'Qui peut crier « Menteur ! » ?', items: [['next', 'Le joueur suivant'], ['anyone', 'N\'importe qui']], live: true, own: true },
      { k: 'turnSec', label: 'Temps par tour', items: sec(0, 15, 20, 30, 45, 60), live: true, own: true },
      { k: 'devilCard', label: 'Carte du Diable', items: YES, live: true, own: true },
      { k: 'hand', label: 'Cartes par joueur', items: num(3, 4, 5, 6), more: true, live: true },
      { k: 'jokers', label: 'Jokers dans le paquet', items: [[-1, 'Auto'], [0, 'Aucun'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], more: true, live: true },
      { k: 'bullets', label: 'Balles dans le revolver', items: num(1, 2, 3), more: true },
    ],
  },
  imposter: {
    defaults: { level: 'mixte', imposterCount: 1, mrWhiteEnabled: false, turnDurationSec: 0, voteDurationSec: 60, revealSec: 25, clueRounds: 0, tie: 'imposteur' },
    fields: [
      { k: 'level', label: 'Mots', items: [['facile', 'Faciles'], ['mixte', 'Mixtes'], ['difficile', 'Difficiles']], live: true, own: true },
      { k: 'imposterCount', label: 'Imposteurs', items: num(1, 2, 3), live: true, own: true },
      { k: 'mrWhiteEnabled', label: 'Mr White', items: YES, live: true, own: true },
      { k: 'turnDurationSec', label: 'Temps par indice', items: sec(0, 20, 30, 45, 60, 90), live: true, own: true },
      { k: 'voteDurationSec', label: 'Temps de vote', items: sec(30, 45, 60, 90, 120, 180), live: true, own: true },
      { k: 'clueRounds', label: 'Tours d\'indices avant le vote', items: [[0, 'On décide à chaque fois'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], more: true, live: true },
      { k: 'revealSec', label: 'Temps pour lire son mot', items: sec(15, 25, 40, 60), more: true, live: true },
      { k: 'tie', label: 'Égalité au vote', items: [['imposteur', 'L\'imposteur s\'en sort'], ['revote', 'On revote une fois']], more: true, live: true },
    ],
  },
  quiz: {
    defaults: { timePerQuestionSec: 20, speed: true, streak: true, malus: 0, revealSec: 7, lives: 1, battleRoyaleMode: false, buzzer: false, buzzSec: 10, showQ: 'maitre', worth: 'niveau', buzzMalus: 0 },
    fields: [
      { k: 'timePerQuestionSec', label: 'Temps par question', items: sec(10, 15, 20, 30, 45, 60), live: true, own: true },
      { k: 'showQ', label: 'Qui voit la question ?', items: [['maitre', 'Le maître du jeu seul'], ['tous', 'Tout le monde']], live: true, when: buzzer },
      { k: 'buzzSec', label: 'Temps pour répondre après un buzz', items: sec(5, 10, 15, 20), live: true, when: buzzer },
      { k: 'worth', label: 'Une question vaut', items: [['niveau', 'De 1 à 5 points selon la difficulté'], ['un', '1 point']], live: true, when: buzzer },
      { k: 'buzzMalus', label: 'Mauvaise réponse', items: [[0, 'Rien'], [1, '−1 point'], [2, '−2 points']], live: true, when: buzzer },
      { k: 'revealSec', label: 'Temps pour lire la réponse', items: [[4, '4 s'], [7, '7 s'], [12, '12 s'], [20, '20 s'], [0, 'On passe à la main']], more: true, live: true, when: classic },
      { k: 'speed', label: 'Répondre vite rapporte plus', items: YES, more: true, live: true, when: classic },
      { k: 'streak', label: 'Bonus de série', items: YES, more: true, live: true, when: classic },
      { k: 'malus', label: 'Mauvaise réponse', items: [[0, 'Rien'], [50, '−50 points'], [100, '−100 points']], more: true, live: true, when: classic },
      { k: 'lives', label: 'Vies en Battle Royale', items: num(1, 2, 3), more: true, when: (o) => o.battleRoyaleMode },
    ],
  },
  petitbac: {
    defaults: { nbRounds: 5, timePerRoundSec: 60, catSec: 10, stopMode: 'anyFull', hardLetters: false, stopSec: 3, samePts: 5, solo: false, fullBonus: 10 },
    fields: [
      { k: 'nbRounds', label: 'Manches', items: num(3, 5, 7, 10, 15), live: true, own: true },
      { k: 'timePerRoundSec', label: 'Temps par manche', items: sec(30, 60, 90, 120, 180), live: true, own: true },
      { k: 'catSec', label: 'Temps en plus par catégorie ajoutée', note: 'Au-delà des six catégories de départ.', items: [[0, 'Rien'], [5, '5 s'], [10, '10 s'], [15, '15 s'], [20, '20 s']], more: true, live: true },
      { k: 'stopMode', label: 'Bouton STOP', items: [['anyFull', 'Quand on a tout rempli'], ['host', 'Maître du jeu seul'], ['disabled', 'Désactivé']], live: true, own: true },
      { k: 'hardLetters', label: 'Lettres difficiles', items: YES, live: true, own: true },
      { k: 'stopSec', label: 'Temps laissé aux autres après un STOP', items: [[0, 'Aucun'], [3, '3 s'], [5, '5 s'], [10, '10 s'], [20, '20 s']], more: true, live: true, when: (o) => o.stopMode !== 'disabled' },
      { k: 'samePts', label: 'Même réponse que quelqu\'un', items: [[0, '0 point'], [5, '5 points'], [10, '10 points']], more: true, live: true },
      { k: 'solo', label: '15 points si on est seul à trouver', items: YES, more: true, live: true },
      { k: 'fullBonus', label: 'Grille complète', items: [[0, 'Pas de bonus'], [10, '+10 points'], [20, '+20 points']], more: true, live: true },
    ],
  },
  werewolf: {
    defaults: { debateSec: 180, pace: 'normal', publicVotes: true, deadSeeAll: true, calm: false, guardSelf: true, lead: 'appli' },
    fields: [
      { k: 'debateSec', label: 'Durée du débat', items: [[60, '1 min'], [120, '2 min'], [180, '3 min'], [240, '4 min'], [300, '5 min'], [420, '7 min'], [600, '10 min']], live: true, own: true },
      { k: 'pace', label: 'Rythme des nuits', items: [['rapide', 'Rapide'], ['normal', 'Normal'], ['tranquille', 'Tranquille']], live: true, own: true, when: (o) => o.lead === 'appli' },
      { k: 'publicVotes', label: 'Votes visibles', items: YES, live: true, own: true },
      { k: 'deadSeeAll', label: 'Les morts voient tout', items: YES, live: true, own: true },
      { k: 'calm', label: 'Première nuit sans victime', note: 'Personne ne quitte la partie avant d\'avoir joué.', items: YES, more: true },
      { k: 'guardSelf', label: 'Le garde peut se protéger lui-même', items: YES, more: true, live: true },
    ],
  },
  telephone: {
    defaults: { writeSec: 60, drawSec: 90, guessSec: 45, pages: 'maitre', tools: 'tout' },
    fields: [
      { k: 'drawSec', label: 'Temps pour dessiner', items: sec(45, 60, 90, 120, 180), live: true, own: true },
      { k: 'guessSec', label: 'Temps pour deviner', items: sec(30, 45, 60, 90), live: true, own: true },
      { k: 'pages', label: 'Qui tourne les pages des albums', items: [['maitre', 'Le maître du jeu'], ['auteur', 'Celui qui a écrit la phrase'], ['tous', 'N\'importe qui']], live: true },
      TOOLS,
    ],
  },
  whoisit: {
    defaults: { mode: 'duel', wrongGuess: 'skip', questions: 'both', autoFlip: true, rounds: 5, wins: 2, turnSec: 60 },
    fields: [
      { k: 'wrongGuess', label: 'Mauvaise proposition', items: [['skip', 'Tour perdu'], ['lose', 'Manche perdue']], live: true, own: true, when: (o) => o.mode === 'duel' },
      { k: 'turnSec', label: 'Temps par tour', items: [[0, 'Sans limite'], [30, '30 s'], [45, '45 s'], [60, '60 s'], [90, '90 s']], live: true, own: true, when: (o) => o.mode === 'duel' },
      { k: 'wins', label: 'Manches à gagner', items: num(1, 2, 3), live: true, own: true, when: (o) => o.mode === 'duel' },
      { k: 'autoFlip', label: 'Abaisser les visages', items: [[true, 'Automatique'], [false, 'À la main']], live: true, own: true, when: (o) => ['duel', 'meneur'].includes(o.mode) },
    ],
  },
  blindtest: {
    defaults: { roundSec: 25, revealSec: 8, buzzSec: 12, malus: 0, miss: 'repart', answerMode: 'free' },
    fields: [
      { k: 'roundSec', label: 'Temps d\'écoute', items: sec(10, 15, 20, 25, 30), live: true, own: true },
      { k: 'miss', label: 'Après une mauvaise réponse', items: [['repart', 'La musique repart pour les autres'], ['fin', 'L\'extrait est perdu pour tous']], live: true, when: together },
      { k: 'revealSec', label: 'Temps pour voir la réponse', items: sec(4, 8, 12, 20), more: true, live: true },
      { k: 'buzzSec', label: 'Temps pour répondre après un buzz', items: sec(8, 12, 20, 30), more: true, live: true, when: (o, c) => !c.together && o.answerMode === 'buzzer' },
      { k: 'malus', label: 'Buzzer à tort coûte', items: [[0, 'Rien'], [50, '50 points'], [100, '100 points']], more: true, live: true, when: together },
    ],
  },
};

export const fieldsOf = (gameId) => SETTINGS[gameId]?.fields || [];
export const itemsOf = (f, ctx) => (typeof f.items === 'function' ? f.items(ctx) : f.items);
/** Réglages affichés dans ce contexte ; `o` est complété par les valeurs par défaut. */
export function visible(gameId, o, ctx, keep = () => true) {
  const all = { ...SETTINGS[gameId]?.defaults, ...o };
  return fieldsOf(gameId).filter((f) => keep(f) && (!f.when || f.when(all, ctx)));
}

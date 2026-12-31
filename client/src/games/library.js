/**
 * Fiches des jeux : étiquettes (filtres de la salle d'attente), durée et règles en quelques lignes.
 * tags : reunis · distance · duo (jouable à 2) · equipe · bluff · mots · culture
 */
export const LIBRARY = {
  imposter: { tags: ['reunis', 'distance', 'bluff'], time: '10 min', rules: [
    'Tout le monde reçoit le même mot, sauf l\'imposteur, qui en a un proche.',
    'Chacun donne un indice d\'un seul mot, sans trop en dire.',
    'On vote : si l\'imposteur est démasqué, les civils gagnent.'] },
  quiz: { tags: ['reunis', 'distance', 'duo', 'culture'], time: '10 min', rules: [
    'Une question, quatre réponses : plus tu réponds vite, plus tu marques.',
    'Les bonnes réponses d\'affilée donnent un bonus.',
    'En Battle Royale, une erreur te rapproche de l\'élimination.'] },
  petitbac: { tags: ['reunis', 'distance', 'mots'], time: '15 min', rules: [
    'Une lettre est tirée : trouve un mot par catégorie qui commence par elle.',
    'Le premier qui a tout rempli peut arrêter la manche.',
    'Une réponse unique rapporte plus. Les réponses douteuses se contestent.'] },
  werewolf: { tags: ['reunis', 'distance', 'bluff', 'equipe'], time: '20 à 40 min', rules: [
    'La nuit, les loups choisissent une victime et les rôles spéciaux agissent.',
    'Le jour, le village débat et élimine un suspect par vote.',
    'Le village gagne quand il n\'y a plus de loups, les loups quand ils sont assez nombreux.'] },
  telephone: { tags: ['reunis', 'distance'], time: '10 à 15 min', rules: [
    'Chacun écrit une phrase, le suivant la dessine, le suivant décrit le dessin, et ainsi de suite.',
    'À la fin, on regarde ce qu\'est devenue chaque phrase.',
    'Personne ne gagne, tout le monde rit.'] },
  bombparty: { tags: ['reunis', 'distance', 'duo', 'mots'], time: '5 à 10 min', rules: [
    'Quand tu as la bombe, trouve vite un mot qui contient la syllabe.',
    'Si elle explose chez toi, tu perds une vie.',
    'Le dernier en vie gagne.'] },
  cemantix: { tags: ['reunis', 'distance', 'duo', 'mots'], time: '10 min', rules: [
    'Trouve le mot secret en proposant des mots.',
    'La température dit si ton mot est proche par le sens, pas par l\'orthographe.',
    'En course, le premier gagne ; en équipe, on cherche ensemble.'] },
  codenames: { tags: ['reunis', 'distance', 'duo', 'equipe', 'mots'], time: '15 à 20 min', rules: [
    'Chaque maître-espion voit quelles cartes appartiennent à son équipe.',
    'Il donne un mot et un nombre : ses agents touchent les cartes qui s\'y rapportent.',
    'Première équipe à trouver toutes ses cartes. Toucher l\'assassin fait perdre tout de suite.',
    'À deux ou trois, vous jouez ensemble contre le jeu : il découvre une de ses cartes après chaque tour.'] },
  blindtest: { tags: ['reunis', 'distance', 'duo', 'culture'], time: '10 min', rules: [
    'Un extrait se lance : trouve le film, la série, l\'anime ou la chanson.',
    'Plus tu réponds vite, plus tu marques.',
    'Au buzzer, une mauvaise réponse te bloque ou te coûte des points.'] },
  liarsbar: { tags: ['reunis', 'distance', 'duo', 'bluff'], time: '10 min', rules: [
    'Chaque manche a une carte demandée. Pose tes cartes face cachée en disant que ce sont les bonnes.',
    'Le suivant te croit, ou crie « Menteur ! ».',
    'Celui qui a tort tire au barillet. Le dernier debout gagne.'] },
  whoisit: { tags: ['reunis', 'distance', 'duo'], time: '5 à 10 min', rules: [
    'Trouve le personnage caché en posant des questions qui se répondent par oui ou non.',
    'Abaisse les visages qui ne correspondent pas.',
    'Attention avant de proposer un nom : l\'erreur coûte un tour, ou la partie.'] },
  quisuisje: { tags: ['reunis', 'distance', 'equipe'], time: '15 à 20 min', rules: [
    'Dans chaque équipe, un joueur doit trouver qui il est : tout le monde voit sa carte, sauf lui.',
    'Il pose ses questions, son équipe ne répond que par oui ou non. Oui : il rejoue. Non : c\'est à l\'autre équipe.',
    'Des indices tombent avec le temps. Le premier qui trouve fait gagner son équipe, puis on échange les rôles.',
    'À 5 : 2 contre 3, tout le monde joue. Ou un maître du jeu, différent à chaque manche, choisit les cartes.'] },
  prophunt: { tags: ['distance', 'duo', 'equipe'], time: '10 à 15 min', rules: [
    'Les cachés se transforment en objets du décor, les chasseurs ont le temps de fermer les yeux.',
    'Les chasseurs tirent sur ce qui leur paraît louche. Tirer sur un vrai objet leur fait mal.',
    'Les cachés gagnent si l\'un d\'eux tient jusqu\'à la fin.'] },
  mimes: { tags: ['reunis', 'equipe', 'mots'], time: '20 min', rules: [
    'Chacun joue une fois par manche : fais deviner un maximum de cartes à ton équipe avant la fin du chrono.',
    'Manche 1 : on décrit. Manche 2 : un seul mot. Manche 3 : on mime.',
    'Tu ne touches à rien : l\'équipe adverse voit ta carte et appuie sur « Trouvé », « Il passe » ou « Faute ».'] },
  front: { tags: ['reunis', 'duo', 'mots'], time: '10 min', rules: [
    'Pose le téléphone sur ton front : les autres te font deviner le mot affiché.',
    'Trouvé : penche l\'écran vers le sol. Trop dur : vers le plafond.',
    'Un point par mot trouvé.'] },
  verite: { tags: ['reunis', 'distance', 'duo'], time: 'à volonté', rules: [
    'Le hasard désigne un joueur, qui choisit action ou vérité.',
    'Une vérité vaut 1 point, une action 2 points.',
    'On peut toujours refuser : personne n\'est obligé.'] },
  dessin: { tags: ['reunis', 'distance', 'duo'], time: '10 à 15 min', rules: [
    'Choisis un mot parmi trois et dessine-le, sans lettres ni chiffres.',
    'Les autres voient le dessin se faire en direct et doivent trouver le mot.',
    'Plus on trouve vite, plus on marque. Le dessinateur gagne aussi des points.'] },
  bluff: { tags: ['reunis', 'distance', 'duo', 'bluff', 'culture'], time: '10 à 15 min', rules: [
    'Une phrase vraie, avec un trou. Invente une fausse réponse crédible.',
    'Toutes les réponses s\'affichent, mélangées à la vraie : à toi de la retrouver.',
    '2 points pour la vérité, 1 point pour chaque joueur que tu as piégé.'] },
  quidenous: { tags: ['reunis', 'distance'], time: '10 min', rules: [
    'Une question tombe : vote en secret pour celui à qui elle va le mieux.',
    'Ou choisis entre deux options : « Tu préfères… ».',
    'Un point si tu as voté comme la majorité.'] },
  des: { tags: ['reunis', 'distance', 'duo', 'bluff'], time: '10 à 15 min', rules: [
    'Chacun cache ses dés et annonce combien il y en a d\'une valeur sur toute la table.',
    'Le suivant monte l\'annonce, ou crie « Menteur ! ». Les 1 sont des jokers.',
    'Celui qui a tort perd un dé. Le dernier qui a des dés gagne.'] },
};

export const FILTERS = [
  { id: 'tous', label: 'Tous' },
  { id: 'reunis', label: 'Dans la même pièce' },
  { id: 'distance', label: 'À distance' },
  { id: 'duo', label: 'À deux' },
  { id: 'equipe', label: 'En équipes' },
  { id: 'bluff', label: 'Bluff' },
  { id: 'mots', label: 'Mots' },
  { id: 'culture', label: 'Culture' },
];

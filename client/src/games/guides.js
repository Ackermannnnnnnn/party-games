/**
 * Règles de chaque jeu, écrites pour quelqu'un qui n'y a jamais joué. Elles suivent les réglages choisis :
 *   goal   le but, en une phrase
 *   steps  [titre, explication] dans l'ordre où ça se passe
 *   win    comment on gagne
 *   ex     un exemple, si ça aide
 *
 * c = { o: réglages, together: dans la même pièce, n: joueurs, teams: nombre d'équipes (0 : chacun pour soi) }
 */
const min = (s) => (s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`);
const time = (s) => (s < 60 ? `${s} secondes` : min(s));
const some = (list) => list.filter(Boolean);
/** Phrase commune aux jeux à points, quand on joue en équipes. */
const teamPoints = (c) => (c.teams ? ' Les points de chacun vont à son équipe. Si une équipe a moins de joueurs, son total est rééquilibré.' : '');

const QSJ_POINTS = (c) => {
  if (c.o.points === 'premier') return 'Un point pour le plus rapide de la manche, rien pour les autres.';
  const t = c.teams || (c.o.format === 'tournant' ? Math.floor(c.n / 2) : c.n);
  if (t === 2) return 'Le plus rapide marque 2 points. L\'autre marque 1 point s\'il trouve aussi, 0 sinon.';
  return `Le plus rapide marque ${t} points, le deuxième ${t - 1}, et ainsi de suite. Celui qui ne trouve pas marque 0.`;
};

export const GUIDES = {
  quisuisje: (c) => {
    const solo = !c.teams && c.o.format !== 'tournant';
    const who = solo ? 'les autres' : c.o.answerers === 'tous' ? 'tout le monde' : 'son équipe';
    const Who = who[0].toUpperCase() + who.slice(1); const s = who === 'les autres' ? 'nt' : '';
    const max = c.o.maxSec ? `${time(c.o.maxSec)} maximum.` : 'Pas de limite de temps.';
    const card = ['Une carte que tu ne vois pas', `Un joueur doit trouver qui il est : un personnage, un animal, un objet… Tout le monde voit sa carte, sauf lui.`];
    const ask = ['Des questions, et seulement oui ou non', `Il demande « Est-ce que je suis vivant ? ». ${Who} ${s ? 'répondent' : 'répond'} par oui ou non, rien d'autre.`];
    const hints = c.o.hints !== 'aucun' && ['Des indices si ça traîne', `${{ lent: 'La première lettre, vers la fin du temps.', rapide: 'La première lettre, la longueur du mot, puis une lettre sur deux.' }[c.o.hints] || 'La première lettre après la moitié du temps, puis la longueur du mot.'} Les mêmes pour tous.`];
    const flow = {
      chrono: [
        [solo ? 'Un joueur à la fois' : 'Une équipe à la fois', `Quand ${solo ? 'il est prêt' : 'elle est prête'}, on lance son chrono. ${max}`],
        card, ask,
        ['« Trouvé ! »', 'Dès qu\'il dit le bon nom, quelqu\'un appuie sur « Trouvé ! » : le chrono s\'arrête.'],
        ['Les autres jouent toujours', `${solo ? 'Le joueur suivant' : 'L\'équipe suivante'} a une autre carte, et un temps à battre.`],
      ],
      tour: [
        card, ask,
        ['Oui : il rejoue. Non : aux autres', 'Chaque équipe a son chrono, comme aux échecs : il tourne seulement quand c\'est à elle.'],
        ['On va jusqu\'au bout', `Une équipe a trouvé ? Les autres continuent. ${max}`],
      ],
      ensemble: [
        card, ask,
        ['Tout le monde cherche en même temps', `Chaque équipe parle dans son coin. ${max}`],
        ['On va jusqu\'au bout', 'Une équipe a trouvé ? Son temps est noté, les autres continuent.'],
      ],
    }[c.o.pace] || [];
    return {
      goal: 'Trouve qui tu es, le plus vite possible.',
      steps: some([...flow, hints]),
      win: `${QSJ_POINTS(c)} Égalité à la fin : le temps total départage.`,
      ex: '« Je suis un humain ? » Non. « Un animal ? » Oui. « Il vit dans la mer ? » Oui. « Je suis un requin ? » Trouvé !',
    };
  },

  mimes: (c) => {
    const M = { decrire: 'on décrit la carte avec des phrases, sans dire le mot', mot: 'on n\'a droit qu\'à un seul mot par carte', mime: 'on mime, sans parler', bruit: 'on fait des bruits, sans mot ni geste', statue: 'on prend une pose, sans bouger' };
    return {
      goal: 'Fais deviner un maximum de cartes à ton équipe avant la fin du chrono.',
      steps: some([
        ['Un joueur passe devant son équipe', `Son téléphone affiche une carte. Il a ${time(c.o.turnSec)}.`],
        [`${c.o.modes.length} manche${c.o.modes.length > 1 ? 's' : ''}`, c.o.modes.map((m, i) => `Manche ${i + 1} : ${M[m]}`).join('. ') + '.'],
        ['Son équipe crie ses réponses', 'Elle a droit à autant d\'essais qu\'elle veut. Les autres équipes ne devinent pas.'],
        [c.o.judge === 'joueur' ? 'Il valide lui-même' : c.o.judge === 'maitre' ? 'Le maître du jeu valide' : 'Les adversaires valident', c.o.judge === 'joueur' ? 'Il touche « Trouvé », « Passer » ou « Faute » sur son téléphone.' : 'Ils voient la carte et touchent « Trouvé », « Il passe » ou « Faute ». Celui qui joue garde les mains libres.'],
        ['Puis c\'est à l\'équipe suivante', `Chacun joue ${c.o.laps > 1 ? `${c.o.laps} fois` : 'une fois'} par manche.`],
      ]),
      win: 'Un point par carte trouvée. L\'équipe qui a le plus de points à la fin gagne.',
    };
  },

  front: (c) => ({
    goal: 'Devine un maximum de mots pendant que le téléphone est sur ton front.',
    steps: some([
      ['Pose le téléphone sur ton front', 'L\'écran vers les autres : ils voient le mot, pas toi.'],
      [c.teams ? 'Ton équipe te fait deviner' : 'Les autres te font deviner', `Avec des phrases, des gestes, des bruits, mais sans dire le mot.${c.teams ? ' Les autres équipes écoutent : si quelqu\'un dit le mot, elles l\'annulent.' : ''}`],
      ['Trouvé : penche l\'écran vers le sol', `Trop dur : penche-le vers le plafond pour passer${c.o.malus ? ' (un point en moins)' : ''}.${c.o.tilt === false ? ' Ou touche les boutons.' : ''}`],
      ['Au suivant', `Chacun a ${time(c.o.turnSec)}, ${c.o.laps > 1 ? `${c.o.laps} fois` : 'une fois'}.`],
    ]),
    win: `Un point par mot trouvé.${c.o.tie === false ? '' : ' Égalité à la fin : un tour décisif de 30 s.'}${teamPoints(c)}`,
  }),

  imposter: (c) => ({
    goal: 'Trouver l\'imposteur… ou ne pas se faire prendre si c\'est toi.',
    steps: some([
      ['Lis ton mot en secret', `Tout le monde a le même mot, sauf ${c.o.imposterCount > 1 ? `${c.o.imposterCount} imposteurs, qui ont` : 'l\'imposteur, qui a'} un mot proche.`],
      !c.o.imposterKnows && ['Il ne sait pas que c\'est lui', 'Personne n\'est prévenu. Si ton mot colle mal avec les indices des autres, c\'est peut-être toi : fais comme si de rien n\'était.'],
      ['Donne un indice d\'un seul mot', `Chacun son tour, ${c.together || c.o.clueMode === 'oral' ? 'à voix haute' : 'à l\'écrit'}. Assez clair pour prouver que tu as le bon mot, assez flou pour ne pas aider l'imposteur.`],
      c.o.mrWhiteEnabled && ['Mr White n\'a aucun mot', 'Il doit improviser. S\'il est démasqué, il peut encore gagner en devinant le mot des autres.'],
      ['Votez', c.o.mrWhiteEnabled ? 'Discutez, puis chacun désigne deux personnes : l\'imposteur et Mr White.' : 'Discutez, puis chacun vote pour celui qu\'il soupçonne.'],
    ]),
    win: c.o.mrWhiteEnabled ? 'Vous démasquez l\'imposteur et Mr White : les autres gagnent. Un des deux s\'en sort : c\'est lui qui gagne.' : 'L\'imposteur est éliminé : les autres gagnent. Il s\'en sort : c\'est lui qui gagne.',
    ex: 'Mot : « plage ». Mot de l\'imposteur : « piscine ». Indice « sable » : bon indice. Indice « eau » : trop vague, louche.',
  }),

  werewolf: (c) => ({
    goal: 'Village : éliminer les loups. Loups : manger tout le village sans se faire repérer.',
    steps: some([
      ['Regarde ta carte', 'Ne la montre à personne. Touche-la pour relire ce que tu sais faire.'],
      c.o.lead === 'silence' ? ['La nuit, personne ne parle', 'Chacun garde les yeux sur son téléphone et touche l\'écran. Si c\'est ton tour, il te dit quoi faire. Personne ne voit qui joue vraiment. Les loups choisissent une victime.'] : ['La nuit, tout le monde ferme les yeux', `${c.o.lead === 'maitre' ? 'Le maître du jeu' : 'L\'appli'} appelle les rôles un par un. Quand c'est à toi, ouvre les yeux et choisis sur ton téléphone. Les loups choisissent une victime.`],
      ['Le matin, on découvre qui est mort', 'Les morts ne parlent plus.'],
      ['Le jour, on débat et on vote', 'Qui ment ? Celui qui a le plus de voix est éliminé et montre sa carte.'],
      c.o.lead === 'maitre' && ['Le maître du jeu ne joue pas', 'Son téléphone lui dit quoi lire, qui se réveille et ce que chacun a choisi. Il passe à la suite quand il veut.'],
      ['Et la nuit revient', 'Jusqu\'à ce qu\'un camp ait gagné.'],
    ]),
    win: 'Le village gagne quand tous les loups sont morts. Les loups gagnent quand ils sont aussi nombreux que les autres.',
  }),

  codenames: (c) => {
    const coop = c.o.mode === 'ensemble' || c.n < 4;
    return {
      goal: coop ? 'Retrouver ensemble toutes vos cartes avant le jeu.' : 'Retrouver toutes les cartes de ton équipe avant l\'autre.',
      steps: some([
        ['Un maître-espion par équipe', 'Lui seul voit la couleur de chaque carte. Les autres sont ses agents.'],
        ['Il donne un mot et un nombre', `${c.together ? 'À voix haute. ' : ''}Le nombre dit combien de cartes vont avec son mot.`],
        ['Ses agents touchent les cartes', `Bonne couleur : on continue${c.o.extra ? `, avec ${c.o.extra} essai${c.o.extra > 1 ? 's' : ''} en plus du nombre annoncé` : ''}. Mauvaise couleur : le tour s'arrête.`],
        c.o.turnSec > 0 && ['Le temps est compté', `${time(c.o.turnSec)[0].toUpperCase()}${time(c.o.turnSec).slice(1)} par étape, le double pour le tout premier indice de chaque espion. Trop tard, le tour passe.`],
        c.o.assassins > 0 && ['Attention à l\'assassin', c.o.assassins > 1 ? `Il y a ${c.o.assassins} cartes noires. En toucher une seule fait perdre tout de suite.` : 'La carte noire fait perdre tout de suite.'],
        coop && ['Le jeu avance aussi', 'Après chacun de vos tours, il découvre une de ses cartes.'],
      ]),
      win: coop ? 'Vous gagnez si vous trouvez toutes vos cartes avant lui.' : 'La première équipe qui a trouvé toutes ses cartes gagne.',
      ex: '« Mer, 2 » pour faire trouver BATEAU et REQUIN.',
    };
  },

  dessin: (c) => ({
    goal: 'Fais deviner ton mot en le dessinant.',
    steps: some([
      ['Un joueur dessine', `Il ${c.o.choices > 1 ? `choisit un mot parmi ${c.o.choices}` : 'reçoit un mot'} et a ${time(c.o.drawSec)}. Pas de lettres ni de chiffres.`],
      ['Les autres voient le dessin en direct', c.together ? 'On crie ses réponses. Le dessinateur touche le nom de celui qui a trouvé.' : 'On écrit ses réponses, autant de fois qu\'on veut. Les petites fautes sont acceptées.'],
      c.teams > 0 && ['Son équipe d\'abord', 'Pendant la première moitié du temps, seule son équipe peut trouver. Ensuite, les autres peuvent voler le mot.'],
      ['Puis on change de dessinateur', `Chacun dessine ${c.o.laps > 1 ? `${c.o.laps} fois` : 'une fois'}.`],
    ]),
    win: `Plus on trouve vite, plus on marque. Le dessinateur marque aussi${c.teams ? ', sauf si on lui a volé le mot' : ' quand on trouve'}.${teamPoints(c)}`,
  }),

  quiz: (c) => (c.o.buzzer ? {
    goal: 'Buzzer avant les autres, et avoir la bonne réponse.',
    steps: some([
      ['Le maître du jeu pose la question', c.o.showQ === 'tous' ? 'Il la lit à voix haute, elle s\'affiche aussi sur les écrans.' : 'Il la lit à voix haute. Écoutez bien, elle n\'est pas écrite.'],
      ['Buzzez !', c.teams ? 'Tous les téléphones d\'une équipe sont son buzzer. Le premier qui appuie répond pour elle.' : 'Le premier qui appuie répond.'],
      [`${time(c.o.buzzSec || 10)} pour répondre`, 'À voix haute. Le maître du jeu dit si c\'est juste.'],
      ['Faux ? Aux autres', `${c.teams ? 'L\'équipe' : 'Le joueur'} qui s\'est trompé${c.teams ? 'e' : ''} ne peut plus buzzer sur cette question.${c.o.buzzMalus ? ` Et ça coûte ${c.o.buzzMalus} point${c.o.buzzMalus > 1 ? 's' : ''}.` : ''}`],
      ['Personne ne sait ?', 'Le maître du jeu peut donner quatre choix. La question ne vaut plus que 1 point.'],
    ]),
    win: `Le plus de points après ${c.o.nbQuestions || 15} questions. ${c.o.worth === 'un' ? 'Une question vaut 1 point.' : 'Une question facile vaut 1 point, une moyenne 2, une difficile 3, une extrême 5.'}`,
  } : {
    goal: c.o.battleRoyaleMode ? 'Être le dernier encore en jeu.' : 'Marquer le plus de points.',
    steps: some([
      ['Une question s\'affiche', c.o.hardcoreMode ? 'Pas de choix : tu écris la réponse.' : 'Quatre réponses, une seule est bonne.'],
      [`Tu as ${time(c.o.timePerQuestionSec || 20)}`, c.o.speed !== false ? 'Plus tu réponds vite, plus tu marques.' : 'Répondre vite ne rapporte rien de plus.'],
      c.o.streak !== false && !c.o.battleRoyaleMode && ['Enchaîne', 'Chaque bonne réponse d\'affilée ajoute un bonus.'],
      c.o.jokers !== false && ['Deux jokers par partie', '« 50/50 » enlève deux mauvaises réponses. « Double » compte tes points deux fois.'],
      c.o.battleRoyaleMode && ['Une erreur, une vie', `Mauvaise réponse ou pas de réponse : tu perds une vie. Tu en as ${c.o.lives || 1}.`],
    ]),
    win: c.o.battleRoyaleMode ? (c.teams ? 'La dernière équipe qui a encore quelqu\'un en jeu gagne.' : 'Le dernier en vie gagne.') : `Le plus de points après ${c.o.nbQuestions || 15} questions.${teamPoints(c)}`,
  }),

  petitbac: (c) => ({
    goal: 'Trouver un mot par catégorie, tous avec la même lettre.',
    steps: some([
      ['Une lettre est tirée', 'Tous tes mots doivent commencer par elle.'],
      ['Remplis chaque catégorie', `Tu as ${time((c.o.timePerRoundSec || 60) + (c.o.catSec ?? 10) * Math.max(0, (c.o.categoryIds?.length || 6) + (c.o.customCategories?.length || 0) - 6))}. Pas d'idée ? Laisse vide.`],
      c.o.stopMode === 'anyFull' && ['STOP !', `Le premier qui a tout rempli peut arrêter la manche${c.o.stopSec ? ` : il reste ${c.o.stopSec} secondes aux autres` : ''}.`],
      [c.o.validationMode === 'auto' ? 'Le jeu vérifie la lettre' : 'On relit les réponses', c.o.validationMode === 'host' ? 'Le maître du jeu accepte ou refuse chaque mot.' : c.o.validationMode === 'auto' ? 'Un mot qui commence par la bonne lettre est accepté.' : 'Une catégorie à la fois. S\'il y a un maître du jeu, il accepte ou refuse. Sinon, touche une réponse que tu refuses : à la majorité, elle ne compte pas.'],
    ]),
    win: `10 points par mot${c.o.samePts !== 10 ? `, ${c.o.samePts} si quelqu'un a écrit le même` : ''}${c.o.solo ? ', 15 si tu es seul à avoir trouvé' : ''}${c.o.fullBonus ? `, ${c.o.fullBonus} de plus si tout est rempli` : ''}. Le plus de points après ${c.o.nbRounds || 5} manches.${teamPoints(c)}`,
    ex: 'Lettre M. Prénom : Moh. Pays : Maroc. Métier : maçon.',
  }),

  telephone: (c) => ({
    goal: 'Rire de ce que devient ta phrase. Personne ne gagne.',
    steps: [
      ['Écris une phrase', 'Drôle ou bizarre, comme « Un chat qui fait du ski ».'],
      ['Tout le monde passe au suivant', 'Tu reçois la phrase d\'un autre : dessine-la, sans écrire de mots.'],
      ['On passe encore', 'Tu reçois un dessin : écris ce que tu y vois.'],
      ['Et ainsi de suite', 'Phrase, dessin, phrase… jusqu\'à ce que chacun ait vu passer chaque album.'],
      ['On regarde les albums ensemble', `${{ auteur: 'Celui qui a écrit la phrase', tous: 'N\'importe qui' }[c.o.pages] || 'Le maître du jeu'} montre les pages une par une. On découvre où ça a dérapé.`],
    ],
    win: 'Il n\'y a pas de points.',
  }),

  bombparty: (c) => ({
    goal: c.teams ? 'Que ton équipe soit la dernière en vie.' : 'Être le dernier en vie.',
    steps: some([
      ['Tu as la bombe', 'Une syllabe s\'affiche, par exemple « TRA ».'],
      ['Trouve vite un mot qui la contient', c.together && c.o.check !== 'ecrit' ? 'Dis-le à voix haute, puis touche « Mot dit ».' : 'Écris-le et envoie. Il doit être dans le dictionnaire et ne pas avoir déjà servi.'],
      ['La bombe passe', c.teams ? 'Elle va toujours dans l\'autre camp. La mèche continue de brûler, et personne ne sait quand elle finit.' : 'La mèche continue de brûler, et personne ne sait quand elle finit.'],
      ['Boum', `Celui qui a la bombe quand elle explose perd une vie. Tu en as ${c.o.lives}.`],
      c.together && c.o.check === 'autres' && ['Mot refusé', 'Si la moitié des autres refuse ton mot, la bombe te revient.'],
      c.together && c.o.check === 'maitre' && ['Mot refusé', 'Si le maître du jeu refuse ton mot, la bombe te revient.'],
    ]),
    win: c.teams ? 'La dernière équipe qui a encore quelqu\'un en vie gagne.' : 'Le dernier en vie gagne.',
    ex: 'Syllabe TRA : extrait, tracteur, contrat.',
  }),

  cemantix: (c) => ({
    goal: 'Trouver le mot secret.',
    steps: some([
      ['Propose n\'importe quel mot', 'Le jeu répond par une température.'],
      ['Plus c\'est chaud, plus tu es proche', 'Proche par le sens, pas par l\'orthographe : « océan » est proche de « mer », pas « mère ».'],
      ['Suis la piste', 'Essaie des mots de la même famille que ton meilleur mot.'],
      c.o.hintMin > 0 && ['Un coup de pouce', `Toutes les ${c.o.hintMin > 1 ? `${c.o.hintMin} minutes` : 'minutes'}, le jeu offre un mot plus proche. Après 8 mots, il donne la longueur puis les lettres.`],
      c.teams > 0 && ['Ton équipe partage ses mots', 'Vous voyez les essais les uns des autres, pas ceux d\'en face.'],
    ]),
    win: c.o.mode === 'equipe' ? 'Tout le monde cherche ensemble : vous gagnez quand le mot est trouvé.' : `${c.teams ? 'La première équipe' : 'Le premier'} qui trouve gagne.`,
  }),

  blindtest: (c) => ({
    goal: 'Reconnaître l\'extrait le plus vite possible.',
    steps: some([
      ['Un extrait se lance', `Film, série, dessin animé ou chanson. Tu as ${time(c.o.roundSec || 25)}.`],
      c.together || c.o.answerMode === 'buzzer'
        ? ['Tu sais ? Buzze', c.together ? `La musique s'arrête. Dis ta réponse à voix haute. ${c.o.miss === 'fin' ? 'Affiche la solution, et les autres jugent.' : 'Le maître du jeu dit si c\'est bon. S\'il n\'y en a pas, toi seul vois la solution, et tu dis si tu l\'avais.'}` : 'La musique s\'arrête et tu as quelques secondes pour répondre.']
        : c.o.answerMode === 'qcm' ? ['Choisis parmi quatre réponses', 'Une seule tentative.'] : ['Écris ta réponse', 'Autant d\'essais que tu veux. Les petites fautes sont acceptées.'],
      (c.together || c.o.answerMode === 'buzzer') && ['Mauvaise réponse', c.together ? `${c.o.miss === 'fin' ? 'L\'extrait est perdu pour tout le monde' : `La musique repart pour les autres, et ${c.teams ? 'ton équipe ne peut' : 'tu ne peux'} plus buzzer sur cet extrait`}${c.o.malus ? `. Tu perds ${c.o.malus} points` : ''}.` : c.teams ? 'Toute ton équipe est bloquée jusqu\'à l\'extrait suivant.' : 'Tu es bloqué jusqu\'à l\'extrait suivant.'],
    ]),
    win: `${c.together || c.o.answerMode === 'buzzer' ? 'Un extrait trouvé rapporte de 100 à 200 points : plus tu buzzes tôt, plus tu marques.' : 'Plus tu es rapide, plus tu marques.'} ${c.o.nbRounds || 20} extraits.${teamPoints(c)}`,
  }),

  liarsbar: (c) => ({
    goal: c.teams ? 'Que ton équipe soit la dernière debout.' : 'Être le dernier debout.',
    steps: some([
      ['Une carte est demandée', 'Par exemple : « Table de Rois ». Les jokers comptent toujours comme de bonnes cartes.'],
      ['Pose 1 à 3 cartes face cachée', 'Tu dis toujours que ce sont les bonnes. C\'est peut-être vrai… ou pas.'],
      [c.o.accuseMode === 'anyone' ? 'N\'importe qui peut crier « Menteur ! »' : 'Le suivant te croit, ou crie « Menteur ! »', c.o.accuseMode === 'anyone' ? `Vous avez 3 secondes pour accuser, puis le suivant peut poser.${c.teams ? ' On n\'accuse que l\'autre équipe.' : ''}` : 'S\'il te croit, il pose à son tour.'],
      ['On retourne les cartes', 'Tu mentais : tu tires au revolver. Tu disais vrai : c\'est celui qui t\'a accusé qui tire.'],
      [`${c.o.bullets || 1} balle${(c.o.bullets || 1) > 1 ? 's' : ''} pour 6 trous`, 'Clic, tu survis. Bang, tu es éliminé.'],
      c.o.devilCard && ['La carte du Diable', 'Si quelqu\'un accuse et qu\'elle est dans la pose, tous les autres tirent.'],
    ]),
    win: c.teams ? 'La dernière équipe debout gagne. On n\'accuse jamais son coéquipier.' : 'Le dernier debout gagne.',
  }),

  whoisit: (c) => {
    const m = c.o.mode || 'duel';
    const base = {
      duel: { goal: 'Trouver le personnage caché de l\'autre camp avant qu\'il trouve le tien.', steps: [['Chaque camp a un personnage secret', 'Il est sur le plateau, au milieu des autres.'], ['Pose une question', `« Est-ce qu'il porte un chapeau ? » ${c.together ? 'À voix haute : l\'autre camp touche Oui ou Non sur son téléphone.' : 'L\'autre camp répond par oui ou non.'}${c.n > 2 ? ' Dans chaque équipe, un autre joueur parle à chaque tour, et tout le monde conseille.' : ''}`], ['Abaisse ceux qui ne vont pas', c.o.autoFlip === false ? 'Touche les visages à éliminer.' : 'Touche-les. Avec une question toute prête, le jeu le fait pour toi.'], ['Tu crois savoir ? Propose un nom', c.o.wrongGuess === 'lose' ? 'Si tu te trompes, tu perds la manche.' : 'Si tu te trompes, tu perds ton tour.']], win: (c.o.wins ?? 2) > 1 ? `Le camp qui trouve gagne la manche. Il faut ${c.o.wins ?? 2} manches pour gagner la partie.` : 'Le premier camp qui trouve gagne.' },
      akinator: { goal: 'Voir si l\'appli devine à qui tu penses.', steps: [['Choisis un personnage', 'Dans la liste, en secret pour l\'appli.'], ['Réponds à ses questions', 'Oui, non, ou je ne sais pas.'], ['Elle propose un nom', 'Dis-lui si c\'est le bon.']], win: 'L\'appli gagne si elle trouve. Sinon, c\'est toi.' },
      postit: { goal: 'Trouver qui tu es avec le moins de questions possible.', steps: [['Chacun a un personnage', 'Tout le monde le voit, sauf toi.'], ['Pose une question à ton tour', 'Les autres répondent par oui ou non.'], ['Propose un nom', 'Si c\'est le bon, tu as fini. Sinon, tu continues au tour suivant.']], win: 'Le premier qui trouve gagne.' },
      meneur: { goal: 'Trouver le personnage caché avant les autres.', steps: [['Le meneur cache un personnage', c.o.meneur === 'players' ? 'Chacun est meneur à son tour.' : 'Ici, c\'est l\'appli qui le choisit.'], ['Chacun pose une question à son tour', 'La réponse sert à tout le monde.'], ['Propose un nom quand tu veux tenter', 'Si tu te trompes, tu es hors jeu pour la manche.']], win: 'Le premier qui trouve marque la manche.' },
    };
    return base[m] || base.duel;
  },

  prophunt: (c) => ({
    goal: 'Cachés : tenir jusqu\'à la fin. Chasseurs : trouver tout le monde.',
    steps: some([
      ['Les cachés ont le temps de se cacher', `${time(c.o.hideSec || 45)} pour devenir un objet du décor et bien se placer. Les chasseurs attendent.`],
      ['La chasse commence', 'Les chasseurs tirent sur ce qui leur paraît louche. Tirer sur un vrai objet leur enlève de la vie.'],
      ['Les cachés font du bruit', 'De temps en temps, ton objet se moque des chasseurs. Tu peux aussi poser des leurres.'],
      c.teams > 0 && ['On échange à chaque manche', 'Une équipe chasse, l\'autre se cache, puis l\'inverse.'],
      c.o.mode === 'infection' && ['Infection', 'Un caché trouvé devient chasseur.'],
    ]),
    win: `Caché : 1 point par demi-minute tenue, 4 de plus si on ne te trouve pas. Chasseur : 3 points par caché trouvé, 2 de plus si vous les trouvez tous.${teamPoints(c)}`,
  }),

  verite: (c) => ({
    goal: 'Répondre… ou oser.',
    steps: [
      [c.o.order === 'turn' ? 'Chacun son tour' : 'Le hasard désigne quelqu\'un', 'La roulette tourne et s\'arrête sur un joueur.'],
      [c.o.choice === 'libre' ? 'Action ou vérité ?' : 'Une carte tombe', c.o.choice === 'libre' ? 'Il choisit, puis lit sa carte à voix haute.' : 'Il la lit à voix haute.'],
      ['C\'est fait, ou il refuse', 'On peut toujours refuser : personne n\'est obligé.'],
      ['Certains gages durent', 'Ils restent affichés. S\'il oublie, touche « Oublié » : un point en moins.'],
    ],
    win: `Une vérité rapporte 1 point, une action 2 points.${c.o.cheer === false ? '' : ' Si la moitié des autres applaudit sur son téléphone, un point de plus.'}${c.o.refusal ? ` Refuser coûte ${c.o.refusal} point${c.o.refusal > 1 ? 's' : ''}.` : ''}`,
  }),

  bluff: (c) => ({
    goal: 'Trouver la vérité, et piéger les autres avec tes mensonges.',
    steps: some([
      ['Une phrase vraie, avec un trou', 'Par exemple : « Au Japon, il existe un musée du ______. »'],
      ['Invente une fausse réponse', 'Assez crédible pour que les autres y croient.'],
      ['Toutes les réponses s\'affichent, mélangées', 'La vraie est dedans. Vote pour celle que tu crois vraie.'],
      ['Les menteurs sont démasqués', 'Un bluff à la fois : qui y a cru, puis qui l\'a écrit. La vérité arrive en dernier.'],
      c.teams > 0 && ['En équipe', 'Tu vois le bluff de tes coéquipiers : inutile de voter pour lui. Les piéger ne rapporte rien.'],
    ]),
    win: `${c.o.truthPts || 2} point${(c.o.truthPts || 2) > 1 ? 's' : ''} si tu trouves la vérité, ${c.o.trapPts || 1} point${(c.o.trapPts || 1) > 1 ? 's' : ''} par joueur piégé.${c.o.final > 1 ? ' À la dernière question, tout compte double.' : ''}${teamPoints(c)}`,
  }),

  quidenous: (c) => ({
    goal: 'Deviner ce que pense la bande.',
    steps: some([
      c.o.mode !== 'prefere' && ['« Qui de nous… ? »', 'Vote en secret pour la personne à qui la question va le mieux.'],
      c.o.mode !== 'qui' && ['« Tu préfères… ? »', 'Choisis entre deux options, sans discuter avant.'],
      ['On découvre les votes', c.o.open === false ? 'On voit les totaux, pas qui a voté quoi.' : 'On voit qui a voté quoi. Le plus désigné se défend !'],
    ]),
    win: { minorite: 'Un point si tu as voté autrement que la majorité.', aucun: 'Pas de points, juste des discussions.' }[c.o.scoring] || `Un point si tu as voté comme la majorité.${c.o.mode !== 'qui' ? ' À moitié-moitié, personne ne marque.' : ''}`,
  }),

  des: (c) => ({
    goal: c.teams ? 'Que ton équipe soit la dernière à avoir des dés.' : 'Être le dernier à avoir des dés.',
    steps: some([
      ['Regarde tes dés en secret', 'Personne ne voit les tiens.'],
      ['Annonce un pari sur toute la table', '« Il y a au moins quatre 5 », en comptant les dés de tout le monde.'],
      c.o.wild !== false && ['Les 1 sont des jokers', 'Un 1 compte comme n\'importe quelle valeur.'],
      ['Le suivant monte, ou crie « Menteur ! »', 'Monter : plus de dés, ou une valeur plus haute.'],
      ['On montre tous les dés', 'L\'annonce était fausse : celui qui l\'a faite perd un dé. Elle était vraie : c\'est celui qui a crié.'],
      c.o.exact !== false && ['« Pile ! »', 'Tu crois que le nombre est exact ? Si c\'est vrai, tu reprends un dé. Sinon, tu en perds un.'],
      c.o.ghosts !== 'regardent' && ['Éliminé ? Tu paries', `À chaque manche, devine qui va perdre un dé.${c.o.ghosts === 'parient' ? '' : ' Deux bons paris, et tu reviens avec un dé, une seule fois. À trois joueurs, c\'est la finale : plus de retour.'}`],
    ]),
    win: c.teams ? 'La dernière équipe qui a encore des dés gagne.' : 'Le dernier qui a encore des dés gagne.',
  }),
};

/** Règles prêtes à afficher, avec des réglages complets. */
export function guideOf(gameId, defaults, { options, together = false, n = 4, teams = 0 } = {}) {
  const make = GUIDES[gameId];
  if (!make) return null;
  const o = { ...defaults, ...options };
  return make({ o, together, n, teams });
}

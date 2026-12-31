import ImposterGame    from './imposter/ImposterGame.jsx';
import ImposterOptions from './imposter/GameOptions.jsx';
import QuizGame        from './quiz/QuizGame.jsx';
import QuizOptions     from './quiz/QuizOptions.jsx';
import PetitBacGame    from './petitbac/PetitBacGame.jsx';
import PetitBacOptions from './petitbac/PetitBacOptions.jsx';
import WerewolfGame    from './werewolf/WerewolfGame.jsx';
import WerewolfOptions from './werewolf/WerewolfOptions.jsx';
import TelephoneGame    from './telephone/TelephoneGame.jsx';
import TelephoneOptions from './telephone/TelephoneOptions.jsx';
import BombPartyGame    from './bombparty/BombPartyGame.jsx';
import BombPartyOptions from './bombparty/BombPartyOptions.jsx';
import CemantixGame     from './cemantix/CemantixGame.jsx';
import CemantixOptions  from './cemantix/CemantixOptions.jsx';
import CodenamesGame    from './codenames/CodenamesGame.jsx';
import CodenamesOptions from './codenames/CodenamesOptions.jsx';
import BlindTestGame    from './blindtest/BlindTestGame.jsx';
import BlindTestOptions from './blindtest/BlindTestOptions.jsx';
import LiarsBarGame    from './liarsbar/LiarsBarGame.jsx';
import LiarsBarOptions from './liarsbar/LiarsBarOptions.jsx';
import WhoIsItGame     from './whoisit/WhoIsItGame.jsx';
import WhoIsItOptions  from './whoisit/WhoIsItOptions.jsx';
import PropHuntGame     from './prophunt/PropHuntGame.jsx';
import PropHuntOptions  from './prophunt/PropHuntOptions.jsx';
import MimesGame        from './mimes/MimesGame.jsx';
import MimesOptions     from './mimes/MimesOptions.jsx';
import FrontGame        from './front/FrontGame.jsx';
import FrontOptions     from './front/FrontOptions.jsx';
import VeriteGame       from './verite/VeriteGame.jsx';
import VeriteOptions    from './verite/VeriteOptions.jsx';
import DessinGame       from './dessin/DessinGame.jsx';
import DessinOptions    from './dessin/DessinOptions.jsx';
import BluffGame        from './bluff/BluffGame.jsx';
import BluffOptions     from './bluff/BluffOptions.jsx';
import QuiDeNousGame    from './quidenous/QuiDeNousGame.jsx';
import QuiDeNousOptions from './quidenous/QuiDeNousOptions.jsx';
import DesGame          from './des/DesGame.jsx';
import DesOptions       from './des/DesOptions.jsx';
import QuiSuisJeGame    from './quisuisje/QuiSuisJeGame.jsx';
import QuiSuisJeOptions from './quisuisje/QuiSuisJeOptions.jsx';
import { LIBRARY }      from './library.js';

/**
 * together : ce qui change quand tout le monde est dans la même pièce (mode Réunis)
 * teams    : se joue aussi en équipes (duos, trios…)
 * inPerson : jeu qui n'a de sens que réunis (ou en appel vidéo)
 * noTv     : la partie ne s'affiche pas sur l'écran de télé
 */
export const GAMES = {
  imposter: {
    id: 'imposter',
    label: "Jeu de l'imposteur",
    icon: '🎭',
    description: '1 180 paires de mots, 27 thèmes, Mr White, indices à l\'écrit ou à voix haute, classement.',
    together: "Chacun dit son indice à voix haute. Le téléphone garde ton mot secret.",
    minPlayers: 3,
    Component: ImposterGame,
    OptionsComp: ImposterOptions,
  },
  quiz: {
    id: 'quiz',
    label: 'Quiz culture G',
    icon: '🎯',
    description: '800 questions, 20 catégories. En classique, au buzzer avec un maître du jeu, ou en Battle Royale. Jouable dès 1 joueur.',
    together: "La question s'affiche pour tout le monde, chacun répond sur son téléphone. En mode Buzzer, le maître du jeu la lit et le premier qui buzze répond.",
    minPlayers: 1,
    Component: QuizGame,
    OptionsComp: QuizOptions,
  },
  petitbac: {
    id: 'petitbac',
    label: 'Petit Bac',
    icon: '📝',
    description: 'Une lettre, des catégories, à toi d\'être créatif et rapide !',
    together: "La lettre s'affiche pour tous, on écrit sur son téléphone et on débat des réponses à voix haute.",
    minPlayers: 2,
    Component: PetitBacGame,
    OptionsComp: PetitBacOptions,
  },
  werewolf: {
    id: 'werewolf',
    label: 'Loup-Garou',
    icon: '🐺',
    description: 'Le grand classique, avec un meneur de jeu : nuits rôle par rôle, narrateur vocal, votes en direct.',
    together: "Une seule voix raconte la nuit. La nuit, aucun téléphone ne sonne ni ne vibre : personne n'est trahi.",
    minPlayers: 5,
    Component: WerewolfGame,
    OptionsComp: WerewolfOptions,
  },
  telephone: {
    id: 'telephone',
    label: 'Gartic Phone',
    icon: '🎨',
    description: 'Écris, dessine, devine… et découvre comment ta phrase a déraillé.',
    together: "Dessinez chacun dans votre coin, puis regardez les albums ensemble.",
    minPlayers: 3,
    Component: TelephoneGame,
    OptionsComp: TelephoneOptions,
  },
  bombparty: {
    id: 'bombparty',
    label: 'BombParty',
    icon: '💣',
    description: 'Trouve vite un mot avec la syllabe avant que la bombe explose !',
    together: "On écrit sur son téléphone, l'appli vérifie. Ou on parle, et le maître du jeu tranche.",
    minPlayers: 2,
    Component: BombPartyGame,
    OptionsComp: BombPartyOptions,
  },
  cemantix: {
    id: 'cemantix',
    label: 'Cémantix',
    icon: '🌡️',
    description: 'Trouve le mot secret : plus ton mot est proche par le sens, plus il fait chaud.',
    together: "Cherchez en équipe : les meilleurs mots s'affichent pour tous.",
    minPlayers: 1,
    Component: CemantixGame,
    OptionsComp: CemantixOptions,
  },
  codenames: {
    id: 'codenames',
    label: 'Codenames',
    icon: '🕵️',
    description: 'Deux équipes, un indice d\'un mot : retrouve tes agents, évite l\'assassin.',
    together: "Le maître-espion dit son indice à voix haute et n'annonce que le nombre.",
    minPlayers: 2,
    Component: CodenamesGame,
    OptionsComp: CodenamesOptions,
  },
  blindtest: {
    id: 'blindtest',
    label: 'Blind Test',
    icon: '🎧',
    description: 'Films, séries, anime et musique : reconnais l\'extrait le plus vite possible. Saisie libre, QCM, buzzer ou maître du jeu.',
    together: "Le son sort d'un seul appareil. On buzze et on répond à voix haute. Raté ? La musique repart pour les autres.",
    minPlayers: 1,
    Component: BlindTestGame,
    OptionsComp: BlindTestOptions,
  },
  liarsbar: {
    id: 'liarsbar',
    label: "Liar's Bar",
    icon: '🃏',
    description: 'Bluffe avec tes cartes, crie « Menteur ! »… et prie pour que le barillet soit vide. 2 à 10 joueurs.',
    together: "Tes cartes restent sur ton téléphone, le bluff se fait en vrai.",
    minPlayers: 2,
    Component: LiarsBarGame,
    OptionsComp: LiarsBarOptions,
  },
  whoisit: {
    id: 'whoisit',
    label: 'Qui est-ce ?',
    icon: '🧐',
    description: '133 personnages, 4 modes : duel, l\'app devine (façon Akinator), qui suis-je ? et un meneur contre tous.',
    together: "Les questions se posent à voix haute, l'autre touche oui ou non.",
    minPlayers: 1,
    Component: WhoIsItGame,
    OptionsComp: WhoIsItOptions,
  },
  quisuisje: {
    id: 'quisuisje',
    guests: true,
    label: 'Qui suis-je ?',
    icon: '🏷️',
    description: 'Contre la montre : tout le monde voit ta carte sauf toi. Trouve qui tu es plus vite que les autres.',
    together: 'On parle, le téléphone garde le chrono. On appuie une fois : quand c\'est trouvé.',
    minPlayers: 2,
    Component: QuiSuisJeGame,
    OptionsComp: QuiSuisJeOptions,
  },
  prophunt: {
    id: 'prophunt',
    label: 'Prop Hunt',
    icon: '🫥',
    description: 'Cache-cache en 3D : transforme-toi en objet du décor… ou chasse les objets suspects. PC et téléphone.',
    minPlayers: 2,
    Component: PropHuntGame,
    OptionsComp: PropHuntOptions,
    noTv: true,
  },
  mimes: {
    id: 'mimes',
    guests: true,
    label: 'Mimes et mots',
    icon: '🙆',
    description: 'En équipes et contre la montre : décrire, puis un seul mot, puis mimer.',
    together: 'Celui qui mime garde les mains libres : les adversaires valident sur leur téléphone.',
    minPlayers: 4,
    inPerson: true,
    Component: MimesGame,
    OptionsComp: MimesOptions,
  },
  front: {
    id: 'front',
    guests: true,
    label: 'Sur le front',
    icon: '🤳',
    description: 'Le téléphone sur le front, les autres te font deviner le mot affiché.',
    minPlayers: 2,
    inPerson: true,
    Component: FrontGame,
    OptionsComp: FrontOptions,
  },
  verite: {
    id: 'verite',
    guests: true,
    label: 'Action ou vérité',
    icon: '🍾',
    description: 'Le hasard désigne un joueur : action ou vérité ? Trois ambiances, de la famille à la gêne.',
    minPlayers: 2,
    inPerson: true,
    Component: VeriteGame,
    OptionsComp: VeriteOptions,
  },
  dessin: {
    id: 'dessin',
    label: 'Dessine, devine',
    icon: '🖍️',
    description: 'Un joueur dessine en direct, les autres devinent le plus vite possible.',
    together: 'Le dessin s\'affiche en grand, on crie la réponse et le dessinateur désigne le gagnant.',
    minPlayers: 2,
    Component: DessinGame,
    OptionsComp: DessinOptions,
  },
  bluff: {
    id: 'bluff',
    label: 'Le Bluff',
    icon: '🤥',
    description: 'Des faits vrais mais incroyables : invente une fausse réponse et piège les autres.',
    together: 'La phrase et les réponses s\'affichent en grand, on invente et on vote sur son téléphone.',
    minPlayers: 2,
    Component: BluffGame,
    OptionsComp: BluffOptions,
  },
  quidenous: {
    id: 'quidenous',
    label: 'Qui de nous ?',
    icon: '👉',
    description: 'Votez en secret : qui de vous finirait dans une téléréalité ? Et tu préfères quoi ?',
    together: 'La question s\'affiche en grand, chacun vote en secret, puis on s\'explique.',
    minPlayers: 3,
    Component: QuiDeNousGame,
    OptionsComp: QuiDeNousOptions,
  },
  des: {
    id: 'des',
    label: 'Dés menteurs',
    icon: '🎲',
    description: 'Cache tes dés, fais monter les annonces et crie « Menteur ! » au bon moment.',
    together: 'Tes dés restent cachés sur ton téléphone, les annonces s\'affichent pour tous.',
    minPlayers: 2,
    Component: DesGame,
    OptionsComp: DesOptions,
  },
};

for (const [id, info] of Object.entries(LIBRARY)) Object.assign(GAMES[id], info);

export const GAME_LIST = Object.values(GAMES);

export function getGame(id) {
  return GAMES[id] || null;
}

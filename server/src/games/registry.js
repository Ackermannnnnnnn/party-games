import { ImposterGame } from './imposter/ImposterGame.js';
import { QuizGame }     from './quiz/QuizGame.js';
import './quiz/buzzer.js'; // le quiz avec buzzers (même jeu, réglage « Buzzer »)
import { PetitBacGame } from './petitbac/PetitBacGame.js';
import { WerewolfGame } from './werewolf/WerewolfGame.js';
import { TelephoneGame } from './telephone/TelephoneGame.js';
import { BombPartyGame } from './bombparty/BombPartyGame.js';
import { CemantixGame } from './cemantix/CemantixGame.js';
import { CodenamesGame } from './codenames/CodenamesGame.js';
import { BlindTestGame } from './blindtest/BlindTestGame.js';
import { LiarsBarGame } from './liarsbar/LiarsBarGame.js';
import { WhoIsItGame } from './whoisit/WhoIsItGame.js';
import { PropHuntGame } from './prophunt/PropHuntGame.js';
import { MimesGame } from './mimes/MimesGame.js';
import { FrontGame } from './front/FrontGame.js';
import { VeriteGame } from './verite/VeriteGame.js';
import { DessinGame } from './dessin/DessinGame.js';
import { BluffGame } from './bluff/BluffGame.js';
import { QuiDeNousGame } from './quidenous/QuiDeNousGame.js';
import { DesGame } from './des/DesGame.js';
import { QuiSuisJeGame } from './quisuisje/QuiSuisJeGame.js';

export const GAMES = {
  [ImposterGame.id]: ImposterGame,
  [QuizGame.id]: QuizGame,
  [PetitBacGame.id]: PetitBacGame,
  [WerewolfGame.id]: WerewolfGame,
  [TelephoneGame.id]: TelephoneGame,
  [BombPartyGame.id]: BombPartyGame,
  [CemantixGame.id]: CemantixGame,
  [CodenamesGame.id]: CodenamesGame,
  [BlindTestGame.id]: BlindTestGame,
  [LiarsBarGame.id]: LiarsBarGame,
  [WhoIsItGame.id]: WhoIsItGame,
  [PropHuntGame.id]: PropHuntGame,
  [MimesGame.id]: MimesGame,
  [FrontGame.id]: FrontGame,
  [VeriteGame.id]: VeriteGame,
  [DessinGame.id]: DessinGame,
  [BluffGame.id]: BluffGame,
  [QuiDeNousGame.id]: QuiDeNousGame,
  [DesGame.id]: DesGame,
  [QuiSuisJeGame.id]: QuiSuisJeGame,
};

export function getGameClass(gameId) {
  return GAMES[gameId] || null;
}

export function listGames() {
  return Object.values(GAMES).map(G => ({
    id: G.id,
    label: G.label,
    minPlayers: G.minPlayers,
    maxPlayers: G.maxPlayers,
  }));
}

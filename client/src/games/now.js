/**
 * « Maintenant » : à chaque moment de la partie, une phrase qui dit ce qui se passe et ce que tu dois faire.
 * Renvoie { t, me } (me : c'est à toi d'agir) ou null quand l'écran se suffit à lui-même.
 *
 * x = { p: état public, v: état privé, id: moi, together, name(id), tv, watching }
 */
const you = (t) => ({ t, me: true });
const say = (t) => ({ t, me: false });
/** Une tâche que le maître du jeu fait aussi quand il ne joue pas. */
const lead = (t) => ({ t, me: true, gm: true });
const count = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const RANK = { K: 'Rois', Q: 'Dames', A: 'As' };
const TEAM_FR = ['rouge', 'bleue', 'verte', 'jaune', 'violette'];
const TEAM = { red: 'rouge', blue: 'bleue' };

/** Qui ouvre les yeux à chaque étape de la nuit du Loup-Garou. */
const LG_AWAKE = { CUPIDON: ['cupidon'], GUARD: ['garde'], WOLVES: ['loup_garou', 'loup_blanc', 'petite_fille'], WHITE_WOLF: ['loup_blanc'], SEER: ['voyante'], FOX: ['renard'], WITCH: ['sorciere'], RAVEN: ['corbeau'], PIPER: ['joueur_flute'] };
export const NOW = {
  imposter: ({ p, v, id, name, together, watching }) => {
    const oral = together || p.options?.clueMode === 'oral';
    if (p.phase === 'REVEAL') return watching ? say('Chacun lit son mot en secret.') : p.readyIds?.includes(id) ? say('Mot lu. On attend les autres.') : you('Lis ton mot en secret. Ne le montre à personne.');
    if (p.phase === 'DESCRIBE') return p.currentSpeakerId === id ? you(`Donne un indice d'un seul mot${oral ? ', à voix haute' : ''}. Pas trop clair, pas trop flou.`) : say(watching ? `${name(p.currentSpeakerId)} donne son indice.` : `${name(p.currentSpeakerId)} donne son indice. Colle-t-il à ton mot ?`);
    if (p.phase === 'ROUND_END') return say('Tout le monde a parlé. Encore un tour d\'indices, ou on vote ?');
    if (p.phase === 'VOTE') return v.myVote ? say('Vote enregistré. On attend les autres.') : watching ? say('Les joueurs votent en secret.') : you(p.options?.mrWhiteEnabled ? 'Désigne l\'imposteur, et aussi Mr White.' : 'Vote pour celui qui a un mot différent, selon toi.');
    if (p.phase === 'MR_WHITE_GUESS') return v.isMrWhite ? you('Tu es démasqué ! Devine le mot des autres pour gagner quand même.') : say('Mr White est démasqué. Il peut encore gagner s\'il devine le mot.');
    return null;
  },
  quiz: ({ p, v, id, name, tv, watching }) => {
    if (p.phase === 'COUNTDOWN') return say('La première question arrive.');
    if (p.buzzer) {
      if (tv) return null;
      const who = p.buzz ? (p.lineup?.n ? `L'équipe ${TEAM_FR[p.buzz.side]}` : name(p.buzz.by)) : null;
      if (v.ask) return p.phase === 'ANSWER' ? lead(`${who} a buzzé. Sa réponse est-elle juste ?`) : p.reading ? lead('Lis la question à voix haute, puis lance le chrono.') : say('On attend un buzz.');
      if (p.phase === 'BUZZ') return watching ? say('Le premier qui buzze répond.') : v.locked ? say('Raté pour cette question. Les autres peuvent encore buzzer.') : you('Tu sais ? Buzze !');
      if (p.phase === 'ANSWER') return p.buzz.by === id ? you('Réponds à voix haute, vite !') : v.judge ? you('Sa réponse est-elle juste ?') : say(`${who} a buzzé.`);
      return null;
    }
    if (p.phase !== 'QUESTION') return null;
    if (p.eliminatedIds?.includes(id)) return say('Tu es éliminé. Regarde qui tiendra le plus longtemps.');
    return p.answeredIds?.includes(id) ? say('Réponse envoyée. On attend les autres.') : you(p.options?.hardcoreMode ? 'Écris la réponse, le plus vite possible.' : 'Choisis la bonne réponse, le plus vite possible.');
  },
  petitbac: ({ p, v, id, watching }) => {
    if (p.phase === 'ROUND_INTRO') return say('Retiens la lettre : tous tes mots devront commencer par elle.');
    if (p.phase === 'WRITING') return watching ? say(`Ils cherchent des mots en ${p.currentLetter}.`) : v.iSubmitted ? say('Réponses envoyées. On attend les autres.') : you(`Trouve un mot en ${p.currentLetter} pour chaque catégorie.`);
    if (p.phase === 'VALIDATING') return p.masterId === id ? lead('Fais lire les réponses. Touche celles que tu refuses.') : p.masterId || p.options?.validationMode === 'host' ? say('Lisez vos réponses. Le maître du jeu accepte ou refuse.') : you('Relisez ensemble. Touche les réponses que tu refuses.');
    return null;
  },
  werewolf: ({ p, v, id, watching }) => {
    if (v.led) return null; // son texte à lire est juste dessous
    if (watching) return say({ DEAL: 'Chacun regarde sa carte.', NIGHT: 'C\'est la nuit. Les rôles appelés jouent en secret.', MAYOR_ELECTION: 'Le village élit son maire.', DEBATE: 'Le village débat, puis vote.', RUNOFF: 'Égalité ! Le village revote.' }[p.phase] || '');
    if (p.phase === 'DEAL') return you('Regarde ta carte en secret, puis dis que tu es prêt.');
    if (p.phase === 'HUNTER' && p.hunterId === id) return you('Tu es chasseur : choisis qui tu emportes avec toi.');
    if (p.phase === 'SUCCESSION' && p.successionFrom === id) return you('Choisis qui devient maire à ta place.');
    if (p.phase === 'TIEBREAK' && p.mayorId === id) return you('Égalité : c\'est toi, le maire, qui tranches.');
    if (v.alive === false && p.phase !== 'GAME_OVER') return say('Tu n\'es plus en jeu : regarde, mais ne dis rien.');
    if (p.phase === 'NIGHT' && p.led) return p.step === 'LOVERS' ? say(v.lover ? 'Tu es amoureux. Garde le secret.' : 'Tu n\'es pas amoureux. Ne montre rien.') : LG_AWAKE[p.step]?.includes(v.role) ? ({ CUPIDON: v.cupidDone, GUARD: v.guardDone, WHITE_WOLF: v.wwDone, WITCH: v.witchDone, RAVEN: v.ravenDone, PIPER: v.piperDone }[p.step] ? say('C\'est noté. Referme les yeux.') : you('Ouvre les yeux, c\'est à toi.')) : say('Ferme les yeux. On t\'appelle si c\'est ton tour.');
    if (p.phase === 'NIGHT' && p.options?.lead === 'silence' && !watching) return say('C\'est la nuit. Garde les yeux sur ton téléphone et touche l\'écran, sans parler.');
    if (p.phase === 'NIGHT') return watching ? say('C\'est la nuit. Les rôles appelés jouent en secret.') : say('C\'est la nuit. Si ton rôle est appelé, ton téléphone te le dit.');
    if (p.phase === 'MAYOR_ELECTION') return you('Élisez un maire : sa voix compte double en cas d\'égalité.');
    if (p.phase === 'DEBATE') return v.myVote ? say('Tu as voté. Tu peux encore changer d\'avis.') : you('Débattez : qui est un loup ? Puis vote pour éliminer quelqu\'un.');
    if (p.phase === 'RUNOFF') return you('Égalité ! On revote, seulement entre eux.');
    return null;
  },
  telephone: ({ p, v, watching }) => {
    if (p.phase === 'ALBUM') return p.finished ? say('Tous les albums sont lus.') : v.canTurn || (watching && v.gm) ? lead('Lis à voix haute, puis montre la suite.') : say('Regardez ce que chaque phrase est devenue.');
    if (watching) return null;
    if (v.done) return say('C\'est envoyé. On attend les autres.');
    return { WRITE: you('Écris une phrase bizarre : quelqu\'un devra la dessiner.'), DRAW: you('Dessine la phrase que tu as reçue, sans écrire de mots.'), GUESS: you('Écris ce que tu vois sur ce dessin.') }[p.phase] || null;
  },
  bombparty: ({ p, id, name, tv }) => {
    if (p.phase === 'COUNTDOWN') return say('La bombe arrive.');
    if (p.phase !== 'PLAYING' || (!p.options?.oral && !tv)) return null; // au téléphone, c'est écrit au-dessus du champ
    const s = String(p.syllable || '').toUpperCase();
    return p.holderId === id ? you(p.options?.oral ? `Dis un mot qui contient « ${s} », puis touche « Mot dit ».` : `Écris un mot qui contient « ${s} », vite !`) : say(`${name(p.holderId)} cherche un mot avec « ${s} ».`);
  },
  cemantix: ({ p, v, tv, watching }) => {
    if (p.phase !== 'PLAYING') return null;
    if (tv) return say(p.mode === 'equipe' ? 'Cherchez ensemble : proposez des mots sur vos téléphones.' : 'Chacun cherche le mot secret sur son téléphone.');
    if (watching) return say('Ils cherchent. Si ça bloque, offre un mot proche.');
    return v.secret ? say('Trouvé ! Les autres cherchent encore.') : you('Propose un mot. Plus c\'est chaud, plus son sens est proche du mot secret.');
  },
  codenames: ({ p }) => {
    if (p.phase === 'TEAMS') return you(p.coop ? 'Choisissez qui sera maître-espion, puis lancez.' : 'Choisissez un maître-espion par équipe, puis lancez.');
    return null; // pendant la partie, le panneau d'indice dit déjà qui fait quoi
  },
  blindtest: ({ p, v, id, name, together, watching }) => {
    if (p.phase === 'LOADING') return say('On prépare les extraits.');
    if (p.phase === 'COUNTDOWN') return say('Le premier extrait arrive. Monte le son.');
    if (p.phase !== 'ROUND') return null;
    if (v.gmCard) return p.buzz ? lead(`${name(p.buzz.playerId)} répond. C'est juste ?`) : say('Toi seul vois la réponse. Attends un buzz.');
    if (p.buzz && together && p.options?.miss !== 'fin') return p.buzz.playerId !== id ? say(`${name(p.buzz.playerId)} répond à voix haute.`) : v.solution ? you('Voici la réponse. Tu l\'avais ?') : you(p.buzz.judge ? 'Dis ta réponse à voix haute. Le maître du jeu juge.' : 'Dis ta réponse à voix haute, puis regarde la solution.');
    if (p.buzz) return p.buzz.playerId === id ? you(together ? 'Dis ta réponse à voix haute, puis affiche la solution.' : 'Donne ta réponse, vite !') : say(together ? `${name(p.buzz.playerId)} répond. A-t-il raison ? À vous de juger.` : `${name(p.buzz.playerId)} a buzzé.`);
    if (watching && !v.gmCard) return say('Le premier qui reconnaît buzze.');
    if (p.options?.answerMode === 'buzzer') return v.lockedOut ? say('Tu es bloqué jusqu\'au prochain extrait.') : you('Tu reconnais ? Buzze avant les autres.');
    if (p.options?.answerMode === 'qcm') return v.myChoice !== null && v.myChoice !== undefined ? say('Réponse envoyée.') : you('Choisis la bonne réponse, le plus vite possible.');
    return v.found?.work || (v.found?.title && v.found?.artist) ? say('Trouvé ! On attend les autres.') : you(p.universe === 'musique' ? 'Écris le titre et l\'artiste, dans l\'ordre que tu veux.' : 'Écris ta réponse, autant de fois que tu veux.');
  },
  liarsbar: ({ p, v, id, name }) => {
    if (p.phase === 'DEAL') return say(`Nouvelle manche : la table demande des ${RANK[p.tableCard]}.`);
    if (p.phase === 'TURN') {
      if (p.currentId !== id) return p.lastPlay && p.lastPlay.by !== id && p.options?.accuseMode === 'anyone' && v.alive && !(p.lineup && p.lineup.of[p.lastPlay.by] === p.lineup.of[id]) ? say(`${name(p.lastPlay.by)} a posé ${count(p.lastPlay.count, 'carte')}. Tu n'y crois pas ? Crie « Menteur ! ».`) : say(`${name(p.currentId)} joue. La table demande des ${RANK[p.tableCard]}.`);
      if (p.mustAccuse) return you('Plus personne n\'a de cartes : tu dois juger la dernière pose.');
      return you(p.lastPlay ? `Tu crois ${name(p.lastPlay.by)} ? Pose tes cartes. Sinon, crie « Menteur ! ».` : `Pose 1 à 3 cartes en disant que ce sont des ${RANK[p.tableCard]}.`);
    }
    if (p.phase === 'REVEAL') return say(`${name(p.reveal?.accuser)} accuse ${name(p.reveal?.by)}. ${p.reveal?.lie ? 'C\'était un mensonge !' : 'C\'était vrai !'}`);
    if (p.phase === 'ROULETTE' && p.shot) return p.shot.playerId === id ? you('C\'est à toi de tirer…') : say(`${name(p.shot.playerId)} tire au revolver…`);
    return null;
  },
  whoisit: ({ p, v, name, id, tv, watching }) => {
    if (p.phase === 'PICK') return p.meneurId === id || p.aki?.thinker === id ? you('Choisis un personnage, en secret.') : say(`${name(p.meneurId || p.aki?.thinker)} choisit un personnage.`);
    if (p.phase === 'AKI') return p.aki?.thinker === id ? you('Réponds aux questions de l\'appli.') : say('L\'appli pose ses questions.');
    if (p.phase === 'RESULT' && p.sides) return null;
    if (p.phase === 'WAIT_ANSWER') return v.canAnswer && !watching ? you('Réponds par oui ou non.') : say('On attend la réponse.');
    if (p.phase === 'PLAY') {
      if (p.sides) {
        const s = p.sides[p.turnId]; const team = s.members.length > 1; const camp = `l'équipe ${p.turnId === 'A' ? 'rouge' : 'bleue'}`;
        if (tv) return null;
        if (v.canAsk && p.options.oral) return you('À toi ! Pose ta question à voix haute.');
        if (v.canAnswer && !watching) return you(`Écoute la question de ${name(s.asker)}, puis réponds.`);
        if (v.canAsk) return you(team ? 'À toi de parler pour ton équipe : une question, ou un nom.' : 'Pose une question, ou propose un nom si tu es sûr.');
        return say(!team ? `Au tour de ${name(s.asker)}.` : v.side === p.turnId ? `${name(s.asker)} parle pour ton équipe. Conseillez !` : `${name(s.asker)} parle pour ${camp}.`);
      }
      const who = name(p.turnId);
      return v.canAsk ? you('Pose une question, ou propose un nom si tu es sûr.') : say(`Au tour de ${who || 'l\'autre camp'}.`);
    }
    return null;
  },
  quisuisje: ({ p, v, id, name, tv }) => {
    const x = p.turn === null || p.turn === undefined ? null : p.teams?.[p.turn]; const guess = v.guess ?? null;
    const oral = p.options?.oral; const me = guess === null ? null : p.teams[guess];
    if (p.phase === 'PREP') return v.picks?.length ? lead(v.picks.length > 1 ? 'Choisis la carte de chacun.' : `Choisis la carte de ${name(p.teams[v.picks[0]].guesserId)}. Garde-la secrète.`) : say('On choisit les cartes.');
    if (p.phase === 'READY') {
      if (x.guesserId === id) return you('C\'est à toi de deviner. Lance le chrono quand tu es prêt.');
      if (tv) return null;
      return x.ids.includes(id) || p.solo ? you('Tu réponds à ses questions par oui ou non, rien d\'autre.') : say('Tu vois sa carte. Ne l\'aide pas !');
    }
    if (p.phase !== 'PLAY') return null;
    if (me?.state === 'play') {
      if (p.options.pace === 'chrono' && p.turn !== guess) return say(`${name(x.guesserId)} cherche. Ton tour arrive.`);
      if (p.options.pace === 'tour' && p.turn !== guess) return say(`Au tour de ${name(x.guesserId)}. Prépare ta question.`);
      return me.pending ? say('On attend la réponse.') : you(`Pose une question qui se répond par oui ou non${oral ? ', à voix haute' : ''}.`);
    }
    const mate = p.teams.find((y) => y.since !== null && v.answer?.includes(p.teams.indexOf(y)) && (y.ids.includes(id) || p.solo));
    if (mate && !oral && !mate.pending) return say(`${name(mate.guesserId)} prépare sa question.`);
    if (mate) return you(oral ? `Réponds à ${name(mate.guesserId)} par oui ou non. C'est trouvé ? Appuie.` : `Réponds à ${name(mate.guesserId)} : oui ou non ?`);
    return say(x ? `${name(x.guesserId)} cherche qui il est. Ne l'aide pas !` : 'Toutes les équipes cherchent.');
  },
  mimes: ({ p, v, id, name }) => {
    if (p.phase === 'TEAMS') return you('Choisissez vos équipes.');
    if (p.phase === 'READY') return p.actorId === id ? you('C\'est à toi de faire deviner. Lève-toi, puis lance le chrono.') : say(`${name(p.actorId)} va faire deviner son équipe.`);
    if (p.phase === 'TURN') {
      if (p.actorId === id) return you('Fais deviner la carte à ton équipe.');
      const team = p.players?.find((x) => x.id === id)?.team;
      if (team === p.turnTeam) return you('Devine ! Crie tout ce qui te passe par la tête.');
      return v.judge ? lead('Ne dis rien. Touche « Trouvé » dès que son équipe dit le mot.') : say(`${name(p.actorId)} fait deviner son équipe.`);
    }
    if (p.phase === 'ROUND_END') return say('Manche finie. La règle change à la suivante.');
    return null;
  },
  front: ({ p, id, name, tv, watching, lineup }) => {
    const giver = !lineup || p.givers?.includes(id); // en équipes, les autres écoutent
    if (p.phase === 'READY') return p.holderId === id ? null : giver && !tv && !watching ? you(`Mets-toi en face de ${name(p.holderId)} : tu vas faire deviner.`) : null;
    if (p.phase === 'TURN') return p.holderId === id || tv || watching ? null : giver ? you(`Fais deviner le mot à ${name(p.holderId)}, sans le dire.`) : say('Écoute bien : le mot ne doit pas être dit.');
    return null;
  },
  verite: ({ p, id, watching, tv }) => {
    if (p.phase === 'SPIN') return say('Qui sera désigné ?');
    if (p.phase === 'CHOOSE') return p.playerId === id ? you('Action ou vérité ? Choisis.') : null;
    if (p.phase === 'PROMPT') return p.playerId === id ? you('Lis ta carte à voix haute, puis fais-le. Tu peux refuser.') : watching || tv || !p.cheersNeeded ? null : say('C\'était bien ? Applaudis.');
    return null;
  },
  dessin: ({ p, v, id, name, together, lineup, watching, tv }) => {
    const mine = p.drawerId === id;
    if (p.phase === 'CHOOSE') return mine ? you('Choisis le mot que tu vas dessiner.') : say(`${name(p.drawerId)} choisit un mot.`);
    if (p.phase !== 'DRAW') return null;
    if (mine) return you(together ? 'Dessine ! Quand quelqu\'un crie le mot, touche son nom.' : 'Dessine le mot, sans lettres ni chiffres.');
    if (p.foundIds?.includes(id)) return say('Trouvé ! Garde le mot pour toi.');
    const early = lineup && p.stealAt && p.serverNow < p.stealAt;
    if (tv) return null;
    if (watching) return say(!lineup ? `${name(p.drawerId)} dessine. Les autres cherchent.` : early ? `L'équipe de ${name(p.drawerId)} cherche.` : 'Tout le monde peut trouver le mot !');
    if (lineup && lineup.of[id] !== lineup.of[p.drawerId]) return early ? say('Son équipe cherche d\'abord.') : you(together ? 'Volez le mot : criez vos réponses !' : 'Vole le mot : écris ta réponse !');
    return you(together ? 'C\'est quoi, ce dessin ? Crie tes réponses.' : 'C\'est quoi, ce dessin ? Écris tes réponses.');
  },
  bluff: ({ p, v, tv, watching }) => {
    if (tv) return null; // la télé l'écrit déjà en grand
    if (watching) return p.phase === 'WRITE' ? lead('Lis la phrase à voix haute. Ils inventent.') : p.phase === 'VOTE' ? lead('Lis toutes les réponses à voix haute, sur le même ton.') : null;
    if (p.phase === 'WRITE') return v.myLie ? say('Ton bluff est prêt. On attend les autres.') : you('Invente une fausse réponse pour piéger les autres.');
    if (p.phase === 'VOTE') return v.myVote !== null && v.myVote !== undefined ? say('Vote enregistré. On attend les autres.') : you('Laquelle est vraie ? Vote.');
    return null;
  },
  quidenous: ({ p, v, id, name, tv, watching }) => {
    if (p.phase === 'VOTE') return tv ? null : watching ? lead('Lis la question à voix haute.') : v.myVote ? say('C\'est noté. Tu peux encore changer.') : you('Vote en secret, sans en parler.');
    if (p.phase !== 'RESULT') return null;
    const { top, votes, tally } = p.result; const who = (l) => l.map(name);
    const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0]);
    if (p.question.t === 'qui') return !top.length ? say('Personne n\'est d\'accord. Expliquez-vous !') : top.includes(id) ? you('C\'est toi ! Défends-toi.') : say(`${and(who(top))}, ${top.length > 1 ? 'défendez-vous' : 'défends-toi'} !`);
    // « Tu préfères » : ceux qui sont seuls contre tous s'expliquent
    const few = top.length && tally[top[0] === 'a' ? 'b' : 'a'] ? Object.entries(votes).filter(([, x]) => x !== top[0]).map(([x]) => x) : [];
    if (!few.length || few.length > 3) return say('Alors, d\'accord ? Expliquez-vous.');
    return few.includes(id) ? you(few.length > 1 ? 'Vous êtes peu nombreux : défendez votre choix.' : 'Tu es seul contre tous : défends ton choix.') : say(`${and(who(few))}, ${few.length > 1 ? 'expliquez-vous' : 'explique-toi'} !`);
  },
  des: ({ p, v, id, name, tv }) => {
    if (p.phase !== 'BID' || tv) return null; // l'annonce et le tour sont déjà écrits en grand
    if (v.ghost) return v.ghost.bet ? say(`Tu paries que ${name(v.ghost.bet)} perd un dé.`) : you('Plus de dés ! Parie sur celui qui va en perdre un.');
    if (p.turnId !== id) return say(`Au tour de ${name(p.turnId)}.`);
    return you(p.bid ? 'Monte plus haut, ou crie « Menteur ! ».' : 'Combien de dés identiques sur toute la table ? Annonce.');
  },
};

export function nowOf(gameId, x) {
  const f = NOW[gameId];
  if (!f || !x.p?.phase) return null;
  try {
    const r = f(x);
    if (r && !r.t) return null;
    return r && x.watching && r.me && !(r.gm && x.v?.gm) ? null : r; // un spectateur n'a rien à faire, sauf ce qui revient au maître du jeu
  } catch { return null; }
}

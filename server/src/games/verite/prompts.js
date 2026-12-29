/** Actions et vérités, par niveau. {x} est remplacé par un autre joueur tiré au hasard. */
const list = (s) => s.trim().split('\n').map((x) => x.trim()).filter(Boolean);

export const LEVELS = [
  { id: 'famille', label: 'En famille', icon: '🙂', desc: 'Pour tous les âges' },
  { id: 'amis', label: 'Entre amis', icon: '😏', desc: 'Un peu plus personnel' },
  { id: 'gene', label: 'La gêne', icon: '😳', desc: 'Moments gênants garantis' },
];

export const PROMPTS = {
  famille: {
    verite: list(`
      Quel est le plat que tu détestes et que tout le monde adore ?
      Quel est ton pire souvenir d'école ?
      Quelle peur d'enfant as-tu encore aujourd'hui ?
      Quel super-pouvoir choisirais-tu, et pour en faire quoi en premier ?
      Quel est le cadeau le plus raté que tu aies reçu ?
      Si tu pouvais échanger ta vie avec {x} pendant une journée, que ferais-tu ?
      Quelle est la chanson que tu connais par cœur et que tu n'assumes pas ?
      Quel est ton talent le plus inutile ?
      Quel est le dernier mensonge que tu as dit ?
      Quelle est la plus grosse bêtise que tu as faite enfant ?
      Quel métier voulais-tu faire à 8 ans ?
      Quelle est la chose la plus bizarre que tu aies mangée ?
      Avec quel personnage de fiction voudrais-tu passer une soirée ?
      Qu'est-ce qui te fait rire alors que ça ne devrait pas ?
      Quelle habitude de {x} te fait sourire ?
      Quelle est ta plus grande fierté de cette année ?
      Quel est le film qui t'a fait pleurer ?
      Que ferais-tu en premier si tu gagnais au loto ?
      Quel est le surnom le plus ridicule qu'on t'ait donné ?
      Quelle est la chose que tu perds tout le temps ?
      Quel est ton pire achat ?
      Si tu étais un animal, lequel serais-tu et pourquoi ?
      Quelle règle de la maison as-tu enfreinte en cachette ?
      Qu'est-ce que tu ferais si tu étais invisible pendant une heure ?
      Quel est le plus beau compliment qu'on t'ait fait ?
      Quelle est la dernière chose que tu as cherchée sur Internet ?
      Quel est ton plus grand fou rire ?
      Quel objet emporterais-tu sur une île déserte ?
      Quelle émission regardes-tu en cachette ?
      Quel est ton plat préféré cuisiné par quelqu'un d'ici ?
    `),
    action: list(`
      Imite {x} jusqu'à ce que quelqu'un devine qui c'est.
      Fais dix sauts sur place en comptant à l'envers.
      Parle avec un accent jusqu'à ton prochain tour.
      Chante le refrain d'une chanson choisie par {x}.
      Fais ta meilleure danse pendant vingt secondes.
      Tiens sur un pied jusqu'à la fin du tour suivant.
      Raconte une blague. Si personne ne rit, raconte-en une autre.
      Imite trois animaux à la suite, les autres doivent les deviner.
      Parle comme un présentateur météo et annonce le temps qu'il fait dans cette pièce.
      Fais un compliment sincère à chaque personne présente.
      Dis l'alphabet à l'envers le plus loin possible.
      Fais le tour de la pièce en marchant comme un pingouin.
      Joue une scène de film sans parler, les autres devinent.
      Fais une déclaration d'amour à un objet de la pièce.
      Échange une chaussure avec {x} jusqu'à ton prochain tour.
      Fais rire {x} en moins de trente secondes, sans le toucher.
      Garde la bouche fermée jusqu'à ton prochain tour.
      Dessine {x} les yeux fermés et montre le résultat.
      Fais semblant d'être un robot jusqu'à ton prochain tour.
      Vends ton téléphone aux autres comme dans une publicité.
      Fais cinq pompes, ou essaie.
      Invente une chanson de dix secondes sur {x}.
      Récite un poème ou une chanson d'enfance avec une voix de méchant.
      Fais une grimace et tiens-la pendant quinze secondes.
      Mets-toi dans la peau d'un guide et fais visiter la pièce comme un musée.
      Applaudis tout ce que dit {x} jusqu'à ton prochain tour.
      Marche en équilibre avec un livre ou un coussin sur la tête.
      Imite le bruit de cinq objets de la maison.
      Fais un bras de fer avec {x}.
      Termine toutes tes phrases par « mon capitaine » jusqu'à ton prochain tour.
    `),
  },
  amis: {
    verite: list(`
      Quelle première impression as-tu eue de {x} ?
      Quel est le message que tu regrettes d'avoir envoyé ?
      Qui ici donnerait les pires conseils ?
      Quelle est ta plus grosse honte en public ?
      As-tu déjà fait semblant d'être malade ? Pour éviter quoi ?
      Quel est ton pire rendez-vous ?
      Quel est le secret le plus inoffensif que tu caches à tes parents ?
      À qui ici confierais-tu ton téléphone déverrouillé ?
      Quelle est la chose la plus chère que tu aies cassée ?
      Quel est ton plus gros défaut, selon toi ?
      Quel est le défaut de {x} que tu lui pardonnes ?
      As-tu déjà dit « je suis en route » alors que tu étais encore au lit ?
      Quelle célébrité te fait craquer ?
      Qui ici survivrait le moins longtemps à une invasion de zombies ?
      Quelle est la plus longue période que tu as passée sans te doucher ?
      Quel est ton plaisir coupable ?
      As-tu déjà offert un cadeau qu'on t'avait offert ?
      Quelle est la dernière chose qui t'a rendu jaloux ?
      Qu'as-tu déjà fait pour impressionner quelqu'un, et qui a raté ?
      Si tu devais appeler une seule personne ici en cas de gros problème, qui ?
      Quel compliment n'as-tu jamais osé faire à {x} ?
      Quelle rumeur as-tu déjà lancée ou répétée ?
      Combien de temps passes-tu vraiment sur ton téléphone par jour ? Montre.
      Quel est ton pire souvenir de vacances ?
      Quelle est la décision que tu referais autrement ?
      Quel est le dernier prétexte bidon que tu as inventé ?
      Avec qui ici partirais-tu un mois en voyage ? Et avec qui surtout pas ?
      Quelle est la chose la plus folle que tu aies faite par amour ?
      Quel est ton avis sur la tenue de {x} ce soir ?
      As-tu déjà fouillé dans les affaires de quelqu'un ?
    `),
    action: list(`
      Laisse {x} choisir ta photo de profil pour une heure.
      Lis à voix haute le dernier message que tu as envoyé.
      Fais une imitation de chaque personne présente, en une phrase chacune.
      Laisse {x} te coiffer comme il veut jusqu'à la fin de la partie.
      Danse un slow avec un coussin pendant trente secondes.
      Montre la dixième photo de ta galerie et raconte-la.
      Parle uniquement en chantant jusqu'à ton prochain tour.
      Appelle un proche et tiens une minute sans dire que c'est un gage.
      Fais un défilé de mode, les autres commentent.
      Mets un vêtement à l'envers jusqu'à la fin de la partie.
      Joue le serveur : va chercher à boire pour {x}.
      Raconte ta journée comme un commentateur de football.
      Fais trente secondes de karaoké sur une chanson choisie par le groupe.
      Laisse le groupe te poser une question, tu dois répondre franchement.
      Fais une déclaration dramatique à {x}, comme dans une série.
      Improvise un rap avec trois mots donnés par les autres.
      Reproduis une photo de {x} choisie par le groupe.
      Montre ton pas de danse le plus gênant.
      Fais semblant d'être en direct à la télé pour annoncer une nouvelle sur {x}.
      Mange une cuillère d'un mélange préparé avec deux aliments au choix du groupe (attention aux allergies).
      Garde les yeux fermés jusqu'à ton prochain tour.
      Regarde {x} dans les yeux pendant trente secondes sans rire.
      Donne ton téléphone à {x} : il choisit ta sonnerie.
      Fais le discours du témoin au mariage de {x}.
      Tiens la position de la chaise contre un mur pendant trente secondes.
      Raconte une histoire effrayante en chuchotant.
      Imite un prof que tout le monde ici connaît.
      Négocie avec {x} pour lui acheter une de ses chaussettes.
      Fais une vidéo de dix secondes où tu te présentes comme candidat à une émission.
      Dis un truc gentil sur {x}, puis un truc qui l'énerve.
    `),
  },
  gene: {
    verite: list(`
      Quel est le moment où tu as eu le plus honte devant quelqu'un qui te plaisait ?
      As-tu déjà stalké quelqu'un présent ici sur les réseaux ? Raconte.
      Quel est le pire message que tu aies envoyé à la mauvaise personne ?
      Quelle note donnes-tu à l'humour de {x} ? Justifie.
      Quel ex ou quelle ancienne amourette aurais-tu dû éviter ?
      As-tu déjà pleuré à cause d'une chose ridicule ? Laquelle ?
      Quelle est la chose la plus sale que tu fais quand tu es seul ?
      Qui ici ment le mieux ? Donne un exemple.
      As-tu déjà fait semblant d'aimer un cadeau de quelqu'un ici ?
      Quel est le truc que tu fais en cachette et que tu espères que personne ne découvre ?
      Quelle est la dernière chose que tu as dite dans le dos de quelqu'un ?
      As-tu déjà eu un coup de cœur pour quelqu'un que le groupe connaît ?
      Quelle est la pire photo de toi ? Montre-la si tu oses.
      Qu'est-ce que tu n'as jamais avoué à {x} ?
      Quel est ton plus gros vent ?
      Quelle est la phrase de drague la plus nulle que tu aies utilisée ?
      Quel conseil de {x} as-tu bien fait d'ignorer ?
      Combien de comptes as-tu bloqués, et pourquoi ?
      As-tu déjà relu dix fois un message avant de l'envoyer ? À qui ?
      Quelle est la chose la plus gênante dans ton historique de recherche ?
      As-tu déjà fait semblant de connaître quelqu'un par politesse ?
      Quelle est la dernière fois que tu t'es parlé à voix haute ? Tu disais quoi ?
      Quel est ton pire souvenir de fête ?
      Quelle qualité de {x} t'agace parce que tu ne l'as pas ?
      Quel compte suis-tu sans jamais l'avouer ?
    `),
    action: list(`
      Lis tes trois dernières recherches Internet.
      Laisse {x} écrire un statut ou une story à ta place (tu peux la supprimer après dix minutes).
      Montre la plus vieille photo de toi que tu trouves en ligne.
      Fais une déclaration d'amour à {x} à genoux, avec conviction.
      Envoie « Il faut qu'on parle… » à un ami, puis explique-lui après deux minutes que c'est un jeu.
      Laisse le groupe regarder ta galerie pendant quinze secondes.
      Raconte ton pire râteau en le rejouant avec {x}.
      Chante une chanson d'amour à {x} en le regardant dans les yeux.
      Laisse-toi poser trois questions par le groupe, tu réponds par oui ou non sans expliquer.
      Montre ton temps d'écran de la semaine et explique la première appli.
      Imite la façon dont {x} drague, d'après toi.
      Fais une danse sensée être cool, sans musique, pendant trente secondes.
      Lis le dernier message vocal que tu as envoyé comme une pièce de théâtre.
      Envoie un message vocal à un proche en chantant « Joyeux anniversaire », même si ce n'est pas le jour.
      Laisse {x} te maquiller ou te dessiner une moustache (qui s'efface).
      Dis tout haut ce que tu penses vraiment de la dernière photo publiée par {x}.
      Parle de toi à la troisième personne jusqu'à la fin de la partie.
      Reproduis ta pire coupe de cheveux avec ce que tu trouves ici.
      Invente un poème sur le défaut de {x} et récite-le.
      Fais ton plus beau cri de Tarzan à la fenêtre ou dans le couloir.
      Tiens la main de {x} jusqu'à ton prochain tour.
      Fais un appel vidéo à un ami et montre-lui ta plus belle grimace dès qu'il décroche.
      Laisse le groupe choisir ton fond d'écran pour la soirée.
      Donne une note sur dix à la première impression que t'a faite chaque personne ici.
      Rejoue le moment le plus gênant de ta semaine.
    `),
  },
};

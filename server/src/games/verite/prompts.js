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
      Quelle est la première chose que tu fais en te levant ?
      Quel est le plus long trajet que tu as fait pour manger quelque chose ?
      Quel cadeau rêvais-tu d'avoir enfant et n'as-tu jamais eu ?
      Quelle est la matière où tu étais le plus nul à l'école ?
      Quel est ton souvenir de vacances le plus drôle ?
      Qui dans cette pièce est le plus gourmand ?
      Quel plat rates-tu à chaque fois ?
      Quelle odeur te rappelle ton enfance ?
      Quel jeu te rend mauvais perdant ?
      Quelle est la dernière chose que tu as cassée sans le dire ?
      Si {x} était un plat, lequel serait-ce ?
      Quel est le premier film que tu as vu au cinéma ?
      Quelle tâche ménagère évites-tu le plus ?
      Quel mot prononces-tu toujours de travers ?
      Quel est ton plus vieux souvenir ?
      Qu'est-ce que {x} fait mieux que toi ?
      Quelle chanson chantes-tu sous la douche ?
      Quel vêtement gardes-tu alors que tu ne le mets plus jamais ?
      Quelle est la meilleure blague que tu as faite à quelqu'un ?
      Si tu pouvais manger un seul plat toute ta vie, lequel ?
      Quel animal te fait vraiment peur ?
      Quel pays rêves-tu de visiter, et pourquoi ?
      Quelle est la chose la plus gentille que quelqu'un ici a faite pour toi ?
      As-tu déjà dormi à un endroit où il ne fallait pas ? Où ?
      Quelle invention aimerais-tu avoir créée ?
      Quel est le pire cadeau que tu as offert ?
      Quelle célébrité inviterais-tu à dîner ici ce soir ?
      Quel est ton rituel secret avant de dormir ?
      Quel dessin animé pourrais-tu regarder encore aujourd'hui ?
      Quel est le plus gros mensonge que tu as cru, enfant ?
      Combien de temps tiendrais-tu sans téléphone ? Sois honnête.
      Quel métier ne pourrais-tu jamais faire ?
      Quelle est la plus belle surprise qu'on t'a faite ?
      Quel bruit t'énerve le plus au monde ?
      Si tu pouvais revivre une journée, laquelle ?
      Quel aliment caches-tu pour ne pas le partager ?
      Que dirais-tu à toi-même quand tu avais 10 ans ?
      Quelle qualité de {x} aimerais-tu avoir ?
      As-tu déjà parlé tout seul dans la rue ? Tu disais quoi ?
      Quelle est ta pire coupe de cheveux ? Raconte.
      Quel sport fais-tu semblant de comprendre ?
      Quelle est la plus grosse somme que tu as perdue ou oubliée quelque part ?
      Quel est ton moment préféré de la journée ?
      Quelle superstition as-tu, même si tu dis que non ?
      Quel est le livre que tu n'as jamais fini ?
      Qui ici ferait le meilleur président, et pourquoi ?
      Quelle est la chose la plus courageuse que tu as faite ?
      Quel prénom aurais-tu voulu porter ?
      Quel est ton pire repas chez quelqu'un ? Sans dire chez qui.
      De quoi es-tu le plus reconnaissant en ce moment ?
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
      Imite le réveil de quelqu'un qui a très mal dormi.
      Fais deviner un film en faisant seulement des bruits.
      Marche comme un astronaute sur la Lune jusqu'à la porte et reviens.
      Fais semblant de téléphoner au président pour commander une pizza.
      Dis cinq fois très vite : « Un chasseur sachant chasser sans son chien ».
      Fais un câlin à la personne la plus proche, ou serre-lui la main très longtemps.
      Joue du violon imaginaire pendant vingt secondes, avec émotion.
      Parle sans utiliser le mot « je » jusqu'à ton prochain tour.
      Fais une statue. {x} choisit la pose, tu tiens trente secondes.
      Raconte ta journée d'hier comme un conte de fées.
      Imite un bébé qui goûte du citron.
      Fais un discours de remerciement comme si tu gagnais un prix.
      Trouve un objet rouge dans la pièce en moins de dix secondes.
      Fais le chef d'orchestre : les autres chantent, tu diriges pendant trente secondes.
      Écris ton prénom en l'air avec ton coude.
      Fais semblant de traverser une rivière pleine de crocodiles.
      Parle tout doucement, comme dans une bibliothèque, jusqu'à ton prochain tour.
      Montre comment tu danserais à un mariage.
      Imite le bruit d'une voiture qui ne démarre pas, puis qui démarre.
      Dis trois choses que tu aimes chez {x}.
      Fais une publicité pour la chose la plus proche de toi.
      Tiens un coussin en équilibre sur la tête pendant trente secondes.
      Mime ton animal préféré. Tu as une minute pour qu'on le trouve.
      Fais le serveur très chic et propose un verre d'eau à {x}.
      Chante « Joyeux anniversaire » comme un chanteur d'opéra.
      Fais dix pas en arrière sans regarder, {x} te guide.
      Ferme les yeux et devine qui te touche l'épaule.
      Commence toutes tes phrases par « Figurez-vous que » jusqu'à ton prochain tour.
      Imite un commentateur sportif pendant que {x} se lève et se rassoit.
      Raconte une histoire avec les mots « banane », « fusée » et « grand-mère ».
      Fais rebondir quelque chose de mou trois fois sur ta main.
      Fais semblant d'ouvrir un cadeau horrible en disant que tu adores.
      Compte jusqu'à vingt en alternant avec {x}, le plus vite possible.
      Fais la vague avec tout le monde. C'est toi qui la lances.
      Mets-toi au garde-à-vous chaque fois que {x} parle, jusqu'à ton prochain tour.
      Trouve cinq mots qui riment avec « maison » en moins de vingt secondes.
      Imite quelqu'un qui marche sur un sol brûlant.
      Présente {x} comme une star qui entre sur scène.
      Parle avec une voix très grave jusqu'à ton prochain tour.
      Fais une devinette au groupe. S'ils trouvent, tu en fais une autre.
      Fais un tour sur toi-même, puis marche droit.
      Plie une feuille ou une serviette pour en faire un chapeau et garde-le jusqu'à ton prochain tour.
      Mime un métier. Les autres ont trente secondes pour le trouver.
      Fais une photo de famille amusante avec tout le monde.
      Raconte ton plat préféré comme si c'était un grand restaurant.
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
      Quel est le plus gros mensonge que tu as mis dans un CV ou une présentation ?
      Qui ici est toujours en retard, et quelle est sa meilleure excuse ?
      Quelle appli as-tu honte d'avoir sur ton téléphone ?
      Quelle est la dernière personne que tu as ignorée exprès ?
      Pour quoi as-tu dépensé trop d'argent récemment ?
      Quel groupe de discussion as-tu mis en silencieux ?
      Quel est le pire conseil qu'on t'a donné et que tu as suivi ?
      À quel âge t'es-tu senti vraiment adulte ?
      Quelle dispute avec {x} te fait rire aujourd'hui ?
      Si quelqu'un ici devait passer à la télé, dans quelle émission ?
      Quel mot de {x} répètes-tu sans t'en rendre compte ?
      As-tu déjà fait semblant de ne pas voir quelqu'un dans la rue ? Qui ?
      Quelle série as-tu continué à regarder alors qu'elle était nulle ?
      Quel est le plat de {x} que tu n'as jamais osé critiquer ?
      Quelle est ta plus grande phobie sociale ?
      Qui ici appellerais-tu à trois heures du matin ?
      Quel est le plus long moment que tu as passé à préparer une seule photo ?
      As-tu déjà regardé le téléphone de quelqu'un par-dessus son épaule ?
      Quelle habitude as-tu prise pour ressembler à quelqu'un ?
      Quelle est ta réplique préférée quand tu veux quitter une soirée ?
      De quoi parles-tu le plus quand {x} n'est pas là ?
      Quel est l'achat que tu caches encore à quelqu'un ?
      Quelle opinion as-tu complètement changée ?
      Quel est ton record de temps passé au lit sans être malade ?
      Avec qui ici ouvrirais-tu un restaurant ? Et qui ferait la vaisselle ?
      Quelle est la dernière chose que tu as faite pour la première fois ?
      Quel surnom as-tu donné à quelqu'un sans jamais lui dire ?
      Qu'est-ce qui te met de mauvaise humeur en moins de dix secondes ?
      Si tu lisais dans les pensées pendant une heure, celles de qui ici ?
      Quel est ton plus gros regret de shopping ?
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
      Fais la voix du GPS et guide {x} jusqu'à la porte.
      Laisse {x} choisir un mot que tu dois placer dans chaque phrase jusqu'à ton prochain tour.
      Fais une critique de film d'une minute sur ta dernière semaine.
      Prends une photo de groupe où personne ne sourit.
      Fais l'interview de {x} comme une star de cinéma, trois questions.
      Mets une chanson et fais du play-back pendant trente secondes.
      Lis le dernier message reçu avec une voix de bande-annonce.
      Vends {x} aux enchères : décris ses trois plus grandes qualités.
      Fais un salut secret avec {x}. Vous avez une minute pour l'inventer.
      Parle comme si tu étais au ralenti jusqu'à ton prochain tour.
      Fais semblant de rompre avec ton téléphone.
      Échange ta place avec {x} jusqu'à la fin de la partie.
      Décris chaque personne ici avec un seul mot.
      Fais un tutoriel de trente secondes sur comment s'asseoir.
      Joue une dispute de couple avec {x} à propos d'une éponge.
      Appelle tout le monde « chef » jusqu'à ton prochain tour.
      Fais le tour de la pièce en jouant un agent secret.
      Raconte une anecdote sur {x} que les autres ne connaissent pas.
      Fais une chorégraphie de quatre temps. Tout le monde la refait.
      Mime la chanson choisie par {x}. Les autres ont une minute.
      Présente les infos, avec {x} dans le gros titre.
      Laisse {x} répondre à ta place à la prochaine question qu'on te pose.
      Fais le mannequin de vitrine pendant trente secondes, les autres essaient de te faire rire.
      Écris un petit poème à {x} avec les mots « fromage » et « destin ».
      Fais semblant de découvrir Internet pour la première fois.
      Garde un objet choisi par le groupe dans la main jusqu'à la fin de la partie.
      Imite la dernière photo de ta galerie où il y a quelqu'un.
      Refais ton entrée dans la pièce, mais en version superstar.
      Donne une nouvelle identité à {x} : prénom, métier, secret.
      Fais une minute de stand-up sur les gens dans cette pièce.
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
      Quel est le plus long vent que tu as mis à quelqu'un ici ?
      Quelle est la dernière chose que tu as supprimée de ton téléphone pour que personne ne la voie ?
      Quelle est ta technique quand tu as oublié le prénom de quelqu'un ?
      Quel est le compliment le plus gênant que tu as reçu ?
      As-tu déjà ri au pire moment possible ? Raconte.
      Quelle partie de ta personnalité joues-tu devant les gens que tu veux impressionner ?
      Quel message as-tu écrit puis effacé cette semaine ?
      Qui ici a déjà dit du mal de quelqu'un d'autre ici ? Sans donner de noms, dis combien.
      Quelle est la chose la plus bizarre que tu fais quand tu crois que personne ne te regarde ?
      Quel est le moment où tu as voulu disparaître sous terre ?
      As-tu déjà menti sur ton âge, ta taille ou ton métier ? À qui ?
      Quel est ton pire premier message à quelqu'un qui te plaisait ?
      Quelle excuse as-tu déjà inventée pour ne pas voir quelqu'un ici ?
      Combien de fois as-tu regardé ton propre profil aujourd'hui ?
      Quelle est la photo de {x} qui te fait le plus rire ?
      As-tu déjà répondu à quelqu'un qui ne te parlait pas ? Raconte.
      Quel est ton plus gros moment de solitude dans un groupe ?
      Quelle est la dernière chose que tu as googlée sur toi-même ?
      Quel secret as-tu raconté alors que tu avais promis de te taire ?
      Qu'est-ce que {x} croit sur toi et qui n'est pas vrai ?
      Quelle est la chose que tu notes en secret chez les gens ?
      Quel est ton pire faux pas dans une belle-famille, ou chez des amis ?
      Quelle conversation rejoues-tu dans ta tête avant de dormir ?
      As-tu déjà fait semblant d'avoir de l'humour devant une blague nulle de {x} ?
      Quel est le dernier mensonge que tu as dit à quelqu'un ici ?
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
      Lis à voix haute ta dernière recherche dans ta galerie ou dans tes messages.
      Fais une demande en mariage à {x}, avec un objet de la pièce à la place de la bague.
      Défile dans la pièce pendant que les autres commentent ton look.
      Imite {x} qui vient de recevoir une mauvaise nouvelle.
      Regarde chaque personne dans les yeux pendant cinq secondes sans parler.
      Rejoue ton premier jour dans une nouvelle école ou un nouveau travail.
      Lis ta bio de profil comme si c'était un poème tragique.
      Danse un tango pendant trente secondes avec un balai ou une chaise.
      Demande pardon à {x} pour une chose que tu n'as pas faite, avec des larmes.
      Chuchote un secret sans importance à {x}. Les autres doivent deviner le sujet.
      Fais écouter la dernière chanson que tu as écoutée, et assume.
      Fais une révérence chaque fois que tu parles à {x}, jusqu'à ton prochain tour.
      Joue la scène où tu rencontres ton idole et où tu perds tes mots.
      Montre l'emoji que tu utilises le plus et explique ta vie avec.
      Laisse {x} lire ton prénom de contact dans ton propre téléphone, et ceux de trois personnes ici.
      Fais un compliment gênant à chaque personne de la pièce.
      Raconte ton pire rendez-vous comme un documentaire animalier.
      Fais semblant de te disputer avec toi-même pendant trente secondes.
      Prends une photo de toi avec ta pire tête et montre-la à tout le monde.
      Parle à {x} comme à un bébé jusqu'à ton prochain tour.
      Fais ton rire le plus faux pendant vingt secondes.
      Refais une pose de {x} trouvée sur une de ses photos.
      Présente-toi comme sur un site de rencontres, en une minute.
      Dis « je t'aime » à {x} sur cinq tons différents.
      Fais une danse de victoire comme si tu venais de gagner la partie.
    `),
  },
};

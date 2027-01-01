/** « Qui de nous… ? » : on vote pour un joueur. */
const list = (s) => s.trim().split('\n').map((x) => x.trim()).filter(Boolean);

export const QUI = list(`
  arriverait en retard à son propre mariage ?
  survivrait le plus longtemps sur une île déserte ?
  pourrait devenir célèbre sans le faire exprès ?
  répond « j'arrive » alors qu'il est encore en pyjama ?
  ferait le pire colocataire ?
  mentirait le mieux à un détecteur de mensonges ?
  dépenserait tout son salaire en une journée ?
  parlerait à un fantôme pour lui demander des conseils ?
  oublierait l'anniversaire de sa mère ?
  gagnerait un concours de mangeurs de frites ?
  se perdrait avec un GPS ?
  pleure devant les dessins animés ?
  ferait le meilleur espion ?
  s'endort toujours en premier pendant les films ?
  adopterait dix chats ?
  dirait « c'est pas ma faute » avant même qu'on l'accuse ?
  serait élu président par accident ?
  tiendrait le moins longtemps sans téléphone ?
  tricherait à ce jeu ?
  a la pire playlist ?
  ferait le meilleur prof ?
  partirait vivre à l'autre bout du monde sur un coup de tête ?
  garderait un secret jusqu'à la tombe ?
  répéterait un secret en moins d'une heure ?
  rate toujours les photos de groupe ?
  pourrait se battre contre une oie, et perdre ?
  commanderait la même chose au restaurant toute sa vie ?
  lirait les conditions d'utilisation en entier ?
  est le plus têtu ?
  donne les meilleurs conseils, sans jamais les suivre ?
  ferait fuir un cambrioleur en lui parlant ?
  finirait dans une émission de téléréalité ?
  pourrait vivre sans douche le plus longtemps ?
  se vexe le plus vite ?
  ferait un excellent méchant de film ?
  est capable de brûler des pâtes ?
  serait le chef après l'apocalypse ?
  serait le premier mangé par les zombies ?
  a le rire le plus contagieux ?
  répond aux messages trois jours plus tard ?
  gagnerait une bataille de regards ?
  s'inventerait une excuse pour rentrer plus tôt ?
  achète des choses inutiles en promotion ?
  chante le plus faux, avec le plus de confiance ?
  parlerait d'argent à un inconnu dans l'ascenseur ?
  a le plus de photos de nourriture dans son téléphone ?
  sera millionnaire en premier ?
  ferait semblant d'aimer un cadeau, sans être crédible ?
  marcherait dans la seule flaque de la rue ?
  aurait dû naître à une autre époque ?
  saurait construire une cabane qui tient debout ?
  donnerait un prénom ridicule à son enfant ?
  a le plus gros ego ?
  est secrètement un génie ?
  ferait la meilleure star de cinéma muet ?
  se plaindrait au paradis ?
  mettrait le feu à la cuisine en faisant du thé ?
  porterait des chaussettes dépareillées à un entretien d'embauche ?
  rirait à un enterrement ?
  répondrait « toi aussi » quand le serveur dit « bon appétit » ?
  a le plus changé en cinq ans ?
  ferait un tatouage pour un pari ?
  serait le meilleur avocat, même en ayant tort ?
  connaît la vie de tout le quartier ?
  passe le plus de temps dans la salle de bain ?
  gagnerait à un quiz sur les stars ?
  tomberait en marchant sur un sol plat ?
  écrirait un livre sur sa vie, et l'exagérerait ?
  serait capable de parler pendant deux heures sans pause ?
  dirait la vérité même quand il ne faut pas ?
  mangerait le dernier morceau sans demander ?
  enverrait un message à la mauvaise personne ?
  ferait croire qu'il connaît une chanson qu'il n'a jamais entendue ?
  resterait bloqué dans des toilettes ?
  tiendrait le plus longtemps sans parler ?
  se ferait adopter par une famille de singes ?
  prendrait en photo son plat avant de le laisser refroidir ?
  saluerait quelqu'un qui saluait la personne derrière ?
  arriverait à l'aéroport cinq heures trop tôt ?
  raterait son avion en étant déjà à l'aéroport ?
  partirait en vacances avec une seule chaussette ?
  prendrait trois valises pour un week-end ?
  dormirait pendant un feu d'artifice ?
  gagnerait à un concours de la meilleure excuse ?
  appellerait ses parents pour savoir cuire un œuf ?
  tomberait amoureux en vacances, chaque année ?
  ferait le meilleur discours de mariage ?
  ferait un discours de mariage beaucoup trop long ?
  danserait en premier, même sans musique ?
  quitterait la soirée sans dire au revoir ?
  serait encore là à six heures du matin ?
  rangerait la cuisine des autres pendant une fête ?
  casserait un verre ce soir ?
  se ferait arnaquer sur internet ?
  réussirait à négocier le prix d'une baguette ?
  garderait le ticket de caisse pendant dix ans ?
  oublierait où il a garé la voiture ?
  parlerait à sa voiture pour qu'elle démarre ?
  conduirait le mieux une ambulance ?
  freinerait avec son pied du côté passager ?
  monterait un meuble sans lire la notice ?
  finirait avec trois vis en trop ?
  tuerait une plante en plastique ?
  parlerait à ses plantes ?
  donnerait un nom à son aspirateur ?
  sauterait sur une chaise devant une araignée ?
  partirait en courant en laissant tout le monde derrière ?
  sauverait tout le monde dans un film catastrophe ?
  ouvrirait la porte de la cave dans un film d'horreur ?
  serait le coupable qu'on ne soupçonne jamais ?
  ferait le meilleur détective ?
  avouerait tout après deux minutes d'interrogatoire ?
  deviendrait ami avec son gardien de prison ?
  survivrait avec dix euros pendant un mois ?
  prêterait de l'argent sans jamais le revoir ?
  oublierait de rembourser, mais vraiment sans faire exprès ?
  gagnerait au loto et perdrait le ticket ?
  ouvrirait un restaurant avec un seul plat ?
  inventerait une recette dangereuse ?
  mettrait de la sauce sur absolument tout ?
  mangerait quelque chose tombé par terre ?
  aurait le plus de mal à dire non ?
  s'excuserait auprès d'une porte ?
  aurait le dernier mot contre un avocat ?
  lancerait un débat juste pour s'amuser ?
  bouderait le plus longtemps ?
  pardonnerait le plus vite ?
  se souviendrait de tout, même de ce qu'on voudrait oublier ?
  raconterait la fin d'un film sans prévenir ?
  commenterait tout pendant le film ?
  regarderait une saison entière en une nuit ?
  rirait de sa propre blague avant de la finir ?
  ferait la blague de trop ?
  ferait le meilleur père Noël ?
  offrirait un cadeau qu'on lui avait offert ?
  commencerait ses cadeaux de Noël le 24 au soir ?
  tiendrait ses bonnes résolutions plus d'une semaine ?
  s'inscrirait à la salle de sport pour y aller deux fois ?
  gagnerait un marathon sans s'entraîner ?
  simulerait une blessure pour ne pas courir ?
  ferait le meilleur entraîneur ?
  deviendrait arbitre juste pour avoir un sifflet ?
  aurait le plus de chances d'aller dans l'espace ?
  vomirait dans la fusée ?
  serait un excellent roi du Moyen Âge ?
  se ferait bannir du village ?
  parlerait anglais avec l'accent le plus drôle ?
  se perdrait dans un magasin de meubles ?
  ferait la sieste n'importe où ?
  mettrait dix réveils pour n'en entendre aucun ?
`);

/** « Tu préfères… » : deux choix, la majorité marque. */
export const PREFERE = list(`
  Pouvoir voler, mais seulement à un mètre du sol | Être invisible, mais seulement quand personne ne te regarde
  Avoir toujours trop chaud | Avoir toujours trop froid
  Ne plus jamais manger de fromage | Ne plus jamais manger de chocolat
  Parler toutes les langues | Parler avec les animaux
  Vivre sans musique | Vivre sans films ni séries
  Connaître la date de ta mort | Connaître la cause de ta mort
  Revenir dix ans en arrière | Avancer de dix ans
  Avoir un bouton « pause » | Avoir un bouton « retour »
  Manger des pâtes tous les jours | Ne plus jamais manger de pâtes
  Être célèbre et pauvre | Être riche et inconnu
  Ne plus jamais faire la file | Ne plus jamais être coincé dans les bouchons
  Chanter tout ce que tu dis | Danser partout où tu vas
  Vivre à la mer | Vivre à la montagne
  Perdre ton téléphone | Perdre tes clés pendant un mois
  Te lever à 5 h tous les jours | Te coucher à 20 h tous les jours
  Avoir des mains à la place des pieds | Avoir des pieds à la place des mains
  Voyager dans le passé | Voyager dans le futur
  Un mois sans Internet | Un mois sans eau chaude
  Avoir un éléphant miniature | Avoir un hamster géant
  Toujours dire ce que tu penses | Ne plus jamais pouvoir donner ton avis
  Être le plus drôle de la pièce | Être le plus intelligent de la pièce
  Frites pour toujours | Pizza pour toujours
  Combattre un canard de la taille d'un cheval | Combattre cent chevaux de la taille d'un canard
  Avoir un ami robot | Avoir un ami fantôme
  Travailler quatre longs jours | Travailler cinq petits jours
  Lire dans les pensées | Que personne ne puisse te mentir
  Sentir l'ail toute la journée | Sentir le poisson toute la journée
  Un repas avec une star | Un repas avec un ancêtre
  Vivre dans un château en ruine | Vivre dans un studio tout neuf
  Rire pendant les moments tristes | Pleurer pendant les moments drôles
  Une maison sans fenêtre | Une maison sans porte intérieure
  Été toute l'année | Hiver toute l'année
  Être coincé dans un ascenseur avec ton ex | Avec ton patron
  Gagner 1 000 € maintenant | Gagner 10 000 € dans deux ans
  Ne plus jamais te brosser les dents | Ne plus jamais te laver les cheveux
  Savoir cuisiner comme un chef | Avoir un chef qui cuisine pour toi une fois par semaine
  Vivre un jour dans la peau d'un chat | Vivre un jour dans la peau d'un oiseau
  Porter un costume tous les jours | Porter un pyjama tous les jours
  Être toujours en avance d'une heure | Être toujours en retard de dix minutes
  Perdre un sens au hasard | Perdre un an de souvenirs
  Un an de vacances sans argent | Un an de travail très bien payé
  Avoir une bande-son qui te suit partout | Avoir un narrateur qui raconte ta vie à voix haute
  Marcher sur un Lego chaque matin | Avoir une chaussette mouillée toute la journée
  Partir dans l'espace | Descendre au fond de l'océan
  Ne manger que du sucré | Ne manger que du salé
  Pouvoir arrêter le temps dix secondes | Pouvoir revenir dix secondes en arrière
  Être la meilleure version de toi, mais seul | Être moyen, mais très entouré
  Vivre sans café ni thé | Vivre sans dessert
  Avoir la mémoire parfaite | Pouvoir oublier ce que tu veux
  Dormir dans une maison hantée | Dormir dans une forêt inconnue
  Avoir trois bras | Avoir trois jambes
  Parler toujours en chuchotant | Parler toujours en criant
  Dormir debout | Manger couché
  Vivre sans miroir | Vivre sans montre
  Être réveillé par un coq | Être réveillé par une perceuse
  Un chauffeur pour toute la vie | Un cuisinier pour toute la vie
  Partir en vacances avec tes parents | Partir en vacances avec tes collègues
  Gagner toutes les disputes | Ne plus jamais te disputer
  Connaître la fin de chaque film | Ne jamais connaître la fin d'un film
  Rester coincé dans une attraction | Rester coincé dans un magasin la nuit
  Avoir un chien qui parle | Avoir un chat qui fait le ménage
  Une journée sans téléphone par semaine | Un mois sans téléphone par an
  Manger toujours tiède | Boire toujours tiède
  Porter des chaussures trop petites | Porter des chaussures beaucoup trop grandes
  Éternuer toutes les dix minutes | Avoir le hoquet une heure par jour
  Trouver un billet de 20 € chaque semaine | Trouver 1 000 € une seule fois
  Habiter à côté d'une boulangerie | Habiter à côté d'une plage
  Ne jamais avoir mal au dos | Ne jamais être enrhumé
  Savoir jouer de tous les instruments | Savoir pratiquer tous les sports
  Être le chef d'une petite équipe | Être l'adjoint d'une grande star
  Recevoir des visites surprises tous les jours | Ne plus jamais avoir de visite
  Vivre au temps des chevaliers | Vivre au temps des pharaons
  Dormir une nuit dans un musée | Dormir une nuit dans un zoo
  Une pluie de croquettes | Une pluie de chaussettes
  Un sac à dos volant | Une voiture sous-marine
  Parler uniquement en rimes | Parler uniquement en questions
  Revivre ta plus belle journée | Effacer ta pire journée
  Avoir toujours le bon mot | Avoir toujours le bon vêtement
  Un café avec ton toi de 10 ans | Un café avec ton toi de 80 ans
  Ne plus jamais porter de sac | Ne plus jamais faire la vaisselle
  Passer Noël à la plage | Passer l'été sous la neige
  Une barbe qui pousse en une heure | Des cheveux qui changent de couleur avec ton humeur
  Perdre à tous les jeux | Gagner, mais toujours contre des enfants
  Marcher pieds nus partout | Porter des gants tout le temps
  Savoir toujours l'heure exacte | Savoir toujours où est le nord
  Un grand mariage raté | Un petit mariage parfait, mais oublié par tous
  Être suivi partout par un canard | Être suivi partout par une fanfare
  Te téléporter, mais arriver sans chaussures | Voler, mais à la vitesse d'un vélo
  Manger la même soupe toute l'année | Manger un plat inconnu chaque jour
  Connaître tous les ragots | Ne jamais être le sujet d'un ragot
  Un voisin qui chante faux | Un voisin qui cuisine du poisson
  Ne plus jamais attendre un colis | Ne plus jamais chercher une place de parking
  Être très fort cinq minutes par jour | Être très rapide cinq minutes par jour
  Une semaine dans le noir | Une semaine sans dormir dans un lit
  Lire un seul livre toute ta vie | Écouter une seule chanson toute ta vie
  Monter tous les escaliers à reculons | Ouvrir toutes les portes avec le coude
  Rencontrer un extraterrestre | Rencontrer un dinosaure
  Que tes blagues fassent toujours rire | Que tes conseils soient toujours suivis
  Travailler la nuit, payé double | Travailler le jour, payé normalement
  Avoir la voix d'un dessin animé | Avoir la démarche d'un pingouin
`).map((l) => l.split('|').map((x) => x.trim()));

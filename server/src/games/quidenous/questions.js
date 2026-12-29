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
`).map((l) => l.split('|').map((x) => x.trim()));

/**
 * Faits insolites du jeu de bluff. Une ligne : texte avec ___ | bonne réponse | trois fausses pistes séparées par « ; »
 * Les fausses pistes complètent les propositions quand il y a peu de joueurs.
 * Variantes acceptées comme « vraie réponse » (refusées comme bluff) : après un quatrième |
 */
const RAW = `
En Suisse, la loi interdit de posséder un seul ___, car il se sentirait trop seul.|cochon d'Inde|poisson rouge;lapin nain;perroquet|cochons d'Inde;cobaye
L'animal national de l'Écosse est ___.|la licorne|le dragon;le mouton noir;le phoque
En 1932, l'armée australienne a mené, et perdu, une « guerre » contre des ___.|émeus|kangourous;lapins;crocodiles|émeu;emeus
Les excréments du wombat ont la forme de ___.|cubes|cœurs;spirales;étoiles|cube;dés
À sa création, en 1889, Nintendo vendait des ___.|cartes à jouer|cerfs-volants;nouilles instantanées;montres|cartes;jeux de cartes
Les cendres de l'inventeur de la boîte de Pringles reposent en partie dans ___.|une boîte de Pringles|une fusée;un sac de pommes de terre;un distributeur automatique|boîte de Pringles;une boite de chips
Dans les années 1830, aux États-Unis, on vendait le ketchup comme ___.|médicament|maquillage;peinture;produit pour cirer les chaussures|un médicament;remède
La guerre la plus courte de l'histoire, entre le Royaume-Uni et Zanzibar, a duré moins ___.|d'une heure|d'une journée;d'une semaine;de dix secondes|une heure;de 45 minutes
En 1947, des ingénieurs ont trouvé un vrai « bug » coincé dans leur ordinateur : c'était ___.|un papillon de nuit|un cafard;une souris;une araignée|papillon;une mite
Dans la Rome antique, on lavait le linge avec ___.|de l'urine|du vin;du lait d'ânesse;du sable du Nil|urine;pipi
En 1386, à Falaise, un tribunal a condamné à mort pour meurtre ___.|une truie|un épouvantail;une horloge;un âne|un cochon;cochon;porc
En 1518, à Strasbourg, des centaines d'habitants ont été pris d'une épidémie de ___.|danse|fou rire;hoquet;sommeil|danses
En 2006, des scientifiques ont ramené par hasard un animal vieux de 507 ans : ___.|une palourde|une tortue;un homard;une carpe|un coquillage;palourde
Au zoo d'Édimbourg, un manchot porte le grade de ___ de la garde royale norvégienne.|général|cuisinier;tambour-major;parachutiste|major général
Pendant des années, la ville de Talkeetna, en Alaska, a eu comme maire honoraire ___.|un chat|un élan;un bonhomme de neige;une bouteille de whisky|chat
Pendant des décennies, le Canada et le Danemark se sont disputé une île déserte en y laissant chacun son tour un drapeau et ___.|une bouteille d'alcool|une carte postale;un nain de jardin;un sandwich|bouteille;whisky;une bouteille de whisky;de l'alcool
L'île japonaise d'Ōkunoshima est connue pour ses centaines de ___ en liberté.|lapins|singes;tortues;robots|lapin
L'œil de l'autruche est plus gros que ___.|son cerveau|son cœur;son œuf;son bec|cerveau
Une pieuvre possède trois ___.|cœurs|cerveaux;langues;estomacs|coeur
Le mot « robot » vient d'un mot tchèque qui veut dire ___.|travail forcé|homme de fer;petit frère;machine à café|corvée;esclave
Le papier bulle a été inventé pour servir de ___.|papier peint|matelas;gilet de sauvetage;rideau de douche
La pâte à modeler Play-Doh servait au départ à ___.|nettoyer le papier peint|boucher les fuites;soigner les brûlures;coller les timbres|nettoyer les murs;nettoyer
Le nom « frisbee » vient d'une entreprise américaine qui vendait des ___.|tartes|chapeaux;assiettes;roues de vélo|gâteaux;tarte
L'idée du four à micro-ondes est née quand ___ a fondu dans la poche d'un ingénieur.|une barre chocolatée|une bougie;un stylo;une glace|du chocolat;chocolat
La colle des Post-it vient d'une tentative ratée de créer une colle ___.|très puissante|comestible;pour dentiers;invisible|forte;très forte;ultra forte;super forte
En 1971, sur la Lune, l'astronaute Alan Shepard a joué ___.|au golf|aux échecs;au frisbee;de l'harmonica|golf
Le drapeau du Mozambique est orné ___.|d'un fusil d'assaut|d'un éléphant à parapluie;d'une ancre;d'une calculatrice|kalachnikov;une kalachnikov;d'une arme;fusil
Au Royaume-Uni, le souverain peut réclamer la propriété de tous les ___ sauvages en eaux libres.|cygnes|canards;renards;écureuils|cygne
Depuis 1992, il est interdit de vendre ___ à Singapour.|du chewing-gum|des parapluies jaunes;des poupées;du dentifrice à la fraise|chewing-gum;des chewing-gums
Au Svalbard, dans le grand Nord, il est recommandé de quitter la ville avec ___.|un fusil|un miroir;une cloche;un pot de miel|une arme;fusil
En Islande, une application permet de vérifier que la personne qui te plaît n'est pas ___.|de ta famille|un elfe;recherchée par la police;un touriste|ton cousin;ta cousine;un cousin
Le vainqueur du championnat du monde de porter d'épouse gagne le poids de sa partenaire en ___.|bière|pommes de terre;chocolat;pièces de monnaie|bières
Chaque année en Angleterre, des dizaines de personnes dévalent une colline en courant après ___.|un fromage|une citrouille;un tonneau de bière;une baignoire|une meule de fromage;fromage
Pendant le carnaval d'Ivrée, en Italie, les habitants se battent à coups ___.|d'oranges|de spaghettis;d'oreillers;de tomates|oranges
Chaque année, la ville de Lopburi, en Thaïlande, offre un immense banquet aux ___.|singes|chiens errants;éléphants;fantômes|singe
La marque Lego fabrique plus de ___ que n'importe quelle autre entreprise au monde.|pneus|boutons;cubes de glace;fenêtres|roues;pneu
Le papillon goûte sa nourriture avec ___.|ses pattes|ses ailes;ses antennes;ses yeux|pattes;ses pieds
Chaque dauphin possède ___ que les autres utilisent pour l'appeler.|un nom|une odeur;une couleur;un numéro de nage|un sifflement;prénom;un prénom
Quand on les chatouille, les rats ___.|rient|s'endorment;changent de couleur;éternuent|rigolent
Un crocodile est incapable de ___.|tirer la langue|cligner des yeux;nager en arrière;bâiller
L'étoile de mer vit très bien sans ___.|cerveau|eau;bouche;lumière|cerveaux
D'après un récit de l'époque, Napoléon a dû fuir un jour une attaque de ___.|lapins|poules;abeilles;moutons|lapin
L'astronome Tycho Brahe avait ___ apprivoisé, mort en tombant dans l'escalier après avoir trop bu.|un élan|un ours;un paon;un corbeau|élan;cerf;un cerf
À Paris, en 1969, Salvador Dalí s'est promené en tenant en laisse ___.|un tamanoir|un homard;un crocodile;une chaise|un fourmilier;fourmilier
Quand il étudiait à Cambridge, le poète Lord Byron avait comme animal de compagnie ___.|un ours|un serpent;un aigle;une vache|ours
Albert Einstein détestait porter ___.|des chaussettes|des lunettes;des chapeaux;des montres|chaussettes
Quand la Joconde a été volée, en 1911, la police a interrogé ___.|Pablo Picasso|Marie Curie;Gustave Eiffel;Charlie Chaplin|Picasso
En 1974, le premier article vendu avec un code-barres était ___.|un paquet de chewing-gums|une boîte de soupe;un rouleau de papier toilette;une canette de cola|chewing-gum;des chewing-gums
Le premier objet vendu sur eBay était ___.|un pointeur laser cassé|une dent de lait;un grille-pain;une collection de timbres|pointeur laser;un laser
La toute première vidéo publiée sur YouTube a été tournée ___.|au zoo|dans une cuisine;aux toilettes;dans un bus|zoo;dans un zoo
Le premier SMS de l'histoire, en 1992, disait : « ___ ».|Joyeux Noël|Tu es où ?;Bonjour maman;Ceci est un test|merry christmas
En 1783, les premiers passagers d'une montgolfière étaient un mouton, un coq et ___.|un canard|un chat;un pâtissier;une tortue|canard
Les premiers animaux envoyés dans l'espace étaient des ___.|mouches|grenouilles;escargots;hamsters|mouches à fruits;mouche;drosophiles
De 1912 à 1948, on pouvait gagner une médaille olympique en ___.|peinture|cuisine;échecs;ronflement|art;sculpture;architecture;musique
Jusqu'en 1920, ___ était une épreuve des Jeux olympiques.|le tir à la corde|la course en sac;le bras de fer;le lancer de botte|tir à la corde
Une médaille d'or olympique est faite surtout ___.|d'argent|de cuivre;de plomb doré;de verre|argent
Manneken-Pis possède plus de mille ___.|costumes|fans en Chine;clés;cousins|vêtements;tenues
À Baarle, la frontière entre la Belgique et les Pays-Bas traverse ___.|des maisons|une piscine;un aquarium géant;un arbre creux|maisons;une maison;des cafés
Au Japon, beaucoup de familles fêtent Noël en mangeant ___.|du poulet KFC|des sushis bleus;des crêpes;une dinde en glace|KFC;poulet frit;du KFC
Au Japon, on vend des pastèques ___.|carrées|bleues;sans peau;musicales|cubiques;cubes
En Inde, le temple de Karni Mata abrite des milliers de ___ sacrés.|rats|paons;serpents;perroquets|rat
En Australie, le lac Hillier est naturellement ___.|rose|transparent;pétillant;noir|rose bonbon
En 1919, une vague géante de ___ a ravagé un quartier de Boston.|mélasse|lait;peinture;ketchup|sirop;melasse
En 1814, un quartier de Londres a été inondé par ___.|de la bière|du thé;de l'encre;de la soupe|bière
Le Canada garde une réserve stratégique de ___.|sirop d'érable|crosses de hockey;pelles à neige;beurre salé|sirop
La plupart des pandas des zoos du monde sont ___ par la Chine.|loués|teints;baptisés;assurés|prêtés;prêtés contre de l'argent
La Suisse possède assez de ___ pour toute sa population.|abris antiatomiques|fondue;vaches;coffres-forts|bunkers;abris
Au Vatican, un distributeur de billets propose ses instructions en ___.|latin|hiéroglyphes;chanson;morse
La coulrophobie est la peur des ___.|clowns|couleurs;couloirs;coulommiers|clown
L'arachibutyrophobie est la peur que ___ reste collé au palais.|le beurre de cacahuète|une araignée;un cheveu;une pièce|beurre de cacahuète;beurre de cacahuètes
Cléopâtre a vécu plus près dans le temps ___ que de la construction de la grande pyramide.|des premiers pas sur la Lune|des dinosaures;de l'invention du feu;de la chute de Troie|de la Lune;du premier homme sur la Lune
L'université d'Oxford est plus ancienne que ___.|l'Empire aztèque|la ville de Rome;le vin;la tour de Babel|les Aztèques;empire aztèque
La dernière exécution à la guillotine en France a eu lieu la même année que la sortie ___.|de Star Wars|du premier téléphone;de Blanche-Neige;du Titanic|Star Wars;la Guerre des étoiles
Quand on a construit les pyramides d'Égypte, il existait encore des ___.|mammouths|dinosaures;dragons de mer;hommes de Neandertal|mammouth
Les requins existaient déjà avant ___.|les arbres|l'eau salée;la Lune;les volcans|arbres
Au XXe siècle, un poulet américain nommé Mike a vécu dix-huit mois sans ___.|tête|plumes;pattes;dormir|sa tête
En 1963, la France a envoyé dans l'espace ___.|une chatte|un camembert;une grenouille;un accordéon|un chat;chat
Pendant la Première Guerre mondiale, un ___ nommé Cher Ami a été décoré pour avoir sauvé des soldats.|pigeon|chien;âne;boulanger|pigeon voyageur
Pendant la Seconde Guerre mondiale, l'armée polonaise comptait un soldat nommé Wojtek, qui était ___.|un ours|un enfant;un perroquet;un magicien|ours
En Afrique du Sud, dans les années 1880, une gare a employé comme aiguilleur ___.|un babouin|un aveugle;un chien;un fantôme|un singe;singe
Au XVIIIe siècle, en Angleterre, on pouvait louer ___ pour impressionner ses invités.|un ananas|un paon;un tableau vivant;un tigre|ananas
Les loutres de mer se tiennent souvent ___ en dormant.|par la patte|la tête en bas;sur un rocher chauffé;dos à dos|la main;les mains;la patte
Le poète Gérard de Nerval, dit-on, promenait dans Paris ___ au bout d'un ruban.|un homard|une tortue;un canard;un fromage|homard
Le cœur de la crevette se trouve dans ___.|sa tête|sa queue;ses pattes;son dos|la tête;tête
Une journée sur Vénus dure plus longtemps que ___.|son année|une vie humaine;sa nuit;l'âge de la Lune|une année;une année sur Vénus
Les empreintes digitales ___ ressemblent tellement aux nôtres qu'on peut les confondre.|du koala|du chat;de la grenouille;du raton laveur|koala;des koalas
À Oymyakon, en Russie, un des villages les plus froids du monde, l'école ne ferme que si la température descend sous ___.|−52 °C|0 °C;−15 °C;−90 °C|-52;-50;-55
Les fourmis respirent sans ___.|poumons|air;bouger;bouche|poumon
La fraise n'est pas une baie, mais ___ en est une.|la banane|la noix;la carotte;la pomme|banane;tomate;la tomate;pastèque
Au carnaval de Binche, les Gilles lancent à la foule des ___.|oranges|gaufres;pièces en chocolat;chaussettes|orange
`;

export const FACTS = RAW.trim().split('\n').map((l, i) => {
  const [text, answer, decoys, also = ''] = l.split('|').map((x) => x.trim());
  return { id: `f${i}`, text, answer, decoys: decoys.split(';').map((x) => x.trim()), also: also.split(';').map((x) => x.trim()).filter(Boolean) };
});

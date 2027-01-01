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
La guerre la plus courte de l'histoire, entre le Royaume-Uni et Zanzibar, a duré environ ___.|quarante minutes|une journée entière;trois semaines;dix secondes|38 minutes;40 minutes;45 minutes;une heure;trente-huit minutes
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
Le papillon goûte sa nourriture avec ___.|ses pattes|ses ailes;son ventre;ses yeux|pattes;ses pieds
Chaque dauphin possède ___ que les autres utilisent pour l'appeler.|un nom|une odeur;une couleur;un numéro de nage|un sifflement;prénom;un prénom
Quand on les chatouille, les rats ___.|rient|s'endorment;changent de couleur;éternuent|rigolent
Un crocodile est incapable de ___.|tirer la langue|cligner des yeux;dormir la nuit;fermer la bouche
L'étoile de mer vit très bien sans ___.|cerveau|eau;bouche;estomac|cerveaux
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
Manneken-Pis possède plus de mille ___.|costumes|parapluies;clés;cousins|vêtements;tenues
À Baarle, la frontière entre la Belgique et les Pays-Bas traverse ___.|des maisons|une piscine;un aquarium géant;un arbre creux|maisons;une maison;des cafés
Au Japon, beaucoup de familles fêtent Noël en mangeant ___.|du poulet KFC|des sushis bleus;des crêpes;une dinde en glace|KFC;poulet frit;du KFC
Au Japon, on vend des pastèques ___.|carrées|bleues;sans peau;musicales|cubiques;cubes
En Inde, le temple de Karni Mata abrite des milliers de ___ sacrés.|rats|paons;serpents;perroquets|rat
En Australie, le lac Hillier est naturellement ___.|rose|transparent;pétillant;noir|rose bonbon
En 1919, une vague géante de ___ a ravagé un quartier de Boston.|mélasse|lait;peinture;ketchup|sirop;melasse
En 1814, un quartier de Londres a été inondé par ___.|de la bière|du thé;de l'encre;de la soupe|bière
Le Canada garde une réserve stratégique de ___.|sirop d'érable|crosses de hockey;pelles à neige;beurre salé|sirop
La plupart des pandas des zoos du monde sont ___ par la Chine.|loués|teints;dressés;filmés en secret|prêtés;prêtés contre de l'argent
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
Une journée sur Vénus dure plus longtemps que ___.|son année|une vie humaine;un siècle;un voyage vers Mars|une année;une année sur Vénus
Les empreintes digitales ___ ressemblent tellement aux nôtres qu'on peut les confondre.|du koala|du chat;de la grenouille;du raton laveur|koala;des koalas
À Oymyakon, en Russie, un des villages les plus froids du monde, l'école ne ferme que si la température descend sous ___.|−52 °C|0 °C;−15 °C;−90 °C|-52;-50;-55
Les fourmis respirent sans ___.|poumons|air;antennes;oxygène|poumon
La fraise n'est pas une baie, mais ___ en est une.|la banane|la noix;la carotte;la pomme|banane;tomate;la tomate;pastèque
Au carnaval de Binche, les Gilles lancent à la foule des ___.|oranges|gaufres;pièces en chocolat;chaussettes|orange
Bien fermé dans son pot, ___ ne périme pratiquement jamais.|le miel|le ketchup;le beurre;la mayonnaise
La pieuvre a trois ___.|cœurs|bouches;estomacs;queues|cœur
Le sang de la pieuvre est ___.|bleu|vert;transparent;noir|bleue
La langue de la baleine bleue pèse presque autant qu'___.|un éléphant|un vélo;une maison;un avion de ligne|éléphant
Quand ils naissent, les flamants roses sont ___.|gris|bleus;dorés;transparents|blancs;gris clair
Environ une fois par semaine, le paresseux descend de son arbre pour ___.|faire ses besoins|prendre un bain;chanter;changer de quartier|aller aux toilettes;faire caca;faire pipi
Chez les hippocampes, c'est ___ qui porte les bébés.|le mâle|la grand-mère;l'aîné;la voisine|le père;papa;le papa
La girafe a dans le cou le même nombre ___ que nous : sept.|de vertèbres|de muscles;de cordes vocales;de veines|vertèbres;d'os
Des chercheurs ont montré que les vaches ont ___.|des meilleures amies|le sens de l'humour;une chanson préférée;peur des chapeaux|une meilleure amie;meilleures amies;des amies;des amis
Les manchots papous offrent ___ pour séduire leur partenaire.|un caillou|un poisson;une plume;un coquillage|une pierre;un galet;des cailloux
Les dauphins dorment en gardant ___ éveillée.|la moitié du cerveau|une nageoire;la mâchoire;la queue|moitié du cerveau;une moitié du cerveau
Les yeux de l'autruche sont plus gros que ___.|son cerveau|ses œufs;sa tête;des melons|cerveau
Contrairement à nous, le chat ne sent pas le goût ___.|sucré|salé;du poisson;amer|du sucre;sucre
Une corneille peut se souvenir pendant des années ___.|d'un visage humain|d'une chanson;d'une marque de voiture;d'un prénom|d'un visage;des visages;de ton visage
Pour indiquer aux autres où sont les fleurs, les abeilles ___.|dansent|chantent;dessinent;font la queue|font une danse;danse
La méduse Turritopsis est célèbre, car elle est capable de ___.|rajeunir|chanter;voler;compter jusqu'à dix|redevenir jeune;vivre éternellement;ne jamais mourir
Certaines fourmis élèvent des ___, un peu comme des vaches.|pucerons|escargots;chenilles;abeilles|puceron
Des chercheurs japonais ont appris à des ___ à reconnaître les tableaux de Monet et de Picasso.|pigeons|souris;poissons rouges;chèvres|pigeon
Le koala peut dormir jusqu'à ___ par jour.|vingt heures|dix minutes;quatre heures;quarante-cinq minutes|20 heures;20h;18 heures;22 heures
En 1948, dans l'Idaho, on a déménagé des castors ___.|en parachute|en limousine;à dos d'âne;par la poste|parachute;avec des parachutes
Dans les années 1960, la CIA a dépensé une fortune pour transformer ___ en espion.|un chat|un écureuil;une mouche;un chêne|chat;des chats
En 1913, aux États-Unis, des parents ont envoyé ___ par la poste.|leur bébé|leur piano;leur vache;leur maison|leur enfant;un bébé;leur fils;un enfant
Pendant près de vingt ans, le maire d'honneur de Talkeetna, en Alaska, était ___.|un chat|un élan;un enfant de six ans;une statue|chat
Au zoo d'Édimbourg, un manchot a été nommé ___ de la garde royale de Norvège.|général|cuisinier;trompettiste;coiffeur|major général;colonel;brigadier
On raconte que l'empereur Caligula voulait nommer consul ___.|son cheval|son cuisinier;son lion;son barbier|cheval
L'empereur romain Vespasien a créé un impôt sur ___.|l'urine|les miroirs;le rire;les sandales|urine;les toilettes;le pipi
Certains Romains de l'Antiquité se lavaient les dents avec ___.|de l'urine|de la cendre de lion;du vin glacé;des orties|urine;du pipi
Le tsar Pierre le Grand faisait payer un impôt à ceux qui portaient ___.|la barbe|des lunettes;un chapeau;des bottes rouges|barbe;une barbe
En Angleterre, une ancienne taxe sur ___ a poussé des gens à les murer.|les fenêtres|les portes;les balcons;les caves|fenêtres
Chez les Égyptiens de l'Antiquité, quand le chat de la maison mourait, on se rasait ___.|les sourcils|les jambes;le crâne en croix;un seul bras|sourcils
Au Moyen Âge, il arrivait que ___ soient jugés au tribunal.|des cochons|des fantômes;des arbres;des violons|cochons;des animaux;animaux;des porcs
Le roi de France Charles VI croyait qu'il était ___.|en verre|un chat;invisible;un fantôme|verre;fait de verre;de verre
En 1830, Louis XIX a été roi de France pendant environ ___.|vingt minutes|vingt ans;un mois;trois jours|20 minutes
Mozart a organisé un enterrement pour ___.|son oiseau|son piano;son chien;sa perruque|un oiseau;son étourneau;un étourneau;son canari
On raconte que Beethoven comptait exactement soixante ___ pour préparer son café.|grains|pas;secondes;cuillères|grains de café
Pour s'obliger à écrire, Victor Hugo, dit-on, se faisait confisquer ___.|ses vêtements|ses lunettes;sa perruque;son lit|vêtements;ses habits
En 1925, un escroc a réussi à vendre ___ à un ferrailleur.|la tour Eiffel|l'Arc de triomphe;un faux sous-marin;la statue de la Liberté|tour Eiffel
Au départ, la tour Eiffel devait être ___ au bout de vingt ans.|démontée|peinte en rose;déplacée à Lyon;transformée en hôtel|détruite;démolie;enlevée
La tour Eiffel grandit d'une quinzaine de centimètres ___.|en été|la nuit;quand il pleut;tous les dix ans|l'été;quand il fait chaud;avec la chaleur
En 1966, la Coupe du monde de football, volée, a été retrouvée par ___.|un chien|un facteur;une religieuse;un plongeur|chien
Au marathon des Jeux de 1904, un coureur a fait une partie du trajet ___.|en voiture|à cheval;en train;sur les épaules d'un ami|voiture;dans une voiture
Le plus long match de tennis de l'histoire a duré environ ___.|onze heures|quatre heures;deux semaines;vingt-sept heures|11 heures;11h
Le vainqueur du premier Tour de France, en 1903, était surnommé « ___ ».|le petit ramoneur|le grand moustachu;la locomotive;le facteur|ramoneur;le ramoneur
Avant l'invention de la gomme, on effaçait le crayon avec ___.|de la mie de pain|du vinaigre;une plume d'oie;de la salive|du pain;mie de pain;pain
Chez les Aztèques, les fèves de cacao servaient aussi ___.|de monnaie|de billes;de bijoux de mariage;de savon|monnaie;d'argent;à payer
À l'origine, en 1886, le Coca-Cola se vendait ___.|en pharmacie|au cinéma;à l'école;chez le coiffeur|pharmacie;à la pharmacie;dans une pharmacie;dans les pharmacies
Le Frisbee doit son nom à une marque de ___.|tartes|chaussures;chapeaux;savons|tarte;gâteaux
La pâte à modeler Play-Doh servait d'abord à nettoyer ___.|le papier peint|les dents des chevaux;les bijoux;les fusils|papier peint;les murs
Le papier bulle a été inventé au départ pour servir de ___.|papier peint|matelas;rideau de douche;manteau|tapisserie;tapisserie murale
Avant ses voitures de sport, Lamborghini fabriquait des ___.|tracteurs|grille-pain;bateaux;machines à coudre|tracteur
Bien avant les téléphones, Nokia fabriquait du ___.|papier|savon;parfum;fromage|papier toilette;caoutchouc
À ses débuts, en 1938, Samsung vendait ___.|du poisson séché|des parapluies;des pianos;des poupées|poisson séché;du poisson;des nouilles
Au départ, les lettres géantes de Hollywood étaient une publicité pour ___.|des maisons à vendre|une marque de dentifrice;un cirque;un film muet|des maisons;un quartier;un lotissement;de l'immobilier
Le guide qui donne des étoiles aux restaurants a été créé par une marque de ___.|pneus|fourchettes;vin;fours|pneu;pneumatiques
Le livre des records Guinness a été lancé par une marque de ___.|bière|montres;chaussures;céréales|bières
La salade César a été inventée ___.|au Mexique|à Rome;au Québec;sur un bateau|Mexique;à Tijuana
La pizza hawaïenne a été inventée ___.|au Canada|à Hawaï;au Japon;à Naples|Canada
L'ancêtre du croissant ne vient pas de France, mais ___.|d'Autriche|de Turquie;du Portugal;d'Italie|Autriche;de Vienne
La toute première webcam de l'histoire servait à surveiller ___.|une cafetière|un parking;un professeur;un hamster|la cafetière;une machine à café;du café;le café
Le mot « robot » vient d'un mot tchèque qui parle de ___.|travail forcé|ferraille;poupée;cauchemar|corvée;travail;esclavage
L'inventeur du téléphone aurait voulu qu'on réponde « ___ » en décrochant.|Ahoy|Présent;Qui va là;Je vous écoute, patron|ahoi
Le mot « schtroumpf » est né à table, quand Peyo cherchait le mot ___.|salière|fourchette;moutarde;serviette|sel;la salière
Pendant la Seconde Guerre mondiale, les Britanniques ont fait croire que leurs pilotes voyaient la nuit grâce aux ___.|carottes|myrtilles;étoiles;chouettes|carotte
En langue écossaise, il existe plus de quatre cents mots pour parler de ___.|la neige|la pluie;la bière;la boue|neige
Le vol commercial le plus court du monde, en Écosse, dure environ ___.|deux minutes|vingt minutes;une heure;dix secondes|2 minutes;une minute;1 minute;90 secondes
Le drapeau du Népal a une forme unique : il est fait de deux ___.|triangles|cercles;cœurs;losanges|triangle
Chaque année, en Finlande, on organise des championnats de lancer de ___.|téléphone portable|renne en peluche;crêpe;pull mouillé|téléphone;portable;téléphones
À Oulu, en Finlande, se tient chaque année le championnat du monde de ___.|guitare imaginaire|silence;sieste;bonhomme de neige|air guitar;guitare invisible;fausse guitare
À Florence, de petites fenêtres dans les murs servent depuis des siècles à vendre ___.|du vin|du parfum;des poèmes;des œufs|vin
Au Danemark, si tu es encore célibataire à 25 ans, tes amis te couvrent ___.|de cannelle|de moutarde;de confettis;de farine|cannelle
Au Danemark, la nuit du Nouvel An, on casse ___ devant la porte de ses amis.|des assiettes|des œufs;des miroirs;des parapluies|assiettes;de la vaisselle;vaisselle
En Espagne, à minuit au Nouvel An, il faut avaler douze ___.|grains de raisin|huîtres;olives;biscuits|raisins;raisin
À Gävle, en Suède, chaque hiver, quelqu'un essaie de brûler ___.|une chèvre géante en paille|le sapin du maire;un bonhomme de neige;un traîneau|une chèvre;la chèvre;une chèvre en paille;une chèvre géante
En Catalogne, on cache dans la crèche de Noël un petit personnage qui ___.|fait caca|dort;joue au football;vole un cadeau|fait ses besoins;fait pipi
Au Japon, une compagnie s'est excusée publiquement, car un de ses trains était parti ___.|vingt secondes trop tôt|sans le chauffeur;avec un cerf à bord;dans le mauvais sens|20 secondes trop tôt;trop tôt;en avance;20 secondes en avance
L'île japonaise d'Okunoshima est envahie par des ___.|lapins|tortues;perruches;renards|lapin
Aux Bahamas, on peut se baigner avec des ___ sauvages.|cochons|vaches;girafes;kangourous|cochon;porcs
Aux Canaries, sur l'île de La Gomera, on se parle d'une montagne à l'autre ___.|en sifflant|avec des miroirs;en tapant du pied;avec des tambours|sifflant;en sifflet;avec des sifflets
L'alphabet hawaïen n'a que ___ lettres.|treize|quatre;vingt-quatre;dix-neuf|13;douze;12
En Éthiopie, l'année compte ___ mois.|treize|dix;quinze;vingt|13
En France, avec l'accord du président, on peut épouser ___.|une personne décédée|un robot;son jumeau;un personnage de roman|un mort;une morte;un défunt;une personne morte
En 2010 et 2011, la Belgique est restée ___ sans gouvernement.|541 jours|trois jours;douze ans;deux semaines|un an et demi;18 mois;540 jours;plus d'un an;500 jours
À Bruxelles, l'Atomium représente ___, en beaucoup plus grand.|un cristal de fer|une bulle de bière;un flocon de neige;une planète|du fer;un atome;un atome de fer;une molécule;une molécule de fer
À Oostduinkerke, en Belgique, des pêcheurs ramassent encore les crevettes ___.|à cheval|à vélo;en parapente;avec des chiens|cheval;avec des chevaux;sur des chevaux
Chaque 15 août, à Dinant, en Belgique, on fait la course sur la Meuse en ___.|baignoire|tonneau;matelas;poubelle|baignoires
À Bruxelles, Manneken-Pis a une petite sœur, et aussi ___.|un chien|un perroquet;un grand-père;un jumeau|chien;un chien qui fait pipi
Les scientifiques pensent que sur Saturne, il pleut ___.|des diamants|de la limonade;des plumes;du sable|diamants;diamant
Saturne est si peu dense que, posée sur un océan géant, elle ___.|flotterait|fondrait;exploserait;rebondirait|flotte;pourrait flotter
D'après des astronautes, l'espace sent ___.|le steak grillé|la vanille;le poisson;le linge propre|le métal;la viande grillée;le brûlé;steak;le barbecue;la viande
L'endroit de l'océan le plus éloigné de toute terre sert de cimetière ___.|de vaisseaux spatiaux|de baleines;de pirates;de pianos|vaisseaux spatiaux;de satellites;satellites;de stations spatiales;de fusées
Il y a plus ___ sur Terre que d'étoiles dans notre galaxie.|d'arbres|d'éléphants;de voitures;de chats|arbres
Le plus grand désert du monde, c'est ___.|l'Antarctique|le Sahara;le désert de Gobi;l'Australie|Antarctique
Pour construire la Grande Muraille de Chine, on a mis dans le mortier ___.|du riz gluant|du lait de yak;du miel;des cheveux|du riz;riz gluant;riz
`;

export const FACTS = RAW.trim().split('\n').map((l, i) => {
  const [text, answer, decoys, also = ''] = l.replace(/« /g, '«\u00a0').replace(/ ([»?!:])/g, '\u00a0$1').split('|').map((x) => x.trim());
  return { id: `f${i}`, text, answer, decoys: decoys.split(';').map((x) => x.trim()), also: also.split(';').map((x) => x.trim()).filter(Boolean) };
});

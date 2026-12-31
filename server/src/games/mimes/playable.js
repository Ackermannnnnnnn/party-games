import { cardsFor } from './words.js';
import { ofKind } from '../kit/settings.js';

/** Ce qui se joue bien dans chaque manche : on ne mime pas « Atomium », on ne fait pas deviner une action entière en un mot. */
const MODE_CATEGORIES = {
  decrire: ['actions', 'animaux', 'metiers', 'ecran', 'gens', 'objets', 'manger', 'sports', 'lieux'],
  mot: ['animaux', 'metiers', 'ecran', 'gens', 'objets', 'manger', 'sports', 'lieux'],
  mime: ['actions', 'animaux', 'metiers', 'sports', 'objets'],
  bruit: ['actions', 'animaux', 'metiers', 'objets'],
  statue: ['actions', 'animaux', 'metiers', 'sports'],
};

/** Impossible (ou presque) à mimer. */
const NO_MIME = new Set(`Antilope|Belette|Bison|Blaireau|Bouc|Bœuf|Bousier|Buffle|Castor|Cerf|Chacal|Chevreuil|Cigogne|Cochon d'Inde|Coccinelle|Colombe|Corbeau|Dinde|Dromadaire|Élan|Étoile de mer|Faisan|Faucon|Fouine|Frelon|Gazelle|Guépard|Hamster|Hippocampe|Hyène|Iguane|Jaguar|Koala|Lama|Lémurien|Léopard|Libellule|Loutre|Lynx|Mammouth|Mangouste|Marmotte|Moineau|Morse|Mouette|Moustique tigre|Mule|Oie|Orang-outan|Ornithorynque|Orque|Ours polaire|Pélican|Phacochère|Poney|Puma|Raie|Raton laveur|Renne|Sanglier|Suricate|Tatou|Truite|Vautour|Yack|Zèbre|Panda|Caméléon|Crevette|Poussin|Homard|
Agent immobilier|Apiculteur|Architecte|Archéologue|Avocat|Bijoutier|Carreleur|Concierge|Cordonnier|Couvreur|Croque-mort|Douanier|Esthéticienne|Fleuriste|Garde du corps|Gardien de prison|Gardien de zoo|Grutier|Horloger|Influenceur|Informaticien|Journaliste|Kinésithérapeute|Majordome|Menuisier|Mineur|Moniteur d'auto-école|Notaire|Opticien|Orthophoniste|Ouvreuse de cinéma|Paysagiste|Pharmacien|Poissonnier|Professeur de sport|Psychologue|Réalisateur|Sage-femme|Serrurier|Soudeur|Standardiste|Steward|Tailleur|Traducteur|Vigneron|Youtubeur|Vendeur de glaces|Livreur de pizzas|
Accrobranche|Apnée|Beach-volley|Biathlon|BMX|Bobsleigh|CrossFit|Cricket|Croquet|Décathlon|Deltaplane|Jeux vidéo|Jiu-jitsu|Kitesurf|Laser game|Marche nordique|Moto-cross|Nunchaku|Origami|Padel|Pelote basque|Pilates|Puzzle|Quad|Rafting|Spéléologie|Squash|Taekwondo|Trail|Triathlon|Yoga du rire|Course d'obstacles|Danse orientale|Pêche au gros|Paintball|Poterie|Jet-ski|Volley-ball|Tennis de table|Football américain|Aérobic|Water-polo|Babyfoot|Flipper|
Agrafeuse|Antivol|Attrape-rêves|Bague|Baignoire|Balance|Berceau|Boussole|Cadenas|Calculatrice|Canapé|Casque audio|Ceinture|Chaise roulante|Chandelier|Chargeur de téléphone|Chaussettes trouées|Cintre|Clé USB|Coffre-fort|Couette|Couronne|Couteau suisse|Décapsuleur|Détecteur de fumée|Drone|Enclume|Enveloppe|Escabeau|Extincteur|Feu rouge|Frigo|Globe terrestre|Gomme|Grille-pain|Guirlande|Imprimante|Kaléidoscope|Lampe de poche|Lit superposé|Lustre|Machine à café|Machine à laver|Matelas gonflable|Masque de plongée|Métronome|Micro-ondes|Montgolfière|Moustiquaire|Noeud papillon|Oreiller|Ouvre-boîte|Paillasson|Passeport|Passoire|Perruque|Piñata|Porte-clés|Poubelle|Poupée russe|Presse-agrumes|Radiateur|Robinet|Rouleau de scotch|Sablier|Sac de couchage|Sonnette|Store|Télescope|Tente|Thermomètre|Trombone|Ancre|Bouclier|Chronomètre|Dentifrice|Télécommande|Tapis volant|Trampoline|Ventilateur|Volant|Lunettes de soleil|Distributeur de billets`.replace(/\n/g, '').split('|'));

/** Rien à faire entendre, même avec beaucoup d'imagination. */
const SILENT = /^(lire|compter|chercher|se cacher|dormir|bronzer|se regarder|attendre|payer|oublier|perdre|marcher sur un fil|faire la queue|s'étirer|mettre (?!le feu)|enfiler|essayer|porter|poser|regarder|tomber à ski|se peser|rentrer|boutonner|lacer|suivre|passer (?!l'aspirateur|la serp)|négocier|tirer les cartes)/i;

/** Cartes d'une manche. `ids` : catégories choisies par l'hôte ; si aucune ne convient à la manche, on respecte son choix. */
export function cardsForMode(mode, ids = [], kind = 'tout') {
  const ok = MODE_CATEGORIES[mode] || MODE_CATEGORIES.decrire;
  const wanted = ids.length ? ids.filter((id) => ok.includes(id)) : ok;
  const body = ['mime', 'bruit', 'statue'].includes(mode); // sans parler : il faut une carte qui se joue
  const cards = cardsFor(wanted.length ? wanted : ids).filter((c) => !(body && NO_MIME.has(c.w)) && !(mode === 'bruit' && SILENT.test(c.w)));
  return ofKind(cards, kind);
}

/**
 * Changement d'adresse. Pseudo, avatar, profil (XP) et réglages sont gardés par le navigateur pour UNE adresse :
 * en passant de l'ancienne à la nouvelle, on les emporte dans la partie du lien qui suit « # », jamais envoyée à un serveur.
 */
const env = import.meta.env || {};
export const HOME = env.VITE_HOME_URL || 'https://onjoue.click';
export const OLD = env.VITE_OLD_URL || 'https://party-games-client-3vml.onrender.com';
export const FETCH = '#chercher'; // demande à l'ancienne adresse de renvoyer les affaires
const MARK = '#bagages=';
const MAX = 400_000;
/** Ne voyagent pas : le mot de passe admin, les brouillons admin (trop lourds) et la room en cours. */
const STAY = new Set(['adminPassword', 'avatarCadrageDraft', 'avatarPhotoDraft', 'avatarNewCharsDraft', 'playerId', 'roomCode']);
/** Ce qu'on accepte à l'arrivée : seulement des clés que le jeu utilise. */
const KNOWN = /^(pseudo|avatar|avatarChosen|avatarPhoto|profileKey|sound(Muted|Volume)|lg-narrator|phLite|blindtestVolume|prophunt[A-Za-z]{1,20}|liarsbar[A-Za-z]{1,20}|(reglages|cartes):[a-z0-9]{2,20})$/;

const decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** Contenu à emporter. S'il est trop lourd, on laisse les plus gros morceaux (photo, listes de cartes) plutôt que l'XP. */
export function pack(storage) {
  let list = [];
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (KNOWN.test(k) && !STAY.has(k)) list.push([k, storage.getItem(k)]); }
  list.sort((a, b) => a[1].length - b[1].length);
  let size = 0;
  list = list.filter(([, v]) => { size += v.length; return size < MAX; });
  // une photo qui ne voyage pas ne doit pas laisser un avatar vide
  if (!list.some(([k]) => k === 'avatarPhoto')) list = list.filter(([k, v]) => !(k === 'avatar' && v === 'photo:local'));
  return list.length ? Object.fromEntries(list) : null;
}

export function moveUrl(home, loc, storage) {
  const data = pack(storage);
  return `${home}${loc.pathname}${loc.search}${MARK}${data ? encode(JSON.stringify(data)) : ''}`;
}

/** Par morceaux : une photo dépasse le nombre d'arguments autorisé pour fromCharCode. */
function encode(s) {
  const bytes = new TextEncoder().encode(s); let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** À l'arrivée : range les affaires. Quelqu'un qui joue déjà à cette adresse garde les siennes. Renvoie true si le lien en contenait. */
export function unpack(hash, storage) {
  if (!hash?.startsWith(MARK)) return false;
  try {
    if (hash.length === MARK.length || storage.getItem('pseudo')) return true;
    const data = JSON.parse(decode(hash.slice(MARK.length)));
    for (const [k, v] of Object.entries(data)) if (KNOWN.test(k) && !STAY.has(k) && typeof v === 'string') storage.setItem(k, v);
  } catch { /* lien abîmé : on arrive les mains vides */ }
  return true;
}

/**
 * Tout premier code exécuté : au chargement, on récupère ses affaires (pseudo, avatar, XP, réglages) avant que le jeu
 * ne les lise. À importer avant tout le reste dans main.jsx.
 *
 * nouvelle adresse, première visite → un aller-retour éclair par l'ancienne, qui renvoie ce que ce navigateur y avait gardé.
 */
import { FETCH, HOME, OLD, moveUrl, unpack } from './address.js';

/** Vrai si la page est en train de partir : inutile d'afficher le jeu. */
export let leaving = false;
const go = (url) => { leaving = true; window.location.replace(url); };

try {
  const { origin, hash, pathname, search } = window.location;
  if (origin === HOME && origin !== OLD) {
    // un lien « avec affaires » posté par quelqu'un d'autre ne doit pas remplacer le profil : il faut venir de l'ancienne adresse
    const from = document.referrer ? new URL(document.referrer).origin : OLD;
    if (unpack(from === OLD ? hash : hash.replace(/=.*/, '='), localStorage)) window.history.replaceState(null, '', pathname + search);
    else if (!localStorage.getItem('pseudo') && !localStorage.getItem('adresseVue') && !/^\/(tv|admin)/.test(pathname)) {
      localStorage.setItem('adresseVue', '1'); // une seule fois, même si l'ancienne adresse ne répond pas
      go(`${OLD}${pathname}${search}${FETCH}`);
    }
  } else if (origin === OLD && hash === FETCH) go(moveUrl(HOME, window.location, localStorage));
} catch { /* stockage bloqué : on joue comme un nouveau venu */ }

/** Ancienne adresse : dès que la nouvelle marche, on y emmène le joueur, mais jamais au milieu d'une partie. */
export function followNewAddress(serverUrl, busy) {
  if (window.location.origin !== OLD || OLD === HOME || /^\/admin/.test(window.location.pathname)) return () => {};
  let home = null; let stop = false;
  const ask = async () => { try { home = (await (await fetch(`${serverUrl}/address`)).json()).home || null; } catch { /* serveur en veille : on redemandera */ } };
  const move = () => { if (!stop && home === HOME && !busy()) go(moveUrl(HOME, window.location, localStorage)); };
  const tick = async () => { if (!home) await ask(); move(); };
  tick();
  const t = setInterval(tick, 15_000);
  return () => { stop = true; clearInterval(t); };
}

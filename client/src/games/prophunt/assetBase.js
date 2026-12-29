/**
 * Où charger les gros fichiers 3D de Prop Hunt.
 *
 * En ligne : jsDelivr (CDN gratuit qui sert les fichiers de ce dépôt public), pour ne pas consommer
 * la bande passante de l'hébergeur. L'adresse contient l'empreinte du commit : fichiers figés, gardés
 * en cache par le navigateur. Si le CDN ne répond pas, on prend les copies livrées avec le site.
 *
 * Après un changement dans public/ph-assets : `node tools/publish-assets.mjs --push` (met cdn.json à jour).
 */
import cdn from './cdn.json';

const LOCAL = `${import.meta.env?.BASE_URL || '/'}ph-assets/`;
const MODEL_DIRS = /^(ph|tree|furniture|food|nature|cars|graveyard)\//;
const remote = (sha) => `https://cdn.jsdelivr.net/gh/${cdn.repo}@${sha}/`;
const PROBE_MS = 7000;

let useCdn = false;
let ready = null;

async function reachable(url) {
  try { return (await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(PROBE_MS) })).ok; } catch { return false; }
}

/** À attendre avant tout chargement : choisit la source une fois pour toutes. */
export function assetsReady() {
  ready ||= (async () => {
    if (import.meta.env?.DEV || !cdn.models || !cdn.textures) return;
    const ok = await Promise.all([reachable(remote(cdn.models) + cdn.probe.models), reachable(remote(cdn.textures) + cdn.probe.textures)]);
    useCdn = ok.every(Boolean);
  })();
  return ready;
}

/** Adresse d'un fichier de ph-assets (« ph/sofa_02.glb », « tex/marble_01_c.webp »…). */
export function assetUrl(path) {
  if (!useCdn) return LOCAL + path;
  return remote(MODEL_DIRS.test(path) ? cdn.models : cdn.textures) + path;
}

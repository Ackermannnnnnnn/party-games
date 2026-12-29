/** Empreinte des fichiers 3D publiés sur le CDN : un test vérifie que cdn.json est à jour. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'client/public/ph-assets');

export function listFiles(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? listFiles(path.join(dir, f.name), `${base}${f.name}/`) : [`${base}${f.name}`])).sort();
}

/** Modèles réellement utilisés par les maps. */
export async function modelFiles() {
  const { getMap, MAP_LIST, MODELS } = await import('../server/src/games/prophunt/common/index.js');
  const ids = new Set();
  for (const m of MAP_LIST) for (const o of getMap(m.id).objects) if (MODELS[o.m]?.glb) ids.add(`${MODELS[o.m].glb}.glb`);
  return [...ids].sort();
}

export async function assetsDigest() {
  const files = [...await modelFiles(), ...listFiles(DIR).filter((f) => /^(tex|hdri|characters|weapons3)\//.test(f))].sort();
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(f).update('\0').update(crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, f))).digest());
  return h.digest('hex').slice(0, 16);
}

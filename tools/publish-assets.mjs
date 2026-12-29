/**
 * Publie client/public/ph-assets sur deux branches sans historique, « cdn-models » et « cdn-textures »,
 * servies gratuitement par jsDelivr (limite de 50 Mo par version : d'où les deux branches).
 * Met à jour client/src/games/prophunt/cdn.json (à commiter avec le reste).
 *
 *   node tools/publish-assets.mjs          prépare les commits et cdn.json
 *   node tools/publish-assets.mjs --push   … et envoie les deux branches sur GitHub
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetsDigest, modelFiles, listFiles } from './assets-digest.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'client/public/ph-assets');
const git = (args, opts = {}) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, ...opts }).trim();
const LIMIT = 48e6;

const models = await modelFiles();
const textures = listFiles(DIR).filter((f) => /^(tex|hdri|characters|weapons3)\//.test(f));

function commit(files, name) {
  const size = files.reduce((n, f) => n + fs.statSync(path.join(DIR, f)).size, 0);
  if (size > LIMIT) throw new Error(`${name} : ${(size / 1e6).toFixed(1)} Mo, au-dessus de la limite de jsDelivr.`);
  const index = path.join(ROOT, '.git', `index-${name}`);
  fs.rmSync(index, { force: true });
  const env = { ...process.env, GIT_INDEX_FILE: index, GIT_AUTHOR_NAME: 'party-games', GIT_AUTHOR_EMAIL: 'party-games@users.noreply.github.com', GIT_COMMITTER_NAME: 'party-games', GIT_COMMITTER_EMAIL: 'party-games@users.noreply.github.com', GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' };
  const lines = [...files, 'LICENSE.txt'].map((f) => `100644 ${git(['hash-object', '-w', path.join(DIR, f)])}\t${f}`).join('\n');
  git(['update-index', '--add', '--index-info'], { env, input: `${lines}\n` });
  const sha = git(['commit-tree', git(['write-tree'], { env }), '-m', `Fichiers 3D de Prop Hunt (${name})`], { env });
  fs.rmSync(index, { force: true });
  git(['branch', '-f', name, sha]);
  console.log(name, sha.slice(0, 10), files.length, 'fichiers', (size / 1e6).toFixed(1), 'Mo');
  return sha;
}

const out = {
  repo: 'Ackermannnnnnnn/party-games',
  models: commit(models, 'cdn-models'), textures: commit(textures, 'cdn-textures'),
  probe: { models: models[0], textures: textures.find((f) => f.startsWith('weapons3/')) },
  digest: await assetsDigest(),
};
fs.writeFileSync(path.join(ROOT, 'client/src/games/prophunt/cdn.json'), `${JSON.stringify(out, null, 2)}\n`);
if (process.argv.includes('--push')) console.log(git(['push', '-f', 'origin', 'cdn-models', 'cdn-textures']));

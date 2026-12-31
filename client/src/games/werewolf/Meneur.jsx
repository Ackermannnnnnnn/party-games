import { motion } from 'framer-motion';
import { api } from '../../hooks/useSocket.js';
import { fr } from '../../lib/fr.js';
import { withArticle } from './roles.js';

/** Ce que le maître du jeu lit à voix haute, étape par étape, et le bouton qui passe à la suite. */
const NIGHT = {
  DUSK: ['La nuit tombe sur le village. Tout le monde ferme les yeux.', 'Continuer'],
  CUPIDON: ['Cupidon, ouvre les yeux. Désigne deux amoureux.', 'Cupidon se rendort'],
  LOVERS: ['Tout le monde regarde son téléphone, sans un mot. Il vous dit si vous êtes amoureux. Refermez les yeux.', 'Continuer'],
  GUARD: ['Garde, ouvre les yeux. Qui protèges-tu cette nuit ?', 'Le garde se rendort'],
  WOLVES: ['Loups-garous, ouvrez les yeux. Reconnaissez-vous, puis choisissez votre victime sans un bruit.', 'Les loups se rendorment'],
  WHITE_WOLF: ['Loup blanc, ouvre les yeux. Veux-tu dévorer un autre loup ?', 'Le loup blanc se rendort'],
  SEER: ['Voyante, ouvre les yeux. De qui veux-tu voir la carte ?', 'La voyante se rendort'],
  FOX: ['Renard, ouvre les yeux. Qui veux-tu flairer, avec ses deux voisins ?', 'Le renard se rendort'],
  WITCH: ['Sorcière, ouvre les yeux. Ton téléphone te montre la victime. Veux-tu la sauver ? Veux-tu empoisonner quelqu\'un ?', 'La sorcière se rendort'],
  RAVEN: ['Corbeau, ouvre les yeux. Qui veux-tu accuser ? Il aura deux voix contre lui.', 'Le corbeau se rendort'],
  PIPER: ['Joueur de flûte, ouvre les yeux. Qui veux-tu envoûter ?', 'Le joueur de flûte se rendort'],
};
const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const was = (d) => (d.role ? ` C'était ${withArticle(d.role, true)}.` : '');

/** Le tir du chasseur vient d'avoir lieu : on l'annonce au début de l'étape suivante. */
function shot(s, name) {
  const l = s.log || []; const h = [...l.slice(-3)].reverse().find((x) => x.k === 'hunter');
  if (!h || (s.phase === 'NIGHT' && s.step !== 'DUSK') || !['NIGHT', 'MAYOR_ELECTION', 'DEBATE', 'SUCCESSION', 'HUNTER'].includes(s.phase) || l.slice(l.indexOf(h) + 1).some((x) => x.k !== 'night')) return '';
  if (!h.id) return `${name(h.by)} n'a pas tiré. `;
  return `${name(h.by)} tire sur ${name(h.id)}.${was(h)}${(h.also || []).map((d) => ` ${name(d.id)} meurt de chagrin.${was(d)}`).join('')} `;
}

export function script(s, name) {
  const pre = shot(s, name); const say = (t, next) => ({ say: fr(pre + t).replace(/-(?=(tu|vous)\b)/g, '-\u2060'), next });
  switch (s.phase) {
    case 'DEAL': return say('Regardez votre carte en secret. Ne la montrez à personne.', 'La nuit tombe');
    case 'NIGHT': { const [t, next] = NIGHT[s.step] || NIGHT.DUSK; return say(s.step === 'DUSK' && s.night > 1 ? 'La nuit retombe sur le village. Tout le monde ferme les yeux.' : t, next); }
    case 'MORNING': {
      const d = s.morning?.deaths || [];
      const bear = s.morning?.bear === true ? ' L\'ours grogne : un loup est assis juste à côté de son maître.' : s.morning?.bear === false ? ' L\'ours reste calme.' : '';
      const raven = s.raven ? ` Le corbeau accuse ${name(s.raven)} : deux voix contre lui.` : '';
      return say(d.length ? `Le soleil se lève, ouvrez les yeux. Cette nuit, le village a perdu ${list(d.map((x) => name(x.id)))}.${d.map((x) => (d.length > 1 && x.role ? ` ${name(x.id)} était ${withArticle(x.role, true)}.` : was(x))).join('')}${bear}${raven}` : `Le soleil se lève, ouvrez les yeux. Personne n'est mort cette nuit !${bear}${raven}`, 'Continuer');
    }
    case 'MAYOR_ELECTION': return say('Élisez votre maire. Sa voix comptera double, et il tranchera les égalités.', 'Proclamer le maire');
    case 'MAYOR_ELECTED': return say(`${name(s.mayorId)} est votre maire.`, 'Ouvrir le débat');
    case 'DEBATE': return say('Débattez. Qui est un loup ? Quand vous êtes sûrs, votez sur votre téléphone.', 'Fermer le vote');
    case 'RUNOFF': return say(`Égalité entre ${list((s.candidates || []).map(name))}. Revotez, seulement entre eux.`, 'Fermer le vote');
    case 'TIEBREAK': return say(`Encore une égalité. ${name(s.mayorId)}, tu es le maire : à toi de trancher entre ${list((s.candidates || []).map(name))}.`, 'Personne n\'est éliminé');
    case 'EXECUTION': {
      const e = s.execution || {};
      if (!e.id) return say(e.tie ? 'Le village n\'arrive pas à se décider. Personne n\'est éliminé.' : 'Le village n\'a désigné personne.', 'Continuer');
      if (e.spared) return say(`Le village allait éliminer ${name(e.id)}, mais c'est l'idiot du village ! Il reste, mais ne votera plus.`, 'Continuer');
      return say(`Le village a tranché : ${name(e.id)} quitte la partie.${was(e)}${(e.also || []).map((d) => ` ${name(d.id)} meurt de chagrin.${was(d)}`).join('')}`, 'Continuer');
    }
    case 'HUNTER': return say(`${name(s.hunterId)} était chasseur ! Le chasseur ne part jamais seul : il tire sur quelqu'un.`, 'Pas de tir');
    case 'SUCCESSION': return say(`${name(s.successionFrom)} était maire et choisit qui prend sa place.`, 'Tirer au sort');
    default: return null;
  }
}

export default function Meneur({ s, led, name }) {
  const x = script(s, name);
  if (!x) return null;
  return (
    <motion.section key={`${s.phase}${s.step}${s.night}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="my-3 rounded-2xl bg-slate-950/70 ring-1 ring-amber-200/40 p-4 space-y-3" aria-label="À lire à voix haute">
      <p className="text-sm text-amber-200">À lire à voix haute</p>
      <p className="text-[1.4rem] font-semibold leading-snug text-white" style={{ textWrap: 'balance' }}>{x.say}</p>
      {led.info && <p className={`rounded-xl px-3 py-2 text-base ${led.gone ? 'bg-amber-400/10 text-amber-100' : led.done ? 'bg-emerald-500/15 text-emerald-100' : 'bg-white/[0.06] text-slate-200'}`}>{fr(led.info)}</p>}
      <button type="button" className={`w-full rounded-2xl py-4 text-xl font-semibold ${led.done ? 'bg-token text-slate-900' : 'bg-white/10 text-slate-100 ring-1 ring-white/15'}`} onClick={() => api.gameAction('skip')}>{x.next}</button>
    </motion.section>
  );
}

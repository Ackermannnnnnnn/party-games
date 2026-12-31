import TvWait from '../../components/TvWait.jsx';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore } from '../../store/gameStore.js';
import { playTurnChime } from '../../hooks/useSounds.js';
import '@fontsource/patrick-hand/400.css';
import PhaseText from './PhaseText.jsx';
import PhaseDraw from './PhaseDraw.jsx';
import PhaseAlbum from './PhaseAlbum.jsx';
import MasterDesk from './MasterDesk.jsx';

const phaseComponents = {
  WRITE: PhaseText,
  DRAW:  PhaseDraw,
  GUESS: PhaseText,
  ALBUM: PhaseAlbum,
};

export default function TelephoneGame() {
  const gameState = useGameStore((s) => s.gameState);
  const phase = gameState?.public?.phase;
  const step = gameState?.public?.step;
  const gameKey = gameState?.public?.gameKey;
  const isSpectator = !!gameState?.private?.spectator;
  const isHostWatching = useGameStore((s) => !!s.gameState?.private?.watching && s.room?.hostId === s.playerId);

  // Petit signal sonore à chaque nouvelle étape (on attend souvent les autres sans regarder l'écran)
  useEffect(() => {
    if (!phase || isSpectator) return;
    playTurnChime();
    try { navigator.vibrate?.(120); } catch {}
  }, [phase, step]);

  // Nouvelle partie : on oublie les brouillons des parties précédentes
  useEffect(() => {
    if (!gameKey) return;
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith('tel:') && !k.startsWith(`tel:${gameKey}:`))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch {}
  }, [gameKey]);

  if (!gameState) return null;

  // Le maître du jeu qui regarde : son tableau de bord
  if (isHostWatching && phase !== 'ALBUM') return <div className="gp-shell"><div className="gp-inner"><MasterDesk /></div></div>;

  // Arrivé en cours de partie : on ne joue pas les étapes, mais on regarde l'album avec les autres
  if (gameState.private?.screen && phase !== 'ALBUM') {
    const pub = gameState.public;
    return (
      <div className="gp-shell">
        <div className="gp-inner">
          <TvWait icon="🎨" title="Écrivez et dessinez sur vos téléphones" players={(pub.players || []).filter(Boolean)} doneIds={pub.doneIds || []}>
            <p className="text-xl text-slate-300">Étape {step + 1} sur {pub.totalSteps}</p>
          </TvWait>
        </div>
      </div>
    );
  }
  if (isSpectator && phase !== 'ALBUM') {
    return (
      <div className="gp-shell">
        <div className="gp-inner text-center py-10 space-y-4">
          <div className="text-6xl"><span className="gp-wiggle">👀</span></div>
          <h2 className="gp-title text-4xl">Tu es spectateur</h2>
          <p className="text-slate-300">
            Une partie est en cours (étape {step + 1} / {gameState.public.totalSteps}).
            Tu verras l'album à la fin et tu joueras à la <strong>prochaine partie</strong>.
          </p>
        </div>
      </div>
    );
  }

  const Component = phaseComponents[phase];
  if (!Component) return <div className="card">Phase inconnue: {phase}</div>;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        // Une clé par étape : chaque étape repart d'un écran neuf (champ vide, toile blanche)
        key={phase === 'ALBUM' ? 'ALBUM' : `${gameKey}-${step}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.25 }}
      >
        <div className="gp-shell">
          <div className="gp-inner">
            <Component />
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

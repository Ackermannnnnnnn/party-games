import { useEffect } from 'react';
import { useGameStore } from '../../store/gameStore.js';
import { useSounds } from '../../hooks/useSounds.js';
import { AnimatePresence, motion } from 'framer-motion';
import PhaseRoundIntro from './PhaseRoundIntro.jsx';
import PhaseWriting from './PhaseWriting.jsx';
import PhaseValidating from './PhaseValidating.jsx';
import PhaseScoring from './PhaseScoring.jsx';
import PhasePodium from './PhasePodium.jsx';
import ReadAloud from './ReadAloud.jsx';
import { TvScoring, TvValidating, TvWriting } from './TvPetitBac.jsx';

const phaseComponents = {
  ROUND_INTRO: PhaseRoundIntro,
  WRITING:     PhaseWriting,
  VALIDATING:  PhaseValidating,
  SCORING:     PhaseScoring,
  PODIUM:      PhasePodium,
};

const TvRead = () => <ReadAloud tv />;

export default function PetitBacGame() {
  const gameState = useGameStore((s) => s.gameState);
  const { play } = useSounds();
  const phase = gameState?.public?.phase;
  const isSpectator = !!gameState?.private?.spectator;

  useEffect(() => {
    if (phase === 'ROUND_INTRO') play('reveal');
    if (phase === 'PODIUM') play('victory');
  }, [phase]);

  if (!gameState) return null;

  // le maître du jeu qui anime garde les boutons pour juger et enchaîner
  const screen = !!gameState.private?.screen && !(gameState.private.gm && ['VALIDATING', 'SCORING'].includes(phase));
  if (isSpectator && !gameState.private?.screen) {
    return (
      <div className="card text-center py-10 space-y-4">
        <div className="text-5xl">👀</div>
        <h2 className="font-display text-2xl text-brand-light">Tu es spectateur</h2>
        <p className="text-slate-300">
          Une partie est en cours. Tu pourras jouer dès la prochaine partie complète.
        </p>
      </div>
    );
  }

  const paged = phase === 'VALIDATING' && gameState.public.page !== null && gameState.public.page !== undefined;
  const Component = (paged && (gameState.private?.screen && !gameState.private.watching ? TvRead : ReadAloud)) || (screen && { WRITING: TvWriting, VALIDATING: TvValidating, SCORING: TvScoring }[phase]) || phaseComponents[phase];
  if (!Component) return <div className="card">Phase inconnue: {phase}</div>;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={phase + (gameState.public?.round ?? '')}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.25 }}
      >
        <Component />
      </motion.div>
    </AnimatePresence>
  );
}

import { useCallback, useState } from 'react';

/**
 * Le téléphone peut couper la 3D (appli en arrière-plan, mémoire) : sans rien faire, l'image reste noire.
 * `run` change alors, et sert de clé au Canvas pour le recréer.
 */
export function useGlRun() {
  const [run, setRun] = useState(0);
  const onCreated = useCallback(({ gl }) => {
    const el = gl.domElement;
    el.addEventListener('webglcontextlost', () => { if (el.isConnected) setTimeout(() => setRun((n) => n + 1), 400); }); // canvas déjà retiré : c'est nous qui avons fermé
  }, []);
  return [run, onCreated];
}

/** « École » commence bien par E : sans accents, sans majuscules, sans ponctuation. */
export const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Espaces insécables devant la ponctuation double : jamais de « ? » ou de « » » seul en début de ligne. */
export const fr = (s) => String(s ?? '').replace(/« /g, '«\u00a0').replace(/ ([»?!:;])/g, '\u00a0$1');
/** « 1 question », « 3 questions ». */
export const plural = (n, word) => `${n}\u00a0${word}${n > 1 ? 's' : ''}`;

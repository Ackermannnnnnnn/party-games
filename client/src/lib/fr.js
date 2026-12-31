/**
 * Espaces insécables devant la ponctuation double : jamais de « ? » ou de « » » seul en début de ligne.
 * Et l'élision devant un prénom : « en face d'Inès », « avant qu'Adam ».
 */
export const fr = (s) => String(s ?? '').replace(/(^|[\s'’(])([Dd]|[Qq]u)e (?=[AEIOUÀÂÄÉÈÊËÎÏÔÖÛÜ][a-zà-ÿ])/g, '$1$2\'').replace(/« /g, '«\u00a0').replace(/ ([»?!:;])/g, '\u00a0$1');
/** « 1 question », « 3 questions ». */
export const plural = (n, word) => `${n}\u00a0${word}${n > 1 ? 's' : ''}`;

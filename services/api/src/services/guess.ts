/**
 * "Guess your Santa": checks a typed real-name guess against the Santa's real name. Pure logic,
 * no I/O. The typed name is never stored or shown anywhere; only right/wrong is kept.
 */

/** Lower-case, accents and punctuation removed, single spaces: "  Ánya  O'Neil " -> "anya o neil". */
export function normalizeName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const firstWord = (normalized: string): string => normalized.split(' ')[0] ?? '';

/**
 * A guess is right when it is the Santa's full real name (ignoring case, accents, punctuation and
 * extra spaces), or just their first name when nobody else the guesser could mean shares it.
 *
 * @param otherNames real names of everyone else in the event the guesser could have meant
 *   (the Santa included, the guesser left out). Used only to judge a first-name-only guess.
 */
export function isRightGuess(guess: string, santaName: string, otherNames: string[]): boolean {
  const g = normalizeName(guess);
  const santa = normalizeName(santaName);
  if (!g || !santa) return false;
  if (g === santa) return true;
  if (g.includes(' ') || g !== firstWord(santa)) return false;
  const sameFirst = otherNames.filter((n) => firstWord(normalizeName(n)) === g).length;
  return sameFirst === 1; // only the Santa has this first name
}

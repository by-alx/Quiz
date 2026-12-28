import {
  COUNTRIES,
  type Answers,
  type Country,
  type CountryScore,
  type GameState,
  type Player,
  type Question,
  type RoundResult,
  type RoundRow,
  type Standing,
} from './types';

export const TEXT_POINTS = 3;
export const GUESS_POINTS = 1;

export const emptyAnswers = (): Answers => ({
  german: { text: '', guess: '' },
  italian: { text: '', guess: '' },
});

/** Ignores case, accents, punctuation and extra spaces. */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isTextCorrect(question: Question, country: Country, text: string): boolean {
  const given = normalizeText(text);
  const { text: correct, accepted = [] } = question[country];
  return given !== '' && [correct, ...accepted].some((option) => normalizeText(option) === given);
}

/**
 * Reads a number in English or German/Italian notation: "3,700,000", "3.700.000", "3,5".
 * A single separator followed by exactly three digits groups thousands, so "1.234" is 1234.
 * Returns null when the input is not a number.
 */
export function parseGuess(input: string): number | null {
  const value = input.replace(/[\s'’_]/g, '');
  if (!/^[+-]?(\d|[.,]\d)[\d.,]*$/.test(value)) return null;

  const sign = value.startsWith('-') ? -1 : 1;
  const digits = value.replace(/^[+-]/, '');
  const separators = digits.match(/[.,]/g) ?? [];
  const last = separators.at(-1);
  if (last === undefined) return sign * Number(digits);

  const isGrouped = (part: string, separator: string) => {
    const [head = '', ...groups] = part.split(separator);
    return /^[1-9]\d{0,2}$/.test(head) && groups.every((group) => /^\d{3}$/.test(group));
  };

  if (new Set(separators).size === 1) {
    if (isGrouped(digits, last)) return sign * Number(digits.replaceAll(last, ''));
    return separators.length === 1 ? sign * Number(digits.replace(last, '.')) : null;
  }

  // Both separators are present: the last one marks the decimals.
  const decimalAt = digits.lastIndexOf(last);
  const whole = digits.slice(0, decimalAt);
  const grouping = last === '.' ? ',' : '.';
  if (whole.includes(last) || !isGrouped(whole, grouping)) return null;
  return sign * Number(`${whole.replaceAll(grouping, '')}.${digits.slice(decimalAt + 1)}`);
}

/** Spectators take no part in the rounds after they switched. */
export const playsRound = (player: Player, round: number) =>
  player.spectatorFrom === undefined || round < player.spectatorFrom;

export function roundRows(state: GameState, round: number): RoundRow[] {
  const question = state.questions[round];
  if (!question) return [];
  const entries = state.players.filter((p) => playsRound(p, round)).map((player) => ({
    player,
    answers: state.submissions[round]?.[player.id]?.answers ?? emptyAnswers(),
  }));

  const distance = (answers: Answers, country: Country) => {
    const guess = parseGuess(answers[country].guess);
    return guess === null ? Infinity : Math.abs(guess - question[country].guess);
  };
  const closest = (country: Country) =>
    Math.min(Infinity, ...entries.map((entry) => distance(entry.answers, country)));
  const best = { german: closest('german'), italian: closest('italian') };

  return entries.map(({ player, answers }) => {
    const scoreFor = (country: Country): CountryScore => ({
      textCorrect:
        state.overrides[round]?.[player.id]?.[country] ??
        isTextCorrect(question, country, answers[country].text),
      guessClosest:
        best[country] !== Infinity && distance(answers, country) === best[country],
    });
    const score = { german: scoreFor('german'), italian: scoreFor('italian') };
    const points = COUNTRIES.reduce(
      (sum, country) =>
        sum +
        (score[country].textCorrect ? TEXT_POINTS : 0) +
        (score[country].guessClosest ? GUESS_POINTS : 0),
      0,
    );
    return { playerId: player.id, name: player.name, answers, score, points };
  });
}

/** Every round with all answers, for the overview after the last round. */
export function gameHistory(state: GameState): RoundResult[] {
  if (state.phase !== 'finished') return [];
  return state.questions.map((question, round) => ({ question, rows: roundRows(state, round) }));
}

/** Each player's total after every round, starting at 0 before the first. */
export function pointsDevelopment(
  history: RoundResult[],
): { playerId: string; name: string; totals: number[] }[] {
  return (history[0]?.rows ?? []).map(({ playerId, name }) => {
    const totals = [0];
    for (const { rows } of history) {
      const points = rows.find((row) => row.playerId === playerId)?.points ?? 0;
      totals.push(totals.at(-1)! + points);
    }
    return { playerId, name, totals };
  });
}

/** Totals over all rounds that have ended, best player first. */
export function standings(state: GameState): Standing[] {
  const finishedRounds =
    state.phase === 'lobby' ? 0 : state.phase === 'question' ? state.round : state.round + 1;
  // Someone who became a spectator before finishing a round isn't ranked.
  const players = state.players.filter((p) => playsRound(p, 0));
  const totals = new Map(players.map((p) => [p.id, { total: 0, gained: 0 }]));
  for (let round = 0; round < finishedRounds; round++) {
    totals.forEach((entry) => (entry.gained = 0));
    for (const row of roundRows(state, round)) {
      const entry = totals.get(row.playerId)!;
      entry.total += row.points;
      entry.gained = row.points;
    }
  }
  const all = players.map((p) => ({
    playerId: p.id,
    name: p.name,
    spectator: p.spectatorFrom !== undefined,
    ...totals.get(p.id)!,
  }));
  return all
    .map((entry) => ({ ...entry, rank: 1 + all.filter((o) => o.total > entry.total).length }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

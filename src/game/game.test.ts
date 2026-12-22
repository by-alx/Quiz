import { describe, expect, it } from 'vitest';
import bundled from '../questions.json';
import * as engine from './engine';
import { parseQuestions, parseQuestionsFile } from './questions';
import { isTextCorrect, parseGuess, roundRows, standings } from './scoring';
import type { Answers, GameState, Question } from './types';

const question: Question = {
  question: 'What is the capital and how many people live there?',
  textLabel: 'Capital',
  guessLabel: 'Population',
  german: { text: 'Berlin', guess: 3_700_000 },
  italian: { text: 'Rome', accepted: ['Roma'], guess: 2_800_000 },
};

const answers = (gText = '', gGuess = '', iText = '', iGuess = ''): Answers => ({
  german: { text: gText, guess: gGuess },
  italian: { text: iText, guess: iGuess },
});

function gameWith(...names: string[]): GameState {
  let state = engine.newGame([question, question], 'test');
  for (const name of names) {
    state = engine.addPlayer(state, { id: name, token: `t-${name}`, name }) as GameState;
  }
  return engine.startGame(state);
}

describe('parseGuess', () => {
  it.each([
    ['3700000', 3_700_000],
    ['3,700,000', 3_700_000],
    ['3.700.000', 3_700_000],
    ["3'700 000", 3_700_000],
    ['1.234', 1234],
    ['3,5', 3.5],
    ['3.75', 3.75],
    ['0.125', 0.125],
    ['1.234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['-12', -12],
    ['0', 0],
  ])('reads %s', (input, expected) => expect(parseGuess(input)).toBe(expected));

  it.each(['', 'abc', '3 million', '1.2.3', '1,2,3.4', '.', '-', '1.234.5,'])(
    'rejects "%s"',
    (input) => expect(parseGuess(input)).toBeNull(),
  );
});

describe('scoring', () => {
  it('ignores case, accents and spacing in text answers', () => {
    expect(isTextCorrect(question, 'german', '  bERLIN ')).toBe(true);
    expect(isTextCorrect(question, 'italian', 'Róma')).toBe(true);
    expect(isTextCorrect(question, 'italian', 'Milan')).toBe(false);
    expect(isTextCorrect(question, 'italian', '')).toBe(false);
  });

  it('gives 3 points per text answer and 1 per closest guess', () => {
    let state = gameWith('Anna', 'Ben');
    state = engine.saveAnswers(state, 'Anna', 0, answers('Berlin', '3600000', 'Roma', '9'), true);
    state = engine.saveAnswers(state, 'Ben', 0, answers('Bonn', '1', 'Rome', '2.800.000'), false);
    const rows = roundRows(engine.endRound(state), 0);
    expect(rows.map((r) => r.points)).toEqual([7, 4]);
  });

  it('gives every tied player the guess point, and none when nobody guessed', () => {
    let state = gameWith('Anna', 'Ben', 'Cem');
    state = engine.saveAnswers(state, 'Anna', 0, answers('', '3600000'), true);
    state = engine.saveAnswers(state, 'Ben', 0, answers('', '3800000'), true);
    expect(roundRows(state, 0).map((r) => r.points)).toEqual([1, 1, 0]);
  });
});

describe('game', () => {
  it('rejects empty and duplicate names', () => {
    const state = gameWith('Anna');
    expect(engine.addPlayer(state, { id: 'x', token: 'x', name: ' anna ' })).toMatch(/taken/);
    expect(engine.addPlayer(state, { id: 'x', token: 'x', name: '  ' })).toMatch(/enter a name/);
  });

  it('locks answers once the round has ended', () => {
    const state = engine.endRound(gameWith('Anna'));
    expect(engine.saveAnswers(state, 'Anna', 0, answers('Berlin'), true)).toBe(state);
  });

  it('hides correct answers, points and secrets from players during a round', () => {
    const state = gameWith('Anna', 'Ben');
    const sent = JSON.stringify(engine.viewFor(state, 'Anna'));
    expect(sent).not.toMatch(/Berlin|3700000|t-Ben|t-Anna/);
    expect(engine.viewFor(engine.endRound(state), 'Anna').results?.question).toEqual(question);
  });

  it('recalculates points when the moderator overrides an answer', () => {
    let state = gameWith('Anna');
    state = engine.saveAnswers(state, 'Anna', 0, answers('Berlln'), true);
    state = engine.endRound(state);
    expect(standings(state)[0]!.total).toBe(0);
    state = engine.overrideText(state, 'Anna', 'german', true);
    expect(standings(state)[0]!.total).toBe(3);
    state = engine.overrideText(state, 'Anna', 'german', false);
    expect(standings(state)[0]!.total).toBe(0);
  });

  it('adds up rounds, finishes after the last one and shares ranks', () => {
    let state = gameWith('Anna', 'Ben', 'Cem');
    state = engine.saveAnswers(state, 'Anna', 0, answers('Berlin'), true);
    state = engine.nextRound(engine.endRound(state));
    expect(state).toMatchObject({ phase: 'question', round: 1 });
    state = engine.saveAnswers(state, 'Ben', 1, answers('Berlin'), true);
    expect(standings(state).map((s) => s.total)).toEqual([3, 0, 0]);
    state = engine.nextRound(engine.endRound(state));
    expect(state.phase).toBe('finished');
    expect(standings(state).map((s) => [s.name, s.total, s.rank])).toEqual([
      ['Anna', 3, 1],
      ['Ben', 3, 1],
      ['Cem', 0, 3],
    ]);
    expect(standings(engine.restart(state)).every((s) => s.total === 0)).toBe(true);
  });
});

describe('question files', () => {
  it('accepts the bundled questions', () => {
    expect(parseQuestions(bundled).length).toBeGreaterThan(0);
  });

  it('explains what is wrong', () => {
    expect(() => parseQuestionsFile('{oops')).toThrow(/not valid JSON/);
    expect(() => parseQuestions([])).toThrow(/at least one/);
    expect(() =>
      parseQuestions([question, { ...question, german: { text: 'Berlin', guess: '3.7' } }]),
    ).toThrow(/Question 2: "german.guess"/);
  });
});

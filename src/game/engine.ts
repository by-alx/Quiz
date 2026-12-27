import { emptyAnswers, gameHistory, roundRows, standings } from './scoring';
import type { Answers, Country, GameState, PlayerView, Question } from './types';

export const MAX_NAME_LENGTH = 24;
const MAX_ANSWER_LENGTH = 120;

export function newGame(questions: Question[], questionsName: string): GameState {
  return {
    phase: 'lobby',
    round: 0,
    questions,
    questionsName,
    players: [],
    submissions: [],
    overrides: [],
  };
}

export const cleanName = (name: string) =>
  name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();

/** Returns the new state, or a message for the player when the name can't be used. */
export function addPlayer(
  state: GameState,
  player: { id: string; token: string; name: string },
): GameState | string {
  const name = cleanName(player.name);
  if (!name) return 'Please enter a name.';
  const taken = state.players.some((p) => p.name.toLowerCase() === name.toLowerCase());
  if (taken) return `"${name}" is already taken. Please choose another name.`;
  return { ...state, players: [...state.players, { ...player, name }] };
}

export function removePlayer(state: GameState, playerId: string): GameState {
  return { ...state, players: state.players.filter((p) => p.id !== playerId) };
}

export function setQuestions(state: GameState, questions: Question[], name: string): GameState {
  return state.phase === 'lobby' ? { ...state, questions, questionsName: name } : state;
}

export function startGame(state: GameState): GameState {
  if (state.phase !== 'lobby' || !state.players.length || !state.questions.length) return state;
  return { ...state, phase: 'question', round: 0, submissions: [], overrides: [] };
}

/** Ignored unless it belongs to the round that is currently open. */
export function saveAnswers(
  state: GameState,
  playerId: string,
  round: number,
  answers: Answers,
  submitted: boolean,
): GameState {
  if (state.phase !== 'question' || state.round !== round) return state;
  const clean = (country: Country) => ({
    text: answers[country].text.slice(0, MAX_ANSWER_LENGTH),
    guess: answers[country].guess.slice(0, MAX_ANSWER_LENGTH),
  });
  const submissions = [...state.submissions];
  submissions[round] = {
    ...submissions[round],
    [playerId]: { answers: { german: clean('german'), italian: clean('italian') }, submitted },
  };
  return { ...state, submissions };
}

export function endRound(state: GameState): GameState {
  return state.phase === 'question' ? { ...state, phase: 'results' } : state;
}

export function overrideText(
  state: GameState,
  playerId: string,
  country: Country,
  correct: boolean,
): GameState {
  if (state.phase !== 'results') return state;
  const overrides = [...state.overrides];
  const round = overrides[state.round] ?? {};
  overrides[state.round] = { ...round, [playerId]: { ...round[playerId], [country]: correct } };
  return { ...state, overrides };
}

export const isLastRound = (state: GameState) => state.round >= state.questions.length - 1;

export function nextRound(state: GameState): GameState {
  if (state.phase !== 'results') return state;
  return isLastRound(state)
    ? { ...state, phase: 'finished' }
    : { ...state, phase: 'question', round: state.round + 1 };
}

/** Back to the lobby with the same players and no points. */
export function restart(state: GameState): GameState {
  return { ...state, phase: 'lobby', round: 0, submissions: [], overrides: [] };
}

export function viewFor(state: GameState, playerId: string): PlayerView {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error('Unknown player');
  const inRound = state.phase === 'question' || state.phase === 'results';
  const question = inRound ? state.questions[state.round] : undefined;
  const submissions = inRound ? (state.submissions[state.round] ?? {}) : {};
  const own = submissions[playerId] ?? { answers: emptyAnswers(), submitted: false };
  return {
    phase: state.phase,
    round: state.round,
    totalRounds: state.questions.length,
    you: { id: player.id, name: player.name, ...own },
    players: state.players.map(({ id, name }) => ({
      id,
      name,
      submitted: submissions[id]?.submitted ?? false,
    })),
    question: question
      ? {
          question: question.question,
          textLabel: question.textLabel,
          guessLabel: question.guessLabel,
        }
      : null,
    results:
      state.phase === 'results' && question
        ? { question, rows: roundRows(state, state.round) }
        : null,
    history: gameHistory(state),
    standings: standings(state),
  };
}

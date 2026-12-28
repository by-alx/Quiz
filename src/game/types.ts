export const COUNTRIES = ['german', 'italian'] as const;
export type Country = (typeof COUNTRIES)[number];

export interface CorrectAnswer {
  text: string;
  /** Other spellings that also count as correct. */
  accepted?: string[];
  guess: number;
}

export interface Question extends Record<Country, CorrectAnswer> {
  question: string;
  textLabel: string;
  guessLabel: string;
}

/** Guesses stay as typed; `parseGuess` turns them into numbers for scoring. */
export interface Answer {
  text: string;
  guess: string;
}
export type Answers = Record<Country, Answer>;

export type Phase = 'lobby' | 'question' | 'results' | 'finished';

export interface Player {
  id: string;
  /** Secret known only to the player's browser; lets them resume after a reload. */
  token: string;
  name: string;
  /**
   * Set for good once the player becomes a spectator: the first round they no longer play.
   * Points from earlier rounds stay.
   */
  spectatorFrom?: number;
}

export interface Submission {
  answers: Answers;
  submitted: boolean;
}

export interface GameState {
  phase: Phase;
  round: number;
  questions: Question[];
  questionsName: string;
  players: Player[];
  /** Per round, by player id. */
  submissions: Record<string, Submission>[];
  /** Moderator decisions on text answers. Per round, by player id. */
  overrides: Record<string, Partial<Record<Country, boolean>>>[];
}

export interface CountryScore {
  textCorrect: boolean;
  guessClosest: boolean;
}

export interface RoundRow {
  playerId: string;
  name: string;
  answers: Answers;
  score: Record<Country, CountryScore>;
  points: number;
}

export interface Standing {
  playerId: string;
  name: string;
  total: number;
  /** Points from the round just played. */
  gained: number;
  /** Players with equal points share a rank. */
  rank: number;
  /** Played earlier rounds but only watches now. */
  spectator: boolean;
}

/** The question of a finished round with everyone's answers and points. */
export interface RoundResult {
  question: Question;
  rows: RoundRow[];
}

export interface BoardPlayer extends Submission {
  id: string;
  name: string;
  online: boolean;
  spectator: boolean;
  /** Whether they play, or played, the current round. */
  inRound: boolean;
}

/**
 * What the moderator and spectators see: the open round with its correct answers and
 * everyone's input. Later questions are left out.
 */
export interface BoardView {
  phase: Phase;
  round: number;
  totalRounds: number;
  players: BoardPlayer[];
  question: Question | null;
  rows: RoundRow[];
  standings: Standing[];
  history: RoundResult[];
}

/** What one player is allowed to see. Correct answers appear only after the round. */
export interface PlayerView {
  phase: Phase;
  round: number;
  totalRounds: number;
  you: { id: string; name: string } & Submission;
  players: { id: string; name: string; submitted: boolean }[];
  question: Pick<Question, 'question' | 'textLabel' | 'guessLabel'> | null;
  results: RoundResult | null;
  /** All rounds in order. Empty until the game is over. */
  history: RoundResult[];
  standings: Standing[];
}

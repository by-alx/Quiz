import type { Answers, BoardView, PlayerView } from '../game/types';

/** Messages are sent as JSON strings. */
export type PlayerMessage =
  /** Without a name this only resumes an existing player. */
  | { type: 'hello'; token: string; name?: string }
  | { type: 'answers'; round: number; answers: Answers; submitted: boolean }
  /** Can't be undone. */
  | { type: 'spectate' }
  | { type: 'ping' };

export type HostMessage =
  | { type: 'state'; view: PlayerView }
  | { type: 'board'; board: BoardView; name: string }
  | { type: 'rejected'; reason: string }
  | { type: 'removed' }
  /** The same player opened the quiz in another tab. */
  | { type: 'replaced' }
  | { type: 'pong' };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isAnswer = (value: unknown) =>
  isObject(value) && typeof value.text === 'string' && typeof value.guess === 'string';

/** Anyone with the room code can send data, so check the shape before using it. */
export function readPlayerMessage(data: unknown): PlayerMessage | null {
  if (typeof data !== 'string' || data.length > 5000) return null;
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(message)) return null;
  switch (message.type) {
    case 'ping':
      return { type: 'ping' };
    case 'spectate':
      return { type: 'spectate' };
    case 'hello': {
      const { token, name } = message;
      const valid =
        typeof token === 'string' &&
        token.length >= 16 &&
        (name === undefined || typeof name === 'string');
      return valid ? (message as PlayerMessage) : null;
    }
    case 'answers': {
      const { answers, round, submitted } = message;
      const valid =
        Number.isInteger(round) &&
        typeof submitted === 'boolean' &&
        isObject(answers) &&
        isAnswer(answers.german) &&
        isAnswer(answers.italian);
      return valid ? (message as PlayerMessage) : null;
    }
    default:
      return null;
  }
}

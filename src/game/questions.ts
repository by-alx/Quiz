import { COUNTRIES, type Question } from './types';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFilled = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** Checks question data and throws an error that says which question needs fixing. */
export function parseQuestions(data: unknown): Question[] {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('The file must contain a list with at least one question.');
  }
  data.forEach((item: unknown, index) => {
    const fail = (problem: string): never => {
      throw new Error(`Question ${index + 1}: ${problem}`);
    };
    if (!isObject(item)) return fail('must be an object.');
    for (const key of ['question', 'textLabel', 'guessLabel']) {
      if (!isFilled(item[key])) fail(`"${key}" must be a text.`);
    }
    for (const country of COUNTRIES) {
      const answer = item[country];
      if (!isObject(answer)) return fail(`"${country}" is missing.`);
      if (!isFilled(answer.text)) fail(`"${country}.text" must be a text.`);
      if (typeof answer.guess !== 'number' || !Number.isFinite(answer.guess)) {
        fail(`"${country}.guess" must be a number without quotes or separators.`);
      }
      const { accepted } = answer;
      if (accepted !== undefined && !(Array.isArray(accepted) && accepted.every(isFilled))) {
        fail(`"${country}.accepted" must be a list of texts.`);
      }
    }
  });
  return data as Question[];
}

export function parseQuestionsFile(content: string): Question[] {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`This is not valid JSON. ${error instanceof Error ? error.message : ''}`);
  }
  return parseQuestions(data);
}

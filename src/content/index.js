import { ko } from './ko.js';
import { en } from './en.js';

export const PACKS = { ko, en };
export const allQuestions = (pack) => [...Object.values(pack.chapters).flat(), ...pack.extras];

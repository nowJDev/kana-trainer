// 기본판 원본과 확장 자료로 문자·단어·문장·회화 문항을 구성한다.
import { characterQuestions } from './characters.js';
import { wordQuestions } from './words.js';
import { grammarQuestions } from './grammar.js';
import { readingQuestions } from './reading.js';
import { dialogueQuestions } from './dialogue.js';

export const catalog = [
  ...characterQuestions, ...wordQuestions, ...grammarQuestions, ...readingQuestions, ...dialogueQuestions,
];

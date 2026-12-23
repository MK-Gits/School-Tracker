// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseAnswerKeyFromText, parseQuestionDocument } from '../src/utils/questionTextParser.js';

describe('written answer-key parsing', () => {
    it('matches quick-methods answer headings to numbered questions', () => {
        const text = `DAY 2 – QUESTIONS
1. Number sense
A number leaves a remainder.
Answer: ______
2. Geometry
A rectangle is made.
Answer: ______
DAY 2 – ANSWERS & QUICK METHODS
1. Answer: 17
Explanation: 17 works.
2. Answer: 30 cm
Explanation: The perimeter is 30 cm.
Progress check`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions).toHaveLength(2);
        expect(parsed.questions[0].correctAnswer).toBe('17');
        expect(parsed.questions[1].correctAnswer).toBe('30 cm');
        expect(parsed.diagnostics.keyedCount).toBe(2);

        const answers = parseAnswerKeyFromText(text);
        expect(answers.get(1)?.answer).toBe('17');
        expect(answers.get(2)?.answer).toBe('30 cm');
    });
});

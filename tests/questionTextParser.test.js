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

    it('matches five-choice multiple-choice answer keys', () => {
        const text = `CUMULATIVE EXAM
1. Geography question
(A) Alpha
(B) Bravo
(C) Charlie
(D) Delta
(E) Echo
MASTER TEACHER ANSWER KEY & DETAILED RATIONALES
1. (C) Charlie
Rationale: Charlie is correct.
`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions).toHaveLength(1);
        expect(parsed.questions[0].options).toHaveLength(5);
        expect(parsed.questions[0].correctOption).toBe(2);
        expect(parsed.diagnostics.keyedCount).toBe(1);
    });

    it('does not treat an unused fifth choice slot as missing for four-choice exams', () => {
        const text = `PRACTICE EXAM
1. Linear question
(A) Alpha
(B) Bravo
(C) Charlie
(D) Delta
MASTER TEACHER ANSWER KEY & DETAILED RATIONALES
1. (A) Alpha
Rationale: Alpha is correct.
`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions[0].options).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
        expect(parsed.diagnostics.incompleteMultipleChoice).toEqual([]);
        expect(parsed.diagnostics.warnings).toEqual([]);
    });

    it('splits side-by-side choices and parses teacher-table answer rows', () => {
        const text = `SPANISH MIDTERM
1. Which word means kitchen?
(A) el fregadero (C) el horno
(B) el refrigerador (D) el microondas
TEACHER ANSWER KEY & GRADING RUBRIC
1 (A) el fregadero — Kitchen sink used for washing dishes. 2
`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions).toHaveLength(1);
        expect(parsed.questions[0].options).toEqual([
            'el fregadero',
            'el refrigerador',
            'el horno',
            'el microondas',
        ]);
        expect(parsed.questions[0].correctOption).toBe(0);
        expect(parsed.diagnostics.warnings).toEqual([]);
    });

    it('parses numbered worked-solution answer keys', () => {
        const text = `25. Geometric problem
Answer:
Teacher Answer Key & Step-by-Step Solutions — Form C
25. Geometric solution: w(w + 7) = 120 =⇒ w = 8.
`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions).toHaveLength(1);
        expect(parsed.questions[0].correctAnswer).toBeTruthy();
    });

    it('does not treat directions mentioning an answer key as the answer section', () => {
        const text = `PRACTICE
Directions: Try every question before checking the answer key.
1. Number sense
Find the smallest number.
Answer: ______
2. Geometry
Find the perimeter.
Answer: ______
DAY 5 – ANSWERS & STEP-BY-STEP EXPLANATIONS
1. Number sense — 22
Explanation: 22 works.
2. Geometry — 32 cm
Explanation: The perimeter is 32 cm.
`;

        const parsed = parseQuestionDocument(text);
        expect(parsed.questions).toHaveLength(2);
        expect(parsed.questions[0].prompt).toContain('Find the smallest number.');
        expect(parsed.questions[0].correctAnswer).toBe('22');
        expect(parsed.questions[1].correctAnswer).toBe('32 cm');
    });
});

import { createId } from './id.js';

const questionStart = /^\s*(?:question\s*)?(\d{1,3})[.)]\s+(.+)$/i;
const optionStart = /^\s*(?:\(([A-D])\)|([A-D])[.)\-—:])\s*(.*)$/i;
const pageHeader = /Algebra 1 Comprehensive Practice Exam & Study Guide/i;

const splitInlineChoices = (line) => {
    const markers = [...line.matchAll(/(?:\(([A-D])\)|\b([A-D])[.)])(?=\s)/gi)];
    if (markers.length < 3) return [line];

    const letters = markers.map(marker => (marker[1] || marker[2]).toUpperCase().charCodeAt(0) - 65);
    if (letters[0] !== 0 || letters.some((letter, index) => index > 0 && letter !== letters[index - 1] + 1)) {
        return [line];
    }

    const parts = [];
    let start = 0;
    for (const marker of markers) {
        if (marker.index > start) parts.push(line.slice(start, marker.index).trim());
        start = marker.index;
    }
    parts.push(line.slice(start).trim());
    return parts.filter(Boolean);
};

const normalizeLines = (text) => text
    .replace(/\r/g, '\n')
    .split('\n')
    .flatMap(splitInlineChoices)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter((line, index, lines) => !(
        /^\d+$/.test(line) &&
        (pageHeader.test(lines[index - 1] || '') || pageHeader.test(lines[index + 1] || ''))
    ));

const isPageNoise = (line) => pageHeader.test(line) || /^page\s+\d+$/i.test(line);

const isAnswerSection = (line) => {
    const normalized = line.trim();
    if (!normalized) return false;
    return /^(?:day\s+\d+\s*[-–—]\s*)?(?:answers?\b.*(?:explanation|rationale|quick\s*(?:method|methods)|key|sheet)|answer\s*(?:key|sheet)\b|solutions?\b(?:.*(?:answer|explanation|rationale|method))?|(?:master\s+teacher|teacher(?:'s)?).*?(?:answer\s*(?:key|sheet)|solutions?)|.*\bscoring\s+(?:key|guide)\b)/i.test(normalized);
};

const matchAnswerEntry = (line) => {
    const labeledAnswerMatch = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)\-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)([A-D])(?:\s*(?:[-—–:.)]\s*)?(?:explanation|rationale)\s*:?\s*(.*))?$/i,
    );
    if (labeledAnswerMatch) {
        return {
            number: Number(labeledAnswerMatch[1]),
            correctOption: labeledAnswerMatch[2].toUpperCase().charCodeAt(0) - 65,
            explanation: (labeledAnswerMatch[3] || '').trim(),
        };
    }

    const numberedLetterMatch = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)\-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)?\(([A-D])\)\s*(.*)$/i,
    );
    if (numberedLetterMatch) {
        return {
            number: Number(numberedLetterMatch[1]),
            correctOption: numberedLetterMatch[2].toUpperCase().charCodeAt(0) - 65,
            explanation: numberedLetterMatch[3].trim(),
        };
    }

    const match = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)?(?:([A-D])\s*$|([A-D])\s*(?:[-—–:.)[(]\s*(.*))?)$/i,
    );
    if (!match) return null;

    const letter = match[2] || match[3];
    if (!letter) return null;

    return {
        number: Number(match[1]),
        correctOption: letter.toUpperCase().charCodeAt(0) - 65,
        explanation: (match[4] || '').trim(),
    };
};

const parseSolutionLines = (lines) => {
    const solutions = new Map();
    let current = null;
    const explanationLine = /^\s*explanation\s*:\s*(.*)$/i;
    const rationaleLine = /^\s*rationale\s*:\s*(.*)$/i;

    const saveCurrent = () => {
        if (current) solutions.set(current.number, current);
    };

    for (const line of lines) {
        if (isPageNoise(line)) continue;
        if (/^\s*(?:section\s+(?:ii|iii|iv)|free[- ]response|written[- ]response|rubrics?|scoring rubric)\b/i.test(line)) {
            saveCurrent();
            current = null;
            continue;
        }

        const answerMatch = matchAnswerEntry(line);
        if (answerMatch) {
            saveCurrent();
            current = answerMatch;
            continue;
        }

        const explanationMatch = line.match(explanationLine);
        const rationaleMatch = line.match(rationaleLine);
        if (explanationMatch && current) {
            current.explanation = `${current.explanation} ${explanationMatch[1]}`.trim();
        } else if (rationaleMatch && current) {
            current.explanation = `${current.explanation} ${rationaleMatch[1]}`.trim();
        } else if (current) {
            current.explanation = `${current.explanation} ${line}`.trim();
        }
    }
    saveCurrent();

    return solutions;
};

const parseSolutions = (lines) => {
    const solutionStart = lines.findIndex(isAnswerSection);
    if (solutionStart >= 0) {
        return {
            questionLines: lines.slice(0, solutionStart),
            solutions: parseSolutionLines(lines.slice(solutionStart + 1)),
        };
    }

    const answerEntryStart = lines.findIndex(line => matchAnswerEntry(line));
    if (answerEntryStart >= 0) {
        return {
            questionLines: lines.slice(0, answerEntryStart),
            solutions: parseSolutionLines(lines.slice(answerEntryStart)),
        };
    }

    return { questionLines: lines, solutions: new Map() };
};

const parseWrittenAnswers = (lines) => {
    const answers = new Map();
    let current = null;
    const saveCurrent = () => {
        if (current) answers.set(current.number, current);
    };

    for (const line of lines) {
        if (/^\s*progress check\b/i.test(line)) {
            saveCurrent();
            current = null;
            continue;
        }

        const subjectAnswerMatch = line.match(/^\s*(\d{1,3})[.)]\s+.+?\s+[—–-]\s*(.+)$/);
        if (subjectAnswerMatch) {
            saveCurrent();
            current = {
                number: Number(subjectAnswerMatch[1]),
                answer: subjectAnswerMatch[2].trim(),
                explanation: '',
            };
            continue;
        }

        const answerMatch = line.match(/^\s*(\d{1,3})[.)]\s*answer\s*:\s*(.+)$/i);
        if (answerMatch) {
            saveCurrent();
            current = {
                number: Number(answerMatch[1]),
                answer: answerMatch[2].trim(),
                explanation: '',
            };
            continue;
        }

        if (!current) continue;
        const explanationMatch = line.match(/^\s*explanation\s*:\s*(.*)$/i);
        const shortcutMatch = line.match(/^\s*quick shortcut\s*:\s*(.*)$/i);
        if (explanationMatch) {
            current.explanation = `${current.explanation} ${explanationMatch[1]}`.trim();
        } else if (shortcutMatch) {
            current.explanation = `${current.explanation} ${shortcutMatch[1]}`.trim();
        } else {
            current.explanation = `${current.explanation} ${line}`.trim();
        }
    }
    saveCurrent();

    return answers;
};

const parseFreeResponseQuestions = (lines, answers) => {
    const questions = [];
    let current = null;
    const saveCurrent = () => {
        if (!current) return;
        if (current.lines.some(line => optionStart.test(line))) return;
        const promptLines = [...current.lines];
        if (/^[A-Za-z][A-Za-z &-]{0,35}$/.test(promptLines[0] || '') &&
            (promptLines[0].match(/\S+/g) || []).length <= 4) {
            promptLines.shift();
        }
        const prompt = promptLines.join(' ').trim();
        if (!prompt) return;

        const solution = answers.get(current.number);
        questions.push({
            id: createId(),
            type: 'free-response',
            prompt,
            options: [],
            correctOption: null,
            correctAnswer: solution?.answer || '',
            explanation: solution?.explanation || 'No answer key is available for this question.',
            questionNumber: current.number,
        });
    };

    for (const line of lines) {
        const questionMatch = line.match(questionStart);
        if (questionMatch) {
            saveCurrent();
            current = {
                number: Number(questionMatch[1]),
                lines: [questionMatch[2]],
            };
            continue;
        }

        if (!current || isPageNoise(line) || /^Part\s+[IVX]+:/i.test(line)) continue;
        if (/^\s*answer\s*:\s*_+\s*$/i.test(line)) continue;
        current.lines.push(line);
    }
    saveCurrent();

    return questions;
};

const parseQuestions = (lines, solutions) => {
    const parsed = [];
    let current = null;

    const saveCurrent = () => {
        if (current?.prompt && current.options.some(Boolean)) parsed.push(current);
    };

    for (const line of lines) {
        if (isPageNoise(line) || /^Part\s+[IVX]+:/i.test(line)) continue;
        const questionMatch = line.match(questionStart);
        if (questionMatch) {
            saveCurrent();
            current = {
                number: Number(questionMatch[1]),
                prompt: questionMatch[2],
                options: ['', '', '', ''],
                lastOption: -1,
            };
            continue;
        }

        if (!current) continue;

        const optionMatch = line.match(optionStart);
        if (optionMatch) {
            const optionIndex = (optionMatch[1] || optionMatch[2]).toUpperCase().charCodeAt(0) - 65;
            current.options[optionIndex] = optionMatch[3].trim();
            current.lastOption = optionIndex;
        } else if (current.lastOption >= 0) {
            current.options[current.lastOption] = `${current.options[current.lastOption]} ${line}`.trim();
        } else {
            current.prompt = `${current.prompt} ${line}`.trim();
        }
    }
    saveCurrent();

    const uniqueQuestions = new Map();
    for (const question of parsed) {
        const existing = uniqueQuestions.get(question.number);
        if (!existing || question.options.filter(Boolean).length > existing.options.filter(Boolean).length) {
            uniqueQuestions.set(question.number, {
                ...question,
                options: question.options,
            });
        }
    }

    return [...uniqueQuestions.values()].sort((a, b) => a.number - b.number).map(question => {
        const inlineText = [question.prompt, ...question.options].join(' ');
        const inlineMatch = inlineText.match(
            /\b(?:correct\s+answer|answer)\s*(?:is\s*)?[:=-]\s*([A-D])\b(?:\s*(?:[-—–.)]\s*)?(?:explanation|rationale)\s*[:-]?\s*(.*))?/i,
        );
        const inlineSolution = inlineMatch ? {
            correctOption: inlineMatch[1].toUpperCase().charCodeAt(0) - 65,
            explanation: inlineMatch[2]?.trim() || '',
        } : null;
        const solution = solutions.get(question.number) || inlineSolution;
        const hasCorrectOption = Number.isInteger(solution?.correctOption) &&
            Boolean(question.options[solution.correctOption]);
        return {
            id: createId(),
            type: 'multiple-choice',
            prompt: question.prompt,
            options: question.options,
            correctOption: hasCorrectOption ? solution.correctOption : null,
            explanation: solution?.explanation || 'No answer key is available for this question.',
            questionNumber: question.number,
        };
    }).filter(question => question.prompt);
};

export const parseQuestionsFromText = (text) => {
    const result = parseQuestionDocument(text);
    return result.questions;
};

const detectExpectedQuestionCount = (lines) => {
    const text = lines.join(' ');
    const rangeCounts = [...text.matchAll(/\bquestions?\s+1\s*[-–—]\s*(\d{1,3})\b/gi)]
        .map(match => Number(match[1]));
    const listedCounts = [...text.matchAll(/\b(\d{1,3})\s+(?:original\s+)?(?:[\w-]+\s+){0,3}questions?\b/gi)]
        .map(match => Number(match[1]));
    const counts = [...rangeCounts, ...listedCounts];
    return counts.length ? Math.max(...counts) : null;
};

export const parseQuestionDocument = (text) => {
    const lines = normalizeLines(text);
    const { questionLines, solutions } = parseSolutions(lines);
    const solutionStart = lines.findIndex(isAnswerSection);
    const answers = solutionStart >= 0 ? parseWrittenAnswers(lines.slice(solutionStart + 1)) : new Map();
    const freeResponseQuestions = parseFreeResponseQuestions(
        solutionStart >= 0 ? lines.slice(0, solutionStart) : lines,
        answers,
    );
    const multipleChoiceQuestions = parseQuestions(questionLines, solutions);
    const questionsByNumber = new Map();
    [...multipleChoiceQuestions, ...freeResponseQuestions].forEach(question => {
        if (!questionsByNumber.has(question.questionNumber)) {
            questionsByNumber.set(question.questionNumber, question);
        }
    });
    const questions = [...questionsByNumber.values()].sort((a, b) => a.questionNumber - b.questionNumber);

    if (questions.length === 0) {
        const extractedChars = text.replace(/\s/g, '').length;
        const message = extractedChars < 40
            ? 'This PDF contains little or no selectable text. It may be scanned/image-only and require OCR.'
            : 'Text was extracted, but no supported numbered questions were recognized. Questions should start with a number (for example, "1.") and have question text.';
        throw new Error(message);
    }

    const expectedCount = detectExpectedQuestionCount(lines);
    const incompleteMultipleChoice = questions
        .filter(question => question.type === 'multiple-choice' && question.options.some(option => !option.trim()))
        .map(question => question.questionNumber);
    const unkeyedCount = questions.filter(question =>
        question.type === 'free-response'
            ? !question.correctAnswer?.trim()
            : !Number.isInteger(question.correctOption),
    ).length;
    const warnings = [];

    if (expectedCount && expectedCount !== questions.length) {
        warnings.push(`The PDF appears to contain ${expectedCount} questions, but ${questions.length} were recognized.`);
    }
    if (incompleteMultipleChoice.length > 0) {
        warnings.push(`Multiple-choice questions are missing one or more options: ${incompleteMultipleChoice.join(', ')}.`);
    }
    if (unkeyedCount > 0) {
        warnings.push(`${unkeyedCount} question${unkeyedCount === 1 ? ' has' : 's have'} no matching answer key and will be ungraded.`);
    }

    return {
        questions,
        diagnostics: {
            expectedCount,
            recognizedCount: questions.length,
            multipleChoiceCount: questions.filter(question => question.type === 'multiple-choice').length,
            freeResponseCount: questions.filter(question => question.type === 'free-response').length,
            keyedCount: questions.length - unkeyedCount,
            incompleteMultipleChoice,
            warnings,
        },
    };
};

export const parseAnswerKeyFromText = (text) => {
    const lines = normalizeLines(text);
    const solutions = parseSolutionLines(lines);
    if (solutions.size > 0) return solutions;

    const solutionStart = lines.findIndex(isAnswerSection);
    const writtenAnswers = parseWrittenAnswers(solutionStart >= 0 ? lines.slice(solutionStart + 1) : lines);
    if (writtenAnswers.size > 0) return writtenAnswers;

    throw new Error('No numbered answer-key entries were found. Use entries such as "1. A", "1. Answer: A", or "1. Subject — 17".');
};

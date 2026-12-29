import { createId } from './id.js';

const questionStart = /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})(?:[.):]|\s+[–—-]\s+)\s*(.+)$/i;
const optionStart = /^\s*(?:\(([A-E])\)|([A-E])[.)\-—:])\s*(.*)$/i;
const pageHeader = /Algebra 1 Comprehensive Practice Exam & Study Guide/i;

const cleanQuestionPrompt = (text) => String(text)
    .replace(/\s*(?:answer|ans\.?)\s*:.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

const splitInlineChoices = (line) => {
    const markers = [...line.matchAll(/(?:\(([A-E])\)|\b([A-E])[.)])(?=\s)/gi)];
    if (markers.length < 2) return [line];

    // A-D/E letters inside a choice (for example "Both (A) and (B)") must not
    // turn the choice into inline choices.
    if (!/^\s*\(?[A-E][.)]?\)?\s/.test(line)) return [line];

    const letters = markers.map(marker => (marker[1] || marker[2]).toUpperCase().charCodeAt(0) - 65);
    if (letters[0] > 2 || letters.some((letter, index) => index > 0 && letter <= letters[index - 1])) {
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
    .map(line => line
        .replace(/\s+DIGITAL\s+SAT\s+DIAGNOSTIC\s+PRACTICE\s+EXAM(?:\s+WEST\s+FORSYTH\s+HIGH\s+SCHOOL(?:\s*[—–-]\s*9TH\s+GRADE\s+PREP)?)?.*$/i, '')
        .replace(/\s+WEST\s+FORSYTH\s+HIGH\s+SCHOOL(?:\s*[—–-]\s*9TH\s+GRADE\s+PREP)?.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim())
    .filter(Boolean)
    .filter((line, index, lines) => !(
        /^\d+$/.test(line) &&
        (pageHeader.test(lines[index - 1] || '') || pageHeader.test(lines[index + 1] || ''))
    ));

const isPageNoise = (line) =>
    pageHeader.test(line)
    || /^page\s+\d+$/i.test(line)
    || /^DIGITAL\s+SAT\s+DIAGNOSTIC\s+PRACTICE\s+EXAM\b/i.test(line)
    || /^WEST\s+FORSYTH\s+HIGH\s+SCHOOL\b/i.test(line);
const isSectionBoundary = (line) => /^\s*section\s+(?:\d+|[IVX]+)\b/i.test(line);

const isAnswerSection = (line) => {
    const normalized = line.trim();
    if (!normalized) return false;
    if (/answer\s+each\s+question/i.test(normalized)) return false;
    if (/master\s+answer\s+key/i.test(normalized) &&
        !/complete\s+\d+-?question/i.test(normalized)) {
        return true;
    }
    if (/^(?:directions?|instructions?|answer\s*:)/i.test(normalized)) return false;
    if (/^\s*(?:q(?:uestion)?\s*)?\d{1,3}[.)]/i.test(normalized)) return false;
    if (/teacher\s*(?:&|and)\s*parent\s+answer\s+key|answer\s+key\s*(?:&|and)/i.test(normalized)) return true;
    const headingLike = /^(?:day\s+\d+\s*[-–—]\s*)?(?:[a-z][a-z0-9 &/'-]*\s*[-–—]\s*)?(?:answer\s*(?:key|sheet)|answers?\b|solutions?\b|answer[s]?\s*&\s*(?:explanation|rationale|method)|master\s+teacher|teacher(?:'s)?\b)/i.test(normalized);
    if (!headingLike) return false;
    return /\b(?:answer\s*(?:key|sheet)|answers?\b|solutions?\b|rationale|explanation|quick\s*(?:method|methods)|master\s+teacher|teacher(?:'s)?\b)/i.test(normalized);
};

const matchAnswerEntry = (line) => {
    const teacherTableMatch = line.match(
        /^\s*(\d{1,3})\s+(?:\(([A-E])\)|([A-E])[.)])\s*(.*)$/i,
    );
    if (teacherTableMatch) {
        const letter = teacherTableMatch[2] || teacherTableMatch[3];
        const remainder = (teacherTableMatch[4] || '').trim();
        const explanationStart = remainder.search(/\s+[—–-]\s+/);
        return {
            number: Number(teacherTableMatch[1]),
            correctOption: letter.toUpperCase().charCodeAt(0) - 65,
            explanation: explanationStart >= 0 ? remainder.slice(explanationStart).replace(/^\s+[—–-]\s+/, '').trim() : '',
        };
    }

    const labeledAnswerMatch = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)\-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)([A-E])(?:\s*(?:[-—–:.)]\s*)?(?:explanation|rationale)\s*:?\s*(.*))?$/i,
    );
    if (labeledAnswerMatch) {
        return {
            number: Number(labeledAnswerMatch[1]),
            correctOption: labeledAnswerMatch[2].toUpperCase().charCodeAt(0) - 65,
            explanation: (labeledAnswerMatch[3] || '').trim(),
        };
    }

    const numberedLetterMatch = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)\-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)?\(([A-E])\)\s*(.*)$/i,
    );
    if (numberedLetterMatch) {
        return {
            number: Number(numberedLetterMatch[1]),
            correctOption: numberedLetterMatch[2].toUpperCase().charCodeAt(0) - 65,
            explanation: numberedLetterMatch[3].trim(),
        };
    }

    const match = line.match(
        /^\s*(?:question\s*)?(\d{1,3})\s*[.)-:]\s*(?:answer\s*(?:is\s*)?\s*:?\s*)?(?:([A-E])\s*$|([A-E])\s*(?:[-—–:.)[(]\s*(.*))?)$/i,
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
        const answerLines = lines.slice(solutionStart + 1);
        const writtenAnswers = parseWrittenAnswers(answerLines);
        const solutions = parseSolutionLines(answerLines);
        for (const [number, solution] of writtenAnswers) {
            const letterMatch = String(solution.answer || '').match(/^([A-E])(?:[\s(]|$)/i);
            if (!letterMatch) continue;
            solutions.set(number, {
                number,
                correctOption: letterMatch[1].toUpperCase().charCodeAt(0) - 65,
                explanation: solution.explanation || '',
            });
        }
        return {
            questionLines: lines.slice(0, solutionStart),
            solutions,
        };
    }

    const answerEntryStart = lines.findIndex(line => matchAnswerEntry(line));
    if (answerEntryStart >= 0) {
        const answerLines = lines.slice(answerEntryStart);
        const writtenAnswers = parseWrittenAnswers(answerLines);
        const solutions = parseSolutionLines(answerLines);
        for (const [number, solution] of writtenAnswers) {
            const letterMatch = String(solution.answer || '').match(/^([A-E])(?:[\s(]|$)/i);
            if (!letterMatch) continue;
            solutions.set(number, {
                number,
                correctOption: letterMatch[1].toUpperCase().charCodeAt(0) - 65,
                explanation: solution.explanation || '',
            });
        }
        return {
            questionLines: lines.slice(0, answerEntryStart),
            solutions,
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

        const standaloneNumber = line.match(/^\s*(\d{1,3})[.)]?\s*$/);
        if (standaloneNumber) {
            saveCurrent();
            current = {
                number: Number(standaloneNumber[1]),
                answer: '',
                explanation: '',
            };
            continue;
        }
        const genericEntryMatch = line.match(/^\s*(\d{1,3})[.)]\s*(.+)$/);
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

        const answerMatch = line.match(/^\s*(?:q(?:uestion)?\s*)?(\d{1,3})(?:[.):]|\s+)\s*answer\s*:\s*(.+)$/i);
        if (answerMatch) {
            saveCurrent();
            current = {
                number: Number(answerMatch[1]),
                answer: answerMatch[2].trim(),
                explanation: '',
            };
            continue;
        }

        if (current && !current.answer) {
            current.answer = line.trim();
            continue;
        }

        const stepExplanationMatch = line.match(/^\s*step-by-step\s+explanation\s*:\s*(.*)$/i);
        if (stepExplanationMatch && current) {
            current.explanation = `${current.explanation} ${stepExplanationMatch[1]}`.trim();
            continue;
        }

        if (genericEntryMatch) {
            saveCurrent();
            const originalAnswer = genericEntryMatch[2].trim();
            let answer = originalAnswer;
            const arrowParts = answer.split(/⇒|=›|→|->/);
            if (arrowParts.length > 1) answer = arrowParts.at(-1).trim();
            const equalsParts = answer.split(/\s=\s|=\s(?=[^\d]*(?:\d|[√{([]))/);
            if (equalsParts.length > 1) answer = equalsParts.at(-1).trim();
            if (!answer) answer = originalAnswer;
            answer = answer
                .replace(/\b(?:explanation|rationale)\s*:\s*.*/i, '')
                .replace(/[.,;]\s*$/, '')
                .trim();
            if (!answer) answer = originalAnswer;
            current = {
                number: Number(genericEntryMatch[1]),
                answer,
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

const parseFallbackFreeResponseQuestions = (lines, answers) => {
    const solutionStart = lines.findIndex(isAnswerSection);
    const questionLines = solutionStart >= 0 ? lines.slice(0, solutionStart) : lines;
    const questions = [];
    let current = null;

    const saveCurrent = () => {
        if (!current) return;
        if (current.lines.some(line => optionStart.test(line))) return;
        const prompt = cleanQuestionPrompt(current.lines
            .filter(line => !/^\s*answer\s*&?\s*explanation\s*:/i.test(line))
            .filter(line => !/^\s*answer\s*:\s*$/i.test(line))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim());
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

    for (const line of questionLines) {
        const questionMatch = line.match(questionStart);
        if (questionMatch) {
            saveCurrent();
            current = { number: Number(questionMatch[1]), lines: [questionMatch[2]] };
        } else if (isSectionBoundary(line)) {
            saveCurrent();
            current = null;
        } else if (current && !isPageNoise(line) && !/^Part\s+[IVX]+:/i.test(line)) {
            current.lines.push(line);
        }
    }
    saveCurrent();
    return questions;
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
        const prompt = cleanQuestionPrompt(promptLines.join(' '));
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

        if (isSectionBoundary(line)) {
            saveCurrent();
            current = null;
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
        if (current?.prompt && current.options.some(Boolean)) {
            const optionCount = current.optionCount || 4;
            parsed.push({
                ...current,
                options: current.options.slice(0, optionCount),
            });
        }
    };

    for (const line of lines) {
        if (isSectionBoundary(line)) {
            saveCurrent();
            current = null;
            continue;
        }
        if (isPageNoise(line) || /^Part\s+[IVX]+:/i.test(line)) continue;
        const questionMatch = line.match(questionStart);
        if (questionMatch) {
            saveCurrent();
            current = {
                number: Number(questionMatch[1]),
                prompt: questionMatch[2],
                options: ['', '', '', '', ''],
                lastOption: -1,
                optionCount: 0,
            };
            continue;
        }

        if (!current) continue;

        const optionMatch = line.match(optionStart);
        if (optionMatch) {
            const optionIndex = (optionMatch[1] || optionMatch[2]).toUpperCase().charCodeAt(0) - 65;
            current.options[optionIndex] = optionMatch[3].trim();
            current.lastOption = optionIndex;
            current.optionCount = Math.max(current.optionCount, optionIndex + 1);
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
            /\b(?:correct\s+answer|answer)\s*(?:is\s*)?[:=-]\s*([A-E])\b(?:\s*(?:[-—–.)]\s*)?(?:explanation|rationale)\s*[:-]?\s*(.*))?/i,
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
    const moduleCounts = [...text.matchAll(/\b(\d{1,3})[-\s]+questions?\s+(?:module|practice|exam|test|items?)\b/gi)]
        .map(match => Number(match[1]));
    const listedCounts = [...text.matchAll(/\b(\d{1,3})\s+(?:original\s+)?(?:[\w-]+\s+){0,3}questions\b/gi)]
        .map(match => Number(match[1]));
    const counts = [...rangeCounts, ...moduleCounts, ...listedCounts];
    return counts.length ? Math.max(...counts) : null;
};

export const parseQuestionDocument = (text) => {
    const lines = normalizeLines(text);
    const { questionLines, solutions } = parseSolutions(lines);
    const solutionStart = lines.findIndex(isAnswerSection);
    let answers = solutionStart >= 0 ? parseWrittenAnswers(lines.slice(solutionStart + 1)) : new Map();
    try {
        const fullTextAnswers = parseAnswerKeyFromText(text);
        for (const [number, solution] of fullTextAnswers) {
            if (!answers.has(number) || !answers.get(number)?.answer?.trim()) {
                answers.set(number, solution);
            }
        }
    } catch {
        // Section-specific answers are sufficient when full-document key detection fails.
    }
    const parsedFreeResponseQuestions = parseFreeResponseQuestions(
        solutionStart >= 0 ? lines.slice(0, solutionStart) : lines,
        answers,
    );
    const fallbackFreeResponseQuestions = parseFallbackFreeResponseQuestions(
        solutionStart >= 0 ? lines.slice(0, solutionStart) : lines,
        answers,
    );
    const freeResponseQuestions = fallbackFreeResponseQuestions.length > parsedFreeResponseQuestions.length
        ? fallbackFreeResponseQuestions
        : parsedFreeResponseQuestions;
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
    const solutionStart = lines.findIndex(isAnswerSection);
    const writtenAnswers = parseWrittenAnswers(solutionStart >= 0 ? lines.slice(solutionStart + 1) : lines);
    if (writtenAnswers.size > 0) return writtenAnswers;

    const solutions = parseSolutionLines(lines);
    if (solutions.size > 0) return solutions;

    throw new Error('No numbered answer-key entries were found. Use entries such as "1. A", "1. Answer: A", or "1. Subject — 17".');
};

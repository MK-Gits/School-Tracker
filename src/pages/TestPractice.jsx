import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle, Clock3, FileText, FileUp, Plus, Save, Trash2, X } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { loadData, saveData } from '../utils/storage';
import { extractAnswerKeyFromPdf, extractQuestionsFromPdf } from '../utils/pdfQuestionParser';
import { createId } from '../utils/id';

const STORAGE_KEY = 'test_practice_sets';
const PAGE_SIZE = 10;
const today = () => {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
};
const makeQuestion = () => ({
    type: 'multiple-choice',
    id: createId(),
    prompt: '',
    options: ['', '', '', ''],
    correctOption: null,
    explanation: '',
});
const isFreeResponse = question => question.type === 'free-response' || typeof question.correctAnswer === 'string';
const normalizeFreeResponse = answer => String(answer ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[$,]/g, '')
    .replace(/\s+/g, '');

const isThirdGrade = grade => /\b(?:3rd|third|grade\s*3|3)\b/i.test(String(grade ?? ''));

const extractNumbers = answer => {
    const matches = String(answer ?? '').match(/-?\d+(?:,\d{3})*(?:\.\d+)?(?:\/-?\d+(?:\.\d+)?)?/g) || [];
    return matches.map(match => {
        if (match.includes('/')) {
            const [numerator, denominator] = match.split('/').map(Number);
            return denominator ? numerator / denominator : Number.NaN;
        }
        return Number(match.replace(/,/g, ''));
    }).filter(Number.isFinite);
};

const freeResponseMatches = (studentAnswer, correctAnswer, grade) => {
    if (normalizeFreeResponse(studentAnswer) === normalizeFreeResponse(correctAnswer)) return true;
    if (!isThirdGrade(grade)) return false;

    const correctNumbers = extractNumbers(correctAnswer);
    const studentNumbers = extractNumbers(studentAnswer);
    return correctNumbers.length === 1
        && studentNumbers.some(number => number === correctNumbers[0]);
};

const freeResponseExplanation = (question) => {
    if (!isFreeResponse(question) || !question.correctAnswer?.trim()) {
        return question.explanation || '';
    }
    const correctAnswer = question.correctAnswer.trim();
    const explanation = question.explanation?.trim() || '';
    if (explanation.toLowerCase().includes(correctAnswer.toLowerCase())) return explanation;
    return `Correct answer: ${correctAnswer}.${explanation ? ` ${explanation}` : ''}`;
};

const formatDate = (date) => {
    if (!date) return 'No date set';
    return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

const TestPractice = () => {
    const { currentStudent } = useStudent();
    const { auth } = useAuth();
    const isGuest = Boolean(auth?.guest);
    const [sets, setSets] = useState([]);
    const [mode, setMode] = useState('library');
    const [editingId, setEditingId] = useState(null);
    const [draft, setDraft] = useState(null);
    const [error, setError] = useState('');
    const [loadingSets, setLoadingSets] = useState(true);
    const [importing, setImporting] = useState(false);
    const [importDiagnostics, setImportDiagnostics] = useState(null);
    const [importWarningsConfirmed, setImportWarningsConfirmed] = useState(false);
    const [quizSet, setQuizSet] = useState(null);
    const [answers, setAnswers] = useState({});
    const [checkedAnswers, setCheckedAnswers] = useState({});
    const [page, setPage] = useState(0);
    const [secondsLeft, setSecondsLeft] = useState(null);
    const [result, setResult] = useState(null);
    const [timingTest, setTimingTest] = useState(null);
    const [timingEnabled, setTimingEnabled] = useState(false);
    const [timingMinutes, setTimingMinutes] = useState(30);
    const [reviewSet, setReviewSet] = useState(null);
    const [reviewAttempt, setReviewAttempt] = useState(null);
    const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
    const [finishing, setFinishing] = useState(false);
    const [deletingSetId, setDeletingSetId] = useState(null);
    const finishInProgressRef = useRef(false);
    const setsRef = useRef([]);

    useEffect(() => {
        setsRef.current = sets;
    }, [sets]);

    useEffect(() => {
        let cancelled = false;
        if (!currentStudent?.id) return undefined;

        setLoadingSets(true);
        setError('');
        setMode('library');
        setDraft(null);
        setQuizSet(null);
        setResult(null);
        setImportDiagnostics(null);
        setImportWarningsConfirmed(false);

        const loadSets = async () => {
            try {
                let storedSets = await api.getTestPracticeSets(currentStudent.id);
                const legacySets = loadData(STORAGE_KEY, []);
                if (storedSets.length === 0 && Array.isArray(legacySets) && legacySets.length > 0) {
                    await api.saveTestPracticeSets(currentStudent.id, legacySets);
                    storedSets = legacySets;
                }
                if (!cancelled) {
                    setSets(Array.isArray(storedSets) ? storedSets : []);
                    saveData(STORAGE_KEY, Array.isArray(storedSets) ? storedSets : []);
                }
            } catch (loadError) {
                console.error('Failed to load practice tests from database', loadError);
                if (!cancelled) {
                    const cachedSets = loadData(STORAGE_KEY, []);
                    setSets(Array.isArray(cachedSets) ? cachedSets : []);
                    setError('Could not load practice tests from the database. Showing locally cached tests if available.');
                }
            } finally {
                if (!cancelled) setLoadingSets(false);
            }
        };
        loadSets();
        return () => {
            cancelled = true;
        };
    }, [currentStudent?.id]);

    const persistSets = useCallback(async (updatedSets) => {
        if (!currentStudent?.id) throw new Error('Select a student before saving practice tests.');
        await api.saveTestPracticeSets(currentStudent.id, updatedSets);
        setSets(updatedSets);
        saveData(STORAGE_KEY, updatedSets);
    }, [currentStudent?.id]);

    const saveQuizProgress = useCallback(async () => {
        if (!quizSet) return;
        const updatedSets = setsRef.current.map(testSet => testSet.id === quizSet.id
            ? {
                ...testSet,
                progress: {
                    answers,
                    checkedAnswers,
                    page,
                },
            }
            : testSet);
        await persistSets(updatedSets);
    }, [answers, checkedAnswers, page, persistSets, quizSet]);

    useEffect(() => {
        if (mode !== 'quiz' || !quizSet) return undefined;
        const saveTimer = window.setTimeout(() => {
            saveQuizProgress().catch(saveError => {
                console.error('Failed to save practice test progress', saveError);
            });
        }, 400);
        return () => window.clearTimeout(saveTimer);
    }, [answers, checkedAnswers, mode, page, quizSet, saveQuizProgress]);

    const finishQuiz = useCallback(async () => {
        if (finishInProgressRef.current) return;
        finishInProgressRef.current = true;
        setFinishing(true);
        setFinishConfirmOpen(false);
        if (!quizSet) {
            finishInProgressRef.current = false;
            setFinishing(false);
            return;
        }
        const correct = quizSet.questions.reduce(
            (total, question) => total + (
                Number.isInteger(question.correctOption)
                    ? answers[question.id] === question.correctOption ? 1 : 0
                    : isFreeResponse(question) && question.correctAnswer?.trim()
                        ? freeResponseMatches(answers[question.id], question.correctAnswer, currentStudent?.grade) ? 1 : 0
                        : 0
            ),
            0,
        );
        const gradedTotal = quizSet.questions.filter(question =>
            Number.isInteger(question.correctOption) || (isFreeResponse(question) && question.correctAnswer?.trim()),
        ).length;
        const attempt = {
            id: createId(),
            completedAt: new Date().toISOString(),
            score: correct,
            total: gradedTotal,
            questionCount: quizSet.questions.length,
            answers: { ...answers },
            checkedAnswers: { ...checkedAnswers },
            reviewed: false,
            status: 'completed',
        };
        const updatedSets = sets.map(testSet => testSet.id === quizSet.id
            ? { ...testSet, attempts: [...(testSet.attempts || []), attempt], progress: null }
            : testSet);
        try {
            await persistSets(updatedSets);
        } catch (saveError) {
            console.error('Failed to save practice test attempt', saveError);
            setError('Could not save this attempt to the database. Please check the connection and try again.');
            setSecondsLeft(null);
            finishInProgressRef.current = false;
            setFinishing(false);
            return;
        }
        setResult(attempt);
        setMode('result');
        setSecondsLeft(null);
        finishInProgressRef.current = false;
        setFinishing(false);
    }, [answers, checkedAnswers, currentStudent?.grade, persistSets, quizSet, sets]);

    useEffect(() => {
        if (mode !== 'quiz' || secondsLeft === null) return undefined;
        if (secondsLeft <= 0) {
            finishQuiz();
            return undefined;
        }
        const timer = window.setTimeout(() => setSecondsLeft(value => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [finishQuiz, mode, secondsLeft]);

    const latestScores = useMemo(() => new Map(sets.map(testSet => [
        testSet.id,
        testSet.attempts?.at(-1),
    ])), [sets]);

    const startNewSet = () => {
        setError('');
        setImportDiagnostics(null);
        setImportWarningsConfirmed(false);
        setEditingId(null);
        setDraft({
            title: '',
            timeAllowed: null,
            date: today(),
            questions: [makeQuestion()],
        });
        setMode('editor');
    };

    const editSet = (testSet) => {
        setError('');
        setImportDiagnostics(null);
        setImportWarningsConfirmed(false);
        setEditingId(testSet.id);
        setDraft({
            title: testSet.title,
            timeAllowed: testSet.timeAllowed,
            date: testSet.date,
            questions: testSet.questions.map(question => ({ ...question, options: [...question.options] })),
            pdfPages: testSet.pdfPages || [],
            attempts: testSet.attempts || [],
        });
        setMode('editor');
    };

    const importPdf = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            setError('Choose a PDF file to import questions.');
            return;
        }
        setError('');
        setImporting(true);
        try {
            const { questions, diagnostics, sourcePages } = await extractQuestionsFromPdf(file);
            setEditingId(null);
            setImportDiagnostics(diagnostics);
            setImportWarningsConfirmed(false);
            setDraft({
                title: file.name.replace(/\.pdf$/i, ''),
                timeAllowed: null,
                date: today(),
                questions,
                pdfPages: sourcePages,
            });
            setMode('editor');
        } catch (importError) {
            setImportDiagnostics(null);
            setImportWarningsConfirmed(false);
            setError(importError.message || 'The PDF could not be read.');
        } finally {
            setImporting(false);
        }
    };

    const importAnswerKey = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            setError('Choose a PDF answer key.');
            return;
        }
        setError('');
        setImporting(true);
        try {
            const answerKey = await extractAnswerKeyFromPdf(file);
            let matched = 0;
            const questions = draft.questions.map((question, index) => {
                const questionNumber = question.questionNumber ?? index + 1;
                const solution = answerKey.get(questionNumber);
                if (!solution) return question;
                if (isFreeResponse(question) && typeof solution.answer === 'string') {
                    matched += 1;
                    return {
                        ...question,
                        correctAnswer: solution.answer,
                        explanation: solution.explanation || 'No explanation was included in the answer-key PDF.',
                    };
                }
                if (!question.options?.[solution.correctOption]) return question;
                matched += 1;
                return {
                    ...question,
                    correctOption: solution.correctOption,
                    explanation: solution.explanation || `The answer key marks ${String.fromCharCode(65 + solution.correctOption)} as correct. No explanation was included in the answer-key PDF.`,
                };
            });
            if (matched === 0) {
                throw new Error('No answer-key entries matched these questions. Make sure question numbers in both PDFs correspond.');
            }
            setDraft(previous => ({ ...previous, questions }));
            setError(`Matched answer-key entries for ${matched} of ${questions.length} questions.`);
        } catch (importError) {
            setError(importError.message || 'The answer-key PDF could not be read.');
        } finally {
            setImporting(false);
        }
    };

    const updateQuestion = (questionId, updates) => {
        setDraft(previous => ({
            ...previous,
            questions: previous.questions.map(question => question.id === questionId
                ? { ...question, ...updates }
                : question),
        }));
    };

    const saveDraft = async () => {
        const title = draft.title.trim();
        const validQuestions = draft.questions.filter(question => question.prompt.trim());
        if (!title) {
            setError('Add a title for this test.');
            return;
        }
        if (validQuestions.length === 0) {
            setError('Add at least one question before saving.');
            return;
        }
        if (importDiagnostics?.warnings.length && !importWarningsConfirmed) {
            setError('Review the import warnings and confirm that the recognized questions are correct before saving.');
            return;
        }
        const incompleteQuestions = validQuestions.flatMap((question, index) => {
            if (isFreeResponse(question)) return [];
            const options = Array.isArray(question.options) ? question.options : [];
            const missingChoices = [0, 1, 2, 3].filter(choice => !options[choice]?.trim());
            const invalidCorrectAnswer = question.correctOption !== null && (
                !Number.isInteger(question.correctOption) ||
                !options[question.correctOption]?.trim()
            );
            if (missingChoices.length === 0 && !invalidCorrectAnswer) return [];

            const number = question.questionNumber ?? index + 1;
            const missingLabel = missingChoices.length
                ? `missing ${missingChoices.map(choice => String.fromCharCode(65 + choice)).join(', ')}`
                : 'has a correct answer that does not match an available choice';
            return [`Question ${number} ${missingLabel}`];
        });
        if (incompleteQuestions.length > 0) {
            setError(`${incompleteQuestions.join('; ')}. Fill in the missing choices or remove questions that are not multiple choice.`);
            return;
        }
        const savedSet = {
            ...draft,
            id: editingId || createId(),
            title,
            timeAllowed: null,
            questions: validQuestions.map(question => ({
                ...question,
                explanation: question.explanation.trim() || (
                    isFreeResponse(question)
                        ? question.correctAnswer?.trim()
                            ? 'No explanation was provided for this answer.'
                            : 'No answer key is available for this question.'
                        : Number.isInteger(question.correctOption)
                            ? `The answer key marks ${String.fromCharCode(65 + question.correctOption)} as correct. No explanation was provided.`
                            : 'No answer key is available for this question.'
                ),
            })),
            attempts: draft.attempts || [],
        };
        try {
            await persistSets(editingId
                ? sets.map(testSet => testSet.id === editingId ? savedSet : testSet)
                : [savedSet, ...sets]);
        } catch (saveError) {
            console.error('Failed to save practice test', saveError);
            setError(saveError?.message
                ? `Could not save this practice test: ${saveError.message}`
                : 'Could not save this practice test to the database. Please check the connection and try again.');
            return;
        }
        setMode('library');
        setDraft(null);
        setError('');
    };

    const deleteSet = async (setId) => {
        if (!window.confirm('Delete this test and its saved scores?')) return;
        setDeletingSetId(setId);
        try {
            const updatedSets = setsRef.current.filter(testSet => testSet.id !== setId);
            await persistSets(updatedSets);
        } catch (deleteError) {
            console.error('Failed to delete practice test', deleteError);
            setError('Could not delete this practice test from the database. Please try again.');
        } finally {
            setDeletingSetId(null);
        }
    };

    const startQuiz = (testSet, timed = false, minutes = 30) => {
        const progress = testSet.progress;
        finishInProgressRef.current = false;
        setFinishing(false);
        setFinishConfirmOpen(false);
        setQuizSet(testSet);
        setAnswers(progress?.answers || {});
        setCheckedAnswers(progress?.checkedAnswers || {});
        setPage(progress?.page || 0);
        setResult(null);
        setSecondsLeft(timed ? Math.max(1, Number(minutes) || 30) * 60 : null);
        setMode('quiz');
    };

    const exitQuiz = async () => {
        try {
            await saveQuizProgress();
        } catch (saveError) {
            console.error('Failed to save practice test progress', saveError);
            setError('Could not save partial progress. Please try again.');
        }
        setMode('library');
    };

    const openAttemptReview = (testSet, attempt) => {
        setReviewSet(testSet);
        setReviewAttempt(attempt);
        setMode('attempt-review');
    };

    const markAttemptReviewed = async () => {
        if (!reviewSet || !reviewAttempt) return;
        const reviewedAt = new Date().toISOString();
        const updatedSets = sets.map(testSet => testSet.id === reviewSet.id
            ? {
                ...testSet,
                attempts: (testSet.attempts || []).map(attempt => attempt.id === reviewAttempt.id
                    ? { ...attempt, reviewed: true, reviewedAt, status: 'completed' }
                    : attempt),
            }
            : testSet);
        try {
            await persistSets(updatedSets);
            setReviewAttempt(previous => ({ ...previous, reviewed: true, reviewedAt, status: 'completed' }));
        } catch (saveError) {
            console.error('Failed to save parent/teacher review', saveError);
            setError('Could not save the review status. Please try again.');
        }
    };

    const currentQuestions = quizSet?.questions.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) || [];
    const pageCount = Math.ceil((quizSet?.questions.length || 0) / PAGE_SIZE);
    const timeLabel = secondsLeft === null
        ? ''
        : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

    if (mode === 'editor' && draft) {
        return (
            <section className="space-y-6">
                <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <button onClick={() => setMode('library')} className="mb-3 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white">
                            <ArrowLeft size={16} /> Back to tests
                        </button>
                        <h1 className="text-3xl font-bold">{editingId ? 'Review Test' : 'Create Test'}</h1>
                        <p className="mt-1 text-gray-400">Review every imported question, answer, and explanation before saving.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-3 font-semibold hover:bg-white/5 ${importing ? 'pointer-events-none opacity-60' : ''}`}>
                            <FileUp size={18} /> {importing ? 'Reading PDF…' : 'Import Answer Key PDF'}
                            <input type="file" accept="application/pdf,.pdf" onChange={importAnswerKey} className="sr-only" disabled={importing} />
                        </label>
                        <button onClick={saveDraft} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold hover:bg-primary/80">
                            <Save size={18} /> Save Test
                        </button>
                    </div>
                </header>

                <div className="grid gap-4 rounded-2xl border border-white/10 bg-surface/40 p-5 md:grid-cols-3">
                    <label className="text-sm text-gray-300 md:col-span-3">Test title
                        <input value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" placeholder="e.g. Biology Unit 4" />
                    </label>
                    <label className="text-sm text-gray-300">Test date
                        <input type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" />
                    </label>
                </div>

                {importDiagnostics && <div role="status" className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
                    <p className="font-semibold text-white">
                        Import check: {importDiagnostics.recognizedCount} question{importDiagnostics.recognizedCount === 1 ? '' : 's'} recognized
                        {importDiagnostics.expectedCount ? ` of ${importDiagnostics.expectedCount} expected` : ''}
                    </p>
                    <p className="text-gray-300">
                        {importDiagnostics.multipleChoiceCount} multiple-choice · {importDiagnostics.freeResponseCount} written-response · {importDiagnostics.keyedCount} with answer keys
                    </p>
                    {importDiagnostics.warnings.length > 0
                        ? <>
                            <ul className="list-inside list-disc space-y-1 text-amber-200">
                                {importDiagnostics.warnings.map(warning => <li key={warning}>{warning}</li>)}
                            </ul>
                            <label className="flex items-start gap-2 pt-2 text-gray-200">
                                <input
                                    type="checkbox"
                                    checked={importWarningsConfirmed}
                                    onChange={event => {
                                        setImportWarningsConfirmed(event.target.checked);
                                        setError('');
                                    }}
                                />
                                <span>I reviewed the warnings and verified the imported questions above.</span>
                            </label>
                        </>
                        : <p className="text-green-300">Question count, answer choices, and answer-key mapping look complete. Review the imported content before saving.</p>}
                </div>}

                {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

                <div className="space-y-4">
                    {draft.questions.map((question, index) => (
                        <article key={question.id} className="space-y-4 rounded-2xl border border-white/10 bg-surface/30 p-5">
                            <div className="flex items-center justify-between">
                                <h2 className="font-semibold">Question {question.questionNumber ?? index + 1}</h2>
                                {draft.questions.length > 1 && <button aria-label={`Remove question ${index + 1}`} onClick={() => setDraft({ ...draft, questions: draft.questions.filter(item => item.id !== question.id) })} className="text-gray-500 hover:text-red-300"><Trash2 size={17} /></button>}
                            </div>
                            <label className="block text-sm text-gray-300">Question text
                                <textarea value={question.prompt} onChange={event => updateQuestion(question.id, { prompt: event.target.value })} rows="2" className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" />
                            </label>
                            {isFreeResponse(question)
                                ? isGuest
                                    ? <div className="rounded-lg border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200">Correct answer is hidden for students.</div>
                                    : <label className="block text-sm text-gray-300">Correct answer
                                        <input value={question.correctAnswer || ''} onChange={event => updateQuestion(question.id, { correctAnswer: event.target.value })} className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" placeholder="Leave blank if no answer key is available" />
                                    </label>
                                : <div className="grid gap-3 md:grid-cols-2">
                                    {question.options.map((option, optionIndex) => (
                                        <label key={optionIndex} className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/20 p-3 text-sm text-gray-300">
                                            {!isGuest && <input type="radio" name={`correct-${question.id}`} checked={question.correctOption === optionIndex} onChange={() => updateQuestion(question.id, { correctOption: optionIndex })} aria-label={`Mark choice ${String.fromCharCode(65 + optionIndex)} correct`} />}
                                            <span className="w-full">
                                                <span className="mb-1 block text-xs text-gray-500">Choice {String.fromCharCode(65 + optionIndex)}</span>
                                                <input value={option} onChange={event => updateQuestion(question.id, { options: question.options.map((value, i) => i === optionIndex ? event.target.value : value) })} className="w-full border-b border-white/10 bg-transparent py-1 text-white focus:border-primary focus:outline-none" />
                                            </span>
                                        </label>
                                    ))}
                                </div>}
                            {isGuest
                                ? <div className="rounded-lg border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200">Explanation and answer-key details are hidden for students.</div>
                                : <label className="block text-sm text-gray-300">Explanation (shown after answering)
                                    <textarea value={question.explanation} onChange={event => updateQuestion(question.id, { explanation: event.target.value })} rows="2" className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" placeholder={Number.isInteger(question.correctOption) ? 'Explain why this answer is correct' : 'No answer key is available for this question'} />
                                </label>}
                        </article>
                    ))}
                    <button onClick={() => setDraft({ ...draft, questions: [...draft.questions, makeQuestion()] })} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-gray-300 hover:bg-white/5">
                        <Plus size={18} /> Add Question
                    </button>
                </div>
            </section>
        );
    }

    if (mode === 'quiz' && quizSet) {
        return (
            <section className="space-y-6">
                {finishConfirmOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="finish-confirm-title">
                        <div className="w-full max-w-md space-y-5 rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl">
                            <h2 id="finish-confirm-title" className="text-xl font-bold">Finish this test?</h2>
                            <p className="text-sm text-gray-400">This will submit the test once. Make sure you are ready before confirming.</p>
                            <div className="flex justify-end gap-3">
                                <button type="button" disabled={finishing} onClick={() => setFinishConfirmOpen(false)} className="rounded-xl border border-white/10 px-4 py-2 text-gray-300 hover:bg-white/5 disabled:opacity-50">Cancel</button>
                                <button type="button" disabled={finishing} onClick={finishQuiz} className="rounded-xl bg-primary px-4 py-2 font-semibold disabled:opacity-50">{finishing ? 'Submitting...' : 'Yes, Finish Test'}</button>
                            </div>
                        </div>
                    </div>
                )}
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <button onClick={exitQuiz} className="mb-3 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"><X size={16} /> Exit quiz</button>
                        <h1 className="text-3xl font-bold">{quizSet.title}</h1>
                        <p className="mt-1 text-gray-400">Questions {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, quizSet.questions.length)} of {quizSet.questions.length}</p>
                    </div>
                    {secondsLeft !== null && <div className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-mono text-lg ${secondsLeft < 60 ? 'border-red-400/30 text-red-300' : 'border-white/10 text-white'}`}><Clock3 size={18} /> {timeLabel}</div>}
                </header>
                {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                <div className="space-y-4">
                    {currentQuestions.map((question, index) => {
                        const questionNumber = page * PAGE_SIZE + index + 1;
                        const selected = answers[question.id];
                        const freeResponse = isFreeResponse(question);
                        const answered = freeResponse
                            ? Boolean(checkedAnswers[question.id])
                            : Object.prototype.hasOwnProperty.call(answers, question.id);
                        const hasAnswerKey = freeResponse
                            ? Boolean(question.correctAnswer?.trim())
                            : Number.isInteger(question.correctOption);
                        const isCorrect = freeResponse
                            ? hasAnswerKey && freeResponseMatches(selected, question.correctAnswer, currentStudent?.grade)
                            : selected === question.correctOption;
                        return (
                            <article key={question.id} className="space-y-4 rounded-2xl border border-white/10 bg-surface/30 p-5">
                                <h2 className="font-semibold">{questionNumber}. {question.prompt}</h2>
                                {quizSet.pdfPages?.some(page => page.pageNumber === question.pdfPageNumber) && (
                                    <details open={question.pdfVisualNeeded ? true : undefined} className="rounded-xl border border-white/10 bg-black/20 p-3">
                                        <summary className="cursor-pointer text-sm font-semibold text-primary">View source PDF page {question.pdfPageNumber}</summary>
                                        <img
                                            src={quizSet.pdfPages.find(page => page.pageNumber === question.pdfPageNumber)?.dataUrl}
                                            alt={`Source page ${question.pdfPageNumber} for question ${questionNumber}`}
                                            className="mt-3 max-h-[75vh] w-full rounded-lg border border-white/10 object-contain"
                                        />
                                    </details>
                                )}
                                {freeResponse
                                    ? <div className="space-y-3">
                                        <input
                                            value={selected || ''}
                                            onChange={event => setAnswers(previous => ({ ...previous, [question.id]: event.target.value }))}
                                            disabled={answered}
                                            aria-label={`Your answer for question ${questionNumber}`}
                                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white disabled:opacity-70"
                                            placeholder="Type your answer"
                                        />
                                        {!answered && <button
                                            disabled={!selected?.trim()}
                                            onClick={() => setCheckedAnswers(previous => ({ ...previous, [question.id]: true }))}
                                            className="rounded-lg bg-primary px-4 py-2 font-semibold disabled:opacity-40"
                                        >Check answer</button>}
                                    </div>
                                    : <div className="grid gap-2 md:grid-cols-2">
                                        {question.options.map((option, optionIndex) => {
                                            const isSelected = selected === optionIndex;
                                            const color = answered && hasAnswerKey && optionIndex === question.correctOption
                                                ? 'border-green-400/50 bg-green-500/10 text-green-200'
                                                : answered && hasAnswerKey && isSelected
                                                    ? 'border-red-400/50 bg-red-500/10 text-red-200'
                                                    : 'border-white/10 bg-black/20 text-gray-200 hover:bg-white/5';
                                            return (
                                                <button key={optionIndex} disabled={answered} onClick={() => setAnswers(previous => ({ ...previous, [question.id]: optionIndex }))} className={`rounded-xl border p-3 text-left transition-colors ${color}`}>
                                                    <span className="mr-2 font-semibold">{String.fromCharCode(65 + optionIndex)}.</span>{option}
                                                </button>
                                            );
                                        })}
                                    </div>}
                                {answered && (
                                    <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
                                        <p className={`text-sm font-semibold ${!hasAnswerKey ? 'text-amber-200' : isCorrect ? 'text-green-300' : 'text-red-300'}`}>
                                            {!hasAnswerKey
                                                ? 'No answer key is available for this question.'
                                                : isCorrect
                                                    ? 'Correct!'
                                                    : freeResponse
                                                        ? `Not quite. Correct answer: ${question.correctAnswer}`
                                                        : `Not quite. Correct answer: ${String.fromCharCode(65 + question.correctOption)}. ${question.options[question.correctOption]}`}
                                        </p>
                                        <div>
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">Explanation</h3>
                                            <p className="mt-1 text-sm leading-relaxed text-gray-200">
                                                {freeResponseExplanation(question) || (!hasAnswerKey
                                                    ? 'No answer key is available for this question.'
                                                    : 'No explanation was provided for this question.')}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
                <footer className="flex items-center justify-between">
                    <button disabled={page === 0} onClick={() => setPage(value => value - 1)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 disabled:opacity-40"><ArrowLeft size={17} /> Previous 10</button>
                    {page + 1 < pageCount
                        ? <button onClick={() => setPage(value => value + 1)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold">Next 10 <ArrowRight size={17} /></button>
                        : <button disabled={finishing} onClick={() => setFinishConfirmOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold disabled:opacity-50"><CheckCircle size={17} /> Finish Test</button>}
                </footer>
            </section>
        );
    }

    if (mode === 'attempt-review' && reviewSet && reviewAttempt) {
        const attemptAnswers = reviewAttempt.answers || {};
        return (
            <section className="space-y-6">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <button onClick={() => setMode('library')} className="mb-3 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"><ArrowLeft size={16} /> Back to tests</button>
                        <h1 className="text-3xl font-bold">Parent / Teacher Review</h1>
                        <p className="mt-1 text-gray-400">{reviewSet.title} · Completed {new Date(reviewAttempt.completedAt).toLocaleString()}</p>
                    </div>
                    <button
                        onClick={markAttemptReviewed}
                        disabled={reviewAttempt.reviewed}
                        className="rounded-xl border border-green-400/30 bg-green-500/10 px-4 py-3 font-semibold text-green-200 disabled:opacity-60"
                    >
                        {reviewAttempt.reviewed ? 'Review completed · Test completed' : 'Mark review complete'}
                    </button>
                </header>
                {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                {!reviewAttempt.answers && (
                    <p className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200">Answer details are not available for attempts saved before answer review was added.</p>
                )}
                <div className="space-y-4">
                    {reviewSet.questions.map((question, index) => {
                        const studentAnswer = attemptAnswers[question.id];
                        const hasAnswerKey = Number.isInteger(question.correctOption) || (isFreeResponse(question) && Boolean(question.correctAnswer?.trim()));
                        const correct = Number.isInteger(question.correctOption)
                            ? studentAnswer === question.correctOption
                            : isFreeResponse(question) && question.correctAnswer?.trim()
                                ? freeResponseMatches(studentAnswer, question.correctAnswer, currentStudent?.grade)
                                : null;
                        const studentAnswerText = Number.isInteger(question.correctOption)
                            ? Number.isInteger(studentAnswer)
                                ? `${String.fromCharCode(65 + studentAnswer)}. ${question.options[studentAnswer]}`
                                : 'Not answered'
                            : String(studentAnswer ?? '').trim() || 'Not answered';
                        const correctAnswerText = Number.isInteger(question.correctOption)
                            ? `${String.fromCharCode(65 + question.correctOption)}. ${question.options[question.correctOption]}`
                            : question.correctAnswer || 'No answer key';
                        return (
                            <article key={question.id} className="rounded-2xl border border-white/10 bg-surface/30 p-5">
                                <div className="flex items-start justify-between gap-3">
                                    <h2 className="font-semibold">{index + 1}. {question.prompt}</h2>
                                    {hasAnswerKey && (
                                        <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${correct ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'}`}>
                                            {correct ? 'Correct' : 'Wrong'}
                                        </span>
                                    )}
                                </div>
                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <div className="rounded-xl bg-black/20 p-3"><p className="text-xs uppercase text-gray-500">Student answer</p><p className="mt-1 text-gray-200">{studentAnswerText}</p></div>
                                    <div className="rounded-xl bg-green-500/5 p-3"><p className="text-xs uppercase text-gray-500">Correct answer</p><p className="mt-1 text-green-200">{correctAnswerText}</p></div>
                                </div>
                                {freeResponseExplanation(question) && <p className="mt-3 text-sm text-gray-400">{freeResponseExplanation(question)}</p>}
                            </article>
                        );
                    })}
                </div>
            </section>
        );
    }

    if (mode === 'result' && result && quizSet) {
        const percentage = Math.round((result.score / result.total) * 100);
        return (
            <section className="mx-auto max-w-2xl space-y-6 rounded-3xl border border-white/10 bg-surface/40 p-8 text-center">
                <CheckCircle size={44} className="mx-auto text-green-300" />
                <h1 className="text-3xl font-bold">Test completed</h1>
                <p className="text-gray-400">{quizSet.title} · {formatDate(quizSet.date)}</p>
                <p className="text-5xl font-bold text-primary">{result.total > 0 ? `${result.score}/${result.total}` : '—'}</p>
                <p className="text-lg text-gray-300">
                    {result.total > 0
                        ? `Score: ${percentage}%${result.total < result.questionCount ? ` (${result.questionCount - result.total} ungraded without an answer key)` : ''}`
                        : 'No answer key was available to score this test.'}
                </p>
                <p className="text-sm text-gray-500">Completed {new Date(result.completedAt).toLocaleString()}</p>
                <div className="flex flex-wrap justify-center gap-3">
                    <button onClick={() => openAttemptReview(quizSet, result)} className="rounded-xl border border-white/10 px-5 py-3 font-semibold hover:bg-white/5">Review Answers</button>
                    <button onClick={() => setMode('library')} className="rounded-xl bg-primary px-5 py-3 font-semibold">Back to Test Practice</button>
                </div>
            </section>
        );
    }

    return (
        <section className="space-y-6">
            <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <h1 className="text-3xl font-bold">Test Practice</h1>
                    <p className="mt-1 text-gray-400">Import a test PDF, review its questions, then practice untimed or optionally enable timing.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-3 font-semibold hover:bg-white/5 ${importing ? 'pointer-events-none opacity-60' : ''}`}>
                        <FileUp size={18} /> {importing ? 'Reading PDF…' : 'Import PDF'}
                        <input type="file" accept="application/pdf,.pdf" onChange={importPdf} className="sr-only" disabled={importing} />
                    </label>
                    <button onClick={startNewSet} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-semibold hover:bg-primary/80"><Plus size={18} /> Create Test</button>
                </div>
            </header>

            {timingTest && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="timing-dialog-title">
                    <div className="w-full max-w-md space-y-5 rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl">
                        <h2 id="timing-dialog-title" className="text-xl font-bold">Start {timingTest.title}</h2>
                        <label className="flex items-center gap-3 text-sm text-gray-200">
                            <input type="checkbox" checked={timingEnabled} onChange={event => setTimingEnabled(event.target.checked)} className="h-4 w-4" />
                            Enable timing
                        </label>
                        {timingEnabled && (
                            <label className="block text-sm text-gray-300">Time limit (minutes)
                                <input type="number" min="1" value={timingMinutes} onChange={event => setTimingMinutes(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white" />
                            </label>
                        )}
                        <div className="flex justify-end gap-3">
                            <button type="button" onClick={() => setTimingTest(null)} className="rounded-xl border border-white/10 px-4 py-2 text-gray-300 hover:bg-white/5">Cancel</button>
                            <button type="button" onClick={() => {
                                const testToStart = timingTest;
                                setTimingTest(null);
                                startQuiz(testToStart, timingEnabled, timingMinutes);
                            }} className="rounded-xl bg-primary px-4 py-2 font-semibold">Start</button>
                        </div>
                    </div>
                </div>
            )}

            {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}
            <p className="rounded-xl border border-white/5 bg-white/[0.03] p-4 text-sm text-gray-400">PDF import extracts selectable text only. Scanned/image-only documents need OCR and cannot be imported. If the test PDF has no answer key, import a separate answer-key PDF from the review screen; questions without a matching key will be identified and left ungraded.</p>

            {loadingSets
                ? <div role="status" className="rounded-2xl border border-white/10 py-16 text-center text-gray-400">Loading saved practice tests…</div>
                : sets.length === 0
                    ? <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center text-gray-500"><FileText size={32} className="mx-auto mb-3 opacity-60" /><p>No tests yet. Import a PDF or create a test to get started.</p></div>
                    : <div className="grid gap-4 md:grid-cols-2">
                        {sets.map(testSet => {
                            const score = latestScores.get(testSet.id);
                            return (
                                <article key={testSet.id} className="space-y-4 rounded-2xl border border-white/10 bg-surface/30 p-5">
                                    <div className="flex items-start justify-between gap-3 overflow-hidden">
                                        <div className="min-w-0">
                                            <h2 className="break-words text-xl font-semibold [overflow-wrap:anywhere]">{testSet.title}</h2>
                                            <p className="mt-1 text-sm text-gray-400">{formatDate(testSet.date)} · Untimed by default · {testSet.questions.length} questions</p>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label={`Delete ${testSet.title}`}
                                            onClick={(event) => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                deleteSet(testSet.id);
                                            }}
                                            disabled={deletingSetId === testSet.id}
                                            className="shrink-0 cursor-pointer rounded-lg p-2 text-gray-500 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                    <p className="text-sm text-gray-400">{score ? score.total > 0
                                        ? `Latest score: ${score.score}/${score.total} (${Math.round(score.score / score.total * 100)}%)${score.total < (score.questionCount || testSet.questions.length) ? ` · ${((score.questionCount || testSet.questions.length) - score.total)} ungraded` : ''}`
                                        : 'Latest attempt had no answer key to score against'
                                        : 'No score recorded yet'}</p>
                                    <div className="flex gap-2">
                                        {testSet.attempts?.length > 0
                                            ? <button type="button" disabled className="flex-1 rounded-xl border border-green-400/30 bg-green-500/10 px-4 py-2.5 font-semibold text-green-300 disabled:cursor-default disabled:opacity-100">Completed</button>
                                            : <button onClick={() => {
                                                setTimingEnabled(false);
                                                setTimingMinutes(30);
                                                setTimingTest(testSet);
                                            }} className="flex-1 rounded-xl bg-primary px-4 py-2.5 font-semibold hover:bg-primary/80">{testSet.progress ? 'Resume Test' : 'Start Test'}</button>}
                                        {!isGuest && <button onClick={() => editSet(testSet)} className="rounded-xl border border-white/10 px-4 py-2.5 text-gray-300 hover:bg-white/5">Review / Edit</button>}
                                    </div>
                                    {testSet.attempts?.length > 0 && (
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="space-y-1">
                                                <p className="text-xs text-gray-500">
                                                    {testSet.attempts.length} attempt{testSet.attempts.length === 1 ? '' : 's'} saved
                                                    {testSet.attempts.at(-1)?.reviewed ? ' · Parent/teacher review completed' : ' · Awaiting parent/teacher review'}
                                                </p>
                                            </div>
                                            <button onClick={() => openAttemptReview(testSet, testSet.attempts.at(-1))} className="text-sm font-semibold text-primary hover:text-accent">Review answers</button>
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>}
        </section>
    );
};

export default TestPractice;

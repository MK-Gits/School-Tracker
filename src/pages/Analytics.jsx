import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity,
    BookOpen,
    CheckCircle,
    Clock3,
    GraduationCap,
    NotebookPen,
    Target,
    Users,
} from 'lucide-react';
import { api } from '../utils/api';
import { useStudent } from '../context/StudentContext';
import { formatDateKey } from '../utils/dateUtils';
import { pageLabels } from '../utils/pageAnalytics';

const initialData = {
    syllabus: [],
    grades: [],
    daily: {},
    activities: [],
    clubs: [],
    notes: [],
    diagrams: [],
    practiceSets: [],
};

const requireArray = (value, label) => {
    if (!Array.isArray(value)) throw new Error(`Could not load ${label}: unexpected data format.`);
    return value;
};

const StatCard = ({ label, value, detail, icon: Icon, color }) => (
    <article className="rounded-2xl border border-white/10 bg-surface/40 p-5">
        <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 ${color}`}>
            {React.createElement(Icon, { size: 20 })}
        </div>
        <p className="text-sm text-gray-400">{label}</p>
        <p className="mt-1 text-3xl font-bold">{value}</p>
        <p className="mt-1 text-xs text-gray-500">{detail}</p>
    </article>
);

const Analytics = () => {
    const { currentStudent } = useStudent();
    const [loadResult, setLoadResult] = useState({ studentId: null, data: initialData, error: '' });
    const [pageUsageResult, setPageUsageResult] = useState({ studentId: null, pages: [], error: '' });
    const loading = !currentStudent?.id || loadResult.studentId !== currentStudent.id;
    const data = loading ? initialData : loadResult.data;
    const error = loading ? '' : loadResult.error;

    useEffect(() => {
        if (!currentStudent?.id) return undefined;
        let cancelled = false;
        const refreshPageUsage = (event) => {
            if (event?.detail?.studentId && event.detail.studentId !== currentStudent.id) return;
            api.getPageUsage(currentStudent.id).then(result => {
                if (!Array.isArray(result.pages)) throw new Error('Page usage response has an invalid format.');
                if (!cancelled) {
                    setPageUsageResult({ studentId: currentStudent.id, pages: result.pages, error: '' });
                }
            }).catch(loadError => {
                console.error('Failed to load page usage analytics', loadError);
                if (!cancelled) {
                    setPageUsageResult({
                        studentId: currentStudent.id,
                        pages: [],
                        error: loadError.message || 'Could not load tab usage.',
                    });
                }
            });
        };
        refreshPageUsage();
        window.addEventListener('page_usage_updated', refreshPageUsage);
        return () => {
            cancelled = true;
            window.removeEventListener('page_usage_updated', refreshPageUsage);
        };
    }, [currentStudent?.id]);

    useEffect(() => {
        let cancelled = false;
        if (!currentStudent?.id) return undefined;

        Promise.all([
            api.getSyllabus(currentStudent.id),
            api.getGrades(currentStudent.id),
            api.getDailyTasks(currentStudent.id),
            api.getActivities(currentStudent.id),
            api.getClubs(currentStudent.id),
            api.getNotes(currentStudent.id),
            api.getDiagrams(currentStudent.id),
            api.getTestPracticeSets(currentStudent.id),
        ]).then(([syllabus, grades, daily, activities, clubs, notes, diagrams, practiceSets]) => {
            if (daily === null || typeof daily !== 'object' || Array.isArray(daily)) {
                throw new Error('Could not load daily tasks: unexpected data format.');
            }
            const loaded = {
                syllabus: requireArray(syllabus, 'syllabus'),
                grades: requireArray(grades, 'gradebook'),
                daily,
                activities: requireArray(activities, 'activities'),
                clubs: requireArray(clubs, 'clubs'),
                notes: requireArray(notes, 'study notes'),
                diagrams: requireArray(diagrams, 'diagrams'),
                practiceSets: requireArray(practiceSets, 'practice tests'),
            };
            if (!cancelled) setLoadResult({ studentId: currentStudent.id, data: loaded, error: '' });
        }).catch(loadError => {
            console.error('Failed to load analytics data', loadError);
            if (!cancelled) {
                setLoadResult({
                    studentId: currentStudent.id,
                    data: initialData,
                    error: loadError.message || 'Could not load analytics data. Please try again.',
                });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [currentStudent?.id]);

    const stats = useMemo(() => {
        const topics = data.syllabus.flatMap(subject => Array.isArray(subject.topics) ? subject.topics : []);
        const completedTopics = topics.filter(topic => topic.status === 'completed').length;
        const gradedTests = data.grades.filter(test => test.score !== '' && test.score !== null && test.score !== undefined)
            .map(test => Number(test.score))
            .filter(Number.isFinite);
        const gradeAverage = gradedTests.length
            ? Math.round(gradedTests.reduce((sum, score) => sum + score, 0) / gradedTests.length)
            : null;

        const tasks = Object.values(data.daily).flatMap(dayTasks => Array.isArray(dayTasks) ? dayTasks : []);
        const completedTasks = tasks.filter(task => task?.completed).length;
        const clubsTasks = data.clubs.flatMap(club => Array.isArray(club.tasks) ? club.tasks : []);
        const clubHours = data.clubs.flatMap(club => Array.isArray(club.activities) ? club.activities : [])
            .reduce((sum, activity) => sum + (Number(activity.hours) || 0), 0);
        const activities = data.activities;
        const validProgress = activities.map(activity => Number(activity.progress))
            .filter(progress => Number.isFinite(progress));
        const practiceAttempts = data.practiceSets.flatMap(set => Array.isArray(set.attempts) ? set.attempts : []);
        const scoredPracticeAttempts = practiceAttempts.filter(attempt =>
            Number(attempt.total) > 0 && Number.isFinite(Number(attempt.score)),
        );
        const practiceAverage = scoredPracticeAttempts.length
            ? Math.round(scoredPracticeAttempts.reduce((sum, attempt) => sum + Number(attempt.score) / Number(attempt.total) * 100, 0) / scoredPracticeAttempts.length)
            : null;
        const weeklyTasks = Array.from({ length: 7 }, (_, index) => {
            const date = new Date();
            date.setDate(date.getDate() - (6 - index));
            const key = formatDateKey(date);
            const dayTasks = Array.isArray(data.daily[key]) ? data.daily[key] : [];
            return {
                label: date.toLocaleDateString(undefined, { weekday: 'short' }),
                completed: dayTasks.filter(task => task?.completed).length,
                total: dayTasks.length,
            };
        });

        const subjectGrades = data.syllabus.map(subject => {
            const scores = gradedTests.length
                ? data.grades.filter(test => test.subject === subject.name && test.score !== '' && test.score !== null && test.score !== undefined)
                    .map(test => Number(test.score))
                    .filter(Number.isFinite)
                : [];
            return {
                id: subject.id,
                name: subject.name,
                average: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
                completed: (Array.isArray(subject.topics) ? subject.topics : []).filter(topic => topic.status === 'completed').length,
                total: Array.isArray(subject.topics) ? subject.topics.length : 0,
            };
        });

        return {
            topicCount: topics.length,
            completedTopics,
            syllabusPercent: topics.length ? Math.round(completedTopics / topics.length * 100) : null,
            gradeAverage,
            gradedTestCount: gradedTests.length,
            taskCount: tasks.length,
            completedTasks,
            taskPercent: tasks.length ? Math.round(completedTasks / tasks.length * 100) : null,
            clubHours,
            clubTaskCount: clubsTasks.length,
            completedClubTasks: clubsTasks.filter(task => task?.completed).length,
            activityCount: activities.length,
            averageProgress: validProgress.length ? Math.round(validProgress.reduce((sum, value) => sum + value, 0) / validProgress.length) : null,
            activityHistoryCount: activities.reduce((sum, activity) => sum + (Array.isArray(activity.history) ? activity.history.length : 0), 0),
            noteCount: data.notes.length,
            diagramCount: data.diagrams.length,
            practiceSetCount: data.practiceSets.length,
            practiceAttemptCount: practiceAttempts.length,
            practiceAverage,
            clubCount: data.clubs.length,
            weeklyTasks,
            subjectGrades,
        };
    }, [data]);

    const pageUsage = pageUsageResult.studentId === currentStudent?.id
        ? pageUsageResult
        : { pages: [], error: '' };
    const mostUsedPages = pageUsage.pages
        .filter(usage => pageLabels[usage.path] && Number(usage.count) > 0)
        .map(usage => ({
            path: usage.path,
            label: pageLabels[usage.path],
            count: Number(usage.count),
            lastVisited: usage.lastVisited,
        }))
        .sort((a, b) => b.count - a.count);
    const highestPageUsage = mostUsedPages[0]?.count || 0;
    const totalPageVisits = mostUsedPages.reduce((total, page) => total + page.count, 0);

    if (loading) {
        return <div role="status" className="py-16 text-center text-gray-400">Loading analytics…</div>;
    }

    return (
        <section className="space-y-7">
            <header>
                <h1 className="text-3xl font-bold">Analytics</h1>
                <p className="mt-1 text-gray-400">
                    A complete view of {currentStudent?.name || 'your'} learning activity across the app.
                </p>
            </header>

            {error && (
                <div role="alert" className="rounded-xl border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-200">
                    {error}
                </div>
            )}

            {!error && <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard label="Syllabus complete" value={stats.syllabusPercent === null ? '—' : `${stats.syllabusPercent}%`} detail={`${stats.completedTopics} of ${stats.topicCount} topics`} icon={BookOpen} color="text-indigo-300" />
                    <StatCard label="Grade average" value={stats.gradeAverage === null ? '—' : `${stats.gradeAverage}%`} detail={`${stats.gradedTestCount} graded tests`} icon={GraduationCap} color="text-sky-300" />
                    <StatCard label="Daily tasks complete" value={stats.taskPercent === null ? '—' : `${stats.taskPercent}%`} detail={`${stats.completedTasks} of ${stats.taskCount} tasks`} icon={CheckCircle} color="text-green-300" />
                    <StatCard label="Club hours" value={stats.clubHours.toLocaleString(undefined, { maximumFractionDigits: 1 })} detail={`${stats.completedClubTasks} of ${stats.clubTaskCount} club tasks complete`} icon={Clock3} color="text-amber-300" />
                </div>

                <div className="grid gap-6 xl:grid-cols-2">
                    <article className="rounded-2xl border border-white/10 bg-surface/40 p-5">
                        <h2 className="text-lg font-semibold">Daily task completion</h2>
                        <p className="mt-1 text-sm text-gray-400">Completed tasks over the past seven days</p>
                        {stats.weeklyTasks.some(day => day.total > 0)
                            ? <div className="mt-6 flex h-48 items-end gap-3 border-b border-white/10 px-2">
                                {stats.weeklyTasks.map(day => {
                                    const percent = day.total ? Math.round(day.completed / day.total * 100) : 0;
                                    return (
                                        <div key={day.label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                                            <span className="text-xs text-gray-400">{day.total ? `${percent}%` : '—'}</span>
                                            <div className="flex h-[72%] w-full items-end rounded-t-md bg-white/5">
                                                <div
                                                    title={`${day.completed} of ${day.total} tasks`}
                                                    className="w-full rounded-t-md bg-primary/80 transition-colors group-hover:bg-primary"
                                                    style={{ height: `${day.total ? Math.max(percent, 4) : 0}%` }}
                                                />
                                            </div>
                                            <span className="text-xs text-gray-500">{day.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            : <p className="py-12 text-center text-sm text-gray-500">Log daily tasks to see your weekly completion trend.</p>}
                    </article>

                    <article className="rounded-2xl border border-white/10 bg-surface/40 p-5">
                        <h2 className="text-lg font-semibold">Subject progress</h2>
                        <p className="mt-1 text-sm text-gray-400">Syllabus completion and gradebook averages</p>
                        {stats.subjectGrades.length
                            ? <div className="mt-5 space-y-5">
                                {stats.subjectGrades.map(subject => (
                                    <div key={subject.id}>
                                        <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                                            <span className="truncate font-medium">{subject.name}</span>
                                            <span className="shrink-0 text-gray-400">
                                                {subject.average === null ? 'No grades' : `${subject.average}%`}
                                                {' · '}
                                                {subject.total ? `${subject.completed}/${subject.total} topics` : 'No topics'}
                                            </span>
                                        </div>
                                        <div className="h-2 overflow-hidden rounded-full bg-white/5">
                                            <div className="h-full rounded-full bg-primary" style={{ width: `${subject.total ? subject.completed / subject.total * 100 : 0}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            : <p className="py-12 text-center text-sm text-gray-500">Add subjects to your syllabus to see progress here.</p>}
                    </article>
                </div>

                <div>
                    <h2 className="mb-3 text-lg font-semibold">Across your trackers</h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <StatCard label="Activities" value={stats.activityCount} detail={`${stats.averageProgress === null ? 'No' : `${stats.averageProgress}% average`} progress · ${stats.activityHistoryCount} updates`} icon={Activity} color="text-purple-300" />
                        <StatCard label="Practice tests" value={stats.practiceSetCount} detail={`${stats.practiceAttemptCount} attempts · ${stats.practiceAverage === null ? 'No scored' : `${stats.practiceAverage}% average`} score`} icon={Target} color="text-pink-300" />
                        <StatCard label="Study materials" value={stats.noteCount + stats.diagramCount} detail={`${stats.noteCount} notes · ${stats.diagramCount} diagrams`} icon={NotebookPen} color="text-cyan-300" />
                        <StatCard label="Clubs" value={stats.clubCount} detail={`${stats.completedClubTasks} of ${stats.clubTaskCount} tasks done · ${stats.clubHours} hours`} icon={Users} color="text-orange-300" />
                    </div>
                </div>

                <article className="rounded-2xl border border-white/10 bg-surface/40 p-5">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-semibold">Most-used tabs</h2>
                            <p className="mt-1 text-sm text-gray-400">
                                {pageUsage.error
                                    ? pageUsage.error
                                    : totalPageVisits
                                        ? `${totalPageVisits} page visits recorded`
                                        : 'Tab visits will be counted as you use the app.'}
                            </p>
                        </div>
                        <span className="text-xs text-gray-500">Saved to the database</span>
                    </div>
                    {mostUsedPages.length
                        ? <ol className="mt-5 space-y-4">
                            {mostUsedPages.map((page, index) => (
                                <li key={page.path} className="flex items-center gap-3">
                                    <span className="w-6 shrink-0 text-sm font-semibold text-gray-500">{index + 1}</span>
                                    <div className="min-w-0 flex-1">
                                        <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                                            <span className="truncate font-medium">{page.label}</span>
                                            <span className="shrink-0 text-gray-400">
                                                {page.count} {page.count === 1 ? 'visit' : 'visits'}
                                            </span>
                                        </div>
                                        <div className="h-2 overflow-hidden rounded-full bg-white/5">
                                            <div
                                                className="h-full rounded-full bg-primary"
                                                style={{ width: `${Math.max(4, page.count / highestPageUsage * 100)}%` }}
                                            />
                                        </div>
                                        {page.lastVisited && (
                                            <p className="mt-1 text-xs text-gray-500">
                                                Last opened {new Date(page.lastVisited).toLocaleDateString()}
                                            </p>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ol>
                        : <p className="py-8 text-center text-sm text-gray-500">Open another tab to start building your usage stats.</p>}
                    <p className="mt-4 border-t border-white/5 pt-3 text-xs text-gray-500">
                        Usage is stored in the analytics page-visits table and kept separate for each student profile.
                    </p>
                </article>
            </>}
        </section>
    );
};

export default Analytics;

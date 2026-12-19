import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle, CircleHelp, Compass, Database, Users } from 'lucide-react';

const pageGuides = [
    {
        id: 'dashboard',
        title: 'Dashboard',
        path: '/dashboard',
        summary: 'Your at-a-glance overview of schoolwork and recent progress.',
        steps: [
            'Review pending assignments, syllabus progress, grade averages, upcoming tests, and recent activity.',
            'Use the test and assignment controls shown on the dashboard to update records or scores.',
            'Use the sidebar to open the tracker where you want to add or edit details.',
        ],
    },
    {
        id: 'daily',
        title: 'Daily Tracker',
        path: '/daily',
        summary: 'Plan and review work by date with a calendar and daily activity log.',
        steps: [
            'Choose a calendar date to see that day’s tasks and activity.',
            'Add a task or syllabus review, then mark it complete when finished.',
            'Log a test or review item when you want it associated with a particular day.',
            'Use the calendar arrows to move between months; days with activity are marked.',
        ],
    },
    {
        id: 'syllabus',
        title: 'Syllabus & Homework',
        path: '/syllabus',
        summary: 'Organize subjects into topics and track topic-level homework and tasks.',
        steps: [
            'Add a subject, then add topics under it. An IXL code is optional.',
            'Mark a topic complete to update syllabus progress.',
            'Add tasks to a topic, search topics, or expand and collapse subjects to focus your view.',
            'If you provide an IXL code, the app can create a related activity entry.',
        ],
    },
    {
        id: 'gradebook',
        title: 'Gradebook',
        path: '/gradebook',
        summary: 'Keep test records and see overall and subject grade averages.',
        steps: [
            'Add a test record with its date, subject, name, and score.',
            'Edit a score from its test record or remove a record you no longer need.',
            'Scores are used to calculate the overall average and subject averages.',
        ],
    },
    {
        id: 'activities',
        title: 'Activities & Extracurriculars',
        path: '/activities',
        summary: 'Track progress in IXL, sports, music, coding, and other activities.',
        steps: [
            'Choose a category, enter an activity name, and add it to your list.',
            'Update its progress as it changes; progress updates are recorded in activity history.',
            'Add notes for context and review the activity timeline.',
        ],
    },
    {
        id: 'notes',
        title: 'Study Notes',
        path: '/notes',
        summary: 'Create searchable, subject-based notes with Markdown and math formatting.',
        steps: [
            'Create a note with a title, subject/category, content, and optional key formulas.',
            'Use the search and category filters to find notes; pin useful notes for quicker access.',
            'Edit or delete a note when it changes. Markdown and supported math notation can be previewed.',
        ],
    },
    {
        id: 'notebook',
        title: 'Google Notebook',
        path: '/notebook',
        summary: 'Prepare a study summary from saved notes for use with NotebookLM.',
        steps: [
            'Review the generated summary and the notes included in it.',
            'Copy the summary, then open NotebookLM to use it as a source.',
            'This page uses your saved study notes; it does not automatically upload them to Google.',
        ],
    },
    {
        id: 'diagram',
        title: 'Diagram',
        path: '/diagram',
        summary: 'Create and save visual study diagrams with the Excalidraw editor.',
        steps: [
            'Enter a diagram title and draw in the editor.',
            'Choose “Save to DB” to save your current diagram to the selected student profile.',
            'Search saved diagrams to find previous work, or start a new diagram when needed.',
        ],
    },
    {
        id: 'clubs',
        title: 'Clubs & Extracurriculars',
        path: '/clubs',
        summary: 'Keep club roles, tasks, events, volunteer hours, and milestones together.',
        steps: [
            'Create a club with its name, role, and optional description.',
            'Use the page tabs to manage tasks, dates and events, activity/hour logs, and updates.',
            'Log hours with a date and description; the page totals hours across your clubs.',
        ],
    },
    {
        id: 'test-practice',
        title: 'Test Practice',
        path: '/test-practice',
        summary: 'Create practice tests manually or import selectable text from a PDF.',
        steps: [
            'Create a test or import a PDF, then review the questions before saving.',
            'Add or check the answer key and explanations. Importing works with selectable PDF text; scanned image-only PDFs need OCR first.',
            'Start a timed quiz, answer the questions, and finish to save the attempt and score.',
            'Questions without an answer key are left ungraded. Saved attempts are included in Analytics.',
        ],
    },
    {
        id: 'analytics',
        title: 'Analytics',
        path: '/analytics',
        summary: 'Review learning progress and activity across the app for the selected student.',
        steps: [
            'See syllabus completion, grade averages, daily task completion, club hours, activity progress, study materials, and practice-test results.',
            'Compare subject progress and inspect the recent daily-task completion chart.',
            'Most-used tabs counts page visits saved in the analytics database table, separately for each student. Tracking starts when a page is opened; previous visits are not available.',
        ],
    },
];

const Documentation = () => (
    <main className="space-y-8">
        <header className="rounded-3xl border border-white/10 bg-gradient-to-br from-primary/15 via-surface/40 to-secondary/10 p-6 md:p-8">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <BookOpen size={24} />
            </div>
            <h1 className="text-3xl font-bold">Help &amp; Documentation</h1>
            <p className="mt-2 max-w-3xl text-gray-300">
                A guide to the pages in EduTracker, what each one does, and how to get started.
                Your records are organized by the student profile selected in the sidebar.
            </p>
        </header>

        <section aria-labelledby="quick-start-heading" className="rounded-2xl border border-white/10 bg-surface/30 p-5 md:p-6">
            <div className="mb-4 flex items-center gap-3">
                <Compass className="text-primary" size={21} />
                <h2 id="quick-start-heading" className="text-xl font-semibold">Quick start</h2>
            </div>
            <ol className="grid gap-4 md:grid-cols-3">
                <li className="flex gap-3 rounded-xl bg-white/[0.03] p-4">
                    <span className="font-bold text-primary">1</span>
                    <span className="text-sm text-gray-300">Select or create the student profile you want to work with in the sidebar.</span>
                </li>
                <li className="flex gap-3 rounded-xl bg-white/[0.03] p-4">
                    <span className="font-bold text-primary">2</span>
                    <span className="text-sm text-gray-300">Start with the Syllabus, Gradebook, or Daily Tracker to enter school information.</span>
                </li>
                <li className="flex gap-3 rounded-xl bg-white/[0.03] p-4">
                    <span className="font-bold text-primary">3</span>
                    <span className="text-sm text-gray-300">Visit Dashboard for a summary and Analytics for trends across your trackers.</span>
                </li>
            </ol>
        </section>

        <section aria-labelledby="page-guide-heading" className="space-y-4">
            <div className="flex items-center gap-3">
                <CircleHelp className="text-primary" size={21} />
                <h2 id="page-guide-heading" className="text-xl font-semibold">Page guide</h2>
            </div>
            <nav aria-label="Documentation sections" className="flex flex-wrap gap-2">
                {pageGuides.map(guide => (
                    <a
                        key={guide.id}
                        href={`#${guide.id}`}
                        className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-gray-300 transition hover:border-primary/40 hover:text-white"
                    >
                        {guide.title}
                    </a>
                ))}
            </nav>
            <div className="grid gap-4 lg:grid-cols-2">
                {pageGuides.map(guide => (
                    <article
                        key={guide.id}
                        id={guide.id}
                        className="scroll-mt-6 rounded-2xl border border-white/10 bg-surface/30 p-5"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-semibold">{guide.title}</h3>
                                <p className="mt-1 text-sm text-gray-400">{guide.summary}</p>
                            </div>
                            <Link
                                to={guide.path}
                                aria-label={`Open ${guide.title}`}
                                className="shrink-0 rounded-lg p-2 text-primary transition hover:bg-primary/10"
                            >
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                        <ol className="mt-4 space-y-2.5">
                            {guide.steps.map((step, index) => (
                                <li key={step} className="flex gap-2.5 text-sm leading-relaxed text-gray-300">
                                    <span className="mt-0.5 shrink-0 text-xs font-semibold text-primary">{index + 1}.</span>
                                    <span>{step}</span>
                                </li>
                            ))}
                        </ol>
                    </article>
                ))}
            </div>
        </section>

        <section aria-labelledby="profiles-sync-heading" className="grid gap-4 md:grid-cols-2">
            <article className="rounded-2xl border border-white/10 bg-surface/30 p-5">
                <div className="mb-3 flex items-center gap-3">
                    <Users className="text-primary" size={20} />
                    <h2 id="profiles-sync-heading" className="text-lg font-semibold">Student profiles</h2>
                </div>
                <p className="text-sm leading-relaxed text-gray-400">
                    Use the profile selector in the sidebar to switch students, or choose “Add Student” to create
                    another profile. Trackers and Analytics use the currently selected student.
                </p>
            </article>
            <article className="rounded-2xl border border-white/10 bg-surface/30 p-5">
                <div className="mb-3 flex items-center gap-3">
                    <Database className="text-primary" size={20} />
                    <h2 className="text-lg font-semibold">Saving and connectivity</h2>
                </div>
                <p className="text-sm leading-relaxed text-gray-400">
                    The sidebar shows whether the app is connected, offline, or syncing queued changes.
                    Most tracker changes save as you make them. Tab-usage events are saved to the database
                    and associated with the selected student; visits are queued locally if the app is offline.
                </p>
            </article>
        </section>

        <p className="flex items-start gap-2 rounded-xl border border-primary/15 bg-primary/5 p-4 text-sm text-gray-400">
            <CheckCircle size={17} className="mt-0.5 shrink-0 text-primary" />
            Tip: If a number in Dashboard or Analytics looks unexpected, open the relevant tracker to check or update its source records.
        </p>
    </main>
);

export default Documentation;

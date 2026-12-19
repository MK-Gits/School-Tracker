// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';

const apiMock = vi.hoisted(() => ({
    getSyllabus: vi.fn(),
    getGrades: vi.fn(),
    getDailyTasks: vi.fn(),
    getActivities: vi.fn(),
    getClubs: vi.fn(),
    getNotes: vi.fn(),
    getDiagrams: vi.fn(),
    getTestPracticeSets: vi.fn(),
    getPageUsage: vi.fn(),
    recordPageVisit: vi.fn(),
    saveTestPracticeSets: vi.fn(),
}));

vi.mock('../src/utils/api', () => ({ api: apiMock }));
vi.mock('../src/context/StudentContext', () => ({
    useStudent: () => ({ currentStudent: { id: 'student-1', name: 'Alex', grade: '8th' } }),
}));
vi.mock('../src/utils/storage', () => ({
    loadData: () => [],
    saveData: vi.fn(),
}));
vi.mock('../src/utils/pdfQuestionParser', () => ({
    extractAnswerKeyFromPdf: vi.fn(),
    extractQuestionsFromPdf: vi.fn(),
}));
vi.mock('@excalidraw/excalidraw', () => ({
    Excalidraw: () => <div data-testid="excalidraw-editor" />,
}));

import Dashboard from '../src/pages/Dashboard';
import DailyTracker from '../src/pages/DailyTracker';
import SyllabusTracker from '../src/pages/SyllabusTracker';
import Gradebook from '../src/pages/Gradebook';
import ActivitiesTracker from '../src/pages/ActivitiesTracker';
import StudyNotes from '../src/pages/StudyNotes';
import GoogleNotebook from '../src/pages/GoogleNotebook';
import DiagramPage from '../src/pages/DiagramPage';
import ClubsTracker from '../src/pages/ClubsTracker';
import TestPractice from '../src/pages/TestPractice';
import Analytics from '../src/pages/Analytics';
import Documentation from '../src/pages/Documentation';

const renderPage = (Page) => render(
    <MemoryRouter>
        {React.createElement(Page)}
    </MemoryRouter>,
);

beforeEach(() => {
    apiMock.getSyllabus.mockResolvedValue([]);
    apiMock.getGrades.mockResolvedValue([]);
    apiMock.getDailyTasks.mockResolvedValue({});
    apiMock.getActivities.mockResolvedValue([]);
    apiMock.getClubs.mockResolvedValue([]);
    apiMock.getNotes.mockResolvedValue([]);
    apiMock.getDiagrams.mockResolvedValue([]);
    apiMock.getTestPracticeSets.mockResolvedValue([]);
    apiMock.getPageUsage.mockResolvedValue({ pages: [] });
    apiMock.recordPageVisit.mockResolvedValue({ recorded: true });
    apiMock.saveTestPracticeSets.mockResolvedValue([]);
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('app pages', () => {
    it('renders the Dashboard', async () => {
        renderPage(Dashboard);
        expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    });

    it('renders the Daily Tracker', async () => {
        renderPage(DailyTracker);
        expect(await screen.findByRole('heading', { name: 'Daily Tracker' })).toBeInTheDocument();
    });

    it('renders the Syllabus Tracker', async () => {
        renderPage(SyllabusTracker);
        expect(await screen.findByRole('heading', { name: 'Syllabus & Homework' })).toBeInTheDocument();
    });

    it('renders the Gradebook', async () => {
        renderPage(Gradebook);
        expect(await screen.findByRole('heading', { name: 'Gradebook' })).toBeInTheDocument();
    });

    it('renders the Activities Tracker', async () => {
        renderPage(ActivitiesTracker);
        expect(await screen.findByRole('heading', { name: 'Activities & Extracurriculars' })).toBeInTheDocument();
    });

    it('renders Study Notes', async () => {
        renderPage(StudyNotes);
        expect(await screen.findByRole('heading', { name: 'Study Notes' })).toBeInTheDocument();
    });

    it('renders Google Notebook', async () => {
        renderPage(GoogleNotebook);
        expect(await screen.findByRole('heading', { name: 'Google Notebook' })).toBeInTheDocument();
    });

    it('renders the Diagram workspace and editor', async () => {
        renderPage(DiagramPage);
        expect(await screen.findByRole('heading', { name: /draw and save real excalidraw diagrams/i })).toBeInTheDocument();
        expect(screen.getByTestId('excalidraw-editor')).toBeInTheDocument();
    });

    it('renders Clubs & Extracurriculars', async () => {
        renderPage(ClubsTracker);
        expect(await screen.findByRole('heading', { name: 'Clubs & Extracurriculars' })).toBeInTheDocument();
    });

    it('renders Test Practice', async () => {
        renderPage(TestPractice);
        expect(await screen.findByRole('heading', { name: 'Test Practice' })).toBeInTheDocument();
    });

    it('summarizes data across the app in Analytics', async () => {
        apiMock.getSyllabus.mockResolvedValue([{
            id: 'math',
            name: 'Math',
            topics: [{ status: 'completed' }, { status: 'pending' }],
        }]);
        apiMock.getGrades.mockResolvedValue([{ subject: 'Math', score: 90 }]);
        apiMock.getDailyTasks.mockResolvedValue({
            '2026-01-01': [{ completed: true }, { completed: false }],
        });
        apiMock.getActivities.mockResolvedValue([{ progress: 80, history: [{ date: '2026-01-01' }] }]);
        apiMock.getClubs.mockResolvedValue([{
            tasks: [{ completed: true }],
            activities: [{ hours: 2.5 }],
        }]);
        apiMock.getNotes.mockResolvedValue([{ id: 'note-1' }]);
        apiMock.getDiagrams.mockResolvedValue([{ id: 'diagram-1' }]);
        apiMock.getTestPracticeSets.mockResolvedValue([{
            attempts: [{ score: 4, total: 5 }],
        }]);
        apiMock.getPageUsage.mockResolvedValue({ pages: [
            { path: '/daily', count: 4, lastVisited: '2026-12-19T12:00:00.000Z' },
            { path: '/gradebook', count: 2, lastVisited: '2026-12-18T12:00:00.000Z' },
        ] });

        renderPage(Analytics);

        expect(await screen.findByRole('heading', { name: 'Analytics' })).toBeInTheDocument();
        expect(within(screen.getByText('Syllabus complete').closest('article')).getByText('50%')).toBeInTheDocument();
        expect(within(screen.getByText('Grade average').closest('article')).getByText('90%')).toBeInTheDocument();
        expect(within(screen.getByText('Club hours').closest('article')).getByText('2.5')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Most-used tabs' })).toBeInTheDocument();
        expect(screen.getByText('4 visits')).toBeInTheDocument();
        expect(screen.getByText('Daily Tracker')).toBeInTheDocument();
    });

    it('documents every app section with links to the pages', () => {
        renderPage(Documentation);

        expect(screen.getByRole('heading', { name: 'Help & Documentation' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Page guide' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open Analytics' })).toHaveAttribute('href', '/analytics');
        expect(screen.getByRole('link', { name: 'Open Test Practice' })).toHaveAttribute('href', '/test-practice');
    });
});

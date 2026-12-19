// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/utils/api';
import { pageLabels } from '../src/utils/pageAnalytics';

describe('database-backed page usage analytics', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
        vi.stubGlobal('fetch', vi.fn());
    });

    it('loads aggregated page visits from the analytics API', async () => {
        const pages = [{ path: '/daily', count: 3, lastVisited: '2026-12-19T12:00:00.000Z' }];
        fetch.mockResolvedValue({ ok: true, json: async () => ({ pages }) });

        await expect(api.getPageUsage('student-1')).resolves.toEqual({ pages });
        expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/analytics/student-1/page-usage');
    });

    it('records a page visit with a stable visit ID and page path', async () => {
        fetch.mockResolvedValue({ ok: true, json: async () => ({ recorded: true }) });
        const visit = { visitId: 'visit-1', pagePath: '/daily' };

        await expect(api.recordPageVisit('student-1', visit)).resolves.toEqual({ recorded: true });
        expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/analytics/student-1/page-visits', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(visit),
        });
    });

    it('queues separate page visits while offline and retains each event', async () => {
        fetch.mockRejectedValue(new TypeError('Network unavailable'));
        const firstVisit = { visitId: 'visit-1', pagePath: '/daily' };
        const secondVisit = { visitId: 'visit-2', pagePath: '/gradebook' };

        await expect(api.recordPageVisit('student-1', firstVisit)).resolves.toEqual({ offline: true });
        await expect(api.recordPageVisit('student-1', secondVisit)).resolves.toEqual({ offline: true });

        const queuedVisits = api.getSyncQueue().filter(item => item.type === 'analytics-page-visit');
        expect(queuedVisits).toHaveLength(2);
        expect(queuedVisits.map(item => item.data.visitId)).toEqual(['visit-1', 'visit-2']);
    });

    it('identifies all tracked page labels, including documentation', () => {
        expect(pageLabels['/analytics']).toBe('Analytics');
        expect(pageLabels['/help']).toBe('Help & Documentation');
    });
});

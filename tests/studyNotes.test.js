// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/utils/api';

describe('study notes persistence', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
        vi.stubGlobal('fetch', vi.fn());
    });

    it('posts note changes to the notes replacement API', async () => {
        fetch.mockResolvedValue({
            ok: true,
            json: async () => ({ message: 'Notes updated successfully' }),
        });
        const notes = [{ id: 'note-1', title: 'Updated', content: 'New content', category: 'Math', formulas: 'x', pinned: true }];

        await expect(api.saveNotes('student-1', notes)).resolves.toEqual({ message: 'Notes updated successfully' });
        expect(fetch).toHaveBeenCalledWith('http://localhost:3000/api/notes/student-1/replace', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(notes),
        });
    });

    it('queues note changes when the API returns an HTTP error', async () => {
        fetch.mockResolvedValue({
            ok: false,
            status: 500,
            text: async () => 'database unavailable',
        });
        const notes = [{ id: 'note-1', title: 'Updated' }];

        await expect(api.saveNotes('student-1', notes)).resolves.toEqual({ offline: true });
        expect(api.getSyncQueue()).toEqual([
            expect.objectContaining({
                type: 'notes',
                studentId: 'student-1',
                data: notes,
            }),
        ]);
    });
});

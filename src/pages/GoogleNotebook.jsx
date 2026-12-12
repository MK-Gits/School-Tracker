import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, FileText, Sparkles } from 'lucide-react';
import { api } from '../utils/api';
import { useStudent } from '../context/StudentContext';

const NOTEBOOKLM_URL = import.meta.env.VITE_NOTEBOOKLM_URL || 'https://notebooklm.google.com/';

const GoogleNotebook = () => {
    const { currentStudent } = useStudent();
    const [notes, setNotes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!currentStudent?.id) return;

        api.getNotes(currentStudent.id)
            .then((data) => setNotes(Array.isArray(data) ? data : []))
            .finally(() => setLoading(false));
    }, [currentStudent?.id]);

    const summary = useMemo(() => {
        const categories = notes.reduce((counts, note) => {
            const category = note.category || 'Other';
            counts[category] = (counts[category] || 0) + 1;
            return counts;
        }, {});

        const categorySummary = Object.entries(categories)
            .sort(([categoryA], [categoryB]) => categoryA.localeCompare(categoryB))
            .map(([category, count]) => `${category}: ${count}`)
            .join(', ');

        const noteDetails = notes
            .slice()
            .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
            .map((note, index) => [
                `## ${index + 1}. ${note.title}`,
                `Category: ${note.category || 'Other'}`,
                note.content?.trim() || '',
                note.formulas?.trim() ? `Formulas / Key Equations:\n${note.formulas.trim()}` : ''
            ].filter(Boolean).join('\n\n'))
            .join('\n\n---\n\n');

        return [
            `# Study Summary for ${currentStudent?.name || 'Student'}`,
            `Total study notes: ${notes.length}`,
            categorySummary ? `Subjects: ${categorySummary}` : '',
            '',
            noteDetails
        ].filter((line, index) => index < 3 || line).join('\n');
    }, [notes, currentStudent?.name]);

    const copySummary = async () => {
        if (!navigator.clipboard) return false;

        await navigator.clipboard.writeText(summary);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
        return true;
    };

    const openNotebook = () => {
        window.open(NOTEBOOKLM_URL, '_blank', 'noopener,noreferrer');
    };

    const copyAndOpen = async () => {
        await copySummary();
        openNotebook();
    };

    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-3xl font-bold mb-2 text-white">Google Notebook</h1>
                <p className="text-gray-400">
                    Turn your study notes into a NotebookLM source and keep learning with Google.
                </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.65fr] gap-6">
                <section className="bg-surface/50 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-white/10">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="p-3 rounded-2xl bg-primary/10 text-primary">
                            <Sparkles size={22} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-white">Study summary</h2>
                            <p className="text-sm text-gray-400">
                                A copy-ready overview generated from {currentStudent?.name || 'the current student'}.
                            </p>
                        </div>
                    </div>

                    {loading ? (
                        <div className="py-16 text-center text-gray-500">Loading study summary...</div>
                    ) : notes.length === 0 ? (
                        <div className="py-16 text-center rounded-2xl border border-dashed border-white/10">
                            <FileText size={42} className="mx-auto mb-3 text-gray-600" />
                            <p className="text-gray-400">No study notes are available yet.</p>
                        </div>
                    ) : (
                        <div className="space-y-4 max-h-[520px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="rounded-2xl bg-black/20 border border-white/10 p-4">
                                    <p className="text-xs uppercase tracking-widest text-gray-500">Notes</p>
                                    <p className="text-3xl font-bold text-white mt-1">{notes.length}</p>
                                </div>
                                <div className="rounded-2xl bg-black/20 border border-white/10 p-4">
                                    <p className="text-xs uppercase tracking-widest text-gray-500">Subjects</p>
                                    <p className="text-3xl font-bold text-white mt-1">
                                        {new Set(notes.map((note) => note.category || 'Other')).size}
                                    </p>
                                </div>
                            </div>

                            {notes.map((note) => (
                                <article key={note.id} className="rounded-2xl bg-black/20 border border-white/10 p-5">
                                    <div className="flex items-start justify-between gap-4">
                                        <h3 className="font-bold text-white">{note.title}</h3>
                                        <span className="shrink-0 text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                                            {note.category || 'Other'}
                                        </span>
                                    </div>
                                    {note.content && (
                                        <p className="mt-3 text-sm text-gray-400 line-clamp-4">{note.content}</p>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <aside className="space-y-4">
                    <section className="bg-surface/50 backdrop-blur-xl p-6 rounded-3xl border border-white/10">
                        <h2 className="text-lg font-bold text-white mb-2">Use with NotebookLM</h2>
                        <p className="text-sm text-gray-400 leading-relaxed">
                            Copy the complete study summary, open NotebookLM, then add it as a pasted text source.
                            Google handles sign-in and notebook access; this app never asks for or stores your password.
                        </p>

                        <button
                            type="button"
                            onClick={copyAndOpen}
                            disabled={loading || notes.length === 0}
                            className="mt-5 w-full flex items-center justify-center gap-2 px-5 py-3 bg-primary hover:bg-primary/80 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-colors"
                        >
                            {copied ? <Check size={18} /> : <Copy size={18} />}
                            {copied ? 'Summary Copied' : 'Copy Summary & Open'}
                        </button>

                        <button
                            type="button"
                            onClick={openNotebook}
                            className="mt-3 w-full flex items-center justify-center gap-2 px-5 py-3 bg-white/5 hover:bg-white/10 text-white border border-white/10 rounded-xl font-bold transition-colors"
                        >
                            <ExternalLink size={18} />
                            Open Google Notebook
                        </button>
                    </section>

                    <section className="rounded-3xl border border-primary/20 bg-primary/5 p-6">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-primary mb-2">
                            Direct integration status
                        </h3>
                        <p className="text-sm text-gray-400 leading-relaxed">
                            NotebookLM does not expose a public browser API for adding sources automatically.
                            The copy-and-open flow provides the closest secure integration.
                        </p>
                    </section>
                </aside>
            </div>
        </div>
    );
};

export default GoogleNotebook;

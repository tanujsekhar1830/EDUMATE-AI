import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Headphones,
  Plus,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { StudyNoteRecord } from '../types';
import { AudioLecturePlayer } from './AudioLecturePlayer';
import { MarkdownRenderer } from './MarkdownRenderer';

interface StudyNotesPanelProps {
  onProgressUpdated?: () => void;
}

export const StudyNotesPanel: React.FC<StudyNotesPanelProps> = ({
  onProgressUpdated,
}) => {
  const [notes, setNotes] = useState<StudyNoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');

  const [previewMode, setPreviewMode] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loggingRevision, setLoggingRevision] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotes = async (q?: string) => {
    setLoading(true);
    try {
      const res = await api.listStudyNotes(q);
      const list = Array.isArray(res?.notes) ? res.notes : [];
      setNotes(list);
      if (list.length > 0 && !selectedId) {
        selectNote(list[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load study notes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotes();
  }, []);

  const selectNote = (note: StudyNoteRecord) => {
    setSelectedId(note.id);
    setTitle(note.title);
    setSubject(note.subject);
    setTagsText(note.tags.join(', '));
    setContent(note.content);
    setNotice(null);
    setErrorMsg(null);
  };

  const handleNewBlankNote = () => {
    setSelectedId(null);
    setTitle('');
    setSubject('General');
    setTagsText('');
    setContent('');
    setPreviewMode(false);
    setNotice(null);
    setErrorMsg(null);
  };

  const parsedTags = () =>
    tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

  const handleSaveNote = async (markStudied: boolean) => {
    if (!title.trim() || !content.trim()) {
      setErrorMsg('Please enter both a note title and content.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (selectedId) {
        const res = await api.updateStudyNote(selectedId, {
          title: title.trim(),
          subject: subject.trim() || 'General',
          content,
          tags: parsedTags(),
          markStudied,
          minutesSpent: markStudied ? 10 : 5,
        });
        setNotes((prev) =>
          prev.map((n) => (n.id === res.note.id ? res.note : n))
        );
        if (res.xpResult && res.xpResult.xpAwarded > 0) {
          setNotice(
            `Saved & marked studied (+${res.xpResult.xpAwarded} XP · Total ${res.xpResult.totalXp} XP)`
          );
          onProgressUpdated?.();
        } else {
          setNotice(
            markStudied
              ? 'Note updated! Daily study XP for this note was already claimed.'
              : 'Note saved to your workspace.'
          );
        }
      } else {
        const res = await api.createStudyNote({
          title: title.trim(),
          subject: subject.trim() || 'General',
          content,
          sourceType: 'manual',
          tags: parsedTags(),
          markStudied,
          minutesSpent: markStudied ? 10 : 5,
        });
        setNotes((prev) => [res.note, ...prev]);
        setSelectedId(res.note.id);
        if (res.xpResult && res.xpResult.xpAwarded > 0) {
          setNotice(
            `Note created & studied (+${res.xpResult.xpAwarded} XP · Total ${res.xpResult.totalXp} XP)`
          );
          onProgressUpdated?.();
        } else {
          setNotice('Note created and saved.');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogRevision = async () => {
    if (!title.trim()) return;
    setLoggingRevision(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await api.recordStudyActivity({
        activityType: 'revision_session',
        topic: title.trim(),
        subject: subject.trim() || 'General',
        minutesSpent: 15,
        varkMode: 'reading',
        entityId: selectedId || title.trim(),
      });
      if (res.xpAwarded > 0) {
        setNotice(
          `Revision session logged (+${res.xpAwarded} XP · Total ${res.totalXp} XP${
            res.dailyGoalCompletedNow ? ' · Daily Goal Completed!' : ''
          })`
        );
        onProgressUpdated?.();
      } else if (res.duplicatePrevented) {
        setNotice('Revision session for this note was already rewarded earlier.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log revision session.');
    } finally {
      setLoggingRevision(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await api.deleteStudyNote(id);
      const remaining = notes.filter((n) => n.id !== id);
      setNotes(remaining);
      if (selectedId === id) {
        if (remaining.length > 0) selectNote(remaining[0]);
        else handleNewBlankNote();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete note.');
    }
  };

  const handleExport = (ext: 'md' | 'txt') => {
    if (!content.trim()) return;
    const header =
      ext === 'md'
        ? `# ${title || 'Study Note'}\nSubject: ${subject || 'General'}\n${
            tagsText ? `Tags: ${tagsText}\n` : ''
          }\n`
        : `${title || 'Study Note'}\nSubject: ${subject || 'General'}\n${'='.repeat(40)}\n\n`;
    const body =
      ext === 'txt'
        ? content.replace(/[#*`>_]/g, '')
        : content;
    const blob = new Blob([header + body], {
      type: ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (title || 'study-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `${slug || 'study-note'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="px-4 py-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Saved Study Notes List */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden h-[620px]">
          <div className="p-4 border-b border-slate-200 dark:border-[#241E3A] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Study Notes ({notes.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleNewBlankNote}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Note
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadNotes(searchQuery);
              }}
              className="relative"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value) void loadNotes('');
                }}
                placeholder="Search notes..."
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </form>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E1833]">
            {loading ? (
              <div className="p-4 space-y-3">
                <div className="h-14 rounded-lg bg-slate-100 dark:bg-[#141122] animate-pulse" />
                <div className="h-14 rounded-lg bg-slate-100 dark:bg-[#141122] animate-pulse" />
              </div>
            ) : notes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No saved study notes yet. Create one on the right or save AI explanations directly from Study Assistant.
              </div>
            ) : (
              notes.map((n) => {
                const active = n.id === selectedId;
                return (
                  <div
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectNote(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectNote(n);
                      }
                    }}
                    className={`p-3.5 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-[#141122]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {n.subject} · Studied {n.studied_count}x ·{' '}
                        {new Date(n.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete study note"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteNote(n.id);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Reading/Writing Markdown Editor & Export */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-[#241E3A] space-y-3 bg-slate-50/60 dark:bg-[#141122]">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title (e.g., Virtual Memory & Page Replacement)"
                className="sm:col-span-6 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g., Operating Systems)"
                className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags (comma separated)"
                className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B0914] border border-slate-200 dark:border-[#2B2347]">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    !previewMode
                      ? 'bg-white dark:bg-[#1E1833] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Edit3 className="w-3 h-3" />
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    previewMode
                      ? 'bg-white dark:bg-[#1E1833] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  Preview
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAudio((a) => !a)}
                  disabled={!content.trim()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  Listen
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('md')}
                  disabled={!content.trim()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  .MD
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('txt')}
                  disabled={!content.trim()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  .TXT
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={!content.trim()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print/PDF
                </button>
              </div>
            </div>
          </div>

          {showAudio && content.trim() && (
            <div className="p-4 border-b border-slate-200 dark:border-[#241E3A]">
              <AudioLecturePlayer
                text={content}
                title={title || 'Study Note Audio'}
                onClose={() => setShowAudio(false)}
              />
            </div>
          )}

          <div className="flex-1 min-h-[380px] p-4">
            {previewMode ? (
              content.trim() ? (
                <div className="prose-sm max-w-none text-slate-800 dark:text-slate-100">
                  <MarkdownRenderer content={content} />
                </div>
              ) : (
                <p className="text-xs text-slate-400">Nothing to preview yet.</p>
              )
            ) : (
              <textarea
                rows={16}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write structured definitions, formulas, exam Q&A, or Mermaid diagrams in Markdown..."
                className="w-full h-full min-h-[360px] rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50/60 dark:bg-[#09070F] p-3.5 font-mono text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
              />
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-200 dark:border-[#241E3A] bg-slate-50/60 dark:bg-[#141122] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {content.length} chars · {content.trim() ? content.trim().split(/\s+/).length : 0} words
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveNote(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveNote(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save &amp; Mark Studied (+10 XP)
              </button>
              {selectedId && (
                <button
                  type="button"
                  disabled={loggingRevision}
                  onClick={handleLogRevision}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {loggingRevision ? 'Logging...' : 'Log Revision (+15 XP)'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

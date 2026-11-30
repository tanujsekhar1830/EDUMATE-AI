import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Headphones,
  Printer,
  X,
} from 'lucide-react';
import { api } from '../api';
import { StructuredSummaryPayload } from '../types';
import { AudioLecturePlayer } from './AudioLecturePlayer';
import { MarkdownRenderer } from './MarkdownRenderer';

interface SummaryExportModalProps {
  open: boolean;
  title: string;
  summary: StructuredSummaryPayload | null;
  loading: boolean;
  error: string | null;
  xpAwarded?: number;
  sourceType?: 'document_summary' | 'session_summary';
  sourceId?: string | null;
  onClose: () => void;
  onSavedToNotes?: () => void;
}

export const SummaryExportModal: React.FC<SummaryExportModalProps> = ({
  open,
  title,
  summary,
  loading,
  error,
  xpAwarded,
  sourceType = 'document_summary',
  sourceId = null,
  onClose,
  onSavedToNotes,
}) => {
  const [activeTab, setActiveTab] = useState<'notes' | 'visual' | 'audio'>('notes');
  const [savingNote, setSavingNote] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  if (!open) return null;

  const buildFullMarkdown = (): string => {
    if (!summary) return '';
    if (summary.markdownSummary && summary.markdownSummary.trim().length > 40) {
      return summary.markdownSummary;
    }
    return [
      `# ${summary.title}`,
      '',
      `## TL;DR`,
      summary.tldr,
      '',
      `## Key Concepts`,
      ...summary.keyConcepts.map((c) => `- ${c}`),
      '',
      `## Definitions`,
      ...summary.definitions.map((d) => `- **${d.term}**: ${d.definition}`),
      '',
      ...(summary.formulas.length > 0
        ? [`## Important Formulas & Rules`, ...summary.formulas.map((f) => `- ${f}`), '']
        : []),
      ...(summary.comparisonTableMarkdown
        ? [`## Comparison Table`, summary.comparisonTableMarkdown, '']
        : []),
      `## Exam-Oriented Practice Questions`,
      ...summary.examQuestions.map((q, idx) => `${idx + 1}. ${q}`),
    ].join('\n');
  };

  const handleExportFile = (ext: 'md' | 'txt') => {
    const md = buildFullMarkdown();
    if (!md) return;
    const text =
      ext === 'txt'
        ? md.replace(/[#*`>_]/g, '')
        : md;
    const blob = new Blob([text], {
      type: ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (summary?.title || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `${slug || 'edumate-summary'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToNotes = async () => {
    if (!summary) return;
    setSavingNote(true);
    setSaveErr(null);
    setSavedMsg(null);
    try {
      await api.createStudyNote({
        title: summary.title || title,
        subject: 'Summarized Study Notes',
        content: buildFullMarkdown(),
        sourceType,
        sourceId,
        tags: ['summary', 'revision'],
        markStudied: true,
        minutesSpent: 8,
      });
      setSavedMsg('Saved to your Reading/Writing Study Notes workspace!');
      onSavedToNotes?.();
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Failed to save to notes.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
              {summary?.title || title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Multi-modal structured summary · Export Markdown, Text, PDF, or listen as audio
              {xpAwarded && xpAwarded > 0 ? ` · +${xpAwarded} XP earned` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 py-2.5 border-b border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#0A0812] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                activeTab === 'notes'
                  ? 'bg-white dark:bg-[#1B1630] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-emerald-500" />
              Notes &amp; Exam Q&amp;A
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('visual')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                activeTab === 'visual'
                  ? 'bg-white dark:bg-[#1B1630] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-blue-500" />
              Visual Concept Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                activeTab === 'audio'
                  ? 'bg-white dark:bg-[#1B1630] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Headphones className="w-3.5 h-3.5 text-[#8B5CF6]" />
              Podcast Audio
            </button>
          </div>

          {summary && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={savingNote}
                onClick={handleSaveToNotes}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                {savingNote ? 'Saving...' : 'Save to Notes'}
              </button>
              <button
                type="button"
                onClick={() => handleExportFile('md')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                .MD
              </button>
              <button
                type="button"
                onClick={() => handleExportFile('txt')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                .TXT
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print/PDF
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {savedMsg && (
            <div className="px-4 py-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          {(error || saveErr) && (
            <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error || saveErr}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-3 py-6">
              <div className="h-6 w-2/3 rounded bg-slate-100 dark:bg-[#141122] animate-pulse" />
              <div className="h-24 rounded-xl bg-slate-100 dark:bg-[#141122] animate-pulse" />
              <div className="h-36 rounded-xl bg-slate-100 dark:bg-[#141122] animate-pulse" />
            </div>
          ) : summary ? (
            activeTab === 'notes' ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Executive Summary
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {summary.tldr}
                  </p>
                </div>

                {summary.keyConcepts.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Core Concepts &amp; Takeaways
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {summary.keyConcepts.map((c, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-[#7C3AED] dark:text-[#A78BFA] font-semibold">•</span>
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {summary.definitions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Key Definitions &amp; Terminology
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {summary.definitions.map((d, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {d.term}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                            {d.definition}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {summary.formulas.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Formulas &amp; Rules
                    </h4>
                    <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3.5 text-xs">
                      <MarkdownRenderer
                        content={summary.formulas.map((f) => `- ${f}`).join('\n')}
                      />
                    </div>
                  </div>
                )}

                {summary.comparisonTableMarkdown && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Comparison Matrix
                    </h4>
                    <MarkdownRenderer content={summary.comparisonTableMarkdown} />
                  </div>
                )}

                {summary.examQuestions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Important Exam Questions
                    </h4>
                    <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {summary.examQuestions.map((q, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#A78BFA] tabular-nums">
                            {idx + 1}.
                          </span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            ) : activeTab === 'visual' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Interactive Visual Concept Map summarizing relationships and hierarchy.
                </p>
                {summary.mermaidDiagram ? (
                  <MarkdownRenderer
                    content={`\`\`\`mermaid\n${summary.mermaidDiagram}\n\`\`\``}
                  />
                ) : (
                  <p className="text-xs text-slate-500">
                    No visual concept map was generated for this summary.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <AudioLecturePlayer
                  text={summary.podcastScript || summary.tldr}
                  title={`${summary.title} · Podcast Recap`}
                />
                <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Podcast Transcript
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {summary.podcastScript || summary.tldr}
                  </p>
                </div>
              </div>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { LearningRecordSummary, VarkStyle } from '../types';

interface LearningRecordsViewProps {
  onOpenSession: (sessionId: string) => void;
  onNavigateToChat: () => void;
}

const VARK_LABELS: Record<VarkStyle, { name: string; color: string }> = {
  visual: { name: 'Visual (V)', color: 'bg-blue-500' },
  auditory: { name: 'Auditory (A)', color: 'bg-purple-500' },
  reading: { name: 'Reading / Writing (R)', color: 'bg-emerald-500' },
  kinesthetic: { name: 'Kinesthetic (K)', color: 'bg-orange-500' },
  all: { name: 'All Modes', color: 'bg-violet-500' },
  adaptive: { name: 'Auto Adaptive', color: 'bg-fuchsia-500' },
  balanced: { name: 'Balanced VARK', color: 'bg-slate-500' },
};

export const LearningRecordsView: React.FC<LearningRecordsViewProps> = ({
  onOpenSession,
  onNavigateToChat,
}) => {
  const [summary, setSummary] = useState<LearningRecordSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [varkFilter, setVarkFilter] = useState<string>('all');

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await api.getLearningRecords();
      setSummary(res.summary);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const handleDelete = async (id: string) => {
    await api.deleteLearningRecord(id);
    await fetchRecords();
  };

  const handleExportCsv = () => {
    if (!summary || summary.records.length === 0) return;
    const header = [
      'Date',
      'Topic',
      'Mode',
      'VARK Style',
      'Format',
      'Language',
      'Citations',
      'Videos',
    ];
    const rows = summary.records.map((r) => [
      r.created_at,
      `"${r.topic.replace(/"/g, '""')}"`,
      r.chat_mode,
      r.vark_style,
      r.study_mode,
      r.language,
      String(r.citation_count),
      String(r.video_count),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edumate-learning-record-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRecords = (summary?.records ?? []).filter((r) => {
    const matchesSearch =
      r.topic.toLowerCase().includes(search.toLowerCase()) ||
      r.language.toLowerCase().includes(search.toLowerCase());
    const matchesVark = varkFilter === 'all' || r.vark_style === varkFilter;
    return matchesSearch && matchesVark;
  });

  const totalCount = summary?.totalTopicsStudied ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Student Learning Record & VARK Profile
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Persistent log of every topic studied, preferred VARK learning modality, language practiced, and video lectures explored.
          </p>
        </div>
        <button
          type="button"
          disabled={!summary || summary.records.length === 0}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] hover:bg-slate-50 dark:hover:bg-[#171326] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Topics Studied
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {summary?.totalTopicsStudied ?? 0}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary?.openAiSessionsCount ?? 0} Open AI · {summary?.courseRagCount ?? 0} Course RAG
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Video Lectures Matched
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {summary?.totalVideosRecommended ?? 0}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Curated study resources
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Languages Practiced
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {summary?.languagesUsed.length ?? 0}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate block">
            {summary?.languagesUsed
              .slice(0, 3)
              .map((l) => l.language)
              .join(', ') || 'None yet'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Top Learning Modality
          </span>
          <div className="text-xl font-semibold text-slate-900 dark:text-white mt-2 truncate">
            {(() => {
              if (!summary || totalCount === 0) return 'Not recorded';
              const entries = Object.entries(summary.varkBreakdown) as [
                VarkStyle,
                number,
              ][];
              entries.sort((a, b) => b[1] - a[1]);
              return VARK_LABELS[entries[0][0]]?.name ?? entries[0][0];
            })()}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            VARK study distribution
          </span>
        </div>
      </section>

      {/* VARK Breakdown Bar Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          VARK Learning Model Usage
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(Object.keys(VARK_LABELS) as VarkStyle[]).map((key) => {
            const count = summary?.varkBreakdown[key] ?? 0;
            const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {VARK_LABELS[key].name}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1A152B] overflow-hidden">
                  <div
                    className={`h-full ${VARK_LABELS[key].color}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Study Activity Table */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recorded Study Topics ({filteredRecords.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={varkFilter}
              onChange={(e) => setVarkFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="all">All VARK Styles</option>
              <option value="visual">Visual</option>
              <option value="auditory">Auditory</option>
              <option value="reading">Reading / Writing</option>
              <option value="kinesthetic">Kinesthetic</option>
              <option value="balanced">Balanced</option>
            </select>
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search topics or language..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-10 rounded bg-slate-100 dark:bg-[#141122] animate-pulse" />
            <div className="h-10 rounded bg-slate-100 dark:bg-[#141122] animate-pulse" />
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No study records logged yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every question you ask in Study Assistant is automatically recorded here with your VARK learning style and language.
            </p>
            <button
              type="button"
              onClick={onNavigateToChat}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-medium hover:bg-[#6D28D9] transition-colors cursor-pointer"
            >
              Start Studying
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Topic</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">VARK Style</th>
                  <th className="py-3 px-4">Language</th>
                  <th className="py-3 px-4 text-right">Videos / Sources</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#141122] transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-xs truncate">
                      {rec.topic}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {rec.chat_mode === 'open_ai' ? 'Open AI' : 'Course RAG'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                      {VARK_LABELS[rec.vark_style]?.name ?? rec.vark_style}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {rec.language}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.video_count} videos · {rec.citation_count} citations
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(rec.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenSession(rec.session_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2B2347] hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open
                        </button>
                        <button
                          type="button"
                          aria-label="Delete learning record"
                          onClick={() => handleDelete(rec.id)}
                          className="p-1 rounded border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

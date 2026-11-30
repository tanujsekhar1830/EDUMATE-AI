import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  FileText,
  Flame,
  GitBranch,
  Layers,
  MessageSquare,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  DocumentRecord,
  NavTab,
  PipelineStats,
  ProgressDashboardData,
  ProgressLevelInfo,
  RecentActivityItem,
} from '../types';

interface DashboardViewProps {
  stats: PipelineStats | null;
  recentDocuments: DocumentRecord[];
  recentActivity: RecentActivityItem[];
  geminiConfigured: boolean;
  loading: boolean;
  progressSummary?: {
    cumulativeXp: number;
    level: ProgressLevelInfo;
    dailyStreak: number;
    dailyGoal: ProgressDashboardData['dailyGoal'];
  };
  onNavigate: (tab: NavTab) => void;
  onLoadSample: () => Promise<void>;
  onOpenSession: (sessionId: string) => void;
  sampleLoading: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  recentDocuments,
  recentActivity,
  geminiConfigured,
  loading,
  progressSummary,
  onNavigate,
  onLoadSample,
  onOpenSession,
  sampleLoading,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const metrics = [
    {
      label: 'Uploaded Documents',
      value: stats?.totalDocuments ?? 0,
      sub: `${stats?.totalChunks ?? 0} indexed chunks`,
    },
    {
      label: 'Indexed Pages',
      value: stats?.totalPages ?? 0,
      sub: `${stats?.totalEmbeddings ?? 0} vector embeddings`,
    },
    {
      label: 'Questions Asked',
      value: stats?.totalQuestions ?? 0,
      sub: `${stats?.answeredQuestions ?? 0} grounded · ${stats?.refusedQuestions ?? 0} refused`,
    },
    {
      label: 'Study Sessions',
      value: stats?.totalSessions ?? 0,
      sub:
        stats && stats.avgRetrievalLatencyMs > 0
          ? `${stats.avgRetrievalLatencyMs} ms avg retrieval`
          : 'Ready for queries',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Split Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
              Source-Grounded Academic Study Workspace
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Master your coursework with verified, page-cited answers.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Upload lecture notes, PDF textbooks, DOCX handouts, or Markdown guides. EduMate AI retrieves relevant passages via semantic vector search, remembers your study context across sessions, and tracks mastery in your Knowledge Graph.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              Open Study Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigate('knowledge')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitBranch className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              Knowledge Graph
            </button>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload Course PDFs
            </button>
            {(!stats || stats.totalDocuments === 0) && (
              <button
                type="button"
                disabled={sampleLoading}
                onClick={onLoadSample}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#7C3AED]/35 bg-[#7C3AED]/10 hover:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <BookOpen className="w-4 h-4" />
                {sampleLoading ? 'Indexing Sample Notes...' : 'Load Sample OS & DBMS Notes'}
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#06050A] overflow-hidden">
          {!imgFailed ? (
            <img
              src="/src/assets/images/aurora_academic_banner_1795166875112.jpg"
              alt="Geometric glass prisms refracting violet light across open academic textbooks"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#06050A] via-[#7C3AED]/35 to-[#4C1D95]/30 text-white">
              <Layers className="w-10 h-10 text-[#A78BFA] mb-2" />
              <span className="text-sm font-medium">Obsidian Violet RAG Engine</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#06050A]/85 via-[#06050A]/20 to-transparent pointer-events-none" />
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
            <span>Semantic Vector Index</span>
            <span className="font-mono tabular-nums">
              {stats?.totalChunks ?? 0} chunks active
            </span>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-col justify-between gap-2"
          >
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {m.label}
            </span>
            {loading && !stats ? (
              <div className="h-8 w-20 rounded bg-slate-100 dark:bg-[#1B1630] animate-pulse" />
            ) : (
              <div className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
                {m.value}
              </div>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {m.sub}
            </span>
          </div>
        ))}
      </section>

      {/* Real-Time Study XP & Daily Goal Strip */}
      {progressSummary && (
        <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
              Level {progressSummary.level.level} · {progressSummary.level.title}
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
              {progressSummary.cumulativeXp.toLocaleString()} XP earned · Daily goal{' '}
              {progressSummary.dailyGoal.percent}% ({progressSummary.dailyGoal.todayXp}/
              {progressSummary.dailyGoal.targetXp} XP)
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-orange-500 tabular-nums">
              <Flame className="w-4 h-4" />
              {progressSummary.dailyStreak}d streak
            </span>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Progress &amp; Analytics
            </button>
          </div>
        </section>
      )}

      {/* Two-column recent materials & recent activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Uploaded Documents */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Course Materials
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Indexed PDF, DOCX, TXT, and Markdown files stored in SQLite
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View library <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentDocuments.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-[#2B2347] rounded-lg">
              <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No course materials indexed yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Upload your syllabus PDFs or load our sample Operating Systems & DBMS notes.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="px-3.5 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-medium hover:bg-[#6D28D9] transition-colors cursor-pointer"
                >
                  Upload Document
                </button>
                <button
                  type="button"
                  disabled={sampleLoading}
                  onClick={onLoadSample}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] transition-colors cursor-pointer"
                >
                  {sampleLoading ? 'Loading...' : 'Load Sample Pack'}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E1833]">
              {recentDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {doc.original_filename}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {doc.file_type.toUpperCase()} · {formatBytes(doc.file_size)} ·{' '}
                      {doc.total_pages} pages · {doc.total_chunks} chunks
                    </p>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Indexed
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Chat Activity & System Readiness */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Study Questions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ask doubt
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No study questions asked yet. Start a session in Study Assistant.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                {recentActivity.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenSession(item.session_id)}
                    className="w-full text-left py-2.5 hover:bg-slate-50 dark:hover:bg-[#141122] -mx-2 px-2 rounded-md transition-colors cursor-pointer"
                  >
                    <p className="text-sm text-slate-800 dark:text-slate-100 truncate">
                      {item.message}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {item.session_title} ·{' '}
                      {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                System Readiness
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline cursor-pointer"
              >
                Pipeline monitor
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-slate-400" />
                  SQLite & Vector Store
                </span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Persistent
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  AI Grounding & Embeddings
                </span>
                {geminiConfigured ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                  </span>
                ) : (
                  <span className="font-medium text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Key Required
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300">
                  Avg Generation Latency
                </span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {stats?.avgGenerationLatencyMs ?? 0} ms
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  Flame,
  HelpCircle,
  RefreshCw,
  Settings2,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import {
  AiPerformanceAnalysis,
  ExpertRuleEvaluation,
  NavTab,
  ProgressDashboardData,
  ProgressRange,
  VarkScores,
  VarkStyle,
  XpConfig,
} from '../types';
import { VarkRadarChart } from './VarkQuestionnaireModal';

interface ProgressAnalyticsViewProps {
  onNavigate: (tab: NavTab) => void;
  onStartTopicChat: (topic: string, mode?: VarkStyle) => void;
  onOpenVarkQuiz: () => void;
  onSyncFirestoreSummary?: (dashboard: ProgressDashboardData) => void;
}

const RANGE_OPTIONS: Array<{ id: ProgressRange; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'all', label: 'All-Time' },
];

export const ProgressAnalyticsView: React.FC<ProgressAnalyticsViewProps> = ({
  onNavigate,
  onStartTopicChat,
  onOpenVarkQuiz,
  onSyncFirestoreSummary,
}) => {
  const [range, setRange] = useState<ProgressRange>('weekly');
  const [dashboard, setDashboard] = useState<ProgressDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showXpConfig, setShowXpConfig] = useState(false);
  const [xpDraft, setXpDraft] = useState<XpConfig | null>(null);
  const [savingXp, setSavingXp] = useState(false);
  const [xpSavedNotice, setXpSavedNotice] = useState<string | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<AiPerformanceAnalysis | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [expertExplanation, setExpertExplanation] = useState<{
    summary: string;
    triggeredRules: ExpertRuleEvaluation[];
    priorityScore: number;
  } | null>(null);

  const [hoverTrendIdx, setHoverTrendIdx] = useState<number | null>(null);
  const [hoverBarIdx, setHoverBarIdx] = useState<number | null>(null);
  const [hoverQuizIdx, setHoverQuizIdx] = useState<number | null>(null);
  const [hoverHeatIdx, setHoverHeatIdx] = useState<number | null>(null);

  const fetchDashboard = async (selectedRange: ProgressRange) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getProgressDashboard(selectedRange);
      setDashboard(res.dashboard);
      setXpDraft(res.dashboard.xpConfig);
      onSyncFirestoreSummary?.(res.dashboard);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDashboard(range);
  }, [range]);

  const handleSaveXpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!xpDraft) return;
    setSavingXp(true);
    setXpSavedNotice(null);
    try {
      const res = await api.updateXpConfig(xpDraft);
      setXpDraft(res.config);
      setXpSavedNotice('XP rewards & daily study targets updated.');
      await fetchDashboard(range);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update XP configuration.');
    } finally {
      setSavingXp(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    setAnalyzingAi(true);
    setErrorMsg(null);
    try {
      const [res, rulesRes] = await Promise.all([
        api.getAiPerformanceAnalysis(),
        api.evaluateExpertRules().catch(() => null),
      ]);
      setAiAnalysis(res.analysis);
      if (rulesRes) {
        setExpertExplanation({
          summary: rulesRes.evaluation.summary,
          triggeredRules: rulesRes.evaluation.triggeredRules,
          priorityScore: rulesRes.heuristic.priorityScore,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleToggleWhy = async () => {
    const next = !whyOpen;
    setWhyOpen(next);
    if (next && !expertExplanation) {
      try {
        const rulesRes = await api.evaluateExpertRules();
        setExpertExplanation({
          summary: rulesRes.evaluation.summary,
          triggeredRules: rulesRes.evaluation.triggeredRules,
          priorityScore: rulesRes.heuristic.priorityScore,
        });
      } catch {
        // ignore
      }
    }
  };

  const varkActivityNormalized = useMemo<VarkScores>(() => {
    if (!dashboard) return { visual: 0, auditory: 0, reading: 0, kinesthetic: 0 };
    const c = dashboard.varkActivityCounts;
    const sum = Math.max(1, c.visual + c.auditory + c.reading + c.kinesthetic);
    if (c.visual + c.auditory + c.reading + c.kinesthetic === 0) {
      return { visual: 25, auditory: 25, reading: 25, kinesthetic: 25 };
    }
    return {
      visual: Math.round((c.visual / sum) * 100),
      auditory: Math.round((c.auditory / sum) * 100),
      reading: Math.round((c.reading / sum) * 100),
      kinesthetic: Math.round((c.kinesthetic / sum) * 100),
    };
  }, [dashboard]);

  if (loading && !dashboard) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-2xl bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] animate-pulse" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-6 text-xs text-red-700 dark:text-red-300 space-y-3">
        <p>{errorMsg || 'Unable to load progress dashboard.'}</p>
        <button
          type="button"
          onClick={() => fetchDashboard(range)}
          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const m = dashboard.metrics;
  const lvl = dashboard.level;
  const series = dashboard.timeSeries;
  const maxCumXp = Math.max(100, ...series.map((s) => s.cumulativeXp));
  const maxMinutes = Math.max(30, ...series.map((s) => s.studyMinutes));

  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (dashboard.dailyGoal.percent / 100) * ringCircumference;

  const recentQuizzes = [...dashboard.quizHistory].reverse().slice(-12);

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Academic Progress &amp; VARK Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time database telemetry driven strictly by completed quizzes, studied notes, topics, and practical labs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A]">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === opt.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowXpConfig((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED] cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
            Configure XP
          </button>

          <button
            type="button"
            onClick={() => fetchDashboard(range)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Configurable XP Settings Drawer */}
      {showXpConfig && xpDraft && (
        <form
          onSubmit={handleSaveXpConfig}
          className="rounded-xl border border-[#7C3AED]/40 bg-white dark:bg-[#0E0C17] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Configurable XP Rules &amp; Daily Goal Targets
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Anti-duplicate safeguards ensure each unique study milestone awards XP once.
              </p>
            </div>
            {xpSavedNotice && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {xpSavedNotice}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {(
              [
                ['topicComplete', 'Topic Completed (+XP)'],
                ['noteStudied', 'Note Studied (+XP)'],
                ['quizComplete', 'Quiz Completed (+XP)'],
                ['quizBonus80', 'Quiz >80% Bonus (+XP)'],
                ['practicalExercise', 'Practical Lab (+XP)'],
                ['revisionSession', 'Revision Session (+XP)'],
                ['dailyGoal', 'Daily Goal Bonus (+XP)'],
                ['dailyTargetXp', 'Daily Target (XP)'],
                ['dailyTargetMinutes', 'Daily Target (Min)'],
              ] as Array<[keyof XpConfig, string]>
            ).map(([key, label]) => (
              <label key={key} className="space-y-1">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {label}
                </span>
                <input
                  type="number"
                  min={key === 'dailyTargetXp' || key === 'dailyTargetMinutes' ? 5 : 0}
                  max={2000}
                  value={xpDraft[key]}
                  onChange={(e) =>
                    setXpDraft((prev) =>
                      prev ? { ...prev, [key]: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                />
              </label>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowXpConfig(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={savingXp}
              className="px-4 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {savingXp ? 'Saving...' : 'Save XP Rules'}
            </button>
          </div>
        </form>
      )}

      {/* Level & Milestone Banner + Daily Goal Ring */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
                Level {lvl.level} · {lvl.title}
              </p>
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
                {dashboard.cumulativeXp.toLocaleString()} XP
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lvl.nextLevelXp !== null
                  ? `${Math.max(0, lvl.nextLevelXp - lvl.currentXp)} XP to Level ${
                      lvl.level + 1
                    } (${lvl.nextLevelTitle})`
                  : 'Maximum scholar tier reached! Keep sharpening mastery across subjects.'}
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs tabular-nums">
              <div className="text-right">
                <p className="text-slate-500 dark:text-slate-400">Daily Streak</p>
                <p className="text-lg font-semibold font-mono text-orange-500 inline-flex items-center gap-1">
                  <Flame className="w-4 h-4" />
                  {m.dailyStreak}d
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500 dark:text-slate-400">Weekly Delta</p>
                <p
                  className={`text-lg font-semibold font-mono ${
                    m.weeklyImprovementPct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {m.weeklyImprovementPct >= 0 ? '+' : ''}
                  {m.weeklyImprovementPct}%
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1B1630] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-blue-500 transition-all duration-500"
                style={{ width: `${lvl.progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{lvl.minXpForLevel} XP</span>
              <span>{lvl.progressPercent}% of tier</span>
              <span>{lvl.nextLevelXp !== null ? `${lvl.nextLevelXp} XP` : '2000+ XP'}</span>
            </div>
          </div>

          {dashboard.dailyGoal.completedToday && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Milestone Unlocked: Today&apos;s study goal is complete (+
                {dashboard.xpConfig.dailyGoal} XP bonus awarded)!
              </span>
            </div>
          )}
        </div>

        {/* Circular Progress Indicator: Daily Goal Completion */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 flex items-center gap-5">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                className="text-slate-100 dark:text-[#1D1830]"
                strokeWidth="9"
              />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="url(#dailyGoalGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
              <defs>
                <linearGradient id="dailyGoalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#7C3AED" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {dashboard.dailyGoal.percent}%
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Daily Goal
              </span>
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Target className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              <span>Today&apos;s Progress</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {dashboard.dailyGoal.todayXp} / {dashboard.dailyGoal.targetXp} XP
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {dashboard.dailyGoal.todayMinutes} / {dashboard.dailyGoal.targetMinutes} min active
            </p>
            <button
              type="button"
              onClick={() => onNavigate('aitools')}
              className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline cursor-pointer pt-1"
            >
              Take a quiz or lab →
            </button>
          </div>
        </div>
      </section>

      {/* 8+ Core Real Metrics Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Active Study Time', value: `${m.totalStudyMinutes}m`, sub: `${(m.totalStudyMinutes / 60).toFixed(1)} hrs` },
          { label: 'Topics Completed', value: String(m.topicsCompleted), sub: 'Verified topics' },
          { label: 'Notes Studied', value: String(m.notesStudied), sub: 'Written & summaries' },
          { label: 'Quizzes Taken', value: String(m.quizzesAttempted), sub: 'Graded attempts' },
          { label: 'Quiz Accuracy', value: `${m.quizAccuracy}%`, sub: 'Dynamic average' },
          { label: 'Concepts Mastered', value: String(m.conceptsMastered), sub: 'Score >= 80%' },
          { label: 'Practical Labs', value: String(m.practicalExercisesCompleted), sub: 'Kinesthetic passed' },
          { label: 'Daily Streak', value: `${m.dailyStreak}d`, sub: 'Active study days' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-3.5 space-y-1"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {item.label}
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {item.value}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
              {item.sub}
            </p>
          </div>
        ))}
      </section>

      {/* Row 1 Charts: Cumulative XP Line + Study Time Bar + VARK Radar */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. Cumulative Study Progress Line Graph */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Cumulative XP Growth
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {hoverTrendIdx !== null && series[hoverTrendIdx]
                  ? `${series[hoverTrendIdx].label}: ${series[hoverTrendIdx].cumulativeXp} XP (+${series[hoverTrendIdx].xp})`
                  : `${series.length} periods tracked`}
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
          </div>

          <svg viewBox="0 0 320 150" className="w-full h-40 overflow-visible">
            <defs>
              <linearGradient id="xpArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((g) => {
              const y = 124 - g * 104;
              return (
                <line
                  key={g}
                  x1="12"
                  y1={y}
                  x2="308"
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-100 dark:text-[#1D1830]"
                />
              );
            })}
            {series.length > 1 && (
              <>
                <polygon
                  fill="url(#xpArea)"
                  points={`14,124 ${series
                    .map((pt, idx) => {
                      const x = 14 + (idx / Math.max(1, series.length - 1)) * 292;
                      const y = 124 - (pt.cumulativeXp / maxCumXp) * 102;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')} 306,124`}
                />
                <polyline
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="2.5"
                  points={series
                    .map((pt, idx) => {
                      const x = 14 + (idx / Math.max(1, series.length - 1)) * 292;
                      const y = 124 - (pt.cumulativeXp / maxCumXp) * 102;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              </>
            )}
            {series.map((pt, idx) => {
              const x = 14 + (idx / Math.max(1, series.length - 1)) * 292;
              const y = 124 - (pt.cumulativeXp / maxCumXp) * 102;
              return (
                <g key={pt.dateKey}>
                  <circle
                    cx={x}
                    cy={y}
                    r={hoverTrendIdx === idx ? 5 : 3}
                    fill={hoverTrendIdx === idx ? '#C084FC' : '#7C3AED'}
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                    onMouseEnter={() => setHoverTrendIdx(idx)}
                    onMouseLeave={() => setHoverTrendIdx(null)}
                    className="cursor-pointer"
                  />
                  {(idx === 0 ||
                    idx === series.length - 1 ||
                    idx === Math.floor(series.length / 2)) && (
                    <text
                      x={x}
                      y={142}
                      textAnchor="middle"
                      className="text-[9px] fill-slate-400 font-mono"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* 2. Study Time Bar Graph */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Study Time (min)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {hoverBarIdx !== null && series[hoverBarIdx]
                  ? `${series[hoverBarIdx].label}: ${series[hoverBarIdx].studyMinutes} min · ${series[hoverBarIdx].activitiesCount} activities`
                  : `Total ${m.totalStudyMinutes} min in ${range} window`}
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-blue-500 font-semibold">
              {(m.totalStudyMinutes / 60).toFixed(1)}h
            </span>
          </div>

          <svg viewBox="0 0 320 150" className="w-full h-40 overflow-visible">
            <line
              x1="12"
              y1="124"
              x2="308"
              y2="124"
              stroke="currentColor"
              className="text-slate-200 dark:text-[#2B2347]"
            />
            {series.map((pt, idx) => {
              const slotW = 296 / Math.max(1, series.length);
              const barW = Math.max(6, Math.min(24, slotW * 0.65));
              const x = 12 + idx * slotW + (slotW - barW) / 2;
              const h = Math.max(3, (pt.studyMinutes / maxMinutes) * 102);
              const y = 124 - h;
              return (
                <g
                  key={pt.dateKey}
                  onMouseEnter={() => setHoverBarIdx(idx)}
                  onMouseLeave={() => setHoverBarIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={3}
                    fill={
                      hoverBarIdx === idx
                        ? '#60A5FA'
                        : pt.studyMinutes > 0
                          ? '#3B82F6'
                          : '#334155'
                    }
                    fillOpacity={pt.studyMinutes > 0 ? 0.9 : 0.25}
                  />
                  {(idx === 0 ||
                    idx === series.length - 1 ||
                    idx === Math.floor(series.length / 2)) && (
                    <text
                      x={x + barW / 2}
                      y={142}
                      textAnchor="middle"
                      className="text-[9px] fill-slate-400 font-mono"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* 3. VARK Learning Activity & Preference Radar Chart */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                VARK Activity Distribution
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Purple: preference · Blue dashed: actual engagement
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenVarkQuiz}
              className="text-[11px] font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline cursor-pointer"
            >
              Preferences
            </button>
          </div>

          <VarkRadarChart
            scores={dashboard.varkProfile.scores}
            secondaryScores={varkActivityNormalized}
            size={185}
          />

          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-mono tabular-nums pt-1">
            <div className="text-blue-600 dark:text-blue-400">
              V: {dashboard.varkActivityCounts.visual}
            </div>
            <div className="text-[#7C3AED] dark:text-[#A78BFA]">
              A: {dashboard.varkActivityCounts.auditory}
            </div>
            <div className="text-emerald-600 dark:text-emerald-400">
              R: {dashboard.varkActivityCounts.reading}
            </div>
            <div className="text-orange-600 dark:text-orange-400">
              K: {dashboard.varkActivityCounts.kinesthetic}
            </div>
          </div>
        </div>
      </section>

      {/* Row 2 Charts: Subject-Wise Mastery + Quiz Performance + 84-Day Consistency Heatmap */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 5. Subject-Wise Mastery Graph */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Subject-Wise Mastery
          </h3>
          {dashboard.subjectPerformance.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>No subject mastery recorded yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('aitools')}
                className="text-[#7C3AED] dark:text-[#A78BFA] font-medium hover:underline cursor-pointer"
              >
                Take a quiz to score a subject
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.subjectPerformance.slice(0, 6).map((subj) => (
                <div key={subj.subject} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                      {subj.subject}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {subj.mastery}% mastery
                      {subj.quizAccuracy !== null ? ` · ${subj.quizAccuracy}% quiz` : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1B1630] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        subj.mastery >= 80
                          ? 'bg-emerald-500'
                          : subj.mastery >= 55
                            ? 'bg-[#8B5CF6]'
                            : 'bg-orange-500'
                      }`}
                      style={{ width: `${subj.mastery}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Quiz Performance Trend Graph */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Quiz Accuracy Trend
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {hoverQuizIdx !== null && recentQuizzes[hoverQuizIdx]
                  ? `${recentQuizzes[hoverQuizIdx].topic}: ${recentQuizzes[hoverQuizIdx].score_percent}%`
                  : `Avg ${m.quizAccuracy}% across ${m.quizzesAttempted} quiz(zes)`}
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
              {m.quizAccuracy}%
            </span>
          </div>

          {recentQuizzes.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>Complete your first quiz to plot accuracy over time.</p>
              <button
                type="button"
                onClick={() => onNavigate('aitools')}
                className="text-emerald-600 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
              >
                Open AI Quiz Simulator
              </button>
            </div>
          ) : (
            <svg viewBox="0 0 320 150" className="w-full h-40 overflow-visible">
              {/* 80% bonus threshold line */}
              <line
                x1="12"
                y1={124 - 0.8 * 102}
                x2="308"
                y2={124 - 0.8 * 102}
                stroke="#10B981"
                strokeDasharray="3 3"
                strokeOpacity={0.55}
              />
              <text
                x="306"
                y={120 - 0.8 * 102}
                textAnchor="end"
                className="text-[9px] fill-emerald-500 font-mono"
              >
                80% Bonus
              </text>
              <line
                x1="12"
                y1="124"
                x2="308"
                y2="124"
                stroke="currentColor"
                className="text-slate-200 dark:text-[#2B2347]"
              />
              {recentQuizzes.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.4"
                  points={recentQuizzes
                    .map((q, idx) => {
                      const x = 16 + (idx / Math.max(1, recentQuizzes.length - 1)) * 288;
                      const y = 124 - (q.score_percent / 100) * 102;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              )}
              {recentQuizzes.map((q, idx) => {
                const x =
                  recentQuizzes.length === 1
                    ? 160
                    : 16 + (idx / Math.max(1, recentQuizzes.length - 1)) * 288;
                const y = 124 - (q.score_percent / 100) * 102;
                return (
                  <circle
                    key={q.id}
                    cx={x}
                    cy={y}
                    r={hoverQuizIdx === idx ? 5.5 : 4}
                    fill={q.score_percent >= 80 ? '#10B981' : '#F97316'}
                    stroke="#FFFFFF"
                    strokeWidth={1.4}
                    onMouseEnter={() => setHoverQuizIdx(idx)}
                    onMouseLeave={() => setHoverQuizIdx(null)}
                    className="cursor-pointer"
                  />
                );
              })}
            </svg>
          )}
        </div>

        {/* 7. 84-Day Study Consistency Calendar Heatmap */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                12-Week Study Consistency
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {hoverHeatIdx !== null && dashboard.calendarHeatmap[hoverHeatIdx]
                  ? `${dashboard.calendarHeatmap[hoverHeatIdx].date}: ${dashboard.calendarHeatmap[hoverHeatIdx].xp} XP · ${dashboard.calendarHeatmap[hoverHeatIdx].minutes}m`
                  : '84-day activity heatmap'}
              </p>
            </div>
            <Calendar className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
          </div>

          <div className="grid grid-cols-12 gap-1.5 pt-1">
            {dashboard.calendarHeatmap.map((cell, idx) => {
              const cls =
                cell.intensity === 0
                  ? 'bg-slate-100 dark:bg-[#191529]'
                  : cell.intensity === 1
                    ? 'bg-[#7C3AED]/30'
                    : cell.intensity === 2
                      ? 'bg-[#7C3AED]/55'
                      : cell.intensity === 3
                        ? 'bg-[#8B5CF6]/80'
                        : 'bg-[#A855F7]';
              return (
                <div
                  key={cell.date}
                  onMouseEnter={() => setHoverHeatIdx(idx)}
                  onMouseLeave={() => setHoverHeatIdx(null)}
                  title={`${cell.date}: ${cell.xp} XP · ${cell.minutes}m`}
                  className={`aspect-square rounded-xs transition-transform hover:scale-110 ${cls}`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
            <span>Less</span>
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 dark:bg-[#191529]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#7C3AED]/30" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#7C3AED]/55" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]/80" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#A855F7]" />
            <span>More</span>
          </div>
        </div>
      </section>

      {/* Badges & AI-Powered Performance Analysis */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Achievement Badges */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Achievement Milestones
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {dashboard.badges.filter((b) => b.unlocked).length}/{dashboard.badges.length} unlocked
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E1833]">
            {dashboard.badges.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold ${
                      b.unlocked
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {b.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {b.description}
                  </p>
                </div>
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    b.unlocked
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {b.unlocked ? 'Unlocked' : `${b.progress}/${b.target}`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Performance Analysis */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  AI-Powered Study Performance Analysis
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Personalized coaching based strictly on your real quiz scores, mastery nodes, and VARK logs.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleWhy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED] cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#7C3AED]" />
                {whyOpen ? 'Hide XAI Rules' : 'Why was this recommended?'}
              </button>
              <button
                type="button"
                disabled={analyzingAi}
                onClick={handleRunAiAnalysis}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {analyzingAi ? 'Analyzing Telemetry...' : 'Generate AI Insights'}
              </button>
            </div>
          </div>

          {/* Interactive Recharts XP & Minutes Trend Overview */}
          {series.length > 0 && (
            <div className="rounded-lg border border-slate-100 dark:border-[#1E1833] bg-slate-50/50 dark:bg-[#090710] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                <span>Interactive Recharts Cumulative XP Trajectory</span>
                <span className="font-mono tabular-nums">
                  Syllabus Completion: {Math.min(100, Math.round((m.topicsCompleted / 12) * 100))}% vs Quiz Accuracy: {m.quizAccuracy}%
                </span>
              </div>
              <div className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.3} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#0E0C17',
                        borderColor: '#2B2347',
                        fontSize: '11px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeXp"
                      stroke="#8B5CF6"
                      fill="#7C3AED"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {whyOpen && expertExplanation && (
            <div className="rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/5 dark:bg-[#7C3AED]/10 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  Expert Rules &amp; Heuristic Explanation
                </span>
                <span className="font-mono tabular-nums text-[11px]">
                  Topic Priority Score: {expertExplanation.priorityScore}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-200">{expertExplanation.summary}</p>
              {expertExplanation.triggeredRules.map((r) => (
                <p key={r.ruleId} className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  [{r.ruleId}] {r.condition} — {r.reason}
                </p>
              ))}
            </div>
          )}

          {!aiAnalysis ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-[#2B2347] p-6 text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>
                Click &quot;Generate AI Insights&quot; to analyze which subjects need attention, which topics are due for revision, how your quiz accuracy is trending, and your highest-leverage next study activities.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <p className="text-slate-800 dark:text-slate-100 leading-relaxed">
                {aiAnalysis.summary}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3 space-y-1">
                  <p className="font-semibold text-orange-600 dark:text-orange-400">
                    Subjects Needing Focus
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">
                    {aiAnalysis.weakSubjects.join(' · ')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3 space-y-1">
                  <p className="font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                    Quiz &amp; Format Trend
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">
                    {aiAnalysis.quizTrendSummary}
                  </p>
                </div>
              </div>

              {aiAnalysis.revisionTopics.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Topics Due for Revision
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {aiAnalysis.revisionTopics.map((topicItem) => (
                      <button
                        key={topicItem}
                        type="button"
                        onClick={() =>
                          onStartTopicChat(
                            `Help me revise "${topicItem}" with key takeaways and practice checks.`,
                            'adaptive'
                          )
                        }
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2B2347] hover:border-[#7C3AED] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Revise {topicItem} →
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {aiAnalysis.recommendedActivities.length > 0 && (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Recommended Next Study Activities
                  </p>
                  <div className="space-y-2">
                    {aiAnalysis.recommendedActivities.map((act, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {act.title} ·{' '}
                            <span className="text-[#7C3AED] dark:text-[#A78BFA] font-normal">
                              {act.suggestedMode}
                            </span>
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                            {act.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartTopicChat(act.title, act.suggestedMode)}
                          className="px-2.5 py-1 rounded-md bg-[#7C3AED] text-white text-[11px] font-medium cursor-pointer shrink-0"
                        >
                          Start Now
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <strong>Daily Target Suggestion:</strong> {aiAnalysis.dailyTargetSuggestion}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

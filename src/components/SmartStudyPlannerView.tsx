import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  HelpCircle,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import {
  AiStudyPlan,
  ExpertRuleEvaluation,
  HillClimbingScheduleResult,
  SearchExecutionResult,
} from '../types';

export const SmartStudyPlannerView: React.FC = () => {
  const [goal, setGoal] = useState('Master CSE276 Artificial Intelligence & Viva');
  const [dailyHours, setDailyHours] = useState(3);
  const [totalDays, setTotalDays] = useState(5);
  const [examDaysLeft, setExamDaysLeft] = useState(6);

  // Unit I State-Space A* formulation
  const [statePath, setStatePath] = useState<SearchExecutionResult | null>(null);
  // Hill Climbing Schedule Optimizer
  const [hcResult, setHcResult] = useState<HillClimbingScheduleResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  // Heuristic Priority Calculator
  const [hMastery, setHMastery] = useState(45);
  const [hDifficulty, setHDifficulty] = useState(4);
  const [hQuizAcc, setHQuizAcc] = useState(55);
  const [hPrereqWeight, setHPrereqWeight] = useState(3);
  const [heuristicResult, setHeuristicResult] = useState<{
    priorityScore: number;
    heuristicCostRemaining: number;
    breakdown: Array<{ factor: string; contribution: number; detail: string }>;
  } | null>(null);

  // Explainability: Why was this recommended?
  const [showWhyDrawer, setShowWhyDrawer] = useState(false);
  const [expertRules, setExpertRules] = useState<{
    triggeredRules: ExpertRuleEvaluation[];
    allRules: ExpertRuleEvaluation[];
    summary: string;
  } | null>(null);

  // Gemini AI VARK Study Plan
  const [aiPlan, setAiPlan] = useState<AiStudyPlan | null>(null);
  const [generatingAiPlan, setGeneratingAiPlan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runOptimization = async (hours = dailyHours, days = totalDays, examDays = examDaysLeft) => {
    setOptimizing(true);
    setErrorMsg(null);
    try {
      const [graphRes, framesRes, rulesRes] = await Promise.all([
        api.getDefaultSearchGraph(),
        api.getTopicFrames(),
        api.evaluateExpertRules({ examDaysLeft: examDays }),
      ]);

      const startNode =
        graphRes.graph.nodes.find((n) => (n.mastery ?? 0) < 75)?.id ??
        graphRes.graph.nodes[0]?.id ??
        'ai_intro';
      const goalNode = graphRes.graph.nodes[graphRes.graph.nodes.length - 1]?.id ?? 'genai_rag';

      const [searchRes, hcRes] = await Promise.all([
        api.runSearchAlgorithm({
          algorithm: 'astar',
          graph: graphRes.graph,
          startId: startNode,
          goalId: goalNode,
          compareAll: false,
        }),
        api.optimizeStudySchedule({
          topics: framesRes.frames.map((f) => ({
            topic: f.topic,
            subject: f.subject,
            mastery: f.masteryLevel || 45,
            difficulty: f.difficulty,
            examDaysLeft: examDays,
            revisionNeeded: f.masteryLevel < 70,
          })),
          dailyHours: hours,
          totalDays: days,
        }),
      ]);

      setStatePath(searchRes.result);
      setHcResult(hcRes.scheduleResult);
      setExpertRules(rulesRes.evaluation);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run planner optimization.');
    } finally {
      setOptimizing(false);
    }
  };

  const recalcHeuristic = async (
    mastery = hMastery,
    difficulty = hDifficulty,
    examDays = examDaysLeft,
    prereqWeight = hPrereqWeight,
    quizAccuracy = hQuizAcc
  ) => {
    try {
      const res = await api.computeHeuristicPriority({
        mastery,
        difficulty,
        examDaysLeft: examDays,
        prerequisiteWeight: prereqWeight,
        quizAccuracy,
      });
      setHeuristicResult(res);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    void runOptimization();
    void recalcHeuristic();
  }, []);

  const handleGenerateAiPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingAiPlan(true);
    setErrorMsg(null);
    try {
      const res = await api.generateStudyPlan({ goal, days: totalDays });
      setAiPlan(res.plan);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate AI study plan.');
    } finally {
      setGeneratingAiPlan(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
            CSE276 Unit I &amp; II · State-Space Problem Formulation &amp; Hill Climbing Scheduler
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
            Smart Study Planner &amp; Heuristic Schedule Optimizer
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Formulates your learning path as an AI State-Space Search problem (A*), optimizes daily topic ordering via Hill Climbing, and explains recommendations via IF–THEN Expert Rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowWhyDrawer((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7C3AED]/40 text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-[#7C3AED]/10 text-xs font-medium cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          {showWhyDrawer ? 'Hide Recommendation Logic' : 'Why was this recommended?'}
        </button>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Explainability Drawer */}
      {showWhyDrawer && expertRules && (
        <section className="rounded-xl border border-[#7C3AED]/40 bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Transparent Rule-Based &amp; Heuristic Explanation
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">{expertRules.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {expertRules.allRules.map((rule) => (
              <div
                key={rule.ruleId}
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  rule.triggered
                    ? 'border-[#7C3AED]/40 bg-[#7C3AED]/5 dark:bg-[#7C3AED]/12'
                    : 'border-slate-200 dark:border-[#241E3A] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                    {rule.ruleId} · {rule.triggered ? 'TRIGGERED' : 'INACTIVE'}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    Priority {rule.priority}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {rule.condition}
                </p>
                <p className="text-slate-600 dark:text-slate-300">{rule.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unit I Problem Formulation Visualization */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
            Unit I: Problem Formulation as State-Space Search (A* Learning Path)
          </h3>
          {statePath && (
            <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              Path Cost: {statePath.totalCost} · {statePath.nodesExpanded} nodes expanded
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] p-3.5 space-y-1">
            <span className="font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
              1. Initial State
            </span>
            <p className="text-slate-700 dark:text-slate-200">
              {statePath?.solutionLabels[0] ?? 'Current Student Mastery Profile'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Derived from live Knowledge Graph mastery &amp; quiz scores.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] p-3.5 space-y-1">
            <span className="font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
              2. Transition Actions
            </span>
            <p className="text-slate-700 dark:text-slate-200">
              Study Topic · Attempt Quiz · Practice Coding Lab · Review Flashcards
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Each action transitions mastery state and incurs step cost g(n).
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] p-3.5 space-y-1">
            <span className="font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
              3. Path Cost &amp; Heuristic
            </span>
            <p className="text-slate-700 dark:text-slate-200 font-mono">
              f(n) = g(n) + h(n)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Balances prerequisite effort spent with estimated remaining difficulty.
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 space-y-1">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              4. Goal State
            </span>
            <p className="text-slate-800 dark:text-slate-100">
              {statePath?.solutionLabels[statePath.solutionLabels.length - 1] ?? 'Exam Readiness'}
            </p>
            <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
              All syllabus milestones &gt; 75% mastery.
            </p>
          </div>
        </div>

        {statePath && statePath.solutionLabels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {statePath.solutionLabels.map((label, idx) => (
              <React.Fragment key={`${label}-${idx}`}>
                <span className="px-2.5 py-1.5 rounded-md border border-[#7C3AED]/30 bg-[#7C3AED]/10 text-slate-900 dark:text-white font-medium">
                  {label}
                </span>
                {idx < statePath.solutionLabels.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </section>

      {/* Hill Climbing Schedule Optimizer + Priority Heuristic Tuner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Hill Climbing Optimizer */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                Hill Climbing Study Schedule Optimizer
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Iteratively swaps daily topic slots to maximize utility (exam urgency, weakness coverage &amp; cognitive spacing).
              </p>
            </div>
            <button
              type="button"
              disabled={optimizing}
              onClick={() => void runOptimization(dailyHours, totalDays, examDaysLeft)}
              className="px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              {optimizing ? 'Optimizing...' : 'Run Hill Climbing'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-300">Daily Hours</span>
                <span className="font-mono tabular-nums font-semibold">{dailyHours} hrs</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                className="w-full accent-[#7C3AED]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-300">Plan Horizon</span>
                <span className="font-mono tabular-nums font-semibold">{totalDays} days</span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={1}
                value={totalDays}
                onChange={(e) => setTotalDays(Number(e.target.value))}
                className="w-full accent-[#7C3AED]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-300">Exam Window</span>
                <span className="font-mono tabular-nums font-semibold">{examDaysLeft} days</span>
              </div>
              <input
                type="range"
                min={2}
                max={21}
                step={1}
                value={examDaysLeft}
                onChange={(e) => setExamDaysLeft(Number(e.target.value))}
                className="w-full accent-[#7C3AED]"
              />
            </div>
          </div>

          {hcResult && (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                  <span className="text-slate-500 dark:text-slate-400">Initial Utility</span>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {hcResult.initialScore}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                  <span className="text-slate-500 dark:text-slate-400">Optimized Utility</span>
                  <p className="text-base font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {hcResult.optimizedScore}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                  <span className="text-slate-500 dark:text-slate-400">Improving Swaps</span>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {hcResult.iterations} steps
                  </p>
                </div>
              </div>

              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={hcResult.scoreHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                    <XAxis dataKey="iteration" tick={{ fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E0C17',
                        borderColor: '#2B2347',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#8B5CF6"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#A78BFA' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {hcResult.schedule.map((item) => (
                  <div
                    key={item.day}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-100 dark:border-[#1E1833] bg-slate-50/70 dark:bg-[#141122] text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C4B5FD] mr-2">
                        Day {item.day}
                      </span>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {item.topic}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{item.hours}h</span>
                      <span>Mastery {item.mastery}%</span>
                      <span className="text-slate-700 dark:text-slate-300 font-sans">
                        {item.action}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Right: Heuristic Priority Calculator + Gemini AI Plan */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Heuristic Priority Calculator h(topic)
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Current Mastery</span>
                  <span className="font-mono tabular-nums">{hMastery}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={hMastery}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setHMastery(v);
                    void recalcHeuristic(v, hDifficulty, examDaysLeft, hPrereqWeight, hQuizAcc);
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Quiz Accuracy</span>
                  <span className="font-mono tabular-nums">{hQuizAcc}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={hQuizAcc}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setHQuizAcc(v);
                    void recalcHeuristic(hMastery, hDifficulty, examDaysLeft, hPrereqWeight, v);
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Difficulty</span>
                    <span className="font-mono tabular-nums">{hDifficulty}/5</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={hDifficulty}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setHDifficulty(v);
                      void recalcHeuristic(hMastery, v, examDaysLeft, hPrereqWeight, hQuizAcc);
                    }}
                    className="w-full accent-[#7C3AED]"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Unlocks</span>
                    <span className="font-mono tabular-nums">{hPrereqWeight} topics</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={hPrereqWeight}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setHPrereqWeight(v);
                      void recalcHeuristic(hMastery, hDifficulty, examDaysLeft, v, hQuizAcc);
                    }}
                    className="w-full accent-[#7C3AED]"
                  />
                </div>
              </div>
            </div>

            {heuristicResult && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#1E1833] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Computed Priority Score
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                    {heuristicResult.priorityScore}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {heuristicResult.breakdown.map((b) => (
                    <div key={b.factor} className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-400">{b.factor}</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                        +{b.contribution}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Gemini Natural Language VARK Schedule */}
          <form
            onSubmit={handleGenerateAiPlan}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              Gemini VARK Study Plan Generator
            </h3>
            <input
              type="text"
              required
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Target exam or study milestone"
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={generatingAiPlan}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generatingAiPlan ? 'Generating VARK Plan...' : `Generate ${totalDays}-Day VARK Plan`}
            </button>

            {aiPlan && (
              <div className="pt-2 space-y-2 max-h-60 overflow-y-auto">
                <p className="text-xs text-slate-600 dark:text-slate-300">{aiPlan.overview}</p>
                {aiPlan.days.map((d) => (
                  <div
                    key={d.day}
                    className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-medium text-slate-900 dark:text-white">
                      <span>
                        Day {d.day}: {d.focusTopic}
                      </span>
                      <span className="font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                        {d.durationMinutes} min
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {d.varkActivity}
                    </p>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      {d.checkpoint}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </form>
        </aside>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Lightbulb,
  Play,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import { api } from '../api';
import {
  PracticalEvaluationResult,
  PracticalExercisePayload,
} from '../types';

interface KinestheticWorkbenchProps {
  initialTopic?: string;
  onProgressUpdated?: () => void;
}

const LANGUAGES: Array<{
  id: 'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario';
  label: string;
}> = [
  { id: 'javascript', label: 'JavaScript (Live Sandbox)' },
  { id: 'python', label: 'Python' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'c', label: 'C' },
  { id: 'scenario', label: 'Real-World Scenario' },
];

export const KinestheticWorkbench: React.FC<KinestheticWorkbenchProps> = ({
  initialTopic = '',
  onProgressUpdated,
}) => {
  const [topic, setTopic] = useState(initialTopic || 'Binary Search & Complexity');
  const [language, setLanguage] = useState<
    'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario'
  >('javascript');
  const [generating, setGenerating] = useState(false);
  const [exercise, setExercise] = useState<PracticalExercisePayload | null>(null);
  const [grounded, setGrounded] = useState(false);

  const [code, setCode] = useState('');
  const [consoleOutput, setConsoleOutput] = useState<string>('');
  const [simValues, setSimValues] = useState<Record<string, number>>({});
  const [showHints, setShowHints] = useState(false);

  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<PracticalEvaluationResult | null>(null);
  const [xpNotice, setXpNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
    }
  }, [initialTopic]);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setErrorMsg(null);
    setEvaluation(null);
    setXpNotice(null);
    setConsoleOutput('');
    setShowHints(false);

    try {
      const res = await api.generatePracticalExercise({
        topic: topic.trim(),
        language,
      });
      setExercise(res.exercise);
      setGrounded(Boolean(res.grounded));
      setCode(res.exercise.starterCode || '');
      const initialSim: Record<string, number> = {};
      for (const p of res.exercise.simulationParams ?? []) {
        initialSim[p.name] = p.defaultValue;
      }
      setSimValues(initialSim);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate practical exercise.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRunJsSandbox = () => {
    if (!exercise) return;
    if (exercise.language !== 'javascript') {
      setConsoleOutput(
        `In-browser execution runs JavaScript directly. Your ${exercise.language.toUpperCase()} solution will be traced & evaluated step-by-step when you click "Evaluate & Submit".`
      );
      return;
    }

    const captured: string[] = [];
    const sandboxConsole = {
      log: (...args: unknown[]) =>
        captured.push(
          args
            .map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a)))
            .join(' ')
        ),
      warn: (...args: unknown[]) => captured.push(`[warn] ${args.map(String).join(' ')}`),
      error: (...args: unknown[]) => captured.push(`[error] ${args.map(String).join(' ')}`),
    };

    try {
      const simEntries = Object.entries(simValues);
      const paramNames = simEntries.map(([k]) => k.replace(/[^a-zA-Z0-9_]/g, '_'));
      const paramVals = simEntries.map(([, v]) => v);
      const fn = new Function(
        'console',
        ...paramNames,
        `"use strict";\n${code}`
      );
      const ret = fn(sandboxConsole, ...paramVals);
      if (ret !== undefined) {
        captured.push(
          `→ Return value: ${typeof ret === 'object' ? JSON.stringify(ret) : String(ret)}`
        );
      }
      setConsoleOutput(
        captured.length > 0 ? captured.join('\n') : 'Executed cleanly with no console output.'
      );
    } catch (err) {
      setConsoleOutput(
        `Runtime Error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleEvaluate = async () => {
    if (!exercise || !code.trim()) return;
    setEvaluating(true);
    setErrorMsg(null);
    setXpNotice(null);
    try {
      const res = await api.evaluatePracticalSubmission({
        title: exercise.title,
        topic: topic.trim(),
        subject: exercise.subject,
        language: exercise.language,
        expectedBehavior: exercise.expectedBehavior,
        submission: code,
        executionOutput: consoleOutput || undefined,
        entityId: exercise.id,
        minutesSpent: 12,
      });
      setEvaluation(res.evaluation);
      if (res.xpResult && res.xpResult.xpAwarded > 0) {
        setXpNotice(
          `+${res.xpResult.xpAwarded} XP earned (Total: ${res.xpResult.totalXp} XP · Level ${res.xpResult.level.level} ${res.xpResult.level.title})${
            res.xpResult.dailyGoalCompletedNow ? ' · Daily Study Goal Completed!' : ''
          }`
        );
        onProgressUpdated?.();
      } else if (res.xpResult?.duplicatePrevented) {
        setXpNotice(
          'Re-evaluated successfully! Duplicate XP for the exact same lab is prevented—generate a new lab to earn fresh XP.'
        );
      } else if (!res.evaluation.passed) {
        setXpNotice(
          'Score at least 60% to earn Practical Exercise XP. Review the AI feedback below and try again.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  // Normalized curve points for interactive parameter simulation
  const simCurvePoints = useMemo(() => {
    const params = exercise?.simulationParams ?? [];
    if (params.length === 0) return [];
    const primary = params[0];
    const currentVal = simValues[primary.name] ?? primary.defaultValue;
    const secondary = params[1];
    const secFactor = secondary
      ? ((simValues[secondary.name] ?? secondary.defaultValue) - secondary.min) /
        Math.max(1, secondary.max - secondary.min)
      : 0.5;

    const pts: Array<{ step: number; value: number; isCurrent: boolean }> = [];
    const steps = 10;
    for (let s = 0; s <= steps; s++) {
      const xNorm = s / steps;
      const val =
        12 +
        Math.round(
          (Math.sin(xNorm * Math.PI * (0.9 + secFactor * 0.8)) * 0.45 +
            xNorm * 0.45 +
            secFactor * 0.1) *
            80
        );
      const currentNorm =
        (currentVal - primary.min) / Math.max(1, primary.max - primary.min);
      pts.push({
        step: Math.round(primary.min + xNorm * (primary.max - primary.min)),
        value: Math.max(5, Math.min(100, val)),
        isCurrent: Math.abs(xNorm - currentNorm) <= 0.06,
      });
    }
    return pts;
  }, [exercise, simValues]);

  return (
    <div className="space-y-6">
      {/* Generator Bar */}
      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-6">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Kinesthetic Lab Topic or Concept
          </label>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Dijkstra Shortest Path, Producer-Consumer Deadlock, SQL Joins"
            className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Practice Format / Language
          </label>
          <select
            value={language}
            onChange={(e) =>
              setLanguage(
                e.target.value as
                  | 'javascript'
                  | 'python'
                  | 'cpp'
                  | 'java'
                  | 'c'
                  | 'scenario'
              )
            }
            className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Wrench className="w-3.5 h-3.5" />
            {generating ? 'Building Hands-On Lab...' : 'Generate Hands-On Lab'}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {xpNotice && (
        <div className="px-4 py-3 rounded-lg border border-orange-500/40 bg-orange-500/10 text-xs text-orange-800 dark:text-orange-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{xpNotice}</span>
        </div>
      )}

      {!exercise ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] p-10 text-center space-y-2">
          <Wrench className="w-8 h-8 text-orange-500 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Hands-On Coding &amp; Scenario Workbench
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Generate practical coding challenges, real-world debugging scenarios, and interactive parameter simulations. Run JavaScript live in-browser and submit any solution for immediate AI feedback and +30 XP.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Stage: Scenario, Instructions, Simulation Sliders */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                  {exercise.subject} · {exercise.language.toUpperCase()} ·{' '}
                  {grounded ? 'Course-Grounded' : 'Practical Lab'}
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {exercise.title}
                </h3>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {exercise.scenarioContext}
              </p>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Step-by-Step Practical Tasks
                </p>
                <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {exercise.instructions.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-orange-600 dark:text-orange-400 font-semibold tabular-nums shrink-0">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-[#241E3A] space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Expected Behavior / Deliverable
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200">
                  {exercise.expectedBehavior}
                </p>
              </div>

              {exercise.hints.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHints((s) => !s)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {showHints ? 'Hide Hints' : `Show Hints (${exercise.hints.length})`}
                  </button>
                  {showHints && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {exercise.hints.map((h, idx) => (
                        <li key={idx}>• {h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Simulation Parameters */}
            {exercise.simulationParams && exercise.simulationParams.length > 0 && (
              <div className="rounded-xl border border-orange-500/30 bg-white dark:bg-[#0E0C17] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-orange-500" />
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Interactive Parameter Simulation
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const reset: Record<string, number> = {};
                      for (const p of exercise.simulationParams ?? []) {
                        reset[p.name] = p.defaultValue;
                      }
                      setSimValues(reset);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                <div className="space-y-3">
                  {exercise.simulationParams.map((p) => {
                    const current = simValues[p.name] ?? p.defaultValue;
                    return (
                      <div key={p.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 font-medium">
                            {p.label}
                          </span>
                          <span className="font-mono tabular-nums text-orange-600 dark:text-orange-400">
                            {current} {p.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label={p.label}
                          min={p.min}
                          max={p.max}
                          value={current}
                          onChange={(e) =>
                            setSimValues((prev) => ({
                              ...prev,
                              [p.name]: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-orange-500 cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                          <span>
                            {p.min} {p.unit}
                          </span>
                          <span>
                            {p.max} {p.unit}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {simCurvePoints.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-[#241E3A]">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                      Simulated System Response vs {exercise.simulationParams[0].label}
                    </p>
                    <svg
                      viewBox="0 0 280 90"
                      className="w-full h-24 overflow-visible"
                      role="img"
                      aria-label="Interactive simulation response curve"
                    >
                      <line
                        x1="10"
                        y1="78"
                        x2="270"
                        y2="78"
                        stroke="currentColor"
                        className="text-slate-200 dark:text-[#2B2347]"
                      />
                      <polyline
                        fill="none"
                        stroke="#F97316"
                        strokeWidth="2.2"
                        points={simCurvePoints
                          .map((pt, idx) => {
                            const x = 14 + (idx / (simCurvePoints.length - 1)) * 252;
                            const y = 74 - (pt.value / 100) * 62;
                            return `${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ')}
                      />
                      {simCurvePoints.map((pt, idx) => {
                        const x = 14 + (idx / (simCurvePoints.length - 1)) * 252;
                        const y = 74 - (pt.value / 100) * 62;
                        return (
                          <circle
                            key={idx}
                            cx={x}
                            cy={y}
                            r={pt.isCurrent ? 4.5 : 2.5}
                            fill={pt.isCurrent ? '#EA580C' : '#FDBA74'}
                            stroke={pt.isCurrent ? '#FFFFFF' : 'none'}
                            strokeWidth={1.5}
                          />
                        );
                      })}
                    </svg>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Stage: Interactive Editor, Runner & Immediate AI Feedback */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <Code2 className="w-4 h-4 text-orange-500" />
                  <span>
                    Interactive {exercise.language === 'scenario' ? 'Solution' : 'Code'} Editor
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCode(exercise.starterCode || '')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2B2347] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B1630] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Starter
                  </button>
                  {exercise.language === 'javascript' && (
                    <button
                      type="button"
                      onClick={handleRunJsSandbox}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-slate-800 dark:bg-[#241E3A] hover:bg-slate-900 dark:hover:bg-[#312852] text-white text-[11px] font-medium cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Run JS
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={evaluating || !code.trim()}
                    onClick={handleEvaluate}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    {evaluating ? 'Evaluating...' : 'Evaluate & Submit (+30 XP)'}
                  </button>
                </div>
              </div>

              <textarea
                rows={13}
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Write your code or step-by-step scenario solution here..."
                className="w-full p-4 font-mono text-xs leading-relaxed bg-[#0B0914] text-slate-100 focus:outline-none resize-y"
              />

              {consoleOutput && (
                <div className="border-t border-[#241E3A] bg-[#07060B] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-orange-400">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Sandbox Output</span>
                  </div>
                  <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {consoleOutput}
                  </pre>
                </div>
              )}
            </div>

            {evaluation && (
              <div
                className={`rounded-xl border p-5 space-y-3 ${
                  evaluation.passed
                    ? 'border-emerald-500/40 bg-emerald-500/[0.06] dark:bg-emerald-950/20'
                    : 'border-amber-500/40 bg-amber-500/[0.06] dark:bg-amber-950/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        evaluation.passed ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {evaluation.passed ? 'Exercise Passed' : 'Needs Revision'}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {evaluation.scorePercent}%
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {evaluation.feedback}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {evaluation.strengths.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Strengths
                      </p>
                      <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                        {evaluation.strengths.map((s, idx) => (
                          <li key={idx}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {evaluation.improvements.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold text-orange-700 dark:text-orange-400">
                        Improvements
                      </p>
                      <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                        {evaluation.improvements.map((s, idx) => (
                          <li key={idx}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {evaluation.nextStep && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/70 dark:border-[#241E3A]">
                    <strong>Next Step:</strong> {evaluation.nextStep}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

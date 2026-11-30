import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import { DocumentRecord, ExperimentSummary } from '../types';

interface ExperimentsViewProps {
  documents: DocumentRecord[];
}

export const ExperimentsView: React.FC<ExperimentsViewProps> = ({ documents }) => {
  const [summary, setSummary] = useState<ExperimentSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getLatestExperiment()
      .then((res) => setSummary(res.summary))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await api.runExperiments();
      setSummary(res.summary);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Experiment run failed.');
    } finally {
      setRunning(false);
    }
  };

  const bestConfig =
    summary?.configs
      .slice()
      .sort(
        (a, b) =>
          b.answerAccuracy +
          b.citationAccuracy -
          (a.answerAccuracy + a.citationAccuracy)
      )[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Chunking Experiments & Answer Quality Evaluation
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Compares Experiment A (400 / 50), Experiment B (800 / 150), and Experiment C (1200 / 200) on your actual indexed documents using live embeddings, citation verification, and out-of-syllabus refusal test cases.
          </p>
        </div>

        <button
          type="button"
          disabled={running || documents.length === 0}
          onClick={handleRun}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running Live Benchmark...' : 'Run Live Evaluation Suite'}
        </button>
      </div>

      {documents.length === 0 && (
        <div className="px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Upload at least one course document (or load the sample OS & DBMS pack in Document Library) before running experiments.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-slate-100 dark:bg-[#141122] animate-pulse" />
      ) : !summary ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-12 text-center">
          <BarChart3 className="w-9 h-9 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            No evaluation runs recorded yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Click &ldquo;Run Live Evaluation Suite&rdquo; to benchmark chunking strategies and measure real citation and refusal accuracy.
          </p>
        </div>
      ) : (
        <>
          {/* Winner Highlight + Confusion Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Strategy Comparison Chart
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Run {summary.runId} · {new Date(summary.createdAt).toLocaleString()}
                </span>
              </div>

              {bestConfig && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Top Performing Configuration: {bestConfig.strategyName} ({bestConfig.chunkSize} chars / {bestConfig.chunkOverlap} overlap)
                </p>
              )}

              <div className="space-y-4 pt-2">
                {summary.configs.map((cfg) => (
                  <div key={cfg.strategyName} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {cfg.strategyName} ({cfg.chunkSize}/{cfg.chunkOverlap})
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Answer {cfg.answerAccuracy}% · Citation {cfg.citationAccuracy}% ·{' '}
                        {cfg.avgLatencyMs} ms
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1A152B] overflow-hidden">
                          <div
                            className="h-full bg-[#7C3AED]"
                            style={{ width: `${Math.min(100, cfg.answerAccuracy)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Answer Correctness
                        </span>
                      </div>
                      <div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1A152B] overflow-hidden">
                          <div
                            className="h-full bg-[#A855F7]"
                            style={{ width: `${Math.min(100, cfg.citationAccuracy)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Citation Accuracy
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Out-of-Syllabus Confusion Matrix */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Out-of-Syllabus Confusion Matrix
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3.5 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    True Positive (Answered In-Syllabus)
                  </span>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {summary.confusionMatrix.truePositive}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3.5 bg-violet-50/60 dark:bg-[#7C3AED]/12">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    True Negative (Refused Out-of-Syllabus)
                  </span>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-[#7C3AED] dark:text-[#C4B5FD] mt-1">
                    {summary.confusionMatrix.trueNegative}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3.5 dark:bg-[#141122]">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    False Positive (Hallucination Risk)
                  </span>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1">
                    {summary.confusionMatrix.falsePositive}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3.5 dark:bg-[#141122]">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    False Negative (Over-Refused)
                  </span>
                  <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1">
                    {summary.confusionMatrix.falseNegative}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Comparison Data Table */}
          <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Chunk Configuration Metrics Summary
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Experiment</th>
                    <th className="py-3 px-4 text-right">Size / Overlap</th>
                    <th className="py-3 px-4 text-right">Chunks</th>
                    <th className="py-3 px-4 text-right">Avg Similarity</th>
                    <th className="py-3 px-4 text-right">Answer Acc.</th>
                    <th className="py-3 px-4 text-right">Citation Acc.</th>
                    <th className="py-3 px-4 text-right">Groundedness</th>
                    <th className="py-3 px-4 text-right">Refusal Acc.</th>
                    <th className="py-3 px-4 text-right">Avg Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                  {summary.configs.map((c) => (
                    <tr key={c.strategyName}>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {c.strategyName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {c.chunkSize} / {c.chunkOverlap}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {c.totalChunks || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {c.avgRetrievalRelevance.toFixed(3)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {c.answerAccuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {c.citationAccuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {c.groundedness}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {c.refusalAccuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {c.avgLatencyMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Individual Question Results */}
          <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Evaluation Question Breakdown ({summary.results.length} runs)
              </h3>
            </div>
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-[#0A0812]">
                  <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Strategy</th>
                    <th className="py-2.5 px-4">Question</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Outcome</th>
                    <th className="py-2.5 px-4 text-right">Top Sim</th>
                    <th className="py-2.5 px-4 text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                  {summary.results.map((r) => {
                    const matched = r.expected_answerable === r.answerable;
                    return (
                      <tr key={r.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {r.chunk_size}/{r.chunk_overlap}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900 dark:text-white max-w-md truncate">
                          {r.question}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-500 dark:text-slate-400">
                          {r.category}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={
                              matched
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-red-600 dark:text-red-400 font-medium'
                            }
                          >
                            {r.answerable ? 'Answered' : 'Refused'}{' '}
                            {matched ? '(Expected)' : '(Mismatch)'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {r.retrieval_relevance.toFixed(3)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {r.latency_ms} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

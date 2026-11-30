import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { PipelineStats } from '../types';

interface PipelineMonitorViewProps {
  stats: PipelineStats | null;
  geminiConfigured: boolean;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
}

export const PipelineMonitorView: React.FC<PipelineMonitorViewProps> = ({
  stats,
  geminiConfigured,
  onRefresh,
  refreshing,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            RAG Pipeline Monitor
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live stage-by-stage architecture telemetry across ingestion, vector storage, semantic retrieval, and grounded generation.
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] hover:bg-slate-50 dark:hover:bg-[#171326] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </button>
      </div>

      {/* Latency & Volume Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Documents Processed
          </span>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {stats?.totalDocuments ?? 0}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats?.totalPages ?? 0} total pages
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Chunks & Embeddings
          </span>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {stats?.totalEmbeddings ?? 0}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats?.totalChunks ?? 0} stored vectors
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Retrieval Latency
          </span>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {stats?.lastRetrievalLatencyMs ?? 0} ms
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Avg: {stats?.avgRetrievalLatencyMs ?? 0} ms
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Generation Latency
          </span>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {stats?.lastGenerationLatencyMs ?? 0} ms
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Avg: {stats?.avgGenerationLatencyMs ?? 0} ms
          </span>
        </div>
      </section>

      {/* 10-Stage Pipeline Table */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            10-Stage End-to-End Execution Pipeline
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {geminiConfigured ? 'Gemini RAG Engine Active' : 'API Key Missing'}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-[#1E1833]">
          {(stats?.stages ?? []).map((st) => (
            <div
              key={st.stage}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {st.stage}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {st.detail}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {st.status === 'ready' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Operational
                  </span>
                ) : st.status === 'error' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Attention Required
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    Awaiting Input
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Most Recently Processed Document */}
      {stats?.mostRecentDocument && (
        <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
            Most Recently Processed Document
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Filename</span>
              <p className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                {stats.mostRecentDocument.original_filename}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Pages / Chunks</span>
              <p className="font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {stats.mostRecentDocument.total_pages} pages ·{' '}
                {stats.mostRecentDocument.total_chunks} chunks
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">SHA-256 Hash</span>
              <p className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                {stats.mostRecentDocument.file_hash}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Indexed At</span>
              <p className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                {new Date(stats.mostRecentDocument.upload_timestamp).toLocaleString()}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

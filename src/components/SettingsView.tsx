import React, { useEffect, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  CheckCircle2,
  Save,
  Sun,
  Moon,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api';
import { AppSettings, ChunkingStrategy } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [healthResult, setHealthResult] = useState<{
    status: string;
    database: string;
    geminiConfigured: boolean;
    documentsIndexed: number;
    vectorsCached: number;
    timestamp: string;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);
    try {
      const res = await api.updateSettings(draft);
      onUpdateSettings(res.settings);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      const res = await api.checkHealth();
      setHealthResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Health check failed.');
    } finally {
      setCheckingHealth(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-[#241E3A] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              RAG & Application Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Configure retrieval top-K, cosine similarity threshold, chunking parameters, and theme.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>

        {savedNotice && (
          <div className="px-3.5 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Configuration persisted to SQLite. Re-index documents in Document Library if you changed chunk size or overlap.
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* LLM & Embedding Config */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="llm-model"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Grounded Generation Model
              </label>
              <select
                id="llm-model"
                value={draft.llmModel}
                onChange={(e) => setDraft({ ...draft, llmModel: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fast Grounded Q&A)</option>
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Balanced Reasoning)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Dense Embedding Model
              </label>
              <div className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                {draft.embeddingModel} (Cosine Normalized)
              </div>
            </div>

            <div>
              <label
                htmlFor="chunk-strategy"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Chunking Strategy
              </label>
              <select
                id="chunk-strategy"
                value={draft.chunkingStrategy}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    chunkingStrategy: e.target.value as ChunkingStrategy,
                  })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="section_aware">Section-Aware Recursive Splitting</option>
                <option value="recursive">Recursive Character Splitting</option>
                <option value="fixed">Fixed-Size Page Splitting</option>
              </select>
            </div>
          </div>

          {/* Numeric Thresholds & Chunking */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label
                  htmlFor="topk-range"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  Retrieval Top-K Chunks
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {draft.topK} chunks
                </span>
              </div>
              <input
                id="topk-range"
                type="range"
                min={1}
                max={12}
                step={1}
                value={draft.topK}
                onChange={(e) =>
                  setDraft({ ...draft, topK: Number(e.target.value) })
                }
                className="w-full accent-[#7C3AED]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label
                  htmlFor="threshold-range"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  Out-of-Syllabus Similarity Threshold
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {draft.similarityThreshold.toFixed(2)}
                </span>
              </div>
              <input
                id="threshold-range"
                type="range"
                min={0.25}
                max={0.8}
                step={0.01}
                value={draft.similarityThreshold}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    similarityThreshold: Number(e.target.value),
                  })
                }
                className="w-full accent-[#7C3AED]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="chunk-size"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Chunk Size (chars)
                </label>
                <input
                  id="chunk-size"
                  type="number"
                  min={200}
                  max={2000}
                  step={50}
                  value={draft.chunkSize}
                  onChange={(e) =>
                    setDraft({ ...draft, chunkSize: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="chunk-overlap"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Chunk Overlap (chars)
                </label>
                <input
                  id="chunk-overlap"
                  type="number"
                  min={0}
                  max={500}
                  step={25}
                  value={draft.chunkOverlap}
                  onChange={(e) =>
                    setDraft({ ...draft, chunkOverlap: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Appearance Theme */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#241E3A] flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-900 dark:text-white">
              Workspace Theme
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Light Canvas and Obsidian Black & Violet Dark Mode
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141122] border border-slate-200 dark:border-[#241E3A]">
            <button
              type="button"
              onClick={() => setDraft({ ...draft, theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                draft.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setDraft({ ...draft, theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                draft.theme === 'dark'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        {/* Persistent Cross-Session Memory Toggle */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <BrainCircuit className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-medium text-slate-900 dark:text-white">
                Persistent Cross-Session Memory
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Allow EduMate AI to remember your study goals, preferences, and facts across separate chats.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.memoryEnabled}
            onClick={() =>
              setDraft({ ...draft, memoryEnabled: !draft.memoryEnabled })
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer shrink-0 ${
              draft.memoryEnabled
                ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                : 'border-slate-200 dark:border-[#2B2347] bg-slate-100 dark:bg-[#141122] text-slate-600 dark:text-slate-400'
            }`}
          >
            {draft.memoryEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </form>

      {/* System Health Check */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              System Health & Storage Diagnostics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Verifies SQLite persistence, vector cache warm-up, and server-side AI readiness without exposing credentials.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingHealth}
            onClick={handleHealthCheck}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] hover:bg-slate-50 dark:hover:bg-[#171326] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            {checkingHealth ? 'Checking...' : 'Run Health Check'}
          </button>
        </div>

        {healthResult && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-[#1E1833] text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">API Status</span>
              <p className="font-mono font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                {healthResult.status.toUpperCase()}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Database</span>
              <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                {healthResult.database}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">AI Service</span>
              <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                {healthResult.geminiConfigured ? 'Configured' : 'Key Missing'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Cached Vectors</span>
              <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                {healthResult.vectorsCached} ({healthResult.documentsIndexed} docs)
              </p>
            </div>
          </div>
        )}
      </section>

      <BackendStatusCard />
    </div>
  );
};

const BackendStatusCard: React.FC = () => {
  const [backends, setBackends] = useState<{
    typescriptAiEngine: boolean;
    sqlitePersistence: boolean;
    geminiConfigured: boolean;
    pythonFastApiConfigured: boolean;
    pythonFastApiReachable: boolean;
    ollamaConfigured: boolean;
    ollamaModel: string;
  } | null>(null);

  useEffect(() => {
    void api.getSystemBackends().then(setBackends).catch(() => {});
  }, []);

  if (!backends) return null;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          CSE276 AI Compute Engines &amp; Optional Microservices
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Core search, logic, multi-agent, and ML/DL engines run natively in TypeScript. Set <code className="font-mono">PYTHON_AI_BACKEND_URL</code> or <code className="font-mono">OLLAMA_BASE_URL</code> in server environment to enable optional external runtimes.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
          <span className="text-slate-500 dark:text-slate-400">TS Computational AI</span>
          <p className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
            Active (BFS/A*/ML/DL)
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
          <span className="text-slate-500 dark:text-slate-400">Gemini RAG Service</span>
          <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
            {backends.geminiConfigured ? 'Configured' : 'Key Missing'}
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
          <span className="text-slate-500 dark:text-slate-400">Python FastAPI</span>
          <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
            {backends.pythonFastApiReachable
              ? 'Connected'
              : backends.pythonFastApiConfigured
                ? 'Configured (Offline)'
                : 'Optional (/python_backend)'}
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
          <span className="text-slate-500 dark:text-slate-400">Ollama Local LLM</span>
          <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
            {backends.ollamaConfigured ? `Ready (${backends.ollamaModel})` : 'Optional (Not Set)'}
          </p>
        </div>
      </div>
    </section>
  );
};

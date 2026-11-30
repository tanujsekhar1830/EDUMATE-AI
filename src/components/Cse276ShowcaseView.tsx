import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  GraduationCap,
  Layers,
  Leaf,
  Server,
} from 'lucide-react';
import { api } from '../api';
import { NavTab } from '../types';

interface Cse276ShowcaseViewProps {
  onNavigate: (tab: NavTab) => void;
}

interface ConceptShowcaseItem {
  id: string;
  unit: 'Unit I' | 'Unit II' | 'Unit III' | 'Unit IV' | 'Unit V' | 'Unit VI';
  conceptName: string;
  definition: string;
  algorithm: string;
  library: string;
  purposeInEduMate: string;
  codeSnippet: string;
  sampleInputOutput: string;
  demoTab: NavTab;
  demoLabel: string;
  advantages: string;
  limitations: string;
  status: 'Active in App' | 'Active + Python FastAPI Option' | 'Optional External Config';
}

const CONCEPTS: ConceptShowcaseItem[] = [
  {
    id: 'state_space',
    unit: 'Unit I',
    conceptName: 'Problem Formulation & State-Space Search',
    definition: 'Formalizing an AI problem using Initial State, Actions, Transition Model, Goal Test, and Path Cost.',
    algorithm: 'State-space graph formulation + A* shortest learning path',
    library: 'TypeScript Graph Engine + NetworkX (Python backend)',
    purposeInEduMate: 'Models student progression from weak prerequisites to exam readiness.',
    codeSnippet: `InitialState = weakConceptNode
Actions = [StudyTopic, Quiz, CodingLab]
f(n) = g(n) + h(n) // Cost spent + remaining gap`,
    sampleInputOutput: 'Input: Mastery=45%, Goal=GenAI & RAG -> Output: Foundations -> Heuristics -> ML -> Neural Nets -> GenAI (Cost 12)',
    demoTab: 'planner',
    demoLabel: 'Try State-Space Planner',
    advantages: 'Makes study sequencing mathematically verifiable and goal-directed.',
    limitations: 'Static edge costs approximate cognitive effort.',
    status: 'Active in App',
  },
  {
    id: 'search_algos',
    unit: 'Unit II',
    conceptName: 'Uninformed & Heuristic Search (BFS, DFS, Best-First, A*, Hill Climbing)',
    definition: 'Systematic graph traversal using Queue (BFS), Stack (DFS), or Heuristic Priority Queues (Best-First, A*) and local greedy search.',
    algorithm: 'BFS, DFS, Greedy Best-First, A* (Min-Heap), Hill Climbing',
    library: 'Custom MinHeap / Deque (TS) + heapq / deque (Python)',
    purposeInEduMate: 'Powers interactive algorithm animation and optimal study schedule generation.',
    codeSnippet: `while (pq.size > 0) {
  const u = pq.pop(); // Lowest f(u) = g(u) + h(u)
  if (u === goalId) return reconstructPath(u);
}`,
    sampleInputOutput: 'Input: Start=ai_intro, Goal=genai_rag -> Output: A* Cost=12, Nodes Expanded=7, Admissible=true',
    demoTab: 'algolab',
    demoLabel: 'Open AI Algorithm Lab',
    advantages: 'A* guarantees optimal path when h(n) <= h*(n); Hill Climbing optimizes multi-day schedules fast.',
    limitations: 'Hill Climbing can stall in local maxima without random restarts.',
    status: 'Active + Python FastAPI Option',
  },
  {
    id: 'kr_logic_bayes',
    unit: 'Unit II',
    conceptName: 'Knowledge Representation, Logic & Bayesian Reasoning',
    definition: 'Structured Topic Frames, Semantic Networks, IF-THEN Expert Rules, Propositional Truth Tables, FOL Unification, and Bayes Theorem.',
    algorithm: 'Recursive-descent formula evaluator, Forward-Chaining Unification, Bayesian Posterior update',
    library: 'React Flow (@xyflow/react) + TS Symbolic Reasoner',
    purposeInEduMate: 'Powers Knowledge Graph visualization, "Why was this recommended?" explanations, and mastery updates.',
    codeSnippet: `P(M | E) = [P(E | M) * P(M)] / (P(E|M)*P(M) + P(E|~M)*P(~M))`,
    sampleInputOutput: 'Input: Prior=0.50, Quiz Passed (sens=0.88, fpr=0.22) -> Posterior Mastery=80.0%',
    demoTab: 'knowledge',
    demoLabel: 'Open Knowledge & Logic Lab',
    advantages: '100% deterministic, transparent, and auditable reasoning traces.',
    limitations: 'Symbolic FOL rules require clean predicate syntax.',
    status: 'Active in App',
  },
  {
    id: 'agents_peas',
    unit: 'Unit III',
    conceptName: 'Intelligent Agents, PEAS & Multi-Agent Coordination',
    definition: 'Autonomous entities perceiving environments via sensors and acting via actuators across 5 classic architectures.',
    algorithm: 'Coordinator dispatcher + Utility function U(a) = Gain - EffortCost',
    library: 'TypeScript Multi-Agent Orchestrator + Recharts',
    purposeInEduMate: 'Coordinates Progress, Recommendation, Planner, Revision, Assessment, and Tutor agents.',
    codeSnippet: `const utility = masteryGain * urgencyWeight - effortCost;
return candidates.sort((a, b) => b.utility - a.utility)[0];`,
    sampleInputOutput: 'Input: Quiz=42%, Exam=5d -> Utility Agent selects Targeted Concept Drill (U=74.5)',
    demoTab: 'agents',
    demoLabel: 'Open Intelligent Agents Lab',
    advantages: 'Modular separation of concerns and clear comparison of Simple Reflex vs Learning Agents.',
    limitations: 'Multi-agent coordination adds sequential latency when invoking Gemini Tutor.',
    status: 'Active in App',
  },
  {
    id: 'ml_rl_dl_xai',
    unit: 'Unit IV',
    conceptName: 'ML (Ridge + Linear SHAP), K-Means, Q-Learning & Backprop MLP',
    definition: 'Supervised regression with SHAP attribution, unsupervised K-Means clustering, Bellman Q-Learning, and 5->4->1 neural backpropagation.',
    algorithm: 'Gaussian Elimination Ridge OLS, K-Means++, Q(s,a) Bellman update, Backpropagation SGD',
    library: 'Custom TS Linear Algebra + scikit-learn / PyTorch / SHAP (Python)',
    purposeInEduMate: 'Predicts exam readiness, explains feature impact, clusters weak topics, and visualizes neural loss.',
    codeSnippet: `Q[s][a] += alpha * (reward + gamma * max(Q[nextS]) - Q[s][a]);
shap_i = coef_i * (x_i - mean_i);`,
    sampleInputOutput: 'Input: 6.5 hrs/wk, Quiz 72% -> Predicted Exam 74.8% (SHAP +5.2 from Quiz Accuracy)',
    demoTab: 'agents',
    demoLabel: 'Open ML & Neural Net Lab',
    advantages: 'Genuine numerical math with exact SHAP additivity and explicit synthetic dataset disclosure.',
    limitations: 'MLP uses 24 synthetic samples when user quiz history < 6 rows (educational demo).',
    status: 'Active + Python FastAPI Option',
  },
  {
    id: 'genai_rag_prompts',
    unit: 'Unit V',
    conceptName: 'Generative AI, Prompt Engineering & Grounded RAG',
    definition: 'Dense vector retrieval over chunked course PDFs/DOCX combined with structured prompting and out-of-syllabus refusal.',
    algorithm: 'Cosine similarity Top-K retrieval + 6 Prompt Engineering strategies',
    library: '@google/genai + SQLite Vector Cache + LangChain/FAISS (Python)',
    purposeInEduMate: 'Delivers page-cited answers, prevents hallucinations, and powers Prompt Engineering Playground.',
    codeSnippet: `score = dot(queryVec, chunkVec) / (norm(q) * norm(c));
if (topScore < threshold) return REFUSAL_OUT_OF_SYLLABUS;`,
    sampleInputOutput: 'Input: Zero-Shot vs Context-RAG on A* -> Context-RAG cites uploaded PDF Page 4',
    demoTab: 'aitools',
    demoLabel: 'Open Prompt Playground',
    advantages: 'Eliminates unsupported claims in Course RAG mode with strict page citations.',
    limitations: 'Quality depends on uploaded syllabus document completeness.',
    status: 'Active + Python FastAPI Option',
  },
  {
    id: 'edge_ollama',
    unit: 'Unit VI',
    conceptName: 'Edge AI, Tiny AI & Local Open-Weights LLM (Ollama)',
    definition: 'Zero-latency client-side inference vs compact kilobyte models vs optional local LLM server.',
    algorithm: 'In-browser TF-IDF Softmax Classifier + HTTP Ollama REST bridge',
    library: 'Browser JS Runtime + Web Speech API + Ollama HTTP API',
    purposeInEduMate: 'Classifies student questions into CSE276 units in <1 ms locally and optionally routes prompts to Ollama.',
    codeSnippet: `const exp = scores.map(s => Math.exp(s - maxScore));
const prob = exp[i] / sum(exp); // Runs locally in <1ms`,
    sampleInputOutput: 'Input: "Explain Bayes Theorem" -> Unit II (94.2% confidence, 0.04 ms)',
    demoTab: 'agents',
    demoLabel: 'Try Live Edge AI Classifier',
    advantages: 'Zero server cost and instant privacy-preserving inference for lightweight tasks.',
    limitations: 'Ollama requires running a local model server with OLLAMA_BASE_URL set.',
    status: 'Optional External Config',
  },
];

const VIVA_QA = [
  {
    q: 'How is EduMate AI different from a plain ChatGPT / Gemini wrapper?',
    a: 'Every core CSE276 algorithm—BFS, DFS, Best-First, A* with admissibility checking, Hill Climbing schedule optimization, Propositional Truth Tables, FOL Unification, Bayesian Mastery updating, IF–THEN Expert Rules, K-Means Clustering, Q-Learning, Ridge Regression with exact Linear SHAP values, and Backpropagation MLP—runs deterministically in our computational backend (/server/ai/* and /python_backend/) rather than asking an LLM to fake outputs.',
  },
  {
    q: 'Why is A* guaranteed to find the optimal study path on your Knowledge Graph?',
    a: 'A* minimizes f(n) = g(n) + h(n). Our backend runs reverse-Dijkstra from the selected Goal node to verify whether every node heuristic satisfies h(n) <= h*(n) (admissibility). Whenever the heuristic is admissible, A* cannot expand the goal via a suboptimal path.',
  },
  {
    q: 'How does "Why was this recommended?" ensure Explainable AI (XAI)?',
    a: 'Recommendations combine two white-box mechanisms: (1) Deterministic IF–THEN production rules (R1–R5) that expose exact threshold triggers (e.g. quiz_score < 40% or exam_days_left <= 7), and (2) exact Linear SHAP contributions (coef_i * (x_i - mean_i)) showing how each student metric raises or lowers predicted exam readiness.',
  },
  {
    q: 'How does EduMate AI prevent LLM hallucinations in Course Notes Q&A?',
    a: 'In Course RAG mode, queries are embedded with gemini-embedding-2 and matched via cosine similarity against SQLite-cached document chunks. If the highest similarity falls below the configurable threshold (default 0.62), the pipeline enforces an Out-of-Syllabus refusal instead of fabricating an answer.',
  },
  {
    q: 'How does EduMate AI support Sustainable / Green AI (Unit VI)?',
    a: 'Embeddings are computed once at ingestion and cached in SQLite, lightweight classification runs in-browser via Edge/Tiny AI (<1 ms, zero GPU), and deterministic algorithms (search, logic, K-Means, Q-learning) execute on CPU in milliseconds without invoking large generative models unnecessarily.',
  },
];

export const Cse276ShowcaseView: React.FC<Cse276ShowcaseViewProps> = ({ onNavigate }) => {
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [openViva, setOpenViva] = useState<number | null>(0);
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

  const visibleConcepts =
    unitFilter === 'all' ? CONCEPTS : CONCEPTS.filter((c) => c.unit === unitFilter);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
              Lovely Professional University · Academic Project &amp; Viva Evaluation Guide
            </p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#7C3AED]" />
              CSE276 — Foundations of Artificial Intelligence Concepts Used
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
              Complete mapping from every CSE276 syllabus unit (Units I–VI) to real computational implementations, libraries, architecture flows, live interactive demos, and viva defense Q&amp;A.
            </p>
          </div>

          {backends && (
            <div className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] px-4 py-3 text-[11px] space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#7C3AED]" /> Active Runtime Status
              </p>
              <p className="text-emerald-600 dark:text-emerald-400">
                TS AI Engines &amp; SQLite: Active
              </p>
              <p className={backends.geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
                Gemini API: {backends.geminiConfigured ? 'Configured' : 'Key Missing'}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Python FastAPI: {backends.pythonFastApiReachable ? 'Connected' : backends.pythonFastApiConfigured ? 'Configured (Offline)' : 'Optional (/python_backend)'}
              </p>
            </div>
          )}
        </div>

        {/* Unit Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-[#1E1833]">
          {['all', 'Unit I', 'Unit II', 'Unit III', 'Unit IV', 'Unit V', 'Unit VI'].map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnitFilter(u)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                unitFilter === u
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-[#141122] text-slate-700 dark:text-slate-300'
              }`}
            >
              {u === 'all' ? 'All Units (I–VI)' : u}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive System Architecture & Data Flow Diagram */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#7C3AED]" />
          End-to-End System Architecture &amp; AI Data Flow
        </h3>
        <svg viewBox="0 0 900 205" className="w-full h-[205px] bg-slate-50 dark:bg-[#07060B] rounded-lg border border-slate-200 dark:border-[#241E3A]">
          {[
            { x: 20, y: 28, w: 185, h: 145, title: 'React + Vite UI', lines: ['React Flow Graph', 'Recharts Analytics', 'Edge AI Classifier', 'Web Speech VARK'], color: '#4C1D95' },
            { x: 245, y: 28, w: 205, h: 145, title: 'Express + Auth API', lines: ['Firebase ID Token Auth', 'SSE Streaming Chat', 'Multer Doc Ingestion', 'SQLite Persistence'], color: '#6D28D9' },
            { x: 490, y: 28, w: 195, h: 145, title: 'Computational AI', lines: ['BFS / DFS / A* / HC', 'FOL / Bayes / Rules', 'Multi-Agent & PEAS', 'ML / SHAP / Q / MLP'], color: '#7C3AED' },
            { x: 725, y: 28, w: 155, h: 145, title: 'LLM & Python', lines: ['Gemini RAG + Cite', 'Prompt Playground', 'Optional FastAPI', 'Optional Ollama'], color: '#059669' },
          ].map((box, idx) => (
            <g key={box.title}>
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={10} fill={box.color} opacity={0.92} />
              <text x={box.x + box.w / 2} y={box.y + 26} textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                {box.title}
              </text>
              {box.lines.map((ln, lIdx) => (
                <text key={ln} x={box.x + box.w / 2} y={box.y + 56 + lIdx * 21} textAnchor="middle" fill="#F3E8FF" fontSize="10.5">
                  {ln}
                </text>
              ))}
              {idx < 3 && (
                <line x1={box.x + box.w + 4} y1={100} x2={box.x + box.w + 34} y2={100} stroke="#A78BFA" strokeWidth={2.5} />
              )}
            </g>
          ))}
        </svg>
      </section>

      {/* Concept Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleConcepts.map((c) => (
          <article
            key={c.id}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  {c.unit} · {c.library}
                </span>
                <span
                  className={`font-mono font-medium ${
                    c.status === 'Active in App'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : c.status === 'Active + Python FastAPI Option'
                        ? 'text-violet-600 dark:text-violet-300'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {c.status}
                </span>
              </div>

              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {c.conceptName}
              </h3>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <p><strong className="text-slate-800 dark:text-slate-100">Definition:</strong> {c.definition}</p>
                <p><strong className="text-slate-800 dark:text-slate-100">Algorithm:</strong> {c.algorithm}</p>
                <p><strong className="text-slate-800 dark:text-slate-100">Role in EduMate AI:</strong> {c.purposeInEduMate}</p>
              </div>

              <pre className="p-3 rounded-lg bg-[#090710] text-slate-200 text-[11px] font-mono overflow-x-auto border border-[#241E3A]">
                <code>{c.codeSnippet}</code>
              </pre>

              <p className="text-[11px] font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#141122] rounded-lg p-2.5">
                {c.sampleInputOutput}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-800 dark:text-emerald-300">
                  <strong>Advantage:</strong> {c.advantages}
                </div>
                <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-300">
                  <strong>Limitation:</strong> {c.limitations}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(c.demoTab)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              {c.demoLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </article>
        ))}
      </div>

      {/* Unit VI: AGI vs ANI vs ASI & Sustainable AI */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#7C3AED]" />
            Unit VI: ANI vs AGI vs ASI — Realistic Academic Boundary
          </h3>
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <p>
              <strong>ANI (Artificial Narrow Intelligence):</strong> EduMate AI operates cleanly within ANI—each module excels at specialized tasks (document RAG, graph search, quiz grading, exam prediction).
            </p>
            <p>
              <strong>AGI (Artificial General Intelligence):</strong> Hypothetical human-level cross-domain reasoning, continual self-directed transfer learning, and autonomous world modeling—not achieved by current LLMs or this platform.
            </p>
            <p>
              <strong>ASI (Artificial Superintelligence):</strong> Theoretical intelligence surpassing top human expertise across every scientific and creative domain.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Leaf className="w-4 h-4 text-emerald-500" />
            Unit VI: Sustainable AI &amp; Compute Efficiency in EduMate AI
          </h3>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Embedding Reuse:</strong> Document vectors are computed once during ingestion and persisted in SQLite, avoiding redundant API calls.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Algorithm-First Compute:</strong> Search, Logic, Bayes, K-Means, and Q-Learning run deterministically on CPU in &lt;5 ms with zero LLM tokens.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Edge / Tiny AI Offloading:</strong> Instant in-browser topic classification and Web Speech TTS save cloud energy and bandwidth.</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Viva Questions Accordion */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#7C3AED]" />
          CSE276 Project Evaluation &amp; Viva Defense Q&amp;A
        </h3>
        <div className="space-y-2">
          {VIVA_QA.map((item, idx) => {
            const isOpen = openViva === idx;
            return (
              <div
                key={item.q}
                className="rounded-lg border border-slate-200 dark:border-[#241E3A] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenViva(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-900 dark:text-white bg-slate-50/70 dark:bg-[#141122] cursor-pointer"
                >
                  <span>Q{idx + 1}: {item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0 text-[#7C3AED]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-[#0E0C17]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

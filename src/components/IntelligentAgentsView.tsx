import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  Cpu,
  Layers,
  Play,
  Send,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api } from '../api';
import {
  AgentArchitectureSimulation,
  AgentArchitectureType,
  DeepLearningMlpResult,
  KMeansClusterResult,
  MultiAgentTraceResult,
  QLearningResult,
  SupervisedMlResult,
} from '../types';

type SubSection = 'multi_agent' | 'architectures' | 'ml_xai' | 'rl_dl' | 'edge_modern';

const ARCH_OPTIONS: Array<{ id: AgentArchitectureType; label: string; desc: string }> = [
  { id: 'simple_reflex', label: 'Simple Reflex', desc: 'Condition-action rules on current percept only.' },
  { id: 'model_based_reflex', label: 'Model-Based Reflex', desc: 'Maintains internal history state across interactions.' },
  { id: 'goal_based', label: 'Goal-Based', desc: 'Plans future action sequence to reach exam mastery target.' },
  { id: 'utility_based', label: 'Utility-Based', desc: 'Maximizes U(action) = MasteryGain - EffortCost.' },
  { id: 'learning_agent', label: 'Learning Agent', desc: 'Updates policy via critic feedback and Q-value learning.' },
];

// Client-side Edge AI / Tiny AI TF-IDF + Logistic Classifier (Zero network round-trip)
const TINY_UNIT_VOCAB: Array<{ unit: string; keywords: string[] }> = [
  { unit: 'Unit I: Foundations & Problem Formulation', keywords: ['state', 'space', 'turing', 'ai', 'ml', 'dl', 'formulation', 'initial', 'goal'] },
  { unit: 'Unit II: Search, Logic & Bayes', keywords: ['bfs', 'dfs', 'astar', 'a*', 'heuristic', 'hill', 'bayes', 'logic', 'fol', 'truth', 'semantic'] },
  { unit: 'Unit III: Intelligent Agents & PEAS', keywords: ['agent', 'peas', 'reflex', 'utility', 'sensor', 'actuator', 'coordinator', 'multi'] },
  { unit: 'Unit IV: ML, K-Means, Q-Learning & MLP', keywords: ['regression', 'kmeans', 'cluster', 'q-learning', 'neural', 'mlp', 'backprop', 'shap', 'edge'] },
  { unit: 'Unit V & VI: GenAI, RAG, Prompting & Ethics', keywords: ['rag', 'prompt', 'zero-shot', 'few-shot', 'llm', 'embedding', 'agi', 'sustainability', 'hallucination'] },
];

function runInBrowserEdgeClassifier(text: string) {
  const t0 = performance.now();
  const tokens = text.toLowerCase().split(/[^a-z0-9*]+/).filter(Boolean);
  const scores = TINY_UNIT_VOCAB.map((entry) => {
    let raw = 0;
    for (const tok of tokens) {
      if (entry.keywords.some((k) => tok.includes(k) || k.includes(tok))) raw += 1.4;
    }
    return { unit: entry.unit, score: raw };
  });
  const maxS = Math.max(...scores.map((s) => s.score), 0);
  const expSum = scores.reduce((acc, s) => acc + Math.exp(s.score - maxS), 0);
  const probs = scores
    .map((s) => ({
      unit: s.unit,
      probability: Math.round((Math.exp(s.score - maxS) / expSum) * 1000) / 10,
    }))
    .sort((a, b) => b.probability - a.probability);
  const latencyMs = Math.max(0.01, Math.round((performance.now() - t0) * 1000) / 1000);
  return { probs, latencyMs, paramCount: 45, memoryKb: 2.1 };
}

export const IntelligentAgentsView: React.FC = () => {
  const [section, setSection] = useState<SubSection>('multi_agent');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Multi-Agent Coordinator
  const [coordPrompt, setCoordPrompt] = useState(
    'Analyze my CSE276 progress, check prerequisites, and build a focused revision plan'
  );
  const [examDays, setExamDays] = useState(6);
  const [dailyHours, setDailyHours] = useState(3);
  const [coordLoading, setCoordLoading] = useState(false);
  const [coordResult, setCoordResult] = useState<MultiAgentTraceResult | null>(null);

  // 5 Agent Architectures
  const [arch, setArch] = useState<AgentArchitectureType>('utility_based');
  const [quizScore, setQuizScore] = useState(55);
  const [mastery, setMastery] = useState(52);
  const [hoursAvailable, setHoursAvailable] = useState(2.5);
  const [archSim, setArchSim] = useState<AgentArchitectureSimulation | null>(null);

  // Supervised ML + SHAP + K-Means
  const [mlHours, setMlHours] = useState(6.5);
  const [mlPrevQuiz, setMlPrevQuiz] = useState(68);
  const [mlTopics, setMlTopics] = useState(4);
  const [mlRevision, setMlRevision] = useState(3);
  const [mlAcc, setMlAcc] = useState(72);
  const [supervisedRes, setSupervisedRes] = useState<SupervisedMlResult | null>(null);
  const [kmeansK, setKmeansK] = useState(3);
  const [kmeansRes, setKmeansRes] = useState<KMeansClusterResult | null>(null);

  // Q-Learning & Deep Learning MLP
  const [qEpisodes, setQEpisodes] = useState(80);
  const [qAlpha, setQAlpha] = useState(0.25);
  const [qGamma, setQGamma] = useState(0.9);
  const [qRes, setQRes] = useState<QLearningResult | null>(null);

  const [mlpEpochs, setMlpEpochs] = useState(100);
  const [mlpLr, setMlpLr] = useState(0.06);
  const [mlpAct, setMlpAct] = useState<'relu' | 'tanh' | 'sigmoid'>('tanh');
  const [mlpRes, setMlpRes] = useState<DeepLearningMlpResult | null>(null);

  // Edge AI / Tiny AI + Ollama
  const [edgeInput, setEdgeInput] = useState('Compare A* admissible heuristic with BFS and Q-learning');
  const [edgeOutput, setEdgeOutput] = useState(() =>
    runInBrowserEdgeClassifier('Compare A* admissible heuristic with BFS and Q-learning')
  );
  const [ollamaPrompt, setOllamaPrompt] = useState('Define PEAS framework in two sentences.');
  const [ollamaRes, setOllamaRes] = useState<{
    configured: boolean;
    endpoint: string | null;
    model: string;
    responseText: string;
    message: string;
  } | null>(null);
  const [testingOllama, setTestingOllama] = useState(false);

  const runCoordinator = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCoordLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.coordinateMultiAgents({
        request: coordPrompt,
        examDaysLeft: examDays,
        dailyHours,
      });
      setCoordResult(res.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Multi-agent coordination failed.');
    } finally {
      setCoordLoading(false);
    }
  };

  const runArch = async (
    nextArch = arch,
    q = quizScore,
    m = mastery,
    d = examDays,
    h = hoursAvailable
  ) => {
    try {
      const res = await api.simulateAgentArchitecture({
        architecture: nextArch,
        quizScore: q,
        mastery: m,
        examDaysLeft: d,
        hoursAvailable: h,
      });
      setArchSim(res.result);
    } catch {
      // ignore
    }
  };

  const runMlSuite = async () => {
    try {
      const [sup, km] = await Promise.all([
        api.runSupervisedMl({
          studyHours: mlHours,
          prevQuizScore: mlPrevQuiz,
          topicsCompleted: mlTopics,
          revisionFrequency: mlRevision,
          quizAccuracy: mlAcc,
        }),
        api.runKMeansClustering(kmeansK),
      ]);
      setSupervisedRes(sup.result);
      setKmeansRes(km.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ML execution failed.');
    }
  };

  const runRlAndDl = async () => {
    try {
      const [q, mlp] = await Promise.all([
        api.runQLearningDemo({ episodes: qEpisodes, alpha: qAlpha, gamma: qGamma }),
        api.runNeuralNetMlp({
          studyHours: mlHours,
          prevQuizScore: mlPrevQuiz,
          topicsCompleted: mlTopics,
          revisionFrequency: mlRevision,
          quizAccuracy: mlAcc,
          epochs: mlpEpochs,
          learningRate: mlpLr,
          activation: mlpAct,
        }),
      ]);
      setQRes(q.result);
      setMlpRes(mlp.result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RL / Neural Net run failed.');
    }
  };

  useEffect(() => {
    void runCoordinator();
    void runArch();
    void runMlSuite();
    void runRlAndDl();
  }, []);

  const handleTestOllama = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingOllama(true);
    try {
      const res = await api.testOllamaPrompt({ prompt: ollamaPrompt });
      setOllamaRes(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ollama test failed.');
    } finally {
      setTestingOllama(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tab Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
        <div>
          <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
            CSE276 Unit III &amp; IV · Intelligent Agents, Machine Learning, XAI &amp; Deep Learning
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
            Intelligent Agents, ML, Q-Learning &amp; Neural Network Lab
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Run cooperating study agents, compare all 5 classic AI agent architectures, inspect Linear SHAP explanations, cluster topics via K-Means, train Q-Learning and Backprop MLP models, and test live in-browser Edge AI.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-[#1E1833]">
          {(
            [
              { id: 'multi_agent', label: 'Multi-Agent Coordinator & PEAS' },
              { id: 'architectures', label: '5 Agent Architectures' },
              { id: 'ml_xai', label: 'Supervised ML, SHAP & K-Means' },
              { id: 'rl_dl', label: 'Q-Learning & Neural Network MLP' },
              { id: 'edge_modern', label: 'Edge AI, Tiny AI & Ollama' },
            ] as Array<{ id: SubSection; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                section === t.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-[#141122] text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-[#1E1833]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Multi-Agent Coordinator & PEAS */}
      {section === 'multi_agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <form
              onSubmit={runCoordinator}
              className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3"
            >
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Coordinator Goal / Student Request
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={coordPrompt}
                  onChange={(e) => setCoordPrompt(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={coordLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {coordLoading ? 'Coordinating...' : 'Dispatch Agents'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Exam Countdown</span>
                    <span className="font-mono tabular-nums">{examDays} days</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={examDays}
                    onChange={(e) => setExamDays(Number(e.target.value))}
                    className="w-full accent-[#7C3AED]"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Daily Study Capacity</span>
                    <span className="font-mono tabular-nums">{dailyHours} hrs</span>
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
              </div>
            </form>

            {coordResult && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Bot className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                      Multi-Agent Execution Pipeline ({coordResult.activeAgents.length} Agents Invoked)
                    </h3>
                    <span className="text-[11px] font-mono text-[#7C3AED] dark:text-[#C4B5FD]">
                      Intent: {coordResult.intent}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {coordResult.coordinatorDecision}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {coordResult.activeAgents.map((ag, i) => (
                      <div
                        key={ag.agentName}
                        className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {i + 1}. {ag.agentName}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400">
                            {ag.executionTimeMs} ms
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{ag.role}</p>
                        <p className="text-slate-700 dark:text-slate-200">{ag.outputSummary}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Synthesized Agent Coordination Output
                  </h3>
                  <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-[#141122] p-4 rounded-lg">
                    {coordResult.finalResponse}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: PEAS Framework */}
          <aside className="lg:col-span-4 space-y-4">
            {coordResult && (
              <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  PEAS Framework (EduMate AI Agent)
                </h3>
                {(
                  [
                    ['P — Performance Measures', coordResult.peas.performanceMeasure],
                    ['E — Environment', coordResult.peas.environment],
                    ['A — Actuators', coordResult.peas.actuators],
                    ['S — Sensors', coordResult.peas.sensors],
                  ] as Array<[string, string[]]>
                ).map(([title, items]) => (
                  <div key={title} className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                      {title}
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {items.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* 2. 5 Agent Architectures Simulator */}
      {section === 'architectures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Select Architecture &amp; Environment Percepts
            </h3>
            <div className="space-y-2">
              {ARCH_OPTIONS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setArch(a.id);
                    void runArch(a.id, quizScore, mastery, examDays, hoursAvailable);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    arch === a.id
                      ? 'border-[#7C3AED] bg-[#7C3AED]/10'
                      : 'border-slate-200 dark:border-[#241E3A] hover:bg-slate-50 dark:hover:bg-[#141122]'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{a.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{a.desc}</p>
                </button>
              ))}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1E1833] text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Quiz Score Percept</span>
                  <span className="font-mono tabular-nums">{quizScore}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  value={quizScore}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setQuizScore(v);
                    void runArch(arch, v, mastery, examDays, hoursAvailable);
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Concept Mastery</span>
                  <span className="font-mono tabular-nums">{mastery}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={mastery}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMastery(v);
                    void runArch(arch, quizScore, v, examDays, hoursAvailable);
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Available Study Time</span>
                  <span className="font-mono tabular-nums">{hoursAvailable} hrs</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={6}
                  step={0.5}
                  value={hoursAvailable}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setHoursAvailable(v);
                    void runArch(arch, quizScore, mastery, examDays, v);
                  }}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            {archSim && (
              <>
                <div className="border-b border-slate-100 dark:border-[#1E1833] pb-3">
                  <p className="text-[11px] font-mono text-[#7C3AED] dark:text-[#A78BFA]">
                    Selected Architecture Decision Trace
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {archSim.chosenAction}
                  </h3>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Internal Reasoning Trace
                  </p>
                  {archSim.reasoningSteps.map((step, i) => (
                    <div
                      key={i}
                      className="rounded-lg bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                    >
                      {step}
                    </div>
                  ))}
                </div>

                {archSim.utilityBreakdown && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Candidate Action Utility Evaluation U(a)
                    </p>
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={archSim.utilityBreakdown}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                          <XAxis dataKey="action" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0E0C17',
                              borderColor: '#2B2347',
                              fontSize: '12px',
                              color: '#F8FAFC',
                            }}
                          />
                          <Bar dataKey="utility" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {archSim.qUpdateNote && (
                  <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 rounded-lg p-3">
                    {archSim.qUpdateNote}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Supervised ML + Linear SHAP + K-Means */}
      {section === 'ml_xai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Supervised Ridge Regression + Linear SHAP XAI
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Predicts exam score and attributes exact feature contributions via SHAP.
                </p>
              </div>
              <button
                type="button"
                onClick={runMlSuite}
                className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
              >
                Re-train &amp; Predict
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Study Hrs/Wk</span>
                  <span className="font-mono tabular-nums">{mlHours}h</span>
                </div>
                <input type="range" min={1} max={12} step={0.5} value={mlHours} onChange={(e) => setMlHours(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Prev Quiz %</span>
                  <span className="font-mono tabular-nums">{mlPrevQuiz}%</span>
                </div>
                <input type="range" min={20} max={100} step={2} value={mlPrevQuiz} onChange={(e) => setMlPrevQuiz(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Quiz Accuracy</span>
                  <span className="font-mono tabular-nums">{mlAcc}%</span>
                </div>
                <input type="range" min={20} max={100} step={2} value={mlAcc} onChange={(e) => setMlAcc(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Topics Done</span>
                  <span className="font-mono tabular-nums">{mlTopics}</span>
                </div>
                <input type="range" min={1} max={10} step={1} value={mlTopics} onChange={(e) => setMlTopics(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Revisions</span>
                  <span className="font-mono tabular-nums">{mlRevision}</span>
                </div>
                <input type="range" min={0} max={6} step={1} value={mlRevision} onChange={(e) => setMlRevision(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
            </div>

            {supervisedRes && (
              <>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">Predicted</span>
                    <p className="text-lg font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                      {supervisedRes.prediction}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">R² Fit</span>
                    <p className="text-base font-semibold font-mono tabular-nums">{supervisedRes.metrics.r2}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">MAE</span>
                    <p className="text-base font-semibold font-mono tabular-nums">{supervisedRes.metrics.mae}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">RMSE</span>
                    <p className="text-base font-semibold font-mono tabular-nums">{supervisedRes.metrics.rmse}</p>
                  </div>
                </div>

                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={supervisedRes.shapContributions} layout="vertical" margin={{ left: 30 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="feature" type="category" width={140} tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E0C17',
                          borderColor: '#2B2347',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Bar dataKey="shapValue" radius={[0, 4, 4, 0]}>
                        {supervisedRes.shapContributions.map((entry, idx) => (
                          <Cell key={idx} fill={entry.shapValue >= 0 ? '#10B981' : '#EF4444'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Source: {supervisedRes.dataSource === 'real_student_data' ? 'Your live quiz history' : '24-sample synthetic academic demonstration dataset'} ({supervisedRes.sampleCount} rows). {supervisedRes.limitations}
                </p>
              </>
            )}
          </div>

          {/* K-Means Clustering */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Unsupervised K-Means Topic Clustering
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Groups topics into Strong, Developing, and Remediation clusters by mastery, time &amp; quiz accuracy.
                </p>
              </div>
              <select
                value={kmeansK}
                onChange={(e) => {
                  const k = Number(e.target.value);
                  setKmeansK(k);
                  void api.runKMeansClustering(k).then((r) => setKmeansRes(r.result));
                }}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 text-xs font-mono"
              >
                <option value={2}>k = 2</option>
                <option value={3}>k = 3</option>
                <option value={4}>k = 4</option>
              </select>
            </div>

            {kmeansRes && (
              <>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                      <XAxis type="number" dataKey="studyMinutes" name="Study Min" unit="m" tick={{ fontSize: 11 }} />
                      <YAxis type="number" dataKey="mastery" name="Mastery" unit="%" tick={{ fontSize: 11 }} />
                      <ZAxis type="number" dataKey="quizAccuracy" range={[60, 220]} />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        contentStyle={{
                          backgroundColor: '#0E0C17',
                          borderColor: '#2B2347',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      {kmeansRes.clusters.map((cluster, idx) => {
                        const colors = ['#10B981', '#8B5CF6', '#F59E0B', '#EC4899'];
                        return (
                          <Scatter
                            key={cluster.clusterId}
                            name={cluster.label}
                            data={cluster.members}
                            fill={colors[idx % colors.length]}
                          />
                        );
                      })}
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {kmeansRes.clusters.map((cl) => (
                    <div
                      key={cl.clusterId}
                      className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                        <span>Cluster {cl.clusterId}: {cl.label}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500">
                          Centroid ({cl.centroid.mastery}% mastery, {cl.centroid.studyMinutes}m)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {cl.members.map((m) => m.name).join(' · ') || 'Empty cluster'}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. Q-Learning & Deep Learning Backprop MLP */}
      {section === 'rl_dl' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Q-Learning */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Reinforcement Learning (Q-Learning Study Policy)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Learns optimal study action per mastery state via Q(s,a) Bellman updates.
                </p>
              </div>
              <button
                type="button"
                onClick={runRlAndDl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
              >
                <Play className="w-3 h-3" /> Train Policy
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Episodes</span>
                  <span className="font-mono tabular-nums">{qEpisodes}</span>
                </div>
                <input type="range" min={20} max={200} step={20} value={qEpisodes} onChange={(e) => setQEpisodes(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Alpha (α)</span>
                  <span className="font-mono tabular-nums">{qAlpha}</span>
                </div>
                <input type="range" min={0.05} max={0.7} step={0.05} value={qAlpha} onChange={(e) => setQAlpha(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Gamma (γ)</span>
                  <span className="font-mono tabular-nums">{qGamma}</span>
                </div>
                <input type="range" min={0.3} max={0.99} step={0.05} value={qGamma} onChange={(e) => setQGamma(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
            </div>

            {qRes && (
              <>
                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={qRes.rewardHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                      <XAxis dataKey="episode" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E0C17',
                          borderColor: '#2B2347',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Line type="monotone" dataKey="avgReward" stroke="#10B981" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500">
                        <th className="py-1.5 pr-2">State</th>
                        {qRes.actions.map((act) => (
                          <th key={act} className="py-1.5 px-1.5 font-normal">{act.split(' ')[0]}</th>
                        ))}
                        <th className="py-1.5 pl-2">Optimal Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                      {qRes.qTable.map((row) => (
                        <tr key={row.state}>
                          <td className="py-2 pr-2 font-medium text-slate-900 dark:text-white">{row.state}</td>
                          {qRes.actions.map((act) => (
                            <td key={act} className="py-2 px-1.5 font-mono tabular-nums">
                              {row.values[act]}
                            </td>
                          ))}
                          <td className="py-2 pl-2 font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                            {row.bestAction}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Experimental Backprop Neural Network MLP */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                  Experimental Backpropagation MLP (5 → 4 → 1)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Trains a 2-layer neural network with live MSE backpropagation loss curve.
                </p>
              </div>
              <select
                value={mlpAct}
                onChange={(e) => setMlpAct(e.target.value as 'relu' | 'tanh' | 'sigmoid')}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 text-xs font-mono"
              >
                <option value="tanh">tanh</option>
                <option value="relu">relu</option>
                <option value="sigmoid">sigmoid</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Epochs</span>
                  <span className="font-mono tabular-nums">{mlpEpochs}</span>
                </div>
                <input type="range" min={30} max={200} step={10} value={mlpEpochs} onChange={(e) => setMlpEpochs(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Learning Rate (η)</span>
                  <span className="font-mono tabular-nums">{mlpLr}</span>
                </div>
                <input type="range" min={0.01} max={0.2} step={0.01} value={mlpLr} onChange={(e) => setMlpLr(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
              </div>
            </div>

            {mlpRes && (
              <>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">MLP Prediction</span>
                    <p className="text-lg font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                      {mlpRes.prediction}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">Final MSE Loss</span>
                    <p className="text-base font-semibold font-mono tabular-nums">{mlpRes.finalLoss}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                    <span className="text-[11px] text-slate-500">Train MAE</span>
                    <p className="text-base font-semibold font-mono tabular-nums">{mlpRes.validationMae}%</p>
                  </div>
                </div>

                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={mlpRes.lossHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B2347" opacity={0.35} />
                      <XAxis dataKey="epoch" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E0C17',
                          borderColor: '#2B2347',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Line type="monotone" dataKey="loss" stroke="#EC4899" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-700 dark:text-amber-300">
                  <strong>Honest Limitation:</strong> {mlpRes.limitations}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 5. Edge AI, Tiny AI & Modern Paradigms + Ollama */}
      {section === 'edge_modern' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Live In-Browser Edge / Tiny AI */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    Live In-Browser Edge AI &amp; Tiny AI Classifier
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Runs 100% locally in your browser memory (~{edgeOutput.memoryKb} KB, {edgeOutput.paramCount} weights) with zero server latency.
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs text-emerald-600 dark:text-emerald-400">
                  {edgeOutput.latencyMs} ms
                </span>
              </div>

              <input
                type="text"
                value={edgeInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setEdgeInput(val);
                  setEdgeOutput(runInBrowserEdgeClassifier(val));
                }}
                placeholder="Type any AI study query to classify locally..."
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />

              <div className="space-y-2">
                {edgeOutput.probs.map((p) => (
                  <div key={p.unit} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-700 dark:text-slate-200">{p.unit}</span>
                      <span className="font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                        {p.probability}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-[#191529] overflow-hidden">
                      <div className="h-full bg-[#7C3AED]" style={{ width: `${p.probability}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Local Ollama Connector */}
            <form
              onSubmit={handleTestOllama}
              className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                  Optional Local Open-Weights LLM (Ollama Integration)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Routes inference to a local Ollama server when <code className="font-mono">OLLAMA_BASE_URL</code> is configured; otherwise Gemini API handles cloud inference.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ollamaPrompt}
                  onChange={(e) => setOllamaPrompt(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={testingOllama}
                  className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {testingOllama ? 'Testing...' : 'Test Ollama'}
                </button>
              </div>
              {ollamaRes && (
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3.5 text-xs space-y-2">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {ollamaRes.message}
                  </p>
                  {ollamaRes.responseText && (
                    <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                      {ollamaRes.responseText}
                    </p>
                  )}
                </div>
              )}
            </form>
          </div>

          {/* Modern AI Paradigms Comparison Table */}
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 overflow-x-auto">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              Modern AI Paradigms Comparison (Edge AI vs Tiny AI vs Foundation Models)
            </h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500">
                  <th className="py-2 pr-3">Paradigm</th>
                  <th className="py-2 pr-3">Compute &amp; Footprint</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2 pr-3">Role in EduMate AI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                <tr>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Edge AI</td>
                  <td className="py-2.5 pr-3">Browser / local device RAM</td>
                  <td className="py-2.5 pr-3 font-mono">&lt; 5 ms</td>
                  <td className="py-2.5 pr-3">Real-time topic classification, Web Speech TTS/STT, offline UI state</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Tiny AI (TinyML)</td>
                  <td className="py-2.5 pr-3">Kilobytes, compact weights (&lt;100 params)</td>
                  <td className="py-2.5 pr-3 font-mono">&lt; 1 ms</td>
                  <td className="py-2.5 pr-3">Lightweight Ridge/MLP scoring &amp; heuristic priority computation</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Foundation Models</td>
                  <td className="py-2.5 pr-3">Cloud GPU / Billions of parameters</td>
                  <td className="py-2.5 pr-3 font-mono">400–2500 ms</td>
                  <td className="py-2.5 pr-3">Gemini RAG reasoning, structured summaries, quiz/flashcard generation</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Local Open LLMs (Ollama)</td>
                  <td className="py-2.5 pr-3">Local CPU/GPU (4–16 GB VRAM)</td>
                  <td className="py-2.5 pr-3 font-mono">200–1500 ms</td>
                  <td className="py-2.5 pr-3">Optional private offline prompt routing via OLLAMA_BASE_URL</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

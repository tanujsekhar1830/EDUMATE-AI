import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  GraduationCap,
  Layers,
  MessageSquare,
} from 'lucide-react';
import { api } from '../api';
import { NavTab, TopicFrameRecord } from '../types';

interface MySubjectsViewProps {
  onNavigate: (tab: NavTab) => void;
  onStudyTopic: (prompt: string) => void;
  onQuizTopic: (topic: string) => void;
}

const CSE276_UNITS = [
  {
    unit: 'Unit I',
    title: 'Foundations of AI & Problem Formulation',
    topics: ['Turing Test & Intelligent Agents', 'AI vs ML vs DL vs Data Science', 'State-Space Representation (Initial, Actions, Goal, Cost)'],
    demoTab: 'planner' as NavTab,
    demoLabel: 'Open State-Space Planner',
  },
  {
    unit: 'Unit II',
    title: 'Search Strategies, Knowledge Representation & Reasoning',
    topics: ['BFS (Queue), DFS (Stack), Best-First, A* (f=g+h), Hill Climbing', 'Semantic Networks, Frames, Propositional & FOL Logic', 'Rule-Based Expert Systems & Bayes Theorem'],
    demoTab: 'algolab' as NavTab,
    demoLabel: 'Open AI Algorithm Lab',
  },
  {
    unit: 'Unit III',
    title: 'Intelligent Agents & Multi-Agent Architectures',
    topics: ['PEAS Framework', 'Simple Reflex, Model-Based, Goal-Based, Utility-Based & Learning Agents', 'Cooperating Multi-Agent Systems'],
    demoTab: 'agents' as NavTab,
    demoLabel: 'Open Intelligent Agents',
  },
  {
    unit: 'Unit IV',
    title: 'Machine Learning, Deep Learning & Modern AI',
    topics: ['Supervised Regression + Linear SHAP XAI', 'Unsupervised K-Means Clustering', 'Q-Learning RL, Backprop MLP, Edge AI & Tiny AI'],
    demoTab: 'agents' as NavTab,
    demoLabel: 'Open ML & Neural Lab',
  },
  {
    unit: 'Unit V',
    title: 'Generative AI, Prompt Engineering & RAG',
    topics: ['Zero-Shot, Few-Shot, Role, Context-RAG, JSON & Decomposition Prompting', 'Vector Embeddings, Cosine Similarity & Grounded Citations', 'Hallucination Refusal & Responsible AI'],
    demoTab: 'aitools' as NavTab,
    demoLabel: 'Open Prompt Playground',
  },
  {
    unit: 'Unit VI',
    title: 'AGI, AI Workflows & Sustainable AI',
    topics: ['ANI vs AGI vs ASI Capabilities', 'End-to-End Document-to-Mastery Workflow', 'Token Efficiency, Caching & Green AI Compute'],
    demoTab: 'cse276' as NavTab,
    demoLabel: 'Open CSE276 Viva Showcase',
  },
];

export const MySubjectsView: React.FC<MySubjectsViewProps> = ({
  onNavigate,
  onStudyTopic,
  onQuizTopic,
}) => {
  const [frames, setFrames] = useState<TopicFrameRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .getTopicFrames()
      .then((res) => setFrames(Array.isArray(res.frames) ? res.frames : []))
      .finally(() => setLoading(false));
  }, []);

  const completedTopics = frames.filter((f) => f.masteryLevel >= 65).length;
  const syllabusCompletionPct =
    frames.length > 0 ? Math.round((completedTopics / frames.length) * 100) : 0;
  const estimatedMasteryPct =
    frames.length > 0
      ? Math.round(frames.reduce((s, f) => s + f.masteryLevel, 0) / frames.length)
      : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
            Lovely Professional University · CSE276 Curriculum
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
            My Subjects — CSE276 Foundations of Artificial Intelligence
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tracks real Syllabus Completion (topics ≥ 65% mastery) separately from overall Estimated Mastery % across all six units.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-[#141122] px-4 py-2.5 border border-slate-200 dark:border-[#241E3A]">
            <span className="text-slate-500 dark:text-slate-400 block">Syllabus Completion</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {syllabusCompletionPct}%
            </span>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#141122] px-4 py-2.5 border border-slate-200 dark:border-[#241E3A]">
            <span className="text-slate-500 dark:text-slate-400 block">Estimated Mastery</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
              {estimatedMasteryPct}%
            </span>
          </div>
        </div>
      </div>

      {/* 6 Units Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {CSE276_UNITS.map((u) => {
          const matchingFrames = frames.filter((f) => f.unit === u.unit);
          const avgUnitMastery =
            matchingFrames.length > 0
              ? Math.round(
                  matchingFrames.reduce((s, f) => s + f.masteryLevel, 0) / matchingFrames.length
                )
              : 0;

          return (
            <div
              key={u.unit}
              className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                    {u.unit}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {loading ? '...' : `${avgUnitMastery}% mastery`}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {u.title}
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {u.topics.map((tp) => (
                    <li key={tp} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#7C3AED] shrink-0 mt-0.5" />
                      <span>{tp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-[#1E1833] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(u.demoTab)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
                >
                  {u.demoLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStudyTopic(`Teach me CSE276 ${u.unit}: ${u.title} with clear exam-ready examples.`)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#141122] cursor-pointer"
                  title="Ask Tutor"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onQuizTopic(`${u.unit}: ${u.title}`)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#141122] cursor-pointer"
                  title="Take Quiz"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Unit I Educational Matrix: AI vs ML vs DL vs Data Science */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
          Unit I Comparison Matrix: AI vs Machine Learning vs Deep Learning vs Data Science
        </h3>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500">
              <th className="py-2 pr-3">Discipline</th>
              <th className="py-2 pr-3">Core Objective</th>
              <th className="py-2 pr-3">Key Techniques</th>
              <th className="py-2">How Demonstrated in EduMate AI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
            <tr>
              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Artificial Intelligence</td>
              <td className="py-2.5 pr-3">Build rational agents that perceive, reason, search &amp; act</td>
              <td className="py-2.5 pr-3">BFS/DFS/A*, Logic, Expert Rules, PEAS Agents</td>
              <td className="py-2.5">Algorithm Lab, FOL/Truth Table Solver, Multi-Agent Coordinator</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Machine Learning</td>
              <td className="py-2.5 pr-3">Learn predictive &amp; clustering patterns directly from data</td>
              <td className="py-2.5 pr-3">Linear/Ridge Regression, K-Means, Q-Learning, SHAP</td>
              <td className="py-2.5">Exam Score Predictor, Topic Clustering, Q-Learning Policy</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Deep Learning</td>
              <td className="py-2.5 pr-3">Hierarchical representation learning via multi-layer neural nets</td>
              <td className="py-2.5 pr-3">MLP Backpropagation, Transformers &amp; Dense Embeddings</td>
              <td className="py-2.5">5→4→1 Backprop MLP Trainer &amp; Gemini Neural Embeddings</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">Data Science</td>
              <td className="py-2.5 pr-3">Clean, analyze, visualize &amp; explain quantitative telemetry</td>
              <td className="py-2.5 pr-3">Metrics (R², MAE, RMSE), Correlation, Dashboards</td>
              <td className="py-2.5">Progress Analytics Charts, Evaluation Confusion Matrix</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
};

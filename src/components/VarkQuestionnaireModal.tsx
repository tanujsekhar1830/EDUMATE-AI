import React, { useMemo, useState } from 'react';
import { CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import { VarkProfileRecord, VarkScores, VarkStyle } from '../types';

interface VarkQuestionnaireModalProps {
  open: boolean;
  existingProfile: VarkProfileRecord | null;
  onClose: () => void;
  onSaved: (profile: VarkProfileRecord) => void;
  onApplyMode: (mode: VarkStyle) => void;
}

type ModalityKey = 'visual' | 'auditory' | 'reading' | 'kinesthetic';

const VARK_QUESTIONS: Array<{
  id: string;
  prompt: string;
  options: Array<{ modality: ModalityKey; label: string }>;
}> = [
  {
    id: 'q1',
    prompt: 'When starting a brand-new complex topic, what helps you build your first mental model fastest?',
    options: [
      { modality: 'visual', label: 'A flowchart, mind map, or architecture diagram showing how parts connect' },
      { modality: 'auditory', label: 'Hearing a clear tutor walk through the big idea out loud' },
      { modality: 'reading', label: 'Reading structured written definitions, formulas, and key terms' },
      { modality: 'kinesthetic', label: 'Trying a concrete example, interactive simulation, or writing code right away' },
    ],
  },
  {
    id: 'q2',
    prompt: 'When preparing for an upcoming university exam, which revision habit gives you the most confidence?',
    options: [
      { modality: 'visual', label: 'Color-coding concept maps and side-by-side comparison charts' },
      { modality: 'auditory', label: 'Explaining concepts aloud, using mnemonics, or listening to audio summaries' },
      { modality: 'reading', label: 'Rewriting concise summary sheets and practicing written exam Q&A' },
      { modality: 'kinesthetic', label: 'Solving past-paper problems, quizzes, and hands-on lab scenarios' },
    ],
  },
  {
    id: 'q3',
    prompt: 'When debugging an algorithm or mathematical derivation where you got stuck, you usually:',
    options: [
      { modality: 'visual', label: 'Sketch the state transitions or variable flow visually on paper' },
      { modality: 'auditory', label: 'Talk through each step aloud ("rubber-ducking") until the flaw clicks' },
      { modality: 'reading', label: 'Check the formal specification, rules, or textbook theorem step by step' },
      { modality: 'kinesthetic', label: 'Modify inputs, run small tests, and experiment with edge cases' },
    ],
  },
  {
    id: 'q4',
    prompt: 'When reviewing lengthy uploaded PDF lecture notes, you prefer the assistant to produce:',
    options: [
      { modality: 'visual', label: 'Concept diagrams, color-highlighted takeaways, and comparison tables' },
      { modality: 'auditory', label: 'A conversational podcast-style audio overview I can listen to' },
      { modality: 'reading', label: 'Detailed unit-wise written notes, glossary terms, and flashcards' },
      { modality: 'kinesthetic', label: 'Real-world applications and quick interactive self-check exercises' },
    ],
  },
  {
    id: 'q5',
    prompt: 'Which classroom or lecture experience sticks in your memory longest?',
    options: [
      { modality: 'visual', label: 'Clean whiteboard diagrams and spatial animations' },
      { modality: 'auditory', label: 'Story-like verbal explanations and group Q&A discussions' },
      { modality: 'reading', label: 'Well-organized handouts and reading the primary reference text' },
      { modality: 'kinesthetic', label: 'Lab experiments, live coding builds, and interactive case studies' },
    ],
  },
  {
    id: 'q6',
    prompt: 'When comparing two competing methods (e.g., BFS vs DFS or SQL vs NoSQL), you understand best via:',
    options: [
      { modality: 'visual', label: 'A visual decision tree and highlighted comparison matrix' },
      { modality: 'auditory', label: 'A tutor contrasting when you would choose each in plain spoken words' },
      { modality: 'reading', label: 'Formal pros/cons lists and exact complexity/property definitions' },
      { modality: 'kinesthetic', label: 'Testing both approaches on a real scenario or benchmark task' },
    ],
  },
  {
    id: 'q7',
    prompt: 'When learning a new programming or quantitative tool, how do you approach documentation?',
    options: [
      { modality: 'visual', label: 'Look at architecture figures and system data-flow charts' },
      { modality: 'auditory', label: 'Watch/listen to a walkthrough video or verbal explanation' },
      { modality: 'reading', label: 'Read the API reference, syntax guide, and written notes carefully' },
      { modality: 'kinesthetic', label: 'Jump into the sandbox, tweak starter code, and observe output' },
    ],
  },
  {
    id: 'q8',
    prompt: 'How do you like EduMate AI to adapt across different subjects?',
    options: [
      { modality: 'visual', label: 'Lean visual with diagrams whenever spatial intuition matters' },
      { modality: 'auditory', label: 'Keep a natural conversational voice with audio playback ready' },
      { modality: 'reading', label: 'Prioritize crisp structured notes ready to edit and export' },
      { modality: 'kinesthetic', label: 'Challenge me with practical exercises and immediate feedback' },
    ],
  },
];

export const VarkRadarChart: React.FC<{
  scores: VarkScores;
  secondaryScores?: VarkScores;
  size?: number;
}> = ({ scores, secondaryScores, size = 230 }) => {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.34;

  const axes: Array<{ key: ModalityKey; label: string; angleDeg: number; color: string }> = [
    { key: 'visual', label: 'Visual', angleDeg: -90, color: '#3B82F6' },
    { key: 'auditory', label: 'Auditory', angleDeg: 0, color: '#8B5CF6' },
    { key: 'reading', label: 'Reading', angleDeg: 90, color: '#10B981' },
    { key: 'kinesthetic', label: 'Kinesthetic', angleDeg: 180, color: '#F97316' },
  ];

  const toPoint = (pct: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const dist = (Math.max(8, Math.min(100, pct)) / 100) * r;
    return {
      x: cx + Math.cos(rad) * dist,
      y: cy + Math.sin(rad) * dist,
    };
  };

  const primaryPoints = axes
    .map((ax) => {
      const p = toPoint(scores[ax.key], ax.angleDeg);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const secondaryPoints = secondaryScores
    ? axes
        .map((ax) => {
          const p = toPoint(secondaryScores[ax.key], ax.angleDeg);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ')
    : null;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto select-none overflow-visible"
      role="img"
      aria-label="VARK learning preference radar chart"
    >
      {[25, 50, 75, 100].map((ring) => (
        <polygon
          key={ring}
          points={axes
            .map((ax) => {
              const p = toPoint(ring, ax.angleDeg);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-[#2B2347]"
          strokeWidth={1}
        />
      ))}

      {axes.map((ax) => {
        const edge = toPoint(100, ax.angleDeg);
        const lbl = toPoint(126, ax.angleDeg);
        return (
          <g key={ax.key}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="currentColor"
              className="text-slate-200 dark:text-[#2B2347]"
              strokeWidth={1}
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-[11px] font-semibold fill-slate-700 dark:fill-slate-200"
            >
              {ax.label} ({scores[ax.key]}%)
            </text>
          </g>
        );
      })}

      {secondaryPoints && (
        <polygon
          points={secondaryPoints}
          fill="#3B82F6"
          fillOpacity={0.14}
          stroke="#3B82F6"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
      )}

      <polygon
        points={primaryPoints}
        fill="#8B5CF6"
        fillOpacity={0.26}
        stroke="#8B5CF6"
        strokeWidth={2}
      />

      {axes.map((ax) => {
        const p = toPoint(scores[ax.key], ax.angleDeg);
        return (
          <circle
            key={ax.key}
            cx={p.x}
            cy={p.y}
            r={4}
            fill={ax.color}
            stroke="#ffffff"
            strokeWidth={1.5}
          />
        );
      })}
    </svg>
  );
};

export const VarkQuestionnaireModal: React.FC<VarkQuestionnaireModalProps> = ({
  open,
  existingProfile,
  onClose,
  onSaved,
  onApplyMode,
}) => {
  const [answers, setAnswers] = useState<Record<string, ModalityKey>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedProfile, setSavedProfile] = useState<VarkProfileRecord | null>(
    existingProfile
  );

  const liveScores = useMemo<VarkScores>(() => {
    const counts: VarkScores = { visual: 0, auditory: 0, reading: 0, kinesthetic: 0 };
    const values = Object.values(answers);
    if (values.length === 0) {
      return (
        existingProfile?.scores ?? {
          visual: 25,
          auditory: 25,
          reading: 25,
          kinesthetic: 25,
        }
      );
    }
    for (const v of values) {
      counts[v] += 1;
    }
    const total = values.length;
    return {
      visual: Math.round((counts.visual / total) * 100),
      auditory: Math.round((counts.auditory / total) * 100),
      reading: Math.round((counts.reading / total) * 100),
      kinesthetic: Math.round((counts.kinesthetic / total) * 100),
    };
  }, [answers, existingProfile]);

  if (!open) return null;

  const answeredCount = Object.keys(answers).length;

  const handleSave = async () => {
    if (answeredCount === 0) {
      setErrorMsg('Answer at least one question to update your VARK preference profile.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await api.saveVarkQuestionnaire({
        scores: liveScores,
        answers,
      });
      setSavedProfile(res.profile);
      onSaved(res.profile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save VARK profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Optional VARK Learning Preference Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize how Auto Adaptive starts, while staying free to switch any mode anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Questions */}
          <div className="lg:col-span-7 space-y-5">
            {VARK_QUESTIONS.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-4 space-y-2.5"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {idx + 1}. {q.prompt}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt) => {
                    const selected = answers[q.id] === opt.modality;
                    return (
                      <button
                        key={opt.modality}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: opt.modality }))
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#7C3AED] bg-[#7C3AED]/15 text-slate-900 dark:text-white font-medium'
                            : 'border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-slate-700 dark:text-slate-300 hover:border-[#7C3AED]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Live Radar & Guidance */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-slate-50/60 dark:bg-[#141122] p-5 space-y-4 sticky top-0">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Preference Distribution
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {answeredCount}/{VARK_QUESTIONS.length} answered
                </span>
              </div>

              <VarkRadarChart scores={liveScores} size={240} />

              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="p-2 rounded-lg bg-white dark:bg-[#0E0C17] border border-blue-500/30">
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">Visual</span>
                  <div className="font-mono text-slate-900 dark:text-white mt-0.5">
                    {liveScores.visual}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#0E0C17] border border-[#8B5CF6]/30">
                  <span className="text-[#7C3AED] dark:text-[#A78BFA] font-semibold">Auditory</span>
                  <div className="font-mono text-slate-900 dark:text-white mt-0.5">
                    {liveScores.auditory}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#0E0C17] border border-emerald-500/30">
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Reading / Writing
                  </span>
                  <div className="font-mono text-slate-900 dark:text-white mt-0.5">
                    {liveScores.reading}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#0E0C17] border border-orange-500/30">
                  <span className="text-orange-600 dark:text-orange-400 font-semibold">
                    Kinesthetic
                  </span>
                  <div className="font-mono text-slate-900 dark:text-white mt-0.5">
                    {liveScores.kinesthetic}%
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] p-3 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-relaxed">
                <Info className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
                <span>
                  This profile reflects your self-reported format preferences, not a fixed label. Combining diagrams, spoken recaps, written notes, and hands-on practice strengthens retention across every subject.
                </span>
              </div>

              {errorMsg && (
                <p className="text-xs text-red-600 dark:text-red-400">{errorMsg}</p>
              )}

              {savedProfile && (
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Profile Saved</span>
                  </div>
                  <p className="text-[11px]">{savedProfile.recommendationReason}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyMode('adaptive');
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-medium cursor-pointer"
                    >
                      Use Auto Adaptive
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyMode(savedProfile.recommendedMode);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-xs font-medium cursor-pointer"
                    >
                      Try {savedProfile.recommendedMode}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {saving ? 'Saving Profile...' : 'Save Preference Profile'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

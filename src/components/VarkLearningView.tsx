import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  Headphones,
  Layers,
  MessageSquare,
  Play,
  RotateCcw,
  Square,
  Volume2,
  Wrench,
} from 'lucide-react';
import { api } from '../api';
import { NavTab, VarkProfileRecord, VarkStyle } from '../types';
import { KinestheticWorkbench } from './KinestheticWorkbench';
import { StudyNotesPanel } from './StudyNotesPanel';
import { VarkRadarChart } from './VarkQuestionnaireModal';

interface VarkLearningViewProps {
  onOpenVarkQuiz: () => void;
  onStartChatInMode: (prompt: string, mode: VarkStyle) => void;
  onNavigate: (tab: NavTab) => void;
}

const MATCH_ITEMS = [
  { id: 'astar', label: 'A* Search (f = g + h)', unit: 'Unit II' },
  { id: 'peas', label: 'PEAS & Utility Agent', unit: 'Unit III' },
  { id: 'kmeans', label: 'K-Means & Q-Learning', unit: 'Unit IV' },
  { id: 'rag', label: 'RAG & Prompt Decomposition', unit: 'Unit V' },
];

export const VarkLearningView: React.FC<VarkLearningViewProps> = ({
  onOpenVarkQuiz,
  onStartChatInMode,
  onNavigate,
}) => {
  const [activeMode, setActiveMode] = useState<'visual' | 'auditory' | 'reading' | 'kinesthetic'>('visual');
  const [profile, setProfile] = useState<VarkProfileRecord | null>(null);

  // Auditory TTS state
  const [audioText, setAudioText] = useState(
    'A-Star search combines the exact path cost g(n) from the start state with an admissible heuristic estimate h(n) to the goal. Because h(n) never overestimates true remaining cost, A-Star is guaranteed to expand the optimal solution first.'
  );
  const [speechRate, setSpeechRate] = useState(1);
  const [speaking, setSpeaking] = useState(false);

  // Kinesthetic Drag-and-Drop Concept Matching Game
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [draggedId, setDraggedId] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getVarkProfile()
      .then((res) => setProfile(res.profile))
      .catch(() => {});
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(audioText);
    utter.rate = speechRate;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleStopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const correctMatches = MATCH_ITEMS.filter((item) => placed[item.unit] === item.id).length;

  return (
    <div className="space-y-6">
      {/* Header & VARK Profile */}
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
            Multimodal Adaptive Learning System
          </p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            VARK Learning Studio (Visual · Auditory · Reading/Writing · Kinesthetic)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Practice any CSE276 AI topic through your preferred modality or switch dynamically. Your dominant preference syncs directly into Study Assistant.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenVarkQuiz}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              Take / Update VARK Questionnaire
            </button>
            <button
              type="button"
              onClick={() =>
                onStartChatInMode(
                  'Explain A* Search and Heuristic Admissibility adapted to my VARK style.',
                  activeMode
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#141122] cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#7C3AED]" />
              Ask AI Tutor in {activeMode.toUpperCase()} Mode
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex items-center justify-center">
          {profile ? (
            <div className="w-full max-w-[260px]">
              <VarkRadarChart scores={profile.scores} size={220} />
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Complete the VARK Questionnaire to calibrate your radar profile.
            </div>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(
          [
            { id: 'visual', label: 'V — Visual', icon: Eye, sub: 'Concept maps & graph flows' },
            { id: 'auditory', label: 'A — Auditory', icon: Headphones, sub: 'Voice narration & playback' },
            { id: 'reading', label: 'R — Reading / Writing', icon: BookOpen, sub: 'Structured study notes' },
            { id: 'kinesthetic', label: 'K — Kinesthetic', icon: Wrench, sub: 'Drag-drop & code labs' },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMode(m.id)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                activeMode === m.id
                  ? 'border-[#7C3AED] bg-[#7C3AED]/10'
                  : 'border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] hover:bg-slate-50 dark:hover:bg-[#141122]'
              }`}
            >
              <Icon className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA] mb-1.5" />
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{m.label}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{m.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Mode Content */}
      {activeMode === 'visual' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Visual Concept Architecture: How EduMate AI Connects Search, Logic &amp; RAG
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Color-coded pipeline connecting perception, retrieval, reasoning, and personalized delivery.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('algolab')}
              className="px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              Launch Interactive Search Animator
            </button>
          </div>
          <svg viewBox="0 0 860 190" className="w-full h-[190px] bg-slate-50 dark:bg-[#08060E] rounded-lg border border-slate-200 dark:border-[#241E3A]">
            {[
              { x: 25, label: '1. Student Input', sub: 'Query / PDF / Quiz', fill: '#5B21B6' },
              { x: 235, label: '2. Knowledge & RAG', sub: 'Vectors + Topic Frames', fill: '#7C3AED' },
              { x: 445, label: '3. Reasoning & ML', sub: 'A*, Bayes, Rules, SHAP', fill: '#6D28D9' },
              { x: 655, label: '4. VARK Delivery', sub: 'Visual / Audio / Code', fill: '#059669' },
            ].map((b, i) => (
              <g key={b.label}>
                <rect x={b.x} y={50} width={175} height={82} rx={10} fill={b.fill} opacity={0.92} />
                <text x={b.x + 87} y={84} textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                  {b.label}
                </text>
                <text x={b.x + 87} y={108} textAnchor="middle" fill="#E9D5FF" fontSize="10">
                  {b.sub}
                </text>
                {i < 3 && (
                  <line x1={b.x + 178} y1={91} x2={b.x + 206} y2={91} stroke="#A78BFA" strokeWidth={2.5} />
                )}
              </g>
            ))}
          </svg>
        </div>
      )}

      {activeMode === 'auditory' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#7C3AED]" />
                Auditory Lecture &amp; Podcast Narration Lab (Web Speech API)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paste any summary or revision paragraph below and listen with adjustable playback speed.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>Speed</span>
              <span className="font-mono tabular-nums">{speechRate}x</span>
              <input
                type="range"
                min={0.75}
                max={1.75}
                step={0.25}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-24 accent-[#7C3AED]"
              />
            </div>
          </div>
          <textarea
            rows={4}
            value={audioText}
            onChange={(e) => setAudioText(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] p-3 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSpeak}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {speaking ? 'Restart Audio' : 'Play Lecture Audio'}
            </button>
            <button
              type="button"
              onClick={handleStopSpeech}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop
            </button>
          </div>
        </div>
      )}

      {activeMode === 'reading' && <StudyNotesPanel />}

      {activeMode === 'kinesthetic' && (
        <div className="space-y-6">
          {/* Interactive Drag-and-Drop Concept Matching Activity */}
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#7C3AED]" />
                  Interactive Drag-and-Drop: Match CSE276 Algorithms to Units
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Drag each AI technique chip onto its corresponding CSE276 syllabus unit slot ({correctMatches}/{MATCH_ITEMS.length} matched).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlaced({})}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#7C3AED] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Activity
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {MATCH_ITEMS.map((item) => {
                const alreadyPlaced = Object.values(placed).includes(item.id);
                return (
                  <div
                    key={item.id}
                    draggable={!alreadyPlaced}
                    onDragStart={() => setDraggedId(item.id)}
                    onClick={() => {
                      if (!alreadyPlaced) setDraggedId(item.id);
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium select-none ${
                      alreadyPlaced
                        ? 'opacity-40 border-slate-200 dark:border-[#241E3A]'
                        : draggedId === item.id
                          ? 'border-[#7C3AED] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD] cursor-grab'
                          : 'border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] text-slate-800 dark:text-slate-100 cursor-grab'
                    }`}
                  >
                    {item.label}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {MATCH_ITEMS.map((slot) => {
                const placedId = placed[slot.unit];
                const placedItem = MATCH_ITEMS.find((x) => x.id === placedId);
                const isCorrect = placedId === slot.id;
                return (
                  <div
                    key={slot.unit}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedId) {
                        setPlaced((prev) => ({ ...prev, [slot.unit]: draggedId }));
                        setDraggedId(null);
                      }
                    }}
                    onClick={() => {
                      if (draggedId) {
                        setPlaced((prev) => ({ ...prev, [slot.unit]: draggedId }));
                        setDraggedId(null);
                      }
                    }}
                    className={`rounded-lg border-2 border-dashed p-3.5 text-xs min-h-[76px] flex flex-col justify-between transition-colors ${
                      placedItem
                        ? isCorrect
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-red-500/60 bg-red-500/10'
                        : 'border-slate-300 dark:border-[#2B2347] hover:border-[#7C3AED]'
                    }`}
                  >
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {slot.unit}
                    </span>
                    {placedItem ? (
                      <span className="flex items-center gap-1 font-medium text-slate-900 dark:text-white mt-1">
                        {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                        {placedItem.label}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 mt-1">
                        Drop or click here to assign
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <KinestheticWorkbench />
        </div>
      )}
    </div>
  );
};

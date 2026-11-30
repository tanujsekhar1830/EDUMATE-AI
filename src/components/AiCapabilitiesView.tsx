import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Globe,
  Layers,
  Link2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { api } from '../api';
import {
  AiFlashcard,
  AiQuizQuestion,
  AiStudyPlan,
  ConversationMemoryRecord,
  DocumentRecord,
  IntegrationWebhookConfig,
  PromptComparisonResult,
  PromptTechniqueId,
} from '../types';
import { KinestheticWorkbench } from './KinestheticWorkbench';
import { StudyNotesPanel } from './StudyNotesPanel';

interface AiCapabilitiesViewProps {
  documents: DocumentRecord[];
  initialTopic?: string;
  initialSubTab?:
    | 'quiz'
    | 'flashcards'
    | 'kinesthetic'
    | 'notes'
    | 'planner'
    | 'prompts'
    | 'memory'
    | 'integrations';
  onDocumentsChanged: () => Promise<void>;
  onProgressUpdated?: () => void;
}

type StudioTab =
  | 'quiz'
  | 'flashcards'
  | 'kinesthetic'
  | 'notes'
  | 'planner'
  | 'prompts'
  | 'memory'
  | 'integrations';

export const AiCapabilitiesView: React.FC<AiCapabilitiesViewProps> = ({
  documents,
  initialTopic = '',
  initialSubTab = 'quiz',
  onDocumentsChanged,
  onProgressUpdated,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<StudioTab>(initialSubTab);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Quiz state
  const [quizTopic, setQuizTopic] = useState(initialTopic || '');
  const [quizDifficulty, setQuizDifficulty] = useState('intermediate');
  const [quizCount, setQuizCount] = useState(5);
  const [quizLang, setQuizLang] = useState('Auto-detect');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<AiQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizGrounded, setQuizGrounded] = useState(false);

  // Flashcards state
  const [cardTopic, setCardTopic] = useState(initialTopic || '');
  const [cardCount, setCardCount] = useState(6);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [flashcards, setFlashcards] = useState<AiFlashcard[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Study Plan state
  const [planGoal, setPlanGoal] = useState('');
  const [planDays, setPlanDays] = useState(5);
  const [planLoading, setPlanLoading] = useState(false);
  const [studyPlan, setStudyPlan] = useState<AiStudyPlan | null>(null);

  // Memory Bank state
  const [memories, setMemories] = useState<ConversationMemoryRecord[]>([]);
  const [loadingMemories, setLoadingMemories] = useState(false);
  const [memTopic, setMemTopic] = useState('Study Goal');
  const [memText, setMemText] = useState('');
  const [memType, setMemType] =
    useState<ConversationMemoryRecord['fact_type']>('goal');

  // Integrations state
  const [importUrl, setImportUrl] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [webhookConfig, setWebhookConfig] = useState<IntegrationWebhookConfig>({
    webhookUrl: '',
    autoSyncOnStudy: false,
    lastSyncedAt: null,
    lastStatus: null,
  });
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [syncingWebhook, setSyncingWebhook] = useState(false);

  // Prompt Engineering Playground state
  const [promptTopic, setPromptTopic] = useState(
    'Explain A* Search Algorithm and Heuristic Admissibility'
  );
  const [selectedTechniques, setSelectedTechniques] = useState<PromptTechniqueId[]>([
    'zero_shot',
    'few_shot',
    'role_based',
    'context_rag',
  ]);
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptResults, setPromptResults] = useState<PromptComparisonResult[]>([]);

  useEffect(() => {
    if (initialTopic) {
      setQuizTopic(initialTopic);
      setCardTopic(initialTopic);
    }
  }, [initialTopic]);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadMemories = async () => {
    setLoadingMemories(true);
    try {
      const res = await api.getMemories();
      setMemories(Array.isArray(res?.memories) ? res.memories : []);
    } finally {
      setLoadingMemories(false);
    }
  };

  const loadWebhook = async () => {
    try {
      const res = await api.getWebhookConfig();
      if (res?.config) setWebhookConfig(res.config);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMemories();
    loadWebhook();
  }, []);

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizTopic.trim()) return;
    setQuizLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    setQuizSubmitted(false);
    setQuizAnswers({});
    try {
      const res = await api.generateQuiz({
        topic: quizTopic.trim(),
        difficulty: quizDifficulty,
        count: quizCount,
        language: quizLang,
      });
      setQuizQuestions(Array.isArray(res.questions) ? res.questions : []);
      setQuizGrounded(Boolean(res.grounded));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (quizQuestions.length === 0) return;
    setQuizSubmitted(true);
    const correct = quizQuestions.filter(
      (q, i) => quizAnswers[i] === q.correctIndex
    ).length;
    const scorePercent = Math.round((correct / quizQuestions.length) * 100);
    try {
      const res = await api.completeQuiz({
        topic: quizTopic.trim(),
        scorePercent,
        correctCount: correct,
        totalCount: quizQuestions.length,
        minutesSpent: Math.max(4, quizQuestions.length * 2),
      });
      const xpParts: string[] = [];
      if (res.xpAwarded > 0) xpParts.push(`+${res.xpAwarded} XP`);
      if (res.bonusAwarded) xpParts.push('includes >80% mastery bonus');
      if (res.dailyGoalCompletedNow) xpParts.push('Daily Study Goal Completed');
      setNoticeMsg(
        `Quiz graded (${correct}/${quizQuestions.length} · ${scorePercent}%).${
          xpParts.length > 0 ? ` ${xpParts.join(' · ')}.` : ''
        } Knowledge Graph & Analytics updated for "${quizTopic.trim()}".`
      );
      onProgressUpdated?.();
    } catch {
      // non-blocking
    }
  };

  const handleGenerateFlashcards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardTopic.trim()) return;
    setCardsLoading(true);
    setErrorMsg(null);
    setCardIdx(0);
    setCardFlipped(false);
    try {
      const res = await api.generateFlashcards({
        topic: cardTopic.trim(),
        count: cardCount,
        language: quizLang,
      });
      setFlashcards(Array.isArray(res.cards) ? res.cards : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Flashcard generation failed.'
      );
    } finally {
      setCardsLoading(false);
    }
  };

  const handleExportAnkiCsv = () => {
    if (flashcards.length === 0) return;
    const lines = flashcards.map((c) => {
      const f = `"${c.front.replace(/"/g, '""')}"`;
      const b = `"${c.back.replace(/"/g, '""')}${c.hint ? ` (Hint: ${c.hint.replace(/"/g, '""')})` : ''}"`;
      return `${f},${b}`;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edumate-anki-${cardTopic.trim().toLowerCase().replace(/\s+/g, '-') || 'deck'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planGoal.trim()) return;
    setPlanLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.generateStudyPlan({
        goal: planGoal.trim(),
        days: planDays,
      });
      setStudyPlan(res.plan);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Study plan generation failed.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memText.trim()) return;
    setErrorMsg(null);
    try {
      await api.createMemory({
        keyTopic: memTopic.trim() || 'Study Note',
        memoryText: memText.trim(),
        factType: memType,
      });
      setMemText('');
      await loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save memory.');
    }
  };

  const handleDeleteMemory = async (id: string) => {
    await api.deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim()) return;
    setImportingUrl(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await api.importWebUrl(importUrl.trim());
      setImportUrl('');
      setNoticeMsg(
        `Imported "${res.title}" (${res.document.total_chunks} chunks) directly into your Document Library & RAG Vector Index.`
      );
      await onDocumentsChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'URL import failed.');
    } finally {
      setImportingUrl(false);
    }
  };

  const handleExportKnowledgeJson = async () => {
    const graph = await api.getKnowledgeGraph();
    const blob = new Blob([JSON.stringify(graph, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edumate-knowledge-graph-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWebhook(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await api.saveWebhookConfig({
        webhookUrl: webhookConfig.webhookUrl,
        autoSyncOnStudy: webhookConfig.autoSyncOnStudy,
      });
      setWebhookConfig(res.config);
      setNoticeMsg('Webhook integration settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save webhook.');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleSyncWebhookNow = async () => {
    setSyncingWebhook(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await api.triggerWebhookSync();
      setWebhookConfig(res.config);
      setNoticeMsg(`Synced study metrics & Knowledge Graph to webhook (${res.status}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Webhook sync failed.');
    } finally {
      setSyncingWebhook(false);
    }
  };

  const handleComparePrompts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptTopic.trim() || selectedTechniques.length === 0) return;
    setPromptLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.comparePrompts({
        topic: promptTopic.trim(),
        techniques: selectedTechniques,
      });
      setPromptResults(Array.isArray(res.results) ? res.results : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Prompt comparison failed.');
    } finally {
      setPromptLoading(false);
    }
  };

  const TABS: Array<{
    id: StudioTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'quiz', label: 'AI Quiz Simulator', icon: CheckCircle2 },
    { id: 'kinesthetic', label: 'Kinesthetic Lab', icon: Wrench },
    { id: 'notes', label: 'Study Notes', icon: BookOpen },
    { id: 'flashcards', label: 'Flashcard Studio', icon: Layers },
    { id: 'planner', label: 'AI Study Planner', icon: CalendarDays },
    { id: 'prompts', label: 'Prompt Engineering Lab', icon: Sparkles },
    { id: 'memory', label: `Memory Bank (${memories.length})`, icon: BrainCircuit },
    { id: 'integrations', label: 'Integrations Hub', icon: Link2 },
  ];

  const quizScore = quizQuestions.filter(
    (q, i) => quizAnswers[i] === q.correctIndex
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          AI Capabilities & External Integrations
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Generate adaptive quizzes, Anki flashcards, VARK study roadmaps, manage long-term conversation memory, and connect external study tools.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {noticeMsg && (
        <div className="px-4 py-3 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: AI QUIZ SIMULATOR */}
      {activeSubTab === 'quiz' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateQuiz}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Topic or Course Subject
              </label>
              <input
                type="text"
                required
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                placeholder="e.g., Operating Systems Deadlocks or DBMS Normalization"
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Difficulty
              </label>
              <select
                value={quizDifficulty}
                onChange={(e) => setQuizDifficulty(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="exam">University Exam</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Questions
              </label>
              <select
                value={quizCount}
                onChange={(e) => setQuizCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={8}>8 Questions</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={quizLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {quizLoading ? 'Generating Quiz...' : 'Generate Practice Quiz'}
              </button>
            </div>
          </form>

          {quizQuestions.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {quizQuestions.length} questions ·{' '}
                  {quizGrounded
                    ? 'Grounded with uploaded course materials'
                    : 'Generated from academic knowledge'}
                </span>
                {quizSubmitted && (
                  <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                    Score: {quizScore} / {quizQuestions.length} (
                    {Math.round((quizScore / quizQuestions.length) * 100)}%)
                  </span>
                )}
              </div>

              {quizQuestions.map((q, qIdx) => {
                const chosen = quizAnswers[qIdx];
                return (
                  <div
                    key={qIdx}
                    className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono text-[#7C3AED] dark:text-[#A78BFA] mr-2">
                        Q{qIdx + 1}.
                      </span>
                      {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isCorrect = oIdx === q.correctIndex;
                        let styleClass =
                          'border-slate-200 dark:border-[#2B2347] hover:border-[#7C3AED] text-slate-700 dark:text-slate-200';
                        if (quizSubmitted) {
                          if (isCorrect) {
                            styleClass =
                              'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300';
                          } else if (isSelected && !isCorrect) {
                            styleClass =
                              'border-red-500 bg-red-500/10 text-red-700 dark:text-red-300';
                          }
                        } else if (isSelected) {
                          styleClass =
                            'border-[#7C3AED] bg-[#7C3AED]/15 text-slate-900 dark:text-white';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                            }
                            className={`text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${styleClass}`}
                          >
                            <span className="font-mono font-semibold mr-2">
                              {String.fromCharCode(65 + oIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && q.explanation && (
                      <div className="pt-2 border-t border-slate-100 dark:border-[#241E3A] text-xs text-slate-600 dark:text-slate-300">
                        <strong className="text-[#7C3AED] dark:text-[#A78BFA]">
                          Explanation:
                        </strong>{' '}
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              {!quizSubmitted && (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
                >
                  Submit & Grade Quiz
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FLASHCARD STUDIO */}
      {activeSubTab === 'flashcards' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateFlashcards}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-6">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Flashcard Deck Topic
              </label>
              <input
                type="text"
                required
                value={cardTopic}
                onChange={(e) => setCardTopic(e.target.value)}
                placeholder="e.g., ACID Properties & Transactions"
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Cards
              </label>
              <select
                value={cardCount}
                onChange={(e) => setCardCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value={4}>4 Cards</option>
                <option value={6}>6 Cards</option>
                <option value={10}>10 Cards</option>
              </select>
            </div>
            <div className="sm:col-span-4 flex items-center gap-2">
              <button
                type="submit"
                disabled={cardsLoading}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {cardsLoading ? 'Creating Deck...' : 'Generate Flashcards'}
              </button>
              {flashcards.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportAnkiCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Anki CSV
                </button>
              )}
            </div>
          </form>

          {flashcards.length > 0 && flashcards[cardIdx] && (
            <div className="max-w-2xl mx-auto space-y-4">
              <button
                type="button"
                onClick={() => setCardFlipped((f) => !f)}
                className="w-full min-h-[220px] rounded-2xl border border-[#7C3AED]/40 bg-white dark:bg-[#0E0C17] p-8 flex flex-col items-center justify-center text-center gap-3 hover:border-[#7C3AED] transition-colors cursor-pointer"
              >
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#7C3AED] dark:text-[#A78BFA]">
                  {cardFlipped ? 'Answer' : 'Prompt'} · Card {cardIdx + 1} of{' '}
                  {flashcards.length}
                </span>
                <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed">
                  {cardFlipped
                    ? flashcards[cardIdx].back
                    : flashcards[cardIdx].front}
                </p>
                {!cardFlipped && flashcards[cardIdx].hint && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Hint: {flashcards[cardIdx].hint}
                  </p>
                )}
                <span className="text-[11px] text-slate-400 pt-2">
                  Click card to flip
                </span>
              </button>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={() => {
                    setCardIdx((i) => Math.max(0, i - 1));
                    setCardFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={cardIdx >= flashcards.length - 1}
                  onClick={() => {
                    setCardIdx((i) => Math.min(flashcards.length - 1, i + 1));
                    setCardFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2B: KINESTHETIC PRACTICAL LAB */}
      {activeSubTab === 'kinesthetic' && (
        <KinestheticWorkbench
          initialTopic={initialTopic}
          onProgressUpdated={onProgressUpdated}
        />
      )}

      {/* TAB 2C: READING / WRITING STUDY NOTES */}
      {activeSubTab === 'notes' && (
        <StudyNotesPanel onProgressUpdated={onProgressUpdated} />
      )}

      {/* TAB 3: AI STUDY PLANNER */}
      {activeSubTab === 'planner' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGeneratePlan}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Exam or Study Goal (Uses your Knowledge Graph gaps automatically)
              </label>
              <input
                type="text"
                required
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                placeholder="e.g., Master Operating Systems & DBMS for Friday Midterm"
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Duration
              </label>
              <select
                value={planDays}
                onChange={(e) => setPlanDays(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value={3}>3 Days</option>
                <option value={5}>5 Days</option>
                <option value={7}>7 Days</option>
                <option value={14}>14 Days</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={planLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                {planLoading ? 'Building Roadmap...' : 'Generate Study Plan'}
              </button>
            </div>
          </form>

          {studyPlan && (
            <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {studyPlan.goal}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {studyPlan.overview}
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#241E3A]">
                {studyPlan.days.map((d) => (
                  <div
                    key={d.day}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                        Day {d.day} · {d.focusTopic}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-200">
                        {d.varkActivity}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Checkpoint: {d.checkpoint}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                      {d.durationMinutes} min
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CONVERSATION MEMORY BANK */}
      {activeSubTab === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddMemory}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4 h-fit"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Persistent Assistant Memory
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                EduMate AI also extracts personal facts, exam dates, and goals automatically during chats and recalls them across sessions.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={memType}
                onChange={(e) =>
                  setMemType(e.target.value as ConversationMemoryRecord['fact_type'])
                }
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="profile">Student Profile</option>
                <option value="goal">Exam / Study Goal</option>
                <option value="preference">Learning Preference</option>
                <option value="study_fact">General Study Fact</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Topic Label
              </label>
              <input
                type="text"
                value={memTopic}
                onChange={(e) => setMemTopic(e.target.value)}
                placeholder="e.g., Midterm Schedule"
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Memory Fact
              </label>
              <textarea
                rows={3}
                required
                value={memText}
                onChange={(e) => setMemText(e.target.value)}
                placeholder="e.g., My Operating Systems exam is on Friday and I want extra focus on CPU Scheduling."
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Save to Memory Bank
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Remembered Facts Across Conversations ({memories.length})
              </h3>
            </div>
            {loadingMemories ? (
              <div className="p-6 h-32 animate-pulse bg-slate-50 dark:bg-[#141122]" />
            ) : memories.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No memories stored yet. Tell EduMate AI your name, upcoming exams, or goals in chat, or add one on the left.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#241E3A]">
                {memories.map((m) => (
                  <div
                    key={m.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                        {m.key_topic} ·{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {m.fact_type}
                        </span>
                      </p>
                      <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                        {m.memory_text}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {new Date(m.created_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete memory"
                      onClick={() => handleDeleteMemory(m.id)}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: INTEGRATIONS HUB */}
      {activeSubTab === 'integrations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Web URL Ingestion into RAG Library */}
          <form
            onSubmit={handleImportUrl}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <Globe className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Web Article & Documentation Importer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Fetch any public educational article or docs page, clean its HTML into Markdown, and index its embeddings into your Course RAG library ({documents.length} docs indexed).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="url"
                required
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://en.wikipedia.org/wiki/Page_replacement_algorithm"
                className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={importingUrl}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {importingUrl ? 'Indexing URL...' : 'Import & Index'}
              </button>
            </div>
          </form>

          {/* Obsidian / Markdown & JSON Exports */}
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Obsidian Vault & Knowledge Graph Exports
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Export your Knowledge Graph with Obsidian <code className="font-mono">[[wikilinks]]</code>, saved memories, and recent Q&amp;A transcripts as Markdown or raw JSON.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  api.exportObsidianMarkdown().catch((err) =>
                    setErrorMsg(err instanceof Error ? err.message : 'Export failed.')
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Obsidian Study Pack (.md)
              </button>
              <button
                type="button"
                onClick={handleExportKnowledgeJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Knowledge Graph (.json)
              </button>
            </div>
          </div>

          {/* Webhook / LMS Automation Sync */}
          <form
            onSubmit={handleSaveWebhook}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  LMS / Notion / Zapier Webhook Sync
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Send structured JSON snapshots of your study progress, Knowledge Graph mastery scores, and recent learning records to an external automation webhook.
                </p>
              </div>
              {webhookConfig.lastSyncedAt && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Last sync: {webhookConfig.lastStatus} ·{' '}
                  {new Date(webhookConfig.lastSyncedAt).toLocaleString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <input
                type="url"
                value={webhookConfig.webhookUrl}
                onChange={(e) =>
                  setWebhookConfig((prev) => ({
                    ...prev,
                    webhookUrl: e.target.value,
                  }))
                }
                placeholder="https://hooks.example.com/edumate-study-sync"
                className="sm:col-span-7 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={savingWebhook}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer disabled:opacity-50"
              >
                {savingWebhook ? 'Saving...' : 'Save URL'}
              </button>
              <button
                type="button"
                disabled={syncingWebhook || !webhookConfig.webhookUrl}
                onClick={handleSyncWebhookNow}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {syncingWebhook ? 'Syncing...' : 'Sync Study Progress'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: PROMPT ENGINEERING PLAYGROUND (UNIT V) */}
      {activeSubTab === 'prompts' && (
        <div className="space-y-6">
          <form
            onSubmit={handleComparePrompts}
            className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                CSE276 Unit V: Prompt Engineering Playground
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare up to 4 prompting strategies side-by-side via Gemini API, including Context-Based (RAG) grounded in your indexed documents.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={promptTopic}
                onChange={(e) => setPromptTopic(e.target.value)}
                placeholder="Enter any AI or syllabus prompt..."
                className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={promptLoading || selectedTechniques.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {promptLoading ? 'Comparing Prompts...' : 'Run Prompt Comparison'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ['zero_shot', 'Zero-Shot'],
                  ['few_shot', 'Few-Shot'],
                  ['role_based', 'Role-Based (Professor)'],
                  ['context_rag', 'Context-Based (RAG)'],
                  ['structured_json', 'Structured JSON'],
                  ['task_decomposition', 'Task Decomposition'],
                ] as Array<[PromptTechniqueId, string]>
              ).map(([id, label]) => {
                const checked = selectedTechniques.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSelectedTechniques((prev) =>
                        prev.includes(id)
                          ? prev.filter((x) => x !== id)
                          : prev.length < 4
                            ? [...prev, id]
                            : prev
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      checked
                        ? 'border-[#7C3AED] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]'
                        : 'border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </form>

          {promptResults.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {promptResults.map((res) => (
                <div
                  key={res.technique}
                  className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-[#1E1833] pb-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {res.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {res.latencyMs} ms {res.grounded ? '· RAG Grounded' : ''}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono bg-slate-50 dark:bg-[#141122] rounded-lg p-2.5 text-slate-500 dark:text-slate-400">
                    {res.constructedPrompt}
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                    {res.output}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  ClipboardList,
  Cpu,
  Eye,
  FolderOpen,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from './api';
import { AiAlgorithmLabView } from './components/AiAlgorithmLabView';
import { AiCapabilitiesView } from './components/AiCapabilitiesView';
import { AuthGate } from './components/AuthGate';
import { Cse276ShowcaseView } from './components/Cse276ShowcaseView';
import { DashboardView } from './components/DashboardView';
import { DocumentLibraryView } from './components/DocumentLibraryView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExperimentsView } from './components/ExperimentsView';
import { IntelligentAgentsView } from './components/IntelligentAgentsView';
import { KnowledgeGraphView } from './components/KnowledgeGraphView';
import { LearningRecordsView } from './components/LearningRecordsView';
import { MySubjectsView } from './components/MySubjectsView';
import { PipelineMonitorView } from './components/PipelineMonitorView';
import { ProgressAnalyticsView } from './components/ProgressAnalyticsView';
import { SettingsView } from './components/SettingsView';
import { SmartStudyPlannerView } from './components/SmartStudyPlannerView';
import { StudyAssistantView } from './components/StudyAssistantView';
import { VarkLearningView } from './components/VarkLearningView';
import { VarkQuestionnaireModal } from './components/VarkQuestionnaireModal';
import {
  auth,
  completeRedirectSignInIfAny,
  signOutUser,
  syncUserProfileDoc,
  syncUserProgressToFirestore,
} from './firebase';
import {
  AppSettings,
  DocumentRecord,
  NavTab,
  PipelineStats,
  ProgressDashboardData,
  ProgressLevelInfo,
  RecentActivityItem,
  VarkProfileRecord,
  VarkStyle,
} from './types';

const DEFAULT_SETTINGS: AppSettings = {
  llmModel: 'gemini-4-hydrogen',
  embeddingModel: 'gemini-embedding-2',
  topK: 5,
  similarityThreshold: 0.62,
  chunkSize: 800,
  chunkOverlap: 150,
  chunkingStrategy: 'section_aware',
  theme: 'dark',
  memoryEnabled: true,
};

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'AI Study Assistant', icon: MessageSquare },
  { id: 'subjects', label: 'My Subjects', icon: Layers },
  { id: 'vark', label: 'VARK Learning', icon: Eye },
  { id: 'library', label: 'Upload Materials', icon: FolderOpen },
  { id: 'planner', label: 'Smart Study Planner', icon: CalendarDays },
  { id: 'aitools', label: 'Quizzes & Prompt Lab', icon: Sparkles },
  { id: 'knowledge', label: 'Knowledge Graph', icon: GitBranch },
  { id: 'algolab', label: 'AI Algorithm Lab', icon: Cpu },
  { id: 'agents', label: 'Intelligent Agents', icon: Bot },
  { id: 'progress', label: 'Progress Analytics', icon: TrendingUp },
  { id: 'cse276', label: 'CSE276 AI Concepts', icon: Award },
  { id: 'records', label: 'Learning Record', icon: ClipboardList },
  { id: 'pipeline', label: 'Pipeline Monitor', icon: Activity },
  { id: 'experiments', label: 'Experiments & Eval', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<PipelineStats | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [pendingChatVark, setPendingChatVark] = useState<VarkStyle | null>(null);
  const [aiToolTopic, setAiToolTopic] = useState<string>('');
  const [aiToolTab, setAiToolTab] = useState<
    | 'quiz'
    | 'flashcards'
    | 'kinesthetic'
    | 'notes'
    | 'planner'
    | 'prompts'
    | 'memory'
    | 'integrations'
  >('quiz');
  const [progressSummary, setProgressSummary] = useState<
    | {
        cumulativeXp: number;
        level: ProgressLevelInfo;
        dailyStreak: number;
        dailyGoal: ProgressDashboardData['dailyGoal'];
      }
    | undefined
  >(undefined);
  const [varkQuizOpen, setVarkQuizOpen] = useState(false);
  const [varkProfile, setVarkProfile] = useState<VarkProfileRecord | null>(null);

  const syncThemeClass = (theme: 'light' | 'dark') => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  };

  const resetUserState = () => {
    setStats(null);
    setDocuments([]);
    setRecentActivity([]);
    setSettings(DEFAULT_SETTINGS);
    setActiveSessionId(null);
    setPendingChatPrompt(null);
    setPendingChatVark(null);
    setAiToolTopic('');
    setProgressSummary(undefined);
    setVarkProfile(null);
  };

  const syncDashboardToFirestore = (d: ProgressDashboardData) => {
    if (!user?.uid) return;
    void syncUserProgressToFirestore(user.uid, {
      cumulativeXp: d.cumulativeXp,
      level: d.level.level,
      levelTitle: d.level.title,
      dailyStreak: d.metrics.dailyStreak,
      topicsCompleted: d.metrics.topicsCompleted,
      quizzesAttempted: d.metrics.quizzesAttempted,
      quizAccuracy: d.metrics.quizAccuracy,
      varkVisual: d.varkProfile.scores.visual,
      varkAuditory: d.varkProfile.scores.auditory,
      varkReading: d.varkProfile.scores.reading,
      varkKinesthetic: d.varkProfile.scores.kinesthetic,
    });
  };

  const fetchDashboardAndDocs = async () => {
    setLoadingDashboard(true);
    try {
      const [dash, docsRes, varkRes] = await Promise.all([
        api.getDashboard(),
        api.getDocuments(),
        api.getVarkProfile().catch(() => null),
      ]);
      setStats(dash.stats ?? null);
      setRecentActivity(Array.isArray(dash.recentActivity) ? dash.recentActivity : []);
      setProgressSummary(dash.progressSummary);
      if (varkRes?.profile) setVarkProfile(varkRes.profile);
      if (dash.settings) {
        setSettings(dash.settings);
        syncThemeClass(dash.settings.theme);
      }
      setGeminiConfigured(Boolean(dash.geminiConfigured));
      setDocuments(Array.isArray(docsRes.documents) ? docsRes.documents : []);
    } catch {
      // Handled gracefully by individual views
    } finally {
      setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    syncThemeClass('dark');
    void completeRedirectSignInIfAny();
    const unsubscribe = onAuthStateChanged(
      auth,
      async (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          void syncUserProfileDoc(nextUser).catch(() => {});
          await fetchDashboardAndDocs();
        } else {
          resetUserState();
          setLoadingDashboard(false);
        }
      },
      () => {
        setAuthReady(true);
        setLoadingDashboard(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const refreshStatsOnly = async () => {
    setRefreshingStats(true);
    try {
      const [dash, docsRes] = await Promise.all([
        api.getDashboard(),
        api.getDocuments(),
      ]);
      setStats(dash.stats ?? null);
      setRecentActivity(Array.isArray(dash.recentActivity) ? dash.recentActivity : []);
      setProgressSummary(dash.progressSummary);
      setGeminiConfigured(Boolean(dash.geminiConfigured));
      setDocuments(Array.isArray(docsRes.documents) ? docsRes.documents : []);
    } finally {
      setRefreshingStats(false);
    }
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    try {
      await api.loadSampleCoursePack();
      await fetchDashboardAndDocs();
    } finally {
      setSampleLoading(false);
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    syncThemeClass(nextTheme);
    setSettings((prev) => ({ ...prev, theme: nextTheme }));
    try {
      const res = await api.updateSettings({ theme: nextTheme });
      setSettings(res.settings);
    } catch {
      // Ignore persistence glitch
    }
  };

  const handleToggleMemory = async () => {
    const nextMemory = !settings.memoryEnabled;
    setSettings((prev) => ({ ...prev, memoryEnabled: nextMemory }));
    try {
      const res = await api.updateSettings({ memoryEnabled: nextMemory });
      setSettings(res.settings);
    } catch {
      // Ignore persistence glitch
    }
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    syncThemeClass(next.theme);
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
    } finally {
      resetUserState();
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#06050A] text-slate-200 flex items-center justify-center">
        <div className="text-sm text-slate-400">Initializing EduMate AI workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const activeNavTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Study Assistant';
  const displayName = user.displayName || user.email?.split('@')[0] || 'Student';
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0]?.toUpperCase() || '')
    .slice(0, 2)
    .join('');

  return (
    <div className="min-h-screen flex bg-[#F6F4FF] dark:bg-[#06050A] text-slate-900 dark:text-slate-100 aurora-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-[#241E3A] bg-white/95 dark:bg-[#0A0812]/95 backdrop-blur-xs">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-[#241E3A] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7C3AED] via-[#8B5CF6] to-[#C084FC] flex items-center justify-center text-white shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            EduMate AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#7C3AED]/12 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] border border-[#7C3AED]/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-[#141122] hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-[#241E3A] space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Indexed Docs</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {documents.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Vector Chunks</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {stats?.totalChunks ?? 0}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#141122] transition-colors cursor-pointer"
          >
            {settings.theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                Light Mode
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                Obsidian Violet
              </>
            )}
          </button>

          {/* Signed-in Student Account Card */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover border border-[#2B2347] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/20 text-[#A78BFA] flex items-center justify-center text-xs font-semibold shrink-0">
                  {initials || 'S'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-slate-500 dark:text-slate-400 hover:text-red-500 hover:border-red-500/40 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white dark:bg-[#0A0812] h-full flex flex-col border-r border-slate-200 dark:border-[#241E3A] z-10">
            <div className="h-16 px-5 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between">
              <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                EduMate AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-[#241E3A] space-y-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#7C3AED]/20 text-[#A78BFA] flex items-center justify-center text-xs font-semibold shrink-0">
                  {initials || 'S'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-[#241E3A] bg-white/85 dark:bg-[#0A0812]/90 backdrop-blur-xs flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                EduMate AI
              </span>
              <span className="text-slate-300 dark:text-[#3A2F5E]">/</span>
              <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {activeNavTitle}
              </span>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {activeTab !== 'chat' ? (
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Open Study Assistant
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('knowledge')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] hover:bg-slate-50 dark:hover:bg-[#171326] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                Knowledge Graph
              </button>
            )}
          </div>
        </header>

        {/* Active Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  stats={stats}
                  recentDocuments={documents.slice(0, 6)}
                  recentActivity={recentActivity}
                  geminiConfigured={geminiConfigured}
                  loading={loadingDashboard}
                  progressSummary={progressSummary}
                  onNavigate={setActiveTab}
                  onLoadSample={handleLoadSample}
                  sampleLoading={sampleLoading}
                  onOpenSession={(sid) => {
                    setActiveSessionId(sid);
                    setActiveTab('chat');
                  }}
                />
              )}

              {activeTab === 'chat' && (
                <StudyAssistantView
                  key={user.uid}
                  documents={documents}
                  activeSessionId={activeSessionId}
                  pendingPrompt={pendingChatPrompt}
                  pendingVarkMode={pendingChatVark}
                  memoryEnabled={settings.memoryEnabled}
                  onToggleMemory={handleToggleMemory}
                  onPendingPromptConsumed={() => setPendingChatPrompt(null)}
                  onPendingVarkConsumed={() => setPendingChatVark(null)}
                  onSelectSession={setActiveSessionId}
                  onDocumentsChanged={refreshStatsOnly}
                  onStatsRefresh={refreshStatsOnly}
                  onOpenMemoryBank={() => {
                    setAiToolTab('memory');
                    setActiveTab('aitools');
                  }}
                  onOpenPracticalLab={(topicText) => {
                    setAiToolTopic(topicText);
                    setAiToolTab('kinesthetic');
                    setActiveTab('aitools');
                  }}
                  onOpenVarkQuiz={() => setVarkQuizOpen(true)}
                />
              )}

              {activeTab === 'subjects' && (
                <MySubjectsView
                  onNavigate={setActiveTab}
                  onStudyTopic={(prompt) => {
                    setPendingChatPrompt(prompt);
                    setActiveTab('chat');
                  }}
                  onQuizTopic={(topic) => {
                    setAiToolTopic(topic);
                    setAiToolTab('quiz');
                    setActiveTab('aitools');
                  }}
                />
              )}

              {activeTab === 'vark' && (
                <VarkLearningView
                  onOpenVarkQuiz={() => setVarkQuizOpen(true)}
                  onStartChatInMode={(prompt, mode) => {
                    setPendingChatPrompt(prompt);
                    setPendingChatVark(mode);
                    setActiveTab('chat');
                  }}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'planner' && <SmartStudyPlannerView />}

              {activeTab === 'algolab' && <AiAlgorithmLabView />}

              {activeTab === 'agents' && <IntelligentAgentsView />}

              {activeTab === 'cse276' && (
                <Cse276ShowcaseView onNavigate={setActiveTab} />
              )}

              {activeTab === 'progress' && (
                <ProgressAnalyticsView
                  key={user.uid}
                  onNavigate={setActiveTab}
                  onStartTopicChat={(topicPrompt, mode) => {
                    setPendingChatPrompt(topicPrompt);
                    if (mode) setPendingChatVark(mode);
                    setActiveTab('chat');
                  }}
                  onOpenVarkQuiz={() => setVarkQuizOpen(true)}
                  onSyncFirestoreSummary={syncDashboardToFirestore}
                />
              )}

              {activeTab === 'knowledge' && (
                <KnowledgeGraphView
                  key={user.uid}
                  onStudyConcept={(label) => {
                    setPendingChatPrompt(
                      `Explain "${label}" clearly with key principles and examples.`
                    );
                    setActiveTab('chat');
                  }}
                  onQuizConcept={(label) => {
                    setAiToolTopic(label);
                    setAiToolTab('quiz');
                    setActiveTab('aitools');
                  }}
                />
              )}

              {activeTab === 'aitools' && (
                <AiCapabilitiesView
                  key={user.uid}
                  documents={documents}
                  initialTopic={aiToolTopic}
                  initialSubTab={aiToolTab}
                  onDocumentsChanged={refreshStatsOnly}
                  onProgressUpdated={() => {
                    void refreshStatsOnly();
                  }}
                />
              )}

              {activeTab === 'library' && (
                <DocumentLibraryView
                  documents={documents}
                  onRefresh={refreshStatsOnly}
                  onLoadSample={handleLoadSample}
                  sampleLoading={sampleLoading}
                  onProgressUpdated={() => {
                    void refreshStatsOnly();
                  }}
                />
              )}

              {activeTab === 'records' && (
                <LearningRecordsView
                  key={user.uid}
                  onOpenSession={(sid) => {
                    setActiveSessionId(sid);
                    setActiveTab('chat');
                  }}
                  onNavigateToChat={() => setActiveTab('chat')}
                />
              )}

              {activeTab === 'pipeline' && (
                <PipelineMonitorView
                  stats={stats}
                  geminiConfigured={geminiConfigured}
                  onRefresh={refreshStatsOnly}
                  refreshing={refreshingStats}
                />
              )}

              {activeTab === 'experiments' && (
                <ExperimentsView documents={documents} />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <VarkQuestionnaireModal
        open={varkQuizOpen}
        existingProfile={varkProfile}
        onClose={() => setVarkQuizOpen(false)}
        onSaved={(profile) => {
          setVarkProfile(profile);
          void refreshStatsOnly();
        }}
        onApplyMode={(mode) => {
          setPendingChatVark(mode);
          setActiveTab('chat');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}

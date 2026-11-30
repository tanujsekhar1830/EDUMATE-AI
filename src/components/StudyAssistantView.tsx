import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  BookmarkPlus,
  BookOpen,
  BrainCircuit,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Globe,
  GraduationCap,
  Headphones,
  HelpCircle,
  History,
  Layers,
  Lightbulb,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import {
  ChatMessageRecord,
  ChatMode,
  ChatSessionRecord,
  DocumentRecord,
  MessageFeedback,
  ResponseSpeed,
  StructuredSummaryPayload,
  StudyMode,
  UnifiedSearchResults,
  VarkStyle,
} from '../types';
import { AudioLecturePlayer } from './AudioLecturePlayer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { SummaryExportModal } from './SummaryExportModal';

interface StudyAssistantViewProps {
  documents: DocumentRecord[];
  activeSessionId: string | null;
  pendingPrompt?: string | null;
  pendingVarkMode?: VarkStyle | null;
  memoryEnabled: boolean;
  onToggleMemory: () => Promise<void>;
  onPendingPromptConsumed?: () => void;
  onPendingVarkConsumed?: () => void;
  onSelectSession: (sessionId: string) => void;
  onDocumentsChanged: () => Promise<void>;
  onStatsRefresh: () => Promise<void>;
  onOpenMemoryBank?: () => void;
  onOpenPracticalLab?: (topic: string) => void;
  onOpenVarkQuiz?: () => void;
}

const STUDY_MODES: Array<{ value: StudyMode; label: string }> = [
  { value: 'standard', label: 'Standard' },
  { value: 'detailed', label: 'Detailed' },
  { value: 'simple', label: 'Simple' },
  { value: 'bullets', label: 'Bullets' },
  { value: 'exam', label: 'Exam Prep' },
  { value: 'definition', label: 'Definition' },
  { value: 'summary', label: 'Summary' },
  { value: 'keypoints', label: 'Key Points' },
];

const VARK_OPTIONS: Array<{
  value: VarkStyle;
  shortLabel: string;
  label: string;
  hint: string;
  activeClass: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    value: 'visual',
    shortLabel: 'Visual',
    label: 'Visual',
    hint: 'Mermaid flowcharts, mind maps, comparison charts & blue concept callouts',
    activeClass: 'bg-blue-600 text-white shadow-xs',
    icon: Eye,
  },
  {
    value: 'auditory',
    shortLabel: 'Auditory',
    label: 'Auditory',
    hint: 'Podcast-style explanations, natural speech playback & voice chat',
    activeClass: 'bg-[#8B5CF6] text-white shadow-xs',
    icon: Headphones,
  },
  {
    value: 'reading',
    shortLabel: 'Reading / Writing',
    label: 'Reading / Writing',
    hint: 'Structured notes, definitions, formulas, exam Q&A & editable exports',
    activeClass: 'bg-emerald-600 text-white shadow-xs',
    icon: BookOpen,
  },
  {
    value: 'kinesthetic',
    shortLabel: 'Kinesthetic',
    label: 'Kinesthetic',
    hint: 'Real-world applications, step-by-step practice, code & active challenges',
    activeClass: 'bg-orange-600 text-white shadow-xs',
    icon: Wrench,
  },
  {
    value: 'all',
    shortLabel: 'All Modes',
    label: 'All Modes',
    hint: 'Combines Visual diagram, Auditory recap, Reading notes & Kinesthetic challenge',
    activeClass: 'bg-[#7C3AED] text-white shadow-xs',
    icon: Layers,
  },
  {
    value: 'adaptive',
    shortLabel: 'Auto Adaptive',
    label: 'Auto Adaptive',
    hint: 'Dynamically adapts format from topic, preferences, quiz scores & activity',
    activeClass: 'bg-purple-600 text-white shadow-xs',
    icon: Sparkles,
  },
];

const VARK_LABELS: Record<VarkStyle, string> = {
  balanced: 'Balanced',
  visual: 'Visual',
  auditory: 'Auditory',
  reading: 'Reading / Writing',
  kinesthetic: 'Kinesthetic',
  all: 'All Modes',
  adaptive: 'Auto Adaptive',
};

const LANGUAGE_OPTIONS = [
  'Auto-detect',
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Malayalam',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Japanese',
  'Mandarin Chinese',
  'Portuguese',
  'Korean',
];

const HOMEPAGE_PROMPT_CARDS: Array<{
  title: string;
  subtitle: string;
  prompt: string;
  studyMode?: StudyMode;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    title: 'Summarize my notes',
    subtitle: 'Definitions, formulas & comparison tables',
    prompt: 'Summarize my uploaded notes into key definitions, formulas, and a quick revision table.',
    studyMode: 'summary',
    icon: FileText,
  },
  {
    title: 'Prepare me for an exam',
    subtitle: 'High-yield concepts, traps & rubric answers',
    prompt: 'Prepare me for my upcoming exam with high-yield revision notes and important questions.',
    studyMode: 'exam',
    icon: GraduationCap,
  },
  {
    title: 'Explain a difficult concept',
    subtitle: 'Step-by-step intuition & real-world analogies',
    prompt: 'Explain a difficult concept step by step using beginner-friendly analogies and examples.',
    studyMode: 'simple',
    icon: Lightbulb,
  },
  {
    title: 'Generate important MCQs',
    subtitle: 'Practice questions with answers & explanations',
    prompt: 'Generate 5 important exam-level MCQs with detailed answers and explanations.',
    studyMode: 'exam',
    icon: HelpCircle,
  },
  {
    title: 'Help me with programming',
    subtitle: 'C, C++, Python, Java, JS code & debugging',
    prompt: 'Help me write, trace, and understand a programming solution step by step.',
    studyMode: 'detailed',
    icon: Code2,
  },
  {
    title: 'Create a study plan',
    subtitle: 'Structured daily schedule & revision checkpoints',
    prompt: 'Create a focused 5-day study plan with daily goals and active-recall checkpoints.',
    studyMode: 'bullets',
    icon: CalendarClock,
  },
  {
    title: 'Chat with AI',
    subtitle: 'Natural open conversation in any language',
    prompt: 'Hi! How can we get started studying or chatting today?',
    studyMode: 'standard',
    icon: MessageCircle,
  },
  {
    title: 'Generate viva questions',
    subtitle: 'Oral exam Q&A with crisp model answers',
    prompt: 'Generate important viva questions with concise, confident model answers.',
    studyMode: 'exam',
    icon: Mic,
  },
];

type SpeechRecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: (ev: { error?: string }) => void;
  start: () => void;
  stop: () => void;
};

export const StudyAssistantView: React.FC<StudyAssistantViewProps> = ({
  documents,
  activeSessionId,
  pendingPrompt,
  pendingVarkMode,
  memoryEnabled,
  onToggleMemory,
  onPendingPromptConsumed,
  onPendingVarkConsumed,
  onSelectSession,
  onDocumentsChanged,
  onStatsRefresh,
  onOpenMemoryBank,
  onOpenPracticalLab,
  onOpenVarkQuiz,
}) => {
  const [sessions, setSessions] = useState<ChatSessionRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [chatMode, setChatMode] = useState<ChatMode>('open_ai');
  const [varkStyle, setVarkStyle] = useState<VarkStyle>('adaptive');
  const [language, setLanguage] = useState<string>('Auto-detect');
  const [studyMode, setStudyMode] = useState<StudyMode>('standard');
  const [responseSpeed, setResponseSpeed] = useState<ResponseSpeed>('fast');
  const [includeVideos, setIncludeVideos] = useState<boolean>(true);
  const [memoryCount, setMemoryCount] = useState<number>(0);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | ChatMode>('all');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<string[]>([]);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [activeAudioMsgId, setActiveAudioMsgId] = useState<string | null>(null);
  const [savedNoteIds, setSavedNoteIds] = useState<Record<string, boolean>>({});
  const [completedTopicIds, setCompletedTopicIds] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);
  const [continuousVoice, setContinuousVoice] = useState(false);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');

  // Unified Search modal
  const [searchOpen, setSearchOpen] = useState(false);
  const [workspaceQuery, setWorkspaceQuery] = useState('');
  const [searchingWorkspace, setSearchingWorkspace] = useState(false);
  const [searchResults, setSearchResults] = useState<UnifiedSearchResults | null>(null);

  // Session Summary & Export modal
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<StructuredSummaryPayload | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryXp, setSummaryXp] = useState<number | undefined>(undefined);

  const bottomRef = useRef<HTMLDivElement>(null);
  const sidebarFileInputRef = useRef<HTMLInputElement>(null);
  const composerFileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<number>(0);
  const continuousVoiceRef = useRef(false);
  continuousVoiceRef.current = continuousVoice;

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const refreshMemoryCount = () => {
    api
      .getMemories()
      .then((res) =>
        setMemoryCount(Array.isArray(res?.memories) ? res.memories.length : 0)
      )
      .catch(() => {});
  };

  const loadSessions = async () => {
    const res = await api.getSessions();
    const list = Array.isArray(res?.sessions) ? res.sessions : [];
    setSessions(list);
    if (!activeSessionId && list.length > 0) {
      onSelectSession(list[0].id);
    } else if (list.length === 0) {
      const created = await api.createSession(
        'New Chat',
        studyMode,
        chatMode,
        varkStyle,
        language
      );
      if (created?.session) {
        setSessions([created.session]);
        onSelectSession(created.session.id);
      }
    }
  };

  const createStreamChunkBatcher = (getTargetId: () => string) => {
    let buffered = '';
    let rafId: number | null = null;

    const flush = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (!buffered) return;
      const delta = buffered;
      buffered = '';
      const targetId = getTargetId();
      setMessages((prev) =>
        prev.map((m) => (m.id === targetId ? { ...m, message: m.message + delta } : m))
      );
    };

    const push = (delta: string) => {
      buffered += delta;
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          flush();
        });
      }
    };

    const cancel = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      buffered = '';
    };

    return { push, flush, cancel };
  };

  useEffect(() => {
    loadSessions().catch((e) =>
      setErrorMsg(e instanceof Error ? e.message : 'Failed to load sessions.')
    );
    refreshMemoryCount();
    return () => {
      abortControllerRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!activeSessionId) return;
    setLoadingMsgs(true);
    setErrorMsg(null);
    api
      .getSessionMessages(activeSessionId)
      .then((res) => {
        setMessages(Array.isArray(res?.messages) ? res.messages : []);
        if (res.session?.study_mode) setStudyMode(res.session.study_mode);
        if (res.session?.chat_mode) setChatMode(res.session.chat_mode);
        if (res.session?.vark_style) setVarkStyle(res.session.vark_style);
        if (res.session?.language) setLanguage(res.session.language);
      })
      .catch((e) =>
        setErrorMsg(e instanceof Error ? e.message : 'Failed to load messages.')
      )
      .finally(() => setLoadingMsgs(false));
  }, [activeSessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: streamingMsgId ? 'auto' : 'smooth',
    });
  }, [messages, sending, streamingMsgId]);

  useEffect(() => {
    if (documents.length > 0 && suggestedQuestions.length === 0) {
      setLoadingSuggestions(true);
      api
        .getSuggestedQuestions()
        .then((res) => setSuggestedQuestions(res.questions))
        .catch(() => {})
        .finally(() => setLoadingSuggestions(false));
    }
  }, [documents.length]);

  const syncSessionPreferences = async (updates: {
    studyMode?: StudyMode;
    chatMode?: ChatMode;
    varkStyle?: VarkStyle;
    language?: string;
  }) => {
    if (!activeSessionId) return;
    try {
      const res = await api.updateSessionPreferences(activeSessionId, updates);
      if (res?.session) {
        setSessions((prev) =>
          (Array.isArray(prev) ? prev : []).map((s) =>
            s.id === activeSessionId ? { ...s, ...res.session } : s
          )
        );
      }
    } catch {
      // Non-blocking preference sync
    }
  };

  const handleSelectChatMode = (mode: ChatMode) => {
    setChatMode(mode);
    syncSessionPreferences({ chatMode: mode });
  };

  const handleSelectVarkStyle = (style: VarkStyle) => {
    setVarkStyle(style);
    syncSessionPreferences({ varkStyle: style });
  };

  const handleSelectStudyMode = (mode: StudyMode) => {
    setStudyMode(mode);
    syncSessionPreferences({ studyMode: mode });
  };

  const handleSelectLanguage = (lang: string) => {
    setLanguage(lang);
    syncSessionPreferences({ language: lang });
  };

  const handleNewChat = async () => {
    try {
      const created = await api.createSession(
        'New Chat',
        studyMode,
        chatMode,
        varkStyle,
        language
      );
      if (created?.session) {
        setSessions((prev) => [created.session, ...(Array.isArray(prev) ? prev : [])]);
        onSelectSession(created.session.id);
      }
      setMessages([]);
      setPendingAttachments([]);
      setErrorMsg(null);
      setMobileHistoryOpen(false);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to create session.');
    }
  };

  const handleStartRename = (session: ChatSessionRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitle(session.session_title ?? '');
  };

  const handleSaveRename = async (sessionId: string) => {
    const trimmed = editingTitle.trim();
    setEditingSessionId(null);
    if (!trimmed) return;
    try {
      const res = await api.updateSessionPreferences(sessionId, {
        sessionTitle: trimmed,
      });
      if (res?.session) {
        setSessions((prev) =>
          (Array.isArray(prev) ? prev : []).map((s) =>
            s.id === sessionId ? { ...s, ...res.session } : s
          )
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to rename session.');
    }
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteSession(id);
      const remaining = (Array.isArray(sessions) ? sessions : []).filter((s) => s.id !== id);
      setSessions(remaining);
      if (activeSessionId === id) {
        if (remaining.length > 0) {
          onSelectSession(remaining[0].id);
        } else {
          const created = await api.createSession(
            'New Chat',
            studyMode,
            chatMode,
            varkStyle,
            language
          );
          if (created?.session) {
            setSessions([created.session]);
            onSelectSession(created.session.id);
          }
          setMessages([]);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete session.');
    }
  };

  const handleClearChat = async () => {
    if (!activeSessionId) return;
    try {
      await api.clearSessionMessages(activeSessionId);
      setMessages([]);
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, message_count: 0, last_message: '' } : s
        )
      );
      await onStatsRefresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to clear messages.');
    }
  };

  const speakResponse = (id: string, text: string, onEndCallback?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEndCallback?.();
      return;
    }
    window.speechSynthesis.cancel();
    const cleanedSpeech = text
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/\$\$[\s\S]*?\$\$/g, ' Equation. ')
      .replace(/[*`#|>$]/g, ' ');
    const utterance = new SpeechSynthesisUtterance(cleanedSpeech);
    utterance.onend = () => {
      setSpeakingId(null);
      onEndCallback?.();
    };
    utterance.onerror = () => {
      setSpeakingId(null);
      onEndCallback?.();
    };
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceCapture = (autoSend: boolean) => {
    if (!speechSupported) {
      setErrorMsg('Voice recognition is not supported in this browser.');
      setContinuousVoice(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (typeof SpeechRec !== 'function') return;

    const rec = new (SpeechRec as new () => SpeechRecognitionInstance)();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) {
        if (autoSend) {
          void handleSend(transcript);
        } else {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      }
    };
    rec.onend = () => {
      setListening(false);
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setErrorMsg('Microphone permission was denied. Enable microphone access to use Voice Chat.');
        setContinuousVoice(false);
      } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setErrorMsg(`Voice recognition error: ${ev.error}`);
      }
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleStopGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSending(false);
    setStreamingMsgId(null);
  };

  const handleSend = async (
    questionText?: string,
    overrideVark?: VarkStyle,
    overrideLang?: string,
    overrideStudyMode?: StudyMode
  ) => {
    const q = (questionText ?? input).trim();
    if (!q || sending) return;

    const effectiveVark = overrideVark ?? varkStyle;
    const effectiveLang = overrideLang ?? language;
    const effectiveStudyMode = overrideStudyMode ?? studyMode;
    if (overrideVark) setVarkStyle(overrideVark);
    if (overrideLang) setLanguage(overrideLang);
    if (overrideStudyMode) setStudyMode(overrideStudyMode);

    let targetSessionId = activeSessionId;
    if (!targetSessionId) {
      const created = await api.createSession(
        'New Chat',
        effectiveStudyMode,
        chatMode,
        effectiveVark,
        effectiveLang
      );
      setSessions((prev) => [created.session, ...prev]);
      targetSessionId = created.session.id;
      onSelectSession(targetSessionId);
    }

    const attachmentsToSend = [...pendingAttachments];
    setPendingAttachments([]);
    setSending(true);
    setErrorMsg(null);
    if (!questionText) setInput('');

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAssistantId = `temp-asst-${Date.now()}`;
    const optimisticUser: ChatMessageRecord = {
      id: tempUserId,
      session_id: targetSessionId,
      role: 'user',
      message: q,
      answerable: true,
      confidence: 'high',
      study_mode: effectiveStudyMode,
      chat_mode: chatMode,
      vark_style: effectiveVark,
      language: effectiveLang,
      retrieval_latency_ms: 0,
      generation_latency_ms: 0,
      attachment_names: attachmentsToSend,
      created_at: new Date().toISOString(),
      citations: [],
      video_lectures: [],
    };
    const optimisticAssistant: ChatMessageRecord = {
      id: tempAssistantId,
      session_id: targetSessionId,
      role: 'assistant',
      message: '',
      answerable: true,
      confidence: 'high',
      study_mode: effectiveStudyMode,
      chat_mode: chatMode,
      vark_style: effectiveVark,
      language: effectiveLang,
      retrieval_latency_ms: 0,
      generation_latency_ms: 0,
      feedback: null,
      created_at: new Date().toISOString(),
      citations: [],
      video_lectures: [],
    };

    setMessages((prev) => [...prev, optimisticUser, optimisticAssistant]);
    setStreamingMsgId(tempAssistantId);

    const runId = ++activeRunIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let activeAssistantId = tempAssistantId;
    let finalAnswerForSpeech: { id: string; text: string } | null = null;

    const applyEnrich = (payload: {
      messageId: string;
      videoLectures?: ChatMessageRecord['video_lectures'];
      sessionTitle?: string;
      language?: string;
    }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? {
                ...m,
                ...(payload.videoLectures ? { video_lectures: payload.videoLectures } : {}),
                ...(payload.language ? { language: payload.language } : {}),
              }
            : m
        )
      );
      if (payload.sessionTitle && targetSessionId) {
        setSessions((prev) =>
          (Array.isArray(prev) ? prev : []).map((s) =>
            s.id === targetSessionId ? { ...s, session_title: payload.sessionTitle! } : s
          )
        );
      }
    };

    const chunkBatcher = createStreamChunkBatcher(() => activeAssistantId);

    try {
      await api.streamAskQuestion(
        {
          sessionId: targetSessionId,
          question: q,
          studyMode: effectiveStudyMode,
          chatMode,
          varkStyle: effectiveVark,
          responseSpeed,
          language: effectiveLang,
          includeVideos,
          attachmentNames: attachmentsToSend,
        },
        {
          onStart: (payload) => {
            chunkBatcher.flush();
            activeAssistantId = payload.assistantMessageId;
            setStreamingMsgId(payload.assistantMessageId);
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id === tempUserId && payload.userMessage) return payload.userMessage;
                if (m.id === tempAssistantId) {
                  return {
                    ...m,
                    id: payload.assistantMessageId,
                    chat_mode: payload.chatMode,
                    vark_style: payload.varkStyle,
                    study_mode: payload.studyMode,
                    language: payload.language,
                    adaptive_reason: payload.adaptiveReason,
                  };
                }
                return m;
              })
            );
          },
          onChunk: (delta) => {
            chunkBatcher.push(delta);
          },
          onDone: (payload) => {
            chunkBatcher.cancel();
            finalAnswerForSpeech = {
              id: payload.assistantMessage.id,
              text: payload.assistantMessage.message,
            };
            setMessages((prev) =>
              prev.map((m) => {
                if (payload.userMessage && m.id === payload.userMessage.id) {
                  return payload.userMessage;
                }
                if (m.id === activeAssistantId || m.id === tempAssistantId) {
                  return payload.assistantMessage;
                }
                return m;
              })
            );
            if (payload.assistantMessage.vark_style) {
              setVarkStyle(payload.assistantMessage.vark_style);
            }
            if (payload.assistantMessage.study_mode) {
              setStudyMode(payload.assistantMessage.study_mode);
            }
            if (targetSessionId) {
              setSessions((prev) =>
                (Array.isArray(prev) ? prev : []).map((s) =>
                  s.id === targetSessionId
                    ? {
                        ...s,
                        ...(payload.sessionTitle ? { session_title: payload.sessionTitle } : {}),
                        last_message: payload.assistantMessage.message,
                        updated_at: payload.assistantMessage.created_at,
                      }
                    : s
                )
              );
            }

            // Unlock composer immediately as soon as final text arrives
            if (activeRunIdRef.current === runId) {
              setSending(false);
              setStreamingMsgId(null);
            }

            if (continuousVoiceRef.current && finalAnswerForSpeech) {
              const { id, text } = finalAnswerForSpeech;
              speakResponse(id, text, () => {
                if (continuousVoiceRef.current) {
                  startVoiceCapture(true);
                }
              });
            }
          },
          onEnrich: applyEnrich,
        },
        controller.signal
      );

      // Non-blocking background sync of sidebar sessions, memories, and dashboard stats
      void api
        .getSessions()
        .then((updatedSessions) => {
          if (Array.isArray(updatedSessions?.sessions)) {
            setSessions(updatedSessions.sessions);
          }
        })
        .catch(() => {});
      refreshMemoryCount();
      void onStatsRefresh().catch(() => {});
    } catch (e) {
      chunkBatcher.cancel();
      const isAbort = e instanceof DOMException && e.name === 'AbortError';
      if (!isAbort) {
        setMessages((prev) =>
          prev.filter(
            (m) =>
              m.id !== tempUserId &&
              m.id !== tempAssistantId &&
              !(m.id === activeAssistantId && !m.message)
          )
        );
        setErrorMsg(e instanceof Error ? e.message : 'Failed to generate answer.');
      }
    } finally {
      chunkBatcher.cancel();
      if (activeRunIdRef.current === runId) {
        abortControllerRef.current = null;
        setSending(false);
        setStreamingMsgId(null);
      }
    }
  };

  useEffect(() => {
    if (pendingVarkMode) {
      handleSelectVarkStyle(pendingVarkMode);
      onPendingVarkConsumed?.();
    }
  }, [pendingVarkMode]);

  useEffect(() => {
    if (pendingPrompt && activeSessionId && !sending) {
      const p = pendingPrompt;
      onPendingPromptConsumed?.();
      handleSend(p, pendingVarkMode ?? undefined);
    }
  }, [pendingPrompt, activeSessionId]);

  const handleToggleVoiceInput = () => {
    if (!speechSupported) {
      setErrorMsg('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    startVoiceCapture(continuousVoice);
  };

  const handleToggleContinuousVoice = () => {
    if (!speechSupported) {
      setErrorMsg('Continuous voice conversation requires browser Speech Recognition support.');
      return;
    }
    const next = !continuousVoice;
    setContinuousVoice(next);
    if (!next) {
      recognitionRef.current?.stop();
      setListening(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingId(null);
    } else {
      startVoiceCapture(true);
    }
  };

  const handleRegenerate = async (
    assistantMessageId: string,
    overrideVark?: VarkStyle,
    overrideStudyMode?: StudyMode
  ) => {
    if (!activeSessionId || sending) return;
    const nextVark = overrideVark ?? varkStyle;
    const nextStudy = overrideStudyMode ?? studyMode;
    if (overrideVark) handleSelectVarkStyle(overrideVark);
    if (overrideStudyMode) handleSelectStudyMode(overrideStudyMode);

    setSending(true);
    setErrorMsg(null);
    setStreamingMsgId(assistantMessageId);

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantMessageId
          ? { ...m, message: '', citations: [], video_lectures: [] }
          : m
      )
    );

    const runId = ++activeRunIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let activeId = assistantMessageId;

    const chunkBatcher = createStreamChunkBatcher(() => activeId);

    try {
      await api.streamRegenerateAnswer(
        {
          sessionId: activeSessionId,
          messageId: assistantMessageId,
          studyMode: nextStudy,
          chatMode,
          varkStyle: nextVark,
          responseSpeed,
          language,
          includeVideos,
        },
        {
          onStart: (payload) => {
            chunkBatcher.flush();
            activeId = payload.assistantMessageId;
            setStreamingMsgId(activeId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      id: activeId,
                      vark_style: payload.varkStyle,
                      study_mode: payload.studyMode,
                    }
                  : m
              )
            );
          },
          onChunk: (delta) => {
            chunkBatcher.push(delta);
          },
          onDone: (payload) => {
            chunkBatcher.cancel();
            setMessages((prev) =>
              prev.map((m) => (m.id === activeId ? payload.assistantMessage : m))
            );
            if (activeRunIdRef.current === runId) {
              setSending(false);
              setStreamingMsgId(null);
            }
          },
          onEnrich: (payload) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === payload.messageId
                  ? {
                      ...m,
                      ...(payload.videoLectures ? { video_lectures: payload.videoLectures } : {}),
                      ...(payload.language ? { language: payload.language } : {}),
                    }
                  : m
              )
            );
          },
        },
        controller.signal
      );

      void api
        .getSessions()
        .then((updatedSessions) => {
          if (Array.isArray(updatedSessions?.sessions)) {
            setSessions(updatedSessions.sessions);
          }
        })
        .catch(() => {});
      void onStatsRefresh().catch(() => {});
    } catch (e) {
      chunkBatcher.cancel();
      const isAbort = e instanceof DOMException && e.name === 'AbortError';
      if (!isAbort) {
        setErrorMsg(e instanceof Error ? e.message : 'Regeneration failed.');
      }
    } finally {
      chunkBatcher.cancel();
      if (activeRunIdRef.current === runId) {
        abortControllerRef.current = null;
        setSending(false);
        setStreamingMsgId(null);
      }
    }
  };

  const handleSaveEditedMessage = async (messageId: string) => {
    const trimmed = editingMessageText.trim();
    if (!trimmed || !activeSessionId || sending) return;

    setEditingMessageId(null);
    setSending(true);
    setErrorMsg(null);

    const tempAssistantId = `temp-edit-${Date.now()}`;
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === messageId);
      if (idx === -1) return prev;
      const head = prev.slice(0, idx + 1).map((m, i) =>
        i === idx ? { ...m, message: trimmed } : m
      );
      return [
        ...head,
        {
          id: tempAssistantId,
          session_id: activeSessionId,
          role: 'assistant',
          message: '',
          answerable: true,
          confidence: 'high',
          study_mode: studyMode,
          chat_mode: chatMode,
          vark_style: varkStyle,
          language,
          retrieval_latency_ms: 0,
          generation_latency_ms: 0,
          feedback: null,
          created_at: new Date().toISOString(),
          citations: [],
          video_lectures: [],
        },
      ];
    });
    setStreamingMsgId(tempAssistantId);

    const runId = ++activeRunIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let activeId = tempAssistantId;

    const chunkBatcher = createStreamChunkBatcher(() => activeId);

    try {
      await api.streamEditAndAsk(
        {
          sessionId: activeSessionId,
          messageId,
          question: trimmed,
          studyMode,
          chatMode,
          varkStyle,
          responseSpeed,
          language,
          includeVideos,
        },
        {
          onStart: (payload) => {
            chunkBatcher.flush();
            activeId = payload.assistantMessageId;
            setStreamingMsgId(activeId);
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? { ...m, id: activeId } : m))
            );
          },
          onChunk: (delta) => {
            chunkBatcher.push(delta);
          },
          onDone: (payload) => {
            chunkBatcher.cancel();
            setMessages((prev) =>
              prev.map((m) => (m.id === activeId ? payload.assistantMessage : m))
            );
            if (activeRunIdRef.current === runId) {
              setSending(false);
              setStreamingMsgId(null);
            }
          },
          onEnrich: (payload) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === payload.messageId
                  ? {
                      ...m,
                      ...(payload.videoLectures ? { video_lectures: payload.videoLectures } : {}),
                      ...(payload.language ? { language: payload.language } : {}),
                    }
                  : m
              )
            );
          },
        },
        controller.signal
      );
      void onStatsRefresh().catch(() => {});
    } catch (e) {
      chunkBatcher.cancel();
      const isAbort = e instanceof DOMException && e.name === 'AbortError';
      if (!isAbort) {
        setErrorMsg(e instanceof Error ? e.message : 'Failed to re-submit edited message.');
      }
    } finally {
      chunkBatcher.cancel();
      if (activeRunIdRef.current === runId) {
        abortControllerRef.current = null;
        setSending(false);
        setStreamingMsgId(null);
      }
    }
  };

  const handleFeedback = async (msg: ChatMessageRecord, clicked: 'like' | 'dislike') => {
    const next: MessageFeedback = msg.feedback === clicked ? null : clicked;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: next } : m))
    );
    try {
      await api.setMessageFeedback(msg.id, next);
    } catch {
      // Revert if failed
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedback: msg.feedback } : m))
      );
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleSpeak = (id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    speakResponse(id, text);
  };

  const handleSaveMessageToNotes = async (msg: ChatMessageRecord) => {
    const firstLine = msg.message
      .split('\n')
      .map((l) => l.replace(/^[#*\s-]+/, '').trim())
      .find(Boolean);
    const title = (firstLine || 'Study Explanation').slice(0, 72);
    try {
      const res = await api.createStudyNote({
        title,
        subject: 'Study Assistant Notes',
        content: msg.message,
        sourceType: 'chat_message',
        sourceId: msg.id,
        tags: [msg.vark_style, msg.study_mode],
        markStudied: true,
        minutesSpent: 5,
      });
      setSavedNoteIds((prev) => ({ ...prev, [msg.id]: true }));
      if (res.xpResult?.xpAwarded) {
        setUploadNotice(
          `Saved to Study Notes (+${res.xpResult.xpAwarded} XP · Total ${res.xpResult.totalXp} XP)`
        );
        void onStatsRefresh();
      } else {
        setUploadNotice('Saved to your Reading/Writing Study Notes workspace.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save note.');
    }
  };

  const handleMarkTopicCompleted = async (msg: ChatMessageRecord) => {
    const firstLine = msg.message
      .split('\n')
      .map((l) => l.replace(/^[#*\s-]+/, '').trim())
      .find(Boolean);
    const topicLabel = (firstLine || 'Completed Study Topic').slice(0, 72);
    try {
      const res = await api.recordStudyActivity({
        activityType: 'topic_complete',
        topic: topicLabel,
        subject: msg.chat_mode === 'course_rag' ? 'Course Material' : 'Academic Study',
        minutesSpent: 10,
        varkMode: msg.vark_style,
        entityId: msg.id,
      });
      setCompletedTopicIds((prev) => ({ ...prev, [msg.id]: true }));
      if (res.xpAwarded > 0) {
        setUploadNotice(
          `Topic marked complete (+${res.xpAwarded} XP · Level ${res.level.level} ${res.level.title}${
            res.dailyGoalCompletedNow ? ' · Daily Goal Completed!' : ''
          })`
        );
        void onStatsRefresh();
      } else if (res.duplicatePrevented) {
        setUploadNotice('Topic completion XP was already awarded for this explanation.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record topic completion.');
    }
  };

  const handleRunWorkspaceSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!workspaceQuery.trim()) return;
    setSearchingWorkspace(true);
    try {
      const res = await api.searchWorkspace(workspaceQuery.trim());
      setSearchResults(res.results);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchingWorkspace(false);
    }
  };

  const handleSummarizeSession = async () => {
    if (!activeSessionId) return;
    setSummaryOpen(true);
    setSummaryData(null);
    setSummaryError(null);
    setSummaryXp(undefined);
    setSummaryLoading(true);
    try {
      const res = await api.summarizeSession(activeSessionId, language);
      setSummaryData(res.summary);
      if (res.xpResult?.xpAwarded) {
        setSummaryXp(res.xpResult.xpAwarded);
        void onStatsRefresh();
      }
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Failed to summarize conversation.'
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleInlineUpload = async (files: FileList | null, fromComposer = false) => {
    if (!files || files.length === 0) return;
    setUploadingInline(true);
    setUploadNotice(null);
    setErrorMsg(null);
    try {
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        const created = await api.createSession(
          'New Chat',
          studyMode,
          chatMode,
          varkStyle,
          language
        );
        setSessions((prev) => [created.session, ...prev]);
        targetSessionId = created.session.id;
        onSelectSession(targetSessionId);
      }

      const res = await api.uploadDocuments(Array.from(files), targetSessionId);
      const summary = res.results.map((r) => `${r.filename}: ${r.message}`).join(' | ');
      setUploadNotice(summary);
      if (fromComposer) {
        const attached = res.results
          .filter((r) => r.status === 'indexed' || r.status === 'duplicate')
          .map((r) => r.filename);
        if (attached.length > 0) {
          setPendingAttachments((prev) => Array.from(new Set([...prev, ...attached])));
        }
      }
      await onDocumentsChanged();
      await onStatsRefresh();
      const sq = await api.getSuggestedQuestions().catch(() => ({ questions: [] }));
      if (sq.questions.length > 0) setSuggestedQuestions(sq.questions);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploadingInline(false);
      if (sidebarFileInputRef.current) sidebarFileInputRef.current.value = '';
      if (composerFileInputRef.current) composerFileInputRef.current.value = '';
    }
  };

  const toggleCitation = (cid: string) => {
    setExpandedCitations((prev) => ({ ...prev, [cid]: !prev[cid] }));
  };

  const safeSessions = Array.isArray(sessions) ? sessions : [];

  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return safeSessions.filter((s) => {
      if (!s) return false;
      if (historyFilter !== 'all' && s.chat_mode !== historyFilter) return false;
      if (!q) return true;
      return (
        (s.session_title ?? '').toLowerCase().includes(q) ||
        (s.last_message ?? '').toLowerCase().includes(q) ||
        (s.vark_style ?? 'balanced').toLowerCase().includes(q)
      );
    });
  }, [safeSessions, historySearch, historyFilter]);

  const activeVarkInfo =
    VARK_OPTIONS.find((v) => v.value === varkStyle) ?? VARK_OPTIONS[5];

  const renderChatHistoryPanel = () => (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-slate-200 dark:border-[#241E3A] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              Chats
            </h2>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
              {safeSessions.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
            <button
              type="button"
              aria-label="Close chat history"
              onClick={() => setMobileHistoryOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#191529] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Chats */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] pl-8 pr-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
          />
        </div>

        {/* History Mode Filter */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#08070D] border border-slate-200 dark:border-[#241E3A]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'open_ai', label: 'Open AI' },
              { id: 'course_rag', label: 'Course RAG' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setHistoryFilter(f.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                historyFilter === f.id
                  ? 'bg-white dark:bg-[#181428] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Session List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredSessions.length === 0 ? (
          <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>No matching conversations.</p>
            <button
              type="button"
              onClick={() => {
                setHistorySearch('');
                setHistoryFilter('all');
              }}
              className="text-[#7C3AED] dark:text-[#A78BFA] font-medium hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          </div>
        ) : (
          filteredSessions.map((s) => {
            const active = s.id === activeSessionId;
            const isEditing = editingSessionId === s.id;

            return (
              <div
                key={s.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isEditing) {
                    onSelectSession(s.id);
                    setMobileHistoryOpen(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectSession(s.id);
                    setMobileHistoryOpen(false);
                  }
                }}
                className={`group w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start justify-between gap-2 cursor-pointer border ${
                  active
                    ? 'bg-[#7C3AED]/12 border-[#7C3AED]/35 text-slate-900 dark:bg-[#7C3AED]/20 dark:border-[#7C3AED]/45 dark:text-white'
                    : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#141122]'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={editingTitle}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => handleSaveRename(s.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveRename(s.id);
                        if (e.key === 'Escape') setEditingSessionId(null);
                      }}
                      className="w-full rounded border border-[#7C3AED] bg-white dark:bg-[#07060B] px-1.5 py-0.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                    />
                  ) : (
                    <p
                      className={`text-xs font-semibold truncate ${
                        active
                          ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {s.session_title}
                    </p>
                  )}

                  {s.last_message && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {s.last_message}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums truncate">
                    {s.chat_mode === 'course_rag' ? 'Course RAG' : 'Open AI'} ·{' '}
                    {s.message_count ?? 0} msgs ·{' '}
                    {new Date(s.updated_at).toLocaleDateString()}
                  </p>
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      aria-label="Rename session"
                      onClick={(e) => handleStartRename(s, e)}
                      className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-[#241E3A] text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete session"
                      onClick={(e) => handleDeleteSession(s.id, e)}
                      className="p-1 rounded hover:bg-red-500/10 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Sidebar Quick Upload */}
      <div className="p-3 border-t border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#09070F]">
        <input
          ref={sidebarFileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={(e) => handleInlineUpload(e.target.files, false)}
        />
        <button
          type="button"
          disabled={uploadingInline}
          onClick={() => sidebarFileInputRef.current?.click()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-[#2B2347] hover:border-[#7C3AED] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
        >
          <FileUp className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
          {uploadingInline ? 'Processing & OCR...' : 'Upload Notes / Slides / Img'}
        </button>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center mt-1.5 tabular-nums">
          {documents.length} source document(s) indexed
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row gap-4 h-[calc(100vh-8.5rem)] min-h-[640px] relative">
      {/* Collapsible Left-Side Chat History Sidebar (Desktop & Tablet) */}
      {desktopSidebarOpen && (
        <aside className="hidden md:flex md:w-72 lg:w-76 shrink-0 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex-col overflow-hidden">
          {renderChatHistoryPanel()}
        </aside>
      )}

      {/* Mobile Slide-Over Chat History Drawer */}
      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileHistoryOpen(false)}
          />
          <aside className="relative w-80 max-w-[85vw] bg-white dark:bg-[#0E0C17] h-full border-r border-slate-200 dark:border-[#241E3A] z-10 flex flex-col">
            {renderChatHistoryPanel()}
          </aside>
        </div>
      )}

      {/* Right Main Conversational Workspace */}
      <div className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
        {/* Workspace Header Controls */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#241E3A] space-y-2.5 bg-slate-50/40 dark:bg-[#09070F]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={desktopSidebarOpen ? 'Collapse chat sidebar' : 'Expand chat sidebar'}
                onClick={() => setDesktopSidebarOpen((prev) => !prev)}
                className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-600 dark:text-slate-300 hover:border-[#7C3AED] cursor-pointer"
              >
                {desktopSidebarOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setMobileHistoryOpen(true)}
                className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                Chats ({safeSessions.length})
              </button>

              {/* Tutor Mode Segmented Switch */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141122] border border-slate-200 dark:border-[#241E3A]">
                <button
                  type="button"
                  onClick={() => handleSelectChatMode('open_ai')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chatMode === 'open_ai'
                      ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Open AI Assistant
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectChatMode('course_rag')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chatMode === 'course_rag'
                      ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Strict Course RAG
                </button>
              </div>

              {/* Response Speed Selector */}
              <div
                className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141122] border border-slate-200 dark:border-[#241E3A]"
                title="Response speed vs deep reasoning balance"
              >
                <Zap className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA] ml-1.5 mr-0.5 shrink-0" />
                {(
                  [
                    { id: 'fast', label: 'Fast' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'deep', label: 'Deep' },
                  ] as const
                ).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setResponseSpeed(sp.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      responseSpeed === sp.id
                        ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void onToggleMemory();
                }}
                title="Toggle persistent cross-session memory"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  memoryEnabled
                    ? 'border-[#7C3AED]/50 bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#C4B5FD]'
                    : 'border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-500 dark:text-slate-400'
                }`}
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>Memory {memoryEnabled ? 'On' : 'Off'}</span>
                {memoryEnabled && memoryCount > 0 && (
                  <span className="font-mono tabular-nums opacity-80">({memoryCount})</span>
                )}
              </button>

              {onOpenMemoryBank && (
                <button
                  type="button"
                  onClick={onOpenMemoryBank}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] hover:border-[#7C3AED] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  Manage Memory
                </button>
              )}

              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Response language"
                  value={language}
                  onChange={(e) => handleSelectLanguage(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-800 dark:text-slate-100 px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang === 'Auto-detect' ? 'Auto-detect Language' : lang}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122]">
                <input
                  type="checkbox"
                  checked={includeVideos}
                  onChange={(e) => setIncludeVideos(e.target.checked)}
                  className="accent-[#7C3AED] rounded"
                />
                <span className="whitespace-nowrap">Video Lectures</span>
              </label>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] hover:border-[#7C3AED] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                Search
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleSummarizeSession}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Summarize &amp; Export
                </button>
              )}

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181428] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Learning Mode & Content Format Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141122] border border-slate-200 dark:border-[#241E3A] overflow-x-auto max-w-full">
              {VARK_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = varkStyle === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectVarkStyle(opt.value)}
                    title={opt.hint}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? opt.activeClass
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#1D1830] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}
              {onOpenVarkQuiz && (
                <button
                  type="button"
                  onClick={onOpenVarkQuiz}
                  title="Customize your optional VARK preference profile & view radar chart"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-white/70 dark:hover:bg-[#1D1830] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>VARK Profile</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
              {STUDY_MODES.map((m) => {
                const active = studyMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => handleSelectStudyMode(m.value)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      active
                        ? 'bg-[#7C3AED]/15 border-[#7C3AED]/50 text-[#7C3AED] dark:bg-[#7C3AED]/25 dark:border-[#8B5CF6]/60 dark:text-[#C4B5FD]'
                        : 'border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-[#413569]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Notices */}
        {uploadNotice && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span>{uploadNotice}</span>
            <button
              type="button"
              onClick={() => setUploadNotice(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Messages Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {loadingMsgs ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="h-16 rounded-xl bg-slate-100 dark:bg-[#141122] animate-pulse w-2/3 ml-auto" />
              <div className="h-28 rounded-xl bg-slate-100 dark:bg-[#141122] animate-pulse w-3/4" />
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-3xl mx-auto py-6 text-center space-y-6">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center mx-auto">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {chatMode === 'open_ai'
                    ? 'How can I help you study or chat today?'
                    : 'Ask a strict course-material question'}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
                  {chatMode === 'open_ai'
                    ? 'Talk naturally about anything, attach notes (PDF, DOCX, PPTX, TXT, or handwritten images), solve math & code, or pick a quick study action below.'
                    : `Strict Course RAG searches across ${documents.length} indexed document(s) and cites exact pages, refusing out-of-syllabus queries.`}
                </p>
              </div>

              {chatMode === 'open_ai' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-left">
                  {HOMEPAGE_PROMPT_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() =>
                          handleSend(card.prompt, undefined, undefined, card.studyMode)
                        }
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-[#241E3A] hover:border-[#7C3AED] bg-slate-50/70 dark:bg-[#141122]/85 hover:bg-white dark:hover:bg-[#19152B] transition-colors text-left flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <Icon className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {card.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {card.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : loadingSuggestions ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  <div className="h-14 rounded-lg bg-slate-100 dark:bg-[#141122] animate-pulse" />
                  <div className="h-14 rounded-lg bg-slate-100 dark:bg-[#141122] animate-pulse" />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  {suggestedQuestions.map((sq, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(sq)}
                      className="text-left p-3 rounded-lg border border-slate-200 dark:border-[#2B2347] hover:border-[#7C3AED] bg-slate-50/70 dark:bg-[#141122] text-xs text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {sq}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      handleSend('Explain the causes of the French Revolution.')
                    }
                    className="text-left p-3 rounded-lg border border-dashed border-slate-300 dark:border-[#2B2347] hover:border-amber-500 text-xs text-slate-600 dark:text-slate-400 transition-colors cursor-pointer"
                  >
                    Test out-of-syllabus guard: Explain the French Revolution
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  const isEditingThis = editingMessageId === msg.id;
                  return (
                    <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                      {isEditingThis ? (
                        <div className="w-full max-w-2xl rounded-2xl border border-[#7C3AED] bg-white dark:bg-[#141122] p-3 space-y-2.5">
                          <textarea
                            rows={3}
                            autoFocus
                            value={editingMessageText}
                            onChange={(e) => setEditingMessageText(e.target.value)}
                            className="w-full resize-none rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#07060B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMessageId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editingMessageText.trim() || sending}
                              onClick={() => handleSaveEditedMessage(msg.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                            >
                              Save &amp; Submit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-2xl rounded-2xl rounded-br-sm bg-[#7C3AED] text-white px-4 py-3 text-sm leading-relaxed space-y-2">
                            {msg.attachment_names && msg.attachment_names.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.attachment_names.map((name) => (
                                  <span
                                    key={name}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/25 text-[11px] font-mono text-white/95"
                                  >
                                    <Paperclip className="w-3 h-3" />
                                    {name}
                                  </span>
                                ))}
                              </div>
                            )}
                            <p className="whitespace-pre-wrap">{msg.message}</p>
                          </div>
                          {!sending && !msg.id.startsWith('temp-') && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(msg.id);
                                setEditingMessageText(msg.message);
                              }}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                }

                const isStreamingThis = streamingMsgId === msg.id;
                const modeLabel =
                  msg.chat_mode === 'course_rag' ? 'Strict Course RAG' : 'EduMate AI';
                const varkLabel =
                  VARK_LABELS[msg.vark_style] ?? msg.vark_style;
                const formatLabel =
                  STUDY_MODES.find((m) => m.value === msg.study_mode)?.label ??
                  msg.study_mode;

                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="w-full space-y-3">
                      <div className="rounded-2xl rounded-bl-sm border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#09070F] p-4 sm:p-5 text-slate-800 dark:text-slate-100">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[#7C3AED] dark:text-[#A78BFA] font-semibold">
                            {modeLabel}
                          </span>
                          {(msg.vark_style !== 'balanced' || msg.study_mode !== 'standard') && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{varkLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatLabel}</span>
                            </>
                          )}
                          {msg.language && msg.language !== 'Auto-detect' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{msg.language}</span>
                            </>
                          )}
                        </div>

                        {msg.adaptive_reason && (
                          <p className="text-[11px] text-purple-600 dark:text-purple-300 mb-2.5">
                            {msg.adaptive_reason}
                          </p>
                        )}

                        {!msg.answerable && (
                          <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400 mb-2.5">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>
                              Out-of-Syllabus Guard Triggered · Insufficient Course Material
                            </span>
                          </div>
                        )}

                        {msg.message ? (
                          <MarkdownRenderer
                            content={msg.message}
                            streaming={isStreamingThis}
                          />
                        ) : (
                          <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1" aria-hidden="true">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED] animate-bounce [animation-delay:-0.24s]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] animate-bounce [animation-delay:-0.12s]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-bounce" />
                            </span>
                            <span>Responding...</span>
                          </div>
                        )}

                        {!isStreamingThis && activeAudioMsgId === msg.id && msg.message && (
                          <div className="mt-3">
                            <AudioLecturePlayer
                              text={msg.message}
                              title="Audio Explanation Player"
                              language={msg.language || language}
                              onClose={() => setActiveAudioMsgId(null)}
                            />
                          </div>
                        )}

                        {/* Footer Actions (hidden while actively streaming) */}
                        {!isStreamingThis && msg.message && (
                          <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-[#241E3A] space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Like response"
                                  onClick={() => handleFeedback(msg, 'like')}
                                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                                    msg.feedback === 'like'
                                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                                      : 'hover:bg-slate-200/60 dark:hover:bg-[#191529]'
                                  }`}
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Dislike response"
                                  onClick={() => handleFeedback(msg, 'dislike')}
                                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                                    msg.feedback === 'dislike'
                                      ? 'text-red-600 dark:text-red-400 bg-red-500/10'
                                      : 'hover:bg-slate-200/60 dark:hover:bg-[#191529]'
                                  }`}
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-mono text-[11px] tabular-nums ml-2 hidden sm:inline">
                                  {msg.generation_latency_ms} ms
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveAudioMsgId((cur) =>
                                      cur === msg.id ? null : msg.id
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                                    activeAudioMsgId === msg.id
                                      ? 'bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD]'
                                      : 'hover:bg-slate-200/60 dark:hover:bg-[#191529]'
                                  }`}
                                >
                                  <Headphones className="w-3.5 h-3.5" />
                                  Audio Player
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSpeak(msg.id, msg.message)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200/60 dark:hover:bg-[#191529] transition-colors cursor-pointer"
                                >
                                  {speakingId === msg.id ? (
                                    <>
                                      <VolumeX className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                                      Stop
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3.5 h-3.5" />
                                      Quick Speak
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveMessageToNotes(msg)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                                    savedNoteIds[msg.id]
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'hover:bg-slate-200/60 dark:hover:bg-[#191529]'
                                  }`}
                                >
                                  <BookmarkPlus className="w-3.5 h-3.5" />
                                  {savedNoteIds[msg.id] ? 'Saved Note' : 'Save Note'}
                                </button>
                                {msg.answerable && (
                                  <button
                                    type="button"
                                    disabled={completedTopicIds[msg.id]}
                                    onClick={() => handleMarkTopicCompleted(msg)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                                      completedTopicIds[msg.id]
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'hover:bg-slate-200/60 dark:hover:bg-[#191529]'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {completedTopicIds[msg.id]
                                      ? 'Completed (+20 XP)'
                                      : 'Mark Topic Done'}
                                  </button>
                                )}
                                {onOpenPracticalLab && msg.answerable && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const topicGuess =
                                        msg.message
                                          .split('\n')
                                          .map((l) => l.replace(/^[#*\s-]+/, '').trim())
                                          .find(Boolean)
                                          ?.slice(0, 60) || 'Practical Exercise';
                                      onOpenPracticalLab(topicGuess);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-orange-500/15 text-orange-600 dark:text-orange-400 transition-colors cursor-pointer"
                                  >
                                    <Wrench className="w-3.5 h-3.5" />
                                    Practice Lab
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopy(msg.id, msg.message)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200/60 dark:hover:bg-[#191529] transition-colors cursor-pointer"
                                >
                                  {copiedId === msg.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      Copy
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={sending}
                                  onClick={() => handleRegenerate(msg.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200/60 dark:hover:bg-[#191529] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Regenerate
                                </button>
                              </div>
                            </div>

                            {msg.answerable && msg.video_lectures.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-slate-400 dark:text-slate-500 mr-1">
                                  Re-explain as:
                                </span>
                                {VARK_OPTIONS.filter(
                                  (v) => v.value !== 'adaptive' && v.value !== msg.vark_style
                                ).map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    disabled={sending}
                                    onClick={() => handleRegenerate(msg.id, opt.value)}
                                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#2B2347] hover:border-[#7C3AED] text-slate-600 dark:text-slate-300 hover:text-[#7C3AED] dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                  >
                                    {opt.shortLabel}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Recommended Video Lectures */}
                      {!isStreamingThis &&
                        msg.answerable &&
                        msg.video_lectures &&
                        msg.video_lectures.length > 0 && (
                          <div className="space-y-2 pl-1">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Recommended Video Lectures ({msg.video_lectures.length}) ·{' '}
                              {varkLabel}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {msg.video_lectures.map((vid) => (
                                <a
                                  key={vid.id}
                                  href={vid.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group rounded-lg border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] hover:border-[#7C3AED] p-3 flex flex-col justify-between gap-2 transition-colors"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD]">
                                        {vid.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {vid.source}
                                      </p>
                                    </div>
                                    <PlayCircle className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" />
                                  </div>
                                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-[#241E3A] text-[11px]">
                                    <span className="text-slate-500 dark:text-slate-400 truncate">
                                      {vid.vark_tip}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-medium text-[#7C3AED] dark:text-[#A78BFA] whitespace-nowrap shrink-0">
                                      Watch <ExternalLink className="w-3 h-3" />
                                    </span>
                                  </div>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Verified Course Source Citations */}
                      {!isStreamingThis &&
                        msg.answerable &&
                        (msg.citations ?? []).length > 0 && (
                          <div className="space-y-2 pl-1">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Referenced Sources ({(msg.citations ?? []).length})
                            </p>
                            <div className="space-y-2">
                              {(msg.citations ?? []).map((cit) => {
                                const expanded = Boolean(expandedCitations[cit.id]);
                                return (
                                  <div
                                    key={cit.id}
                                    className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                          {cit.document_name}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                          Page {cit.page_number} · Section: {cit.section_name} · Similarity{' '}
                                          {(cit.similarity_score * 100).toFixed(1)}%
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => toggleCitation(cit.id)}
                                        className="inline-flex items-center gap-1 text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        {expanded ? (
                                          <>
                                            Hide passage <ChevronUp className="w-3.5 h-3.5" />
                                          </>
                                        ) : (
                                          <>
                                            Inspect passage <ChevronDown className="w-3.5 h-3.5" />
                                          </>
                                        )}
                                      </button>
                                    </div>
                                    {expanded && (
                                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-[#241E3A] text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">
                                        {cit.supporting_text}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* ChatGPT-Style Bottom Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-[#241E3A] bg-slate-50/50 dark:bg-[#09070F] space-y-2"
        >
          {pendingAttachments.length > 0 && (
            <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-1.5">
              {pendingAttachments.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/10 text-xs text-slate-800 dark:text-[#E9D5FF]"
                >
                  <FileText className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                  <span>{name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((p) => p !== name))
                    }
                    className="hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="max-w-3xl mx-auto flex items-end gap-2">
            <input
              ref={composerFileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => handleInlineUpload(e.target.files, true)}
            />
            <button
              type="button"
              disabled={uploadingInline || sending}
              title="Attach PDF, DOCX, PPTX, TXT, MD, or handwritten note image"
              aria-label="Attach document or image"
              onClick={() => composerFileInputRef.current?.click()}
              className="inline-flex items-center justify-center p-3 rounded-xl border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-600 dark:text-slate-300 hover:border-[#7C3AED] hover:text-[#7C3AED] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                uploadingInline
                  ? 'Indexing attached file & extracting OCR text...'
                  : chatMode === 'open_ai'
                    ? `Message EduMate AI (${activeVarkInfo.shortLabel} · ${language})...`
                    : documents.length > 0
                      ? 'Ask a strict course-material question from your uploaded documents...'
                      : 'Attach or upload course materials first for Strict Course RAG...'
              }
              className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#07060B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />

            {speechSupported && (
              <>
                <button
                  type="button"
                  title={listening ? 'Stop dictation' : 'Voice dictation'}
                  aria-label={listening ? 'Stop voice dictation' : 'Voice dictation'}
                  onClick={handleToggleVoiceInput}
                  className={`inline-flex items-center justify-center p-3 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    listening
                      ? 'border-red-500 bg-red-500/15 text-red-500'
                      : 'border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-600 dark:text-slate-300 hover:border-[#7C3AED]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  title={
                    continuousVoice
                      ? 'Disable continuous voice conversation'
                      : 'Start continuous voice conversation'
                  }
                  aria-label="Continuous voice conversation"
                  onClick={handleToggleContinuousVoice}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                    continuousVoice
                      ? 'border-[#7C3AED] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]'
                      : 'border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-slate-600 dark:text-slate-300 hover:border-[#7C3AED]'
                  }`}
                >
                  <AudioLines className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {continuousVoice ? 'Voice On' : 'Voice'}
                  </span>
                </button>
              </>
            )}

            {sending ? (
              <button
                type="button"
                onClick={handleStopGeneration}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || uploadingInline}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Unified Full-Text Workspace Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Search Chats, Course Documents &amp; Study Notes
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Full-text search across your private study workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleRunWorkspaceSearch}
              className="p-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={workspaceQuery}
                  onChange={(e) => setWorkspaceQuery(e.target.value)}
                  placeholder="Search keywords, theorems, formulas, or chat topics..."
                  className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                />
              </div>
              <button
                type="submit"
                disabled={searchingWorkspace || !workspaceQuery.trim()}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {searchingWorkspace ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {!searchResults ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                  Enter a query above to search all conversations, uploaded PDFs/notes, and saved Study Notes.
                </p>
              ) : searchResults.messages.length === 0 &&
                searchResults.documents.length === 0 &&
                searchResults.notes.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                  No matches found for &quot;{searchResults.query}&quot;.
                </p>
              ) : (
                <>
                  {searchResults.messages.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA]">
                        Chat Conversations ({searchResults.messages.length})
                      </h4>
                      <div className="space-y-1.5">
                        {searchResults.messages.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              onSelectSession(m.session_id);
                              setSearchOpen(false);
                            }}
                            className="w-full text-left rounded-lg border border-slate-200 dark:border-[#241E3A] hover:border-[#7C3AED] bg-slate-50/70 dark:bg-[#141122] p-3 transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {m.session_title} ·{' '}
                              <span className="font-normal text-slate-500">
                                {m.role} · {new Date(m.created_at).toLocaleDateString()}
                              </span>
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                              {m.snippet}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.documents.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Course Material Passages ({searchResults.documents.length})
                      </h4>
                      <div className="space-y-1.5">
                        {searchResults.documents.map((d) => (
                          <div
                            key={d.id}
                            className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {d.document_name} · Page {d.page_number} · {d.section_name}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                              {d.snippet}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.notes.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Study Notes ({searchResults.notes.length})
                      </h4>
                      <div className="space-y-1.5">
                        {searchResults.notes.map((n) => (
                          <div
                            key={n.id}
                            className="rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50/70 dark:bg-[#141122] p-3"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {n.title} · {n.subject}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                              {n.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <SummaryExportModal
        open={summaryOpen}
        title="Conversation Summary & Study Notes"
        summary={summaryData}
        loading={summaryLoading}
        error={summaryError}
        xpAwarded={summaryXp}
        sourceType="session_summary"
        sourceId={activeSessionId}
        onClose={() => setSummaryOpen(false)}
        onSavedToNotes={() => {
          void onStatsRefresh();
        }}
      />
    </div>
  );
};

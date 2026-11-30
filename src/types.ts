export type FileType =
  | 'pdf'
  | 'docx'
  | 'txt'
  | 'md'
  | 'pptx'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp';

export type ChunkingStrategy = 'section_aware' | 'recursive' | 'fixed';

export type ChatMode = 'open_ai' | 'course_rag';

export type VarkStyle =
  | 'balanced'
  | 'visual'
  | 'auditory'
  | 'reading'
  | 'kinesthetic'
  | 'all'
  | 'adaptive';

export type StudyMode =
  | 'standard'
  | 'simple'
  | 'detailed'
  | 'bullets'
  | 'exam'
  | 'definition'
  | 'summary'
  | 'keypoints';

export type MasteryStatus = 'not_started' | 'learning' | 'practicing' | 'mastered';

export type MessageFeedback = 'like' | 'dislike' | null;

export type ResponseSpeed = 'fast' | 'balanced' | 'deep';

export type ProgressRange = 'daily' | 'weekly' | 'monthly' | 'all';

export type StudyActivityType =
  | 'topic_complete'
  | 'note_studied'
  | 'quiz_complete'
  | 'quiz_bonus_80'
  | 'practical_exercise'
  | 'revision_session'
  | 'daily_goal';

export interface XpConfig {
  topicComplete: number;
  noteStudied: number;
  quizComplete: number;
  quizBonus80: number;
  practicalExercise: number;
  revisionSession: number;
  dailyGoal: number;
  dailyTargetXp: number;
  dailyTargetMinutes: number;
}

export interface StudyActivityRecord {
  id: string;
  activity_type: StudyActivityType;
  dedupe_key: string | null;
  topic: string;
  subject: string;
  xp_awarded: number;
  minutes_spent: number;
  vark_mode: VarkStyle;
  created_at: string;
}

export interface QuizAttemptRecord {
  id: string;
  topic: string;
  subject: string;
  score_percent: number;
  correct_count: number;
  total_count: number;
  xp_awarded: number;
  created_at: string;
}

export interface StudyNoteRecord {
  id: string;
  title: string;
  subject: string;
  content: string;
  source_type: 'manual' | 'chat_message' | 'document_summary' | 'session_summary';
  source_id: string | null;
  tags: string[];
  studied_count: number;
  created_at: string;
  updated_at: string;
}

export interface VarkScores {
  visual: number;
  auditory: number;
  reading: number;
  kinesthetic: number;
}

export interface VarkProfileRecord {
  scores: VarkScores;
  questionnaireCompleted: boolean;
  recommendedMode: VarkStyle;
  recommendationReason: string;
  updatedAt: string;
}

export interface ProgressLevelInfo {
  level: number;
  title: string;
  currentXp: number;
  minXpForLevel: number;
  nextLevelXp: number | null;
  nextLevelTitle: string | null;
  progressPercent: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
  target: number;
}

export interface SubjectPerformanceMetric {
  subject: string;
  mastery: number;
  quizAccuracy: number | null;
  topicsCount: number;
  studyMinutes: number;
  xpEarned: number;
}

export interface ProgressDashboardData {
  range: ProgressRange;
  cumulativeXp: number;
  level: ProgressLevelInfo;
  xpConfig: XpConfig;
  metrics: {
    totalStudyMinutes: number;
    topicsCompleted: number;
    notesStudied: number;
    quizzesAttempted: number;
    quizAccuracy: number;
    conceptsMastered: number;
    practicalExercisesCompleted: number;
    dailyStreak: number;
    weeklyImprovementPct: number;
  };
  subjectPerformance: SubjectPerformanceMetric[];
  dailyGoal: {
    todayXp: number;
    targetXp: number;
    todayMinutes: number;
    targetMinutes: number;
    percent: number;
    completedToday: boolean;
  };
  timeSeries: Array<{
    label: string;
    dateKey: string;
    xp: number;
    cumulativeXp: number;
    studyMinutes: number;
    activitiesCount: number;
  }>;
  varkActivityCounts: {
    visual: number;
    auditory: number;
    reading: number;
    kinesthetic: number;
    all: number;
    adaptive: number;
  };
  varkProfile: VarkProfileRecord;
  quizHistory: QuizAttemptRecord[];
  calendarHeatmap: Array<{
    date: string;
    count: number;
    xp: number;
    minutes: number;
    intensity: 0 | 1 | 2 | 3 | 4;
  }>;
  badges: AchievementBadge[];
  recentActivities: StudyActivityRecord[];
}

export interface AiPerformanceAnalysis {
  summary: string;
  weakSubjects: string[];
  revisionTopics: string[];
  quizTrendSummary: string;
  topFormats: string[];
  recommendedActivities: Array<{
    title: string;
    reason: string;
    suggestedMode: VarkStyle;
  }>;
  dailyTargetSuggestion: string;
  generatedAt: string;
}

export interface PracticalExercisePayload {
  id: string;
  title: string;
  subject: string;
  exerciseType: 'coding' | 'scenario' | 'simulation';
  language: 'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario';
  scenarioContext: string;
  instructions: string[];
  starterCode: string;
  expectedBehavior: string;
  hints: string[];
  simulationParams?: Array<{
    name: string;
    label: string;
    min: number;
    max: number;
    defaultValue: number;
    unit: string;
  }>;
}

export interface PracticalEvaluationResult {
  passed: boolean;
  scorePercent: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  nextStep: string;
}

export interface StructuredSummaryPayload {
  title: string;
  tldr: string;
  keyConcepts: string[];
  definitions: Array<{ term: string; definition: string }>;
  formulas: string[];
  comparisonTableMarkdown: string;
  examQuestions: string[];
  podcastScript: string;
  mermaidDiagram: string;
  markdownSummary: string;
}

export interface UnifiedSearchResults {
  query: string;
  messages: Array<{
    id: string;
    session_id: string;
    session_title: string;
    role: string;
    snippet: string;
    vark_style: VarkStyle;
    created_at: string;
  }>;
  documents: Array<{
    id: string;
    document_id: string;
    document_name: string;
    page_number: number;
    section_name: string;
    snippet: string;
  }>;
  notes: StudyNoteRecord[];
}

export type NavTab =
  | 'dashboard'
  | 'chat'
  | 'subjects'
  | 'vark'
  | 'library'
  | 'planner'
  | 'aitools'
  | 'knowledge'
  | 'algolab'
  | 'agents'
  | 'progress'
  | 'cse276'
  | 'records'
  | 'pipeline'
  | 'experiments'
  | 'settings';

export interface AppSettings {
  llmModel: string;
  embeddingModel: string;
  topK: number;
  similarityThreshold: number;
  chunkSize: number;
  chunkOverlap: number;
  chunkingStrategy: ChunkingStrategy;
  theme: 'light' | 'dark';
  memoryEnabled: boolean;
}

export interface DocumentRecord {
  id: string;
  filename: string;
  original_filename: string;
  file_hash: string;
  file_type: FileType;
  file_size: number;
  upload_timestamp: string;
  processing_status: 'indexed' | 'processing' | 'failed';
  total_pages: number;
  total_chunks: number;
  storage_path: string;
}

export interface DocumentChunkPreview {
  id: string;
  document_id: string;
  document_name: string;
  chunk_index: number;
  chunk_text: string;
  page_number: number;
  section_name: string;
  created_at: string;
}

export interface CitationRecord {
  id: string;
  message_id: string;
  document_id: string;
  document_name: string;
  chunk_id: string;
  page_number: number;
  section_name: string;
  similarity_score: number;
  supporting_text: string;
}

export interface VideoLectureRecord {
  id: string;
  message_id: string;
  title: string;
  url: string;
  source: string;
  vark_tip: string;
  vark_style: VarkStyle;
  created_at: string;
}

export interface ChatSessionRecord {
  id: string;
  session_title: string;
  study_mode: StudyMode;
  chat_mode: ChatMode;
  vark_style: VarkStyle;
  language: string;
  created_at: string;
  updated_at: string;
  message_count?: number;
  last_message?: string;
}

export interface ChatMessageRecord {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  message: string;
  answerable: boolean;
  confidence: 'high' | 'medium' | 'low' | 'refused';
  study_mode: StudyMode;
  chat_mode: ChatMode;
  vark_style: VarkStyle;
  adaptive_reason?: string;
  language: string;
  retrieval_latency_ms: number;
  generation_latency_ms: number;
  feedback?: MessageFeedback;
  attachment_names?: string[];
  created_at: string;
  citations: CitationRecord[];
  video_lectures: VideoLectureRecord[];
}

export interface LearningRecordEntry {
  id: string;
  session_id: string;
  session_title: string;
  message_id: string;
  topic: string;
  chat_mode: ChatMode;
  vark_style: VarkStyle;
  study_mode: StudyMode;
  language: string;
  answerable: boolean;
  citation_count: number;
  video_count: number;
  created_at: string;
}

export interface LearningRecordSummary {
  totalTopicsStudied: number;
  openAiSessionsCount: number;
  courseRagCount: number;
  totalVideosRecommended: number;
  varkBreakdown: Record<VarkStyle, number>;
  languagesUsed: Array<{ language: string; count: number }>;
  records: LearningRecordEntry[];
}

export interface ConversationMemoryRecord {
  id: string;
  session_id: string;
  fact_type: 'profile' | 'goal' | 'preference' | 'study_fact';
  key_topic: string;
  memory_text: string;
  created_at: string;
}

export interface KnowledgeNodeRecord {
  id: string;
  label: string;
  domain: string;
  mastery_score: number;
  status: MasteryStatus;
  interactions_count: number;
  source_type: string;
  last_studied_at: string;
  created_at: string;
}

export interface KnowledgeEdgeRecord {
  id: string;
  source_id: string;
  target_id: string;
  relation: string;
  created_at: string;
}

export interface KnowledgeGraphPayload {
  nodes: KnowledgeNodeRecord[];
  edges: KnowledgeEdgeRecord[];
}

export interface AiQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiFlashcard {
  front: string;
  back: string;
  hint: string;
}

export interface AiStudyPlanDay {
  day: number;
  focusTopic: string;
  varkActivity: string;
  durationMinutes: number;
  checkpoint: string;
}

export interface AiStudyPlan {
  goal: string;
  overview: string;
  days: AiStudyPlanDay[];
}

export interface IntegrationWebhookConfig {
  webhookUrl: string;
  autoSyncOnStudy: boolean;
  lastSyncedAt: string | null;
  lastStatus: string | null;
}

export interface PipelineStageMetric {
  stage: string;
  status: 'ready' | 'active' | 'idle' | 'error';
  detail: string;
  lastUpdated: string;
}

export interface PipelineStats {
  totalDocuments: number;
  totalPages: number;
  totalChunks: number;
  totalEmbeddings: number;
  totalSessions: number;
  totalQuestions: number;
  answeredQuestions: number;
  refusedQuestions: number;
  avgRetrievalLatencyMs: number;
  avgGenerationLatencyMs: number;
  lastRetrievalLatencyMs: number;
  lastGenerationLatencyMs: number;
  mostRecentDocument: DocumentRecord | null;
  stages: PipelineStageMetric[];
}

export interface RecentActivityItem {
  id: string;
  session_id: string;
  session_title: string;
  role: string;
  message: string;
  answerable: boolean;
  created_at: string;
}

export interface ExperimentSummary {
  runId: string;
  createdAt: string;
  configs: Array<{
    strategyName: string;
    chunkSize: number;
    chunkOverlap: number;
    totalChunks: number;
    avgRetrievalRelevance: number;
    answerAccuracy: number;
    citationAccuracy: number;
    groundedness: number;
    refusalAccuracy: number;
    avgLatencyMs: number;
  }>;
  confusionMatrix: {
    truePositive: number;
    trueNegative: number;
    falsePositive: number;
    falseNegative: number;
  };
  results: Array<{
    id: string;
    run_id: string;
    strategy_name: string;
    chunk_size: number;
    chunk_overlap: number;
    question: string;
    category: string;
    expected_answerable: boolean;
    answerable: boolean;
    retrieval_relevance: number;
    citation_accuracy: number;
    groundedness: number;
    latency_ms: number;
    generated_answer: string;
    created_at: string;
  }>;
}

// =========================================================================
// CSE276 AI Algorithms, Reasoning, Multi-Agent & ML/DL Types
// =========================================================================

export type SearchAlgorithmId = 'bfs' | 'dfs' | 'best_first' | 'astar' | 'hill_climbing';

export interface SearchGraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
  heuristic: number;
  difficulty?: number;
  mastery?: number;
  estimatedMinutes?: number;
}

export interface SearchGraphEdge {
  from: string;
  to: string;
  cost: number;
}

export interface SearchGraphDefinition {
  nodes: SearchGraphNode[];
  edges: SearchGraphEdge[];
  directed?: boolean;
}

export interface SearchStepSnapshot {
  step: number;
  currentNode: string;
  currentLabel: string;
  frontier: Array<{ id: string; label: string; g: number; h: number; f: number }>;
  visited: string[];
  gScore: Record<string, number>;
  fScore: Record<string, number>;
  explanation: string;
}

export interface SearchExecutionResult {
  algorithm: SearchAlgorithmId;
  algorithmName: string;
  found: boolean;
  startNode: string;
  goalNode: string;
  visitedOrder: string[];
  solutionPath: string[];
  solutionLabels: string[];
  totalCost: number;
  nodesExpanded: number;
  executionTimeMs: number;
  admissibleHeuristic: boolean;
  optimalGuaranteed: boolean;
  frontierType:
    | 'FIFO Queue'
    | 'LIFO Stack'
    | 'Priority Queue (h)'
    | 'Priority Queue (f=g+h)'
    | 'Local Best Neighbor';
  steps: SearchStepSnapshot[];
  notes: string;
  runtime: 'typescript' | 'python_fastapi';
}

export interface SearchComparisonRow {
  algorithm: SearchAlgorithmId;
  name: string;
  found: boolean;
  nodesExpanded: number;
  pathLength: number;
  totalCost: number;
  executionTimeMs: number;
  optimalGuaranteed: boolean;
  timeComplexity: string;
  spaceComplexity: string;
}

export interface HillClimbingScheduleItem {
  day: number;
  topic: string;
  subject: string;
  hours: number;
  difficulty: number;
  mastery: number;
  examDaysLeft: number;
  action: string;
}

export interface HillClimbingScheduleResult {
  initialScore: number;
  optimizedScore: number;
  iterations: number;
  scoreHistory: Array<{ iteration: number; score: number }>;
  schedule: HillClimbingScheduleItem[];
  explanation: string;
}

export interface TopicFrameRecord {
  id: string;
  topic: string;
  subject: string;
  unit: string;
  difficulty: number;
  prerequisites: string[];
  estimatedMinutes: number;
  learningResources: string[];
  masteryLevel: number;
  semanticRelations: Array<{ relation: string; target: string }>;
}

export interface ExpertRuleEvaluation {
  ruleId: string;
  condition: string;
  action: string;
  triggered: boolean;
  reason: string;
  priority: number;
  recommendedActionType: 'basics' | 'advanced' | 'revision' | 'prerequisite' | 'exam_focus';
  targetTopics: string[];
}

export interface PropositionalLogicResult {
  formula: string;
  variables: string[];
  rows: Array<{
    values: Record<string, boolean>;
    result: boolean;
  }>;
  classification: 'Tautology' | 'Contradiction' | 'Contingency';
  trueCount: number;
  totalRows: number;
}

export interface FolInferenceResult {
  facts: string[];
  rules: string[];
  query: string;
  entailed: boolean;
  derivedFacts: string[];
  proofTrace: string[];
}

export interface BayesMasteryResult {
  topic: string;
  priorMastery: number;
  likelihoodGivenMastery: number;
  likelihoodGivenNonMastery: number;
  evidenceProbability: number;
  posteriorMastery: number;
  deltaPercent: number;
  calibrationNote: string;
  steps: string[];
}

export type AgentArchitectureType =
  | 'simple_reflex'
  | 'model_based_reflex'
  | 'goal_based'
  | 'utility_based'
  | 'learning_agent';

export interface MultiAgentTraceResult {
  request: string;
  intent: string;
  coordinatorDecision: string;
  activeAgents: Array<{
    agentName: string;
    role: string;
    inputSummary: string;
    outputSummary: string;
    executionTimeMs: number;
  }>;
  peas: {
    performanceMeasure: string[];
    environment: string[];
    actuators: string[];
    sensors: string[];
  };
  finalResponse: string;
  recommendations: ExpertRuleEvaluation[];
}

export interface AgentArchitectureSimulation {
  architecture: AgentArchitectureType;
  percepts: Record<string, number | string | boolean>;
  internalState?: Record<string, unknown>;
  chosenAction: string;
  utilityBreakdown?: Array<{
    action: string;
    utility: number;
    masteryGain: number;
    effortCost: number;
  }>;
  qUpdateNote?: string;
  reasoningSteps: string[];
}

export interface SupervisedMlResult {
  modelName: string;
  dataSource: 'real_student_data' | 'synthetic_demonstration';
  sampleCount: number;
  features: string[];
  coefficients: Record<string, number>;
  intercept: number;
  metrics: {
    r2: number;
    mae: number;
    rmse: number;
  };
  prediction: number;
  shapContributions: Array<{
    feature: string;
    value: number;
    baselineMean: number;
    shapValue: number;
  }>;
  limitations: string;
  runtime: 'typescript' | 'python_fastapi';
}

export interface KMeansClusterResult {
  k: number;
  dataSource: 'real_student_data' | 'synthetic_demonstration';
  iterations: number;
  inertia: number;
  clusters: Array<{
    clusterId: number;
    label: string;
    centroid: { mastery: number; studyMinutes: number; quizAccuracy: number };
    members: Array<{
      name: string;
      mastery: number;
      studyMinutes: number;
      quizAccuracy: number;
    }>;
  }>;
  runtime: 'typescript' | 'python_fastapi';
}

export interface QLearningResult {
  states: string[];
  actions: string[];
  episodes: number;
  alpha: number;
  gamma: number;
  epsilon: number;
  qTable: Array<{
    state: string;
    values: Record<string, number>;
    bestAction: string;
  }>;
  rewardHistory: Array<{ episode: number; totalReward: number; avgReward: number }>;
  policySummary: string;
}

export interface DeepLearningMlpResult {
  architecture: string;
  activation: 'relu' | 'tanh' | 'sigmoid';
  epochs: number;
  learningRate: number;
  dataSource: 'synthetic_demonstration' | 'hybrid';
  sampleCount: number;
  finalLoss: number;
  validationMae: number;
  prediction: number;
  lossHistory: Array<{ epoch: number; loss: number }>;
  layerActivations: Array<{ layerName: string; values: number[] }>;
  limitations: string;
  runtime: 'typescript' | 'python_fastapi';
}

export type PromptTechniqueId =
  | 'zero_shot'
  | 'few_shot'
  | 'role_based'
  | 'context_rag'
  | 'structured_json'
  | 'task_decomposition';

export interface PromptComparisonResult {
  technique: PromptTechniqueId;
  label: string;
  constructedPrompt: string;
  output: string;
  latencyMs: number;
  grounded: boolean;
}


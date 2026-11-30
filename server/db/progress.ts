import crypto from 'crypto';
import {
  AchievementBadge,
  KnowledgeNodeRecord,
  ProgressDashboardData,
  ProgressLevelInfo,
  ProgressRange,
  QuizAttemptRecord,
  StudyActivityRecord,
  StudyActivityType,
  StudyNoteRecord,
  SubjectPerformanceMetric,
  VarkProfileRecord,
  VarkScores,
  VarkStyle,
  XpConfig,
} from '../types.js';
import {
  deriveMasteryStatus,
  getDb,
  getKnowledgeGraph,
  getLearningRecordSummary,
  persistDb,
  queryAll,
  queryOne,
  upsertKnowledgeNode,
} from './database.js';

export const DEFAULT_XP_CONFIG: XpConfig = {
  topicComplete: 20,
  noteStudied: 10,
  quizComplete: 25,
  quizBonus80: 15,
  practicalExercise: 30,
  revisionSession: 15,
  dailyGoal: 50,
  dailyTargetXp: 60,
  dailyTargetMinutes: 30,
};

export const LEVEL_TIERS: Array<{ level: number; title: string; minXp: number }> = [
  { level: 1, title: 'Beginner', minXp: 0 },
  { level: 2, title: 'Explorer', minXp: 100 },
  { level: 3, title: 'Active Learner', minXp: 250 },
  { level: 4, title: 'Knowledge Seeker', minXp: 500 },
  { level: 5, title: 'Advanced Learner', minXp: 900 },
  { level: 6, title: 'Scholar', minXp: 1400 },
  { level: 7, title: 'Master Learner', minXp: 2000 },
];

export function calculateLevelInfo(totalXp: number): ProgressLevelInfo {
  const safeXp = Math.max(0, Math.round(totalXp));
  let currentTier = LEVEL_TIERS[0];
  let nextTier: (typeof LEVEL_TIERS)[number] | null = LEVEL_TIERS[1];

  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (safeXp >= LEVEL_TIERS[i].minXp) {
      currentTier = LEVEL_TIERS[i];
      nextTier = LEVEL_TIERS[i + 1] ?? null;
    }
  }

  const progressPercent = nextTier
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((safeXp - currentTier.minXp) / (nextTier.minXp - currentTier.minXp)) * 100
          )
        )
      )
    : 100;

  return {
    level: currentTier.level,
    title: currentTier.title,
    currentXp: safeXp,
    minXpForLevel: currentTier.minXp,
    nextLevelXp: nextTier ? nextTier.minXp : null,
    nextLevelTitle: nextTier ? nextTier.title : null,
    progressPercent,
  };
}

function getLocalDateKey(isoOrDate: Date | string = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getXpConfig(userId: string): Promise<XpConfig> {
  const db = await getDb();
  const row = queryOne<{ config_json: string }>(
    db,
    'SELECT config_json FROM xp_configs WHERE user_id = ?',
    [userId]
  );
  if (!row) return { ...DEFAULT_XP_CONFIG };
  try {
    const parsed = JSON.parse(row.config_json) as Partial<XpConfig>;
    return {
      topicComplete: clampInt(parsed.topicComplete, 5, 200, DEFAULT_XP_CONFIG.topicComplete),
      noteStudied: clampInt(parsed.noteStudied, 5, 200, DEFAULT_XP_CONFIG.noteStudied),
      quizComplete: clampInt(parsed.quizComplete, 5, 200, DEFAULT_XP_CONFIG.quizComplete),
      quizBonus80: clampInt(parsed.quizBonus80, 0, 200, DEFAULT_XP_CONFIG.quizBonus80),
      practicalExercise: clampInt(
        parsed.practicalExercise,
        5,
        250,
        DEFAULT_XP_CONFIG.practicalExercise
      ),
      revisionSession: clampInt(
        parsed.revisionSession,
        5,
        200,
        DEFAULT_XP_CONFIG.revisionSession
      ),
      dailyGoal: clampInt(parsed.dailyGoal, 10, 300, DEFAULT_XP_CONFIG.dailyGoal),
      dailyTargetXp: clampInt(parsed.dailyTargetXp, 20, 500, DEFAULT_XP_CONFIG.dailyTargetXp),
      dailyTargetMinutes: clampInt(
        parsed.dailyTargetMinutes,
        10,
        360,
        DEFAULT_XP_CONFIG.dailyTargetMinutes
      ),
    };
  } catch {
    return { ...DEFAULT_XP_CONFIG };
  }
}

export async function updateXpConfig(
  userId: string,
  partial: Partial<XpConfig>
): Promise<XpConfig> {
  const db = await getDb();
  const current = await getXpConfig(userId);
  const next: XpConfig = {
    topicComplete: clampInt(partial.topicComplete, 5, 200, current.topicComplete),
    noteStudied: clampInt(partial.noteStudied, 5, 200, current.noteStudied),
    quizComplete: clampInt(partial.quizComplete, 5, 200, current.quizComplete),
    quizBonus80: clampInt(partial.quizBonus80, 0, 200, current.quizBonus80),
    practicalExercise: clampInt(
      partial.practicalExercise,
      5,
      250,
      current.practicalExercise
    ),
    revisionSession: clampInt(partial.revisionSession, 5, 200, current.revisionSession),
    dailyGoal: clampInt(partial.dailyGoal, 10, 300, current.dailyGoal),
    dailyTargetXp: clampInt(partial.dailyTargetXp, 20, 500, current.dailyTargetXp),
    dailyTargetMinutes: clampInt(
      partial.dailyTargetMinutes,
      10,
      360,
      current.dailyTargetMinutes
    ),
  };
  db.run(
    `INSERT INTO xp_configs (user_id, config_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`,
    [userId, JSON.stringify(next), new Date().toISOString()]
  );
  persistDb();
  return next;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function getXpRewardForType(cfg: XpConfig, type: StudyActivityType): number {
  switch (type) {
    case 'topic_complete':
      return cfg.topicComplete;
    case 'note_studied':
      return cfg.noteStudied;
    case 'quiz_complete':
      return cfg.quizComplete;
    case 'quiz_bonus_80':
      return cfg.quizBonus80;
    case 'practical_exercise':
      return cfg.practicalExercise;
    case 'revision_session':
      return cfg.revisionSession;
    case 'daily_goal':
      return cfg.dailyGoal;
  }
}

function buildDedupeKey(
  activityType: StudyActivityType,
  topic: string,
  entityId?: string,
  dateKey = getLocalDateKey()
): string | null {
  const normTopic = topic.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
  const normEntity = entityId?.trim().toLowerCase();
  switch (activityType) {
    case 'topic_complete':
      return `topic:${normEntity || normTopic}`;
    case 'note_studied':
      return `note:${normEntity || normTopic}:${dateKey}`;
    case 'practical_exercise':
      return `exercise:${normEntity || normTopic}`;
    case 'revision_session':
      return `revision:${normEntity || normTopic}:${dateKey}`;
    case 'daily_goal':
      return `daily_goal:${dateKey}`;
    case 'quiz_complete':
    case 'quiz_bonus_80':
      return normEntity ? `${activityType}:${normEntity}` : null;
  }
}

export async function recordStudyActivity(
  userId: string,
  params: {
    activityType: StudyActivityType;
    topic: string;
    subject?: string;
    minutesSpent?: number;
    varkMode?: VarkStyle;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<{
  activity: StudyActivityRecord | null;
  xpAwarded: number;
  duplicatePrevented: boolean;
  dailyGoalCompletedNow: boolean;
  totalXp: number;
  level: ProgressLevelInfo;
}> {
  const db = await getDb();
  const cfg = await getXpConfig(userId);
  const topicClean = params.topic.trim().slice(0, 100) || 'Study Topic';
  const subjectClean = (params.subject || 'General').trim().slice(0, 60) || 'General';
  const nowIso = new Date().toISOString();
  const todayKey = getLocalDateKey(nowIso);
  const dedupeKey = buildDedupeKey(
    params.activityType,
    topicClean,
    params.entityId,
    todayKey
  );

  const prevTotalRow = queryOne<{ total: number }>(
    db,
    'SELECT COALESCE(SUM(xp_awarded), 0) AS total FROM study_activities WHERE user_id = ?',
    [userId]
  );
  const prevTotalXp = Number(prevTotalRow?.total ?? 0);

  if (dedupeKey) {
    const existing = queryOne<{ id: string }>(
      db,
      'SELECT id FROM study_activities WHERE user_id = ? AND dedupe_key = ?',
      [userId, dedupeKey]
    );
    if (existing) {
      return {
        activity: null,
        xpAwarded: 0,
        duplicatePrevented: true,
        dailyGoalCompletedNow: false,
        totalXp: prevTotalXp,
        level: calculateLevelInfo(prevTotalXp),
      };
    }
  }

  const baseXp = getXpRewardForType(cfg, params.activityType);
  const minutes = Math.max(0, Math.min(240, Math.round(params.minutesSpent ?? 0)));
  const record: StudyActivityRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    activity_type: params.activityType,
    dedupe_key: dedupeKey,
    topic: topicClean,
    subject: subjectClean,
    xp_awarded: baseXp,
    minutes_spent: minutes,
    vark_mode: params.varkMode ?? 'balanced',
    metadata_json: JSON.stringify(params.metadata ?? {}),
    created_at: nowIso,
  };

  db.run(
    `INSERT INTO study_activities (
      id, user_id, activity_type, dedupe_key, topic, subject, xp_awarded, minutes_spent, vark_mode, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      userId,
      record.activity_type,
      record.dedupe_key,
      record.topic,
      record.subject,
      record.xp_awarded,
      record.minutes_spent,
      record.vark_mode,
      record.metadata_json ?? '{}',
      record.created_at,
    ]
  );

  let awardedTotal = baseXp;
  let dailyGoalCompletedNow = false;

  // Check if today's daily study goal was newly crossed (once per day)
  if (params.activityType !== 'daily_goal') {
    const dailyKey = `daily_goal:${todayKey}`;
    const alreadyDaily = queryOne<{ id: string }>(
      db,
      'SELECT id FROM study_activities WHERE user_id = ? AND dedupe_key = ?',
      [userId, dailyKey]
    );

    if (!alreadyDaily) {
      const allActivitiesToday = queryAll<{
        xp_awarded: number;
        minutes_spent: number;
        created_at: string;
      }>(
        db,
        'SELECT xp_awarded, minutes_spent, created_at FROM study_activities WHERE user_id = ?',
        [userId]
      ).filter((a) => getLocalDateKey(a.created_at) === todayKey);

      const todayXp = allActivitiesToday.reduce((sum, a) => sum + a.xp_awarded, 0);
      const todayMinutes = allActivitiesToday.reduce((sum, a) => sum + a.minutes_spent, 0);

      if (todayXp >= cfg.dailyTargetXp || todayMinutes >= cfg.dailyTargetMinutes) {
        const bonusRecord: StudyActivityRecord = {
          id: crypto.randomUUID(),
          user_id: userId,
          activity_type: 'daily_goal',
          dedupe_key: dailyKey,
          topic: 'Daily Study Goal',
          subject: 'Consistency',
          xp_awarded: cfg.dailyGoal,
          minutes_spent: 0,
          vark_mode: 'balanced',
          metadata_json: JSON.stringify({ todayXp, todayMinutes }),
          created_at: new Date().toISOString(),
        };
        db.run(
          `INSERT INTO study_activities (
            id, user_id, activity_type, dedupe_key, topic, subject, xp_awarded, minutes_spent, vark_mode, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            bonusRecord.id,
            userId,
            bonusRecord.activity_type,
            bonusRecord.dedupe_key,
            bonusRecord.topic,
            bonusRecord.subject,
            bonusRecord.xp_awarded,
            0,
            bonusRecord.vark_mode,
            bonusRecord.metadata_json ?? '{}',
            bonusRecord.created_at,
          ]
        );
        awardedTotal += cfg.dailyGoal;
        dailyGoalCompletedNow = true;
      }
    }
  }

  persistDb();
  const nextTotalXp = prevTotalXp + awardedTotal;
  return {
    activity: record,
    xpAwarded: awardedTotal,
    duplicatePrevented: false,
    dailyGoalCompletedNow,
    totalXp: nextTotalXp,
    level: calculateLevelInfo(nextTotalXp),
  };
}

export async function recordQuizCompletion(
  userId: string,
  params: {
    topic: string;
    subject?: string;
    scorePercent: number;
    correctCount?: number;
    totalCount?: number;
    minutesSpent?: number;
  }
): Promise<{
  attempt: QuizAttemptRecord;
  node: KnowledgeNodeRecord | null;
  xpAwarded: number;
  bonusAwarded: boolean;
  dailyGoalCompletedNow: boolean;
  totalXp: number;
  level: ProgressLevelInfo;
}> {
  const db = await getDb();
  const cleanTopic = params.topic.trim().slice(0, 80) || 'Practice Quiz';
  const cleanSubject = (params.subject || 'General').trim().slice(0, 60) || 'General';
  const scorePercent = Math.max(0, Math.min(100, Math.round(params.scorePercent)));
  const totalCount = Math.max(1, Math.round(params.totalCount ?? 5));
  const correctCount = Math.max(
    0,
    Math.min(
      totalCount,
      Math.round(params.correctCount ?? Math.round((scorePercent / 100) * totalCount))
    )
  );
  const attemptId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  // Mastery genuinely reflects assessment accuracy: rises on strong scores, drops on weak scores
  const existingNode = queryOne<KnowledgeNodeRecord>(
    db,
    'SELECT * FROM knowledge_nodes WHERE user_id = ? AND LOWER(label) = LOWER(?)',
    [userId, cleanTopic]
  );

  let masteryDelta = 0;
  if (scorePercent >= 85) masteryDelta = 22;
  else if (scorePercent >= 70) masteryDelta = 14;
  else if (scorePercent >= 55) masteryDelta = 5;
  else if (scorePercent >= 35) masteryDelta = -8;
  else masteryDelta = -14;

  let node: KnowledgeNodeRecord | null = null;
  if (existingNode) {
    const nextScore = Math.max(5, Math.min(100, existingNode.mastery_score + masteryDelta));
    const nextStatus = deriveMasteryStatus(nextScore);
    const nextDomain =
      cleanSubject !== 'General' ? cleanSubject : existingNode.domain;
    db.run(
      `UPDATE knowledge_nodes
       SET domain = ?, mastery_score = ?, status = ?, interactions_count = ?, last_studied_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        nextDomain,
        nextScore,
        nextStatus,
        existingNode.interactions_count + 1,
        nowIso,
        existingNode.id,
        userId,
      ]
    );
    persistDb();
    node = queryOne<KnowledgeNodeRecord>(
      db,
      'SELECT * FROM knowledge_nodes WHERE id = ? AND user_id = ?',
      [existingNode.id, userId]
    );
  } else {
    node = await upsertKnowledgeNode(userId, {
      label: cleanTopic,
      domain: cleanSubject,
      initialScore: Math.max(10, Math.min(95, Math.round(scorePercent * 0.85))),
      scoreDelta: 0,
      sourceType: 'quiz',
    });
  }

  const baseRes = await recordStudyActivity(userId, {
    activityType: 'quiz_complete',
    topic: cleanTopic,
    subject: cleanSubject,
    minutesSpent: params.minutesSpent ?? Math.max(4, totalCount * 2),
    varkMode: 'kinesthetic',
    entityId: attemptId,
    metadata: { scorePercent, correctCount, totalCount },
  });

  let xpEarned = baseRes.xpAwarded;
  let bonusAwarded = false;
  let dailyGoalCompletedNow = baseRes.dailyGoalCompletedNow;
  let totalXp = baseRes.totalXp;
  let level = baseRes.level;

  if (scorePercent > 80) {
    const bonusRes = await recordStudyActivity(userId, {
      activityType: 'quiz_bonus_80',
      topic: `${cleanTopic} (>80% Score)`,
      subject: cleanSubject,
      minutesSpent: 0,
      varkMode: 'kinesthetic',
      entityId: attemptId,
      metadata: { scorePercent },
    });
    xpEarned += bonusRes.xpAwarded;
    bonusAwarded = bonusRes.xpAwarded > 0;
    dailyGoalCompletedNow = dailyGoalCompletedNow || bonusRes.dailyGoalCompletedNow;
    totalXp = bonusRes.totalXp;
    level = bonusRes.level;
  }

  const attempt: QuizAttemptRecord = {
    id: attemptId,
    user_id: userId,
    topic: cleanTopic,
    subject: cleanSubject,
    score_percent: scorePercent,
    correct_count: correctCount,
    total_count: totalCount,
    xp_awarded: xpEarned,
    created_at: nowIso,
  };

  db.run(
    `INSERT INTO quiz_attempts (
      id, user_id, topic, subject, score_percent, correct_count, total_count, xp_awarded, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      attempt.id,
      userId,
      attempt.topic,
      attempt.subject,
      attempt.score_percent,
      attempt.correct_count,
      attempt.total_count,
      attempt.xp_awarded,
      attempt.created_at,
    ]
  );
  persistDb();

  return {
    attempt,
    node,
    xpAwarded: xpEarned,
    bonusAwarded,
    dailyGoalCompletedNow,
    totalXp,
    level,
  };
}

// =========================================================================
// VARK Preference Profile & Adaptive Recommendation
// =========================================================================

export async function getVarkProfile(userId: string): Promise<VarkProfileRecord> {
  const db = await getDb();
  const row = queryOne<{
    visual_score: number;
    auditory_score: number;
    reading_score: number;
    kinesthetic_score: number;
    questionnaire_completed: number;
    updated_at: string;
  }>(db, 'SELECT * FROM vark_profiles WHERE user_id = ?', [userId]);

  const scores: VarkScores = row
    ? {
        visual: row.visual_score,
        auditory: row.auditory_score,
        reading: row.reading_score,
        kinesthetic: row.kinesthetic_score,
      }
    : { visual: 25, auditory: 25, reading: 25, kinesthetic: 25 };

  const activities = queryAll<{ vark_mode: string; activity_type: string }>(
    db,
    'SELECT vark_mode, activity_type FROM study_activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
    [userId]
  );
  const quizzes = queryAll<{ score_percent: number }>(
    db,
    'SELECT score_percent FROM quiz_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
    [userId]
  );

  const rec = computeAdaptiveRecommendation(scores, activities, quizzes);

  return {
    scores,
    questionnaireCompleted: row ? row.questionnaire_completed === 1 : false,
    recommendedMode: rec.mode,
    recommendationReason: rec.reason,
    updatedAt: row?.updated_at ?? new Date().toISOString(),
  };
}

export async function saveVarkQuestionnaire(
  userId: string,
  scores: VarkScores,
  answers: Record<string, string> = {}
): Promise<VarkProfileRecord> {
  const db = await getDb();
  const clean: VarkScores = {
    visual: Math.max(0, Math.min(100, Math.round(scores.visual))),
    auditory: Math.max(0, Math.min(100, Math.round(scores.auditory))),
    reading: Math.max(0, Math.min(100, Math.round(scores.reading))),
    kinesthetic: Math.max(0, Math.min(100, Math.round(scores.kinesthetic))),
  };
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO vark_profiles (
      user_id, visual_score, auditory_score, reading_score, kinesthetic_score, questionnaire_completed, answers_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      visual_score = excluded.visual_score,
      auditory_score = excluded.auditory_score,
      reading_score = excluded.reading_score,
      kinesthetic_score = excluded.kinesthetic_score,
      questionnaire_completed = 1,
      answers_json = excluded.answers_json,
      updated_at = excluded.updated_at`,
    [
      userId,
      clean.visual,
      clean.auditory,
      clean.reading,
      clean.kinesthetic,
      JSON.stringify(answers),
      now,
    ]
  );
  persistDb();
  return getVarkProfile(userId);
}

function computeAdaptiveRecommendation(
  scores: VarkScores,
  recentActivities: Array<{ vark_mode: string; activity_type: string }>,
  recentQuizzes: Array<{ score_percent: number }>
): { mode: VarkStyle; reason: string } {
  const avgQuiz =
    recentQuizzes.length > 0
      ? recentQuizzes.reduce((s, q) => s + q.score_percent, 0) / recentQuizzes.length
      : null;

  if (avgQuiz !== null && avgQuiz < 65) {
    return {
      mode: 'kinesthetic',
      reason: `Recent quiz accuracy (${Math.round(avgQuiz)}%) suggests active practice exercises and step-by-step problem traces will strengthen recall.`,
    };
  }

  const modePairs: Array<[VarkStyle, number]> = [
    ['visual', scores.visual],
    ['auditory', scores.auditory],
    ['reading', scores.reading],
    ['kinesthetic', scores.kinesthetic],
  ];
  modePairs.sort((a, b) => b[1] - a[1]);

  const usageCounts: Record<string, number> = {
    visual: 0,
    auditory: 0,
    reading: 0,
    kinesthetic: 0,
  };
  for (const a of recentActivities) {
    if (a.vark_mode in usageCounts) usageCounts[a.vark_mode]++;
  }

  // Encourage multi-modal balance if user heavily over-indexes on one modality
  const topPref = modePairs[0][0];
  const secondPref = modePairs[1][0];
  if (usageCounts[topPref] >= 6 && usageCounts[secondPref] <= 1) {
    return {
      mode: secondPref,
      reason: `Pairing your strong preference with ${secondPref} encoding builds dual-coding memory across formats.`,
    };
  }

  return {
    mode: topPref,
    reason: `Matched to your current learning preference profile and recent activity balance (flexible across all modalities).`,
  };
}

export async function resolveAdaptiveVarkForTurn(
  userId: string,
  question: string,
  requestedVark: VarkStyle
): Promise<{
  effectiveVark: VarkStyle;
  adaptiveReason?: string;
}> {
  if (requestedVark !== 'adaptive') {
    return { effectiveVark: requestedVark };
  }

  const q = question.toLowerCase();
  if (/\b(code|debug|implement|program|build|exercise|lab|practice|simulate|hands[-\s]?on)\b/.test(q)) {
    return {
      effectiveVark: 'kinesthetic',
      adaptiveReason:
        'Auto Adaptive selected Kinesthetic mode because this task involves coding, implementation, or hands-on practice.',
    };
  }
  if (/\b(diagram|flowchart|architecture|mind\s*map|compare|difference between|pipeline|flow|visual)\b/.test(q)) {
    return {
      effectiveVark: 'visual',
      adaptiveReason:
        'Auto Adaptive selected Visual mode to map out relationships, flowcharts, and side-by-side comparisons.',
    };
  }
  if (/\b(summary|summarize|notes|definition|formula|exam|revision|cheat\s*sheet|flashcard)\b/.test(q)) {
    return {
      effectiveVark: 'reading',
      adaptiveReason:
        'Auto Adaptive selected Reading/Writing mode to structure clear definitions, formulas, and revision notes.',
    };
  }
  if (/\b(listen|podcast|explain simply|story|talk me through|mnemonic|viva)\b/.test(q)) {
    return {
      effectiveVark: 'auditory',
      adaptiveReason:
        'Auto Adaptive selected Auditory mode for conversational spoken flow and memorable verbal signposts.',
    };
  }

  const profile = await getVarkProfile(userId);
  const chosen =
    profile.recommendedMode === 'adaptive' || profile.recommendedMode === 'balanced'
      ? 'all'
      : profile.recommendedMode;
  return {
    effectiveVark: chosen,
    adaptiveReason: profile.recommendationReason,
  };
}

// =========================================================================
// Progress Dashboard & Analytics Queries
// =========================================================================

export async function getProgressDashboard(
  userId: string,
  range: ProgressRange = 'weekly'
): Promise<ProgressDashboardData> {
  const db = await getDb();
  const [xpConfig, learningSummary, graph, varkProfile] = await Promise.all([
    getXpConfig(userId),
    getLearningRecordSummary(userId),
    getKnowledgeGraph(userId),
    getVarkProfile(userId),
  ]);

  const activities = queryAll<StudyActivityRecord>(
    db,
    'SELECT * FROM study_activities WHERE user_id = ? ORDER BY created_at ASC',
    [userId]
  );

  const quizHistory = queryAll<QuizAttemptRecord>(
    db,
    'SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    [userId]
  );

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const rangeDays =
    range === 'daily' ? 1 : range === 'weekly' ? 7 : range === 'monthly' ? 30 : 3650;
  const cutoffMs =
    range === 'all' ? 0 : now.getTime() - rangeDays * 24 * 60 * 60 * 1000;

  const inRangeActivities =
    range === 'daily'
      ? activities.filter((a) => getLocalDateKey(a.created_at) === todayKey)
      : activities.filter((a) => new Date(a.created_at).getTime() >= cutoffMs);

  const inRangeQuizzes =
    range === 'daily'
      ? quizHistory.filter((q) => getLocalDateKey(q.created_at) === todayKey)
      : quizHistory.filter((q) => new Date(q.created_at).getTime() >= cutoffMs);

  const cumulativeXp = activities.reduce((sum, a) => sum + a.xp_awarded, 0);
  const level = calculateLevelInfo(cumulativeXp);

  // Core 10 real DB-persisted metrics
  const totalStudyMinutes = inRangeActivities.reduce(
    (sum, a) => sum + a.minutes_spent,
    0
  );
  const topicsCompleted = inRangeActivities.filter(
    (a) => a.activity_type === 'topic_complete'
  ).length;
  const notesStudied = inRangeActivities.filter(
    (a) => a.activity_type === 'note_studied' || a.activity_type === 'revision_session'
  ).length;
  const quizzesAttempted = inRangeQuizzes.length;
  const quizAccuracy =
    inRangeQuizzes.length > 0
      ? Math.round(
          inRangeQuizzes.reduce((s, q) => s + q.score_percent, 0) /
            inRangeQuizzes.length
        )
      : 0;
  const conceptsMastered = graph.nodes.filter(
    (n) => n.status === 'mastered' || n.mastery_score >= 75
  ).length;
  const practicalExercisesCompleted = inRangeActivities.filter(
    (a) => a.activity_type === 'practical_exercise'
  ).length;

  // Streak calculation across all dates with real study activities
  const activeDateSet = new Set(activities.map((a) => getLocalDateKey(a.created_at)));
  let dailyStreak = 0;
  const cursor = new Date(now);
  if (!activeDateSet.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDateSet.has(getLocalDateKey(cursor))) {
    dailyStreak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Weekly improvement %: compare last 7 days XP vs preceding 7 days XP
  const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const fourteenDaysAgo = now.getTime() - 14 * 24 * 60 * 60 * 1000;
  const thisWeekXp = activities
    .filter((a) => new Date(a.created_at).getTime() >= sevenDaysAgo)
    .reduce((s, a) => s + a.xp_awarded, 0);
  const prevWeekXp = activities
    .filter((a) => {
      const t = new Date(a.created_at).getTime();
      return t >= fourteenDaysAgo && t < sevenDaysAgo;
    })
    .reduce((s, a) => s + a.xp_awarded, 0);
  const weeklyImprovementPct =
    prevWeekXp > 0
      ? Math.round(((thisWeekXp - prevWeekXp) / prevWeekXp) * 100)
      : thisWeekXp > 0
        ? 100
        : 0;

  // Daily goal status for today
  const todayActivities = activities.filter(
    (a) => getLocalDateKey(a.created_at) === todayKey
  );
  const todayXp = todayActivities
    .filter((a) => a.activity_type !== 'daily_goal')
    .reduce((s, a) => s + a.xp_awarded, 0);
  const todayMinutes = todayActivities.reduce((s, a) => s + a.minutes_spent, 0);
  const completedToday =
    todayActivities.some((a) => a.activity_type === 'daily_goal') ||
    todayXp >= xpConfig.dailyTargetXp ||
    todayMinutes >= xpConfig.dailyTargetMinutes;
  const goalPct = Math.min(
    100,
    Math.max(
      Math.round((todayXp / Math.max(1, xpConfig.dailyTargetXp)) * 100),
      Math.round((todayMinutes / Math.max(1, xpConfig.dailyTargetMinutes)) * 100)
    )
  );

  // Subject-wise performance combining Knowledge Graph mastery, Quizzes, and Activities
  const subjectMap = new Map<
    string,
    {
      masteryScores: number[];
      quizScores: number[];
      topics: Set<string>;
      minutes: number;
      xp: number;
    }
  >();
  const ensureSubject = (raw: string) => {
    const key = (raw || 'General').trim() || 'General';
    let entry = subjectMap.get(key);
    if (!entry) {
      entry = {
        masteryScores: [],
        quizScores: [],
        topics: new Set(),
        minutes: 0,
        xp: 0,
      };
      subjectMap.set(key, entry);
    }
    return entry;
  };

  for (const n of graph.nodes) {
    const s = ensureSubject(n.domain);
    s.masteryScores.push(n.mastery_score);
    s.topics.add(n.label.toLowerCase());
  }
  for (const q of quizHistory) {
    const s = ensureSubject(q.subject);
    s.quizScores.push(q.score_percent);
    s.topics.add(q.topic.toLowerCase());
  }
  for (const a of inRangeActivities) {
    const s = ensureSubject(a.subject);
    s.minutes += a.minutes_spent;
    s.xp += a.xp_awarded;
    if (a.activity_type === 'topic_complete') {
      s.topics.add(a.topic.toLowerCase());
    }
  }

  const subjectPerformance: SubjectPerformanceMetric[] = Array.from(subjectMap.entries())
    .map(([subject, data]) => {
      const avgMastery =
        data.masteryScores.length > 0
          ? Math.round(
              data.masteryScores.reduce((a, b) => a + b, 0) / data.masteryScores.length
            )
          : data.quizScores.length > 0
            ? Math.round(
                data.quizScores.reduce((a, b) => a + b, 0) / data.quizScores.length
              )
            : Math.min(100, data.topics.size * 20);
      const quizAvg =
        data.quizScores.length > 0
          ? Math.round(
              data.quizScores.reduce((a, b) => a + b, 0) / data.quizScores.length
            )
          : null;
      return {
        subject,
        mastery: avgMastery,
        quizAccuracy: quizAvg,
        topicsCount: data.topics.size,
        studyMinutes: data.minutes,
        xpEarned: data.xp,
      };
    })
    .sort((a, b) => b.xpEarned + b.mastery - (a.xpEarned + a.mastery))
    .slice(0, 8);

  // Build time-series buckets for charts
  const bucketCount = range === 'daily' ? 1 : range === 'weekly' ? 7 : range === 'monthly' ? 30 : 12;
  const timeSeries: ProgressDashboardData['timeSeries'] = [];

  if (range === 'all') {
    // 12 weekly buckets or all activity days
    const dailyTotals = new Map<string, { xp: number; minutes: number; count: number }>();
    for (const a of activities) {
      const dk = getLocalDateKey(a.created_at);
      const prev = dailyTotals.get(dk) ?? { xp: 0, minutes: 0, count: 0 };
      prev.xp += a.xp_awarded;
      prev.minutes += a.minutes_spent;
      prev.count += 1;
      dailyTotals.set(dk, prev);
    }
    const keys = Array.from(dailyTotals.keys()).sort();
    if (keys.length === 0) {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dk = getLocalDateKey(d);
        timeSeries.push({
          label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          dateKey: dk,
          xp: 0,
          cumulativeXp: 0,
          studyMinutes: 0,
          activitiesCount: 0,
        });
      }
    } else {
      let running = 0;
      for (const dk of keys.slice(-24)) {
        const item = dailyTotals.get(dk)!;
        running += item.xp;
        const parsed = new Date(`${dk}T12:00:00`);
        timeSeries.push({
          label: parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          dateKey: dk,
          xp: item.xp,
          cumulativeXp: running,
          studyMinutes: item.minutes,
          activitiesCount: item.count,
        });
      }
    }
  } else {
    const startOffset = range === 'daily' ? 0 : bucketCount - 1;
    let runningBeforeWindow = activities
      .filter((a) => {
        const d = new Date(now);
        d.setDate(d.getDate() - startOffset);
        return getLocalDateKey(a.created_at) < getLocalDateKey(d);
      })
      .reduce((s, a) => s + a.xp_awarded, 0);

    for (let i = startOffset; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dk = getLocalDateKey(d);
      const dayActs = activities.filter((a) => getLocalDateKey(a.created_at) === dk);
      const xp = dayActs.reduce((s, a) => s + a.xp_awarded, 0);
      const minutes = dayActs.reduce((s, a) => s + a.minutes_spent, 0);
      runningBeforeWindow += xp;
      timeSeries.push({
        label:
          range === 'daily'
            ? 'Today'
            : d.toLocaleDateString(undefined, {
                weekday: range === 'weekly' ? 'short' : undefined,
                month: range === 'monthly' ? 'short' : undefined,
                day: range === 'monthly' ? 'numeric' : undefined,
              }),
        dateKey: dk,
        xp,
        cumulativeXp: runningBeforeWindow,
        studyMinutes: minutes,
        activitiesCount: dayActs.length,
      });
    }
  }

  // Calendar heatmap (84 days = 12 weeks)
  const heatmapMap = new Map<string, { count: number; xp: number; minutes: number }>();
  for (const a of activities) {
    const dk = getLocalDateKey(a.created_at);
    const cur = heatmapMap.get(dk) ?? { count: 0, xp: 0, minutes: 0 };
    cur.count += 1;
    cur.xp += a.xp_awarded;
    cur.minutes += a.minutes_spent;
    heatmapMap.set(dk, cur);
  }
  const calendarHeatmap: ProgressDashboardData['calendarHeatmap'] = [];
  for (let i = 83; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dk = getLocalDateKey(d);
    const stat = heatmapMap.get(dk) ?? { count: 0, xp: 0, minutes: 0 };
    const intensity: 0 | 1 | 2 | 3 | 4 =
      stat.xp === 0
        ? 0
        : stat.xp < 25
          ? 1
          : stat.xp < 55
            ? 2
            : stat.xp < 90
              ? 3
              : 4;
    calendarHeatmap.push({
      date: dk,
      count: stat.count,
      xp: stat.xp,
      minutes: stat.minutes,
      intensity,
    });
  }

  // VARK learning activity counts (learning records + completed study activities)
  const varkActivityCounts = {
    visual: learningSummary.varkBreakdown.visual ?? 0,
    auditory: learningSummary.varkBreakdown.auditory ?? 0,
    reading: learningSummary.varkBreakdown.reading ?? 0,
    kinesthetic: learningSummary.varkBreakdown.kinesthetic ?? 0,
    all: learningSummary.varkBreakdown.all ?? 0,
    adaptive: learningSummary.varkBreakdown.adaptive ?? 0,
  };
  for (const a of activities) {
    if (a.vark_mode in varkActivityCounts) {
      varkActivityCounts[a.vark_mode as keyof typeof varkActivityCounts]++;
    }
  }

  // Real achievement badges
  const allTopicsCompleted = activities.filter(
    (a) => a.activity_type === 'topic_complete'
  ).length;
  const allNotesStudied = activities.filter(
    (a) => a.activity_type === 'note_studied' || a.activity_type === 'revision_session'
  ).length;
  const allExercises = activities.filter(
    (a) => a.activity_type === 'practical_exercise'
  ).length;
  const highScoreQuizzes = quizHistory.filter((q) => q.score_percent > 80).length;

  const badges: AchievementBadge[] = [
    {
      id: 'first_topic',
      title: 'First Milestone',
      description: 'Complete your first academic topic (+20 XP)',
      unlocked: allTopicsCompleted >= 1,
      unlockedAt:
        activities.find((a) => a.activity_type === 'topic_complete')?.created_at ?? null,
      progress: Math.min(1, allTopicsCompleted),
      target: 1,
    },
    {
      id: 'quiz_ace',
      title: 'Quiz Ace (>80%)',
      description: 'Score above 80% on an assessment for bonus XP',
      unlocked: highScoreQuizzes >= 1,
      unlockedAt: quizHistory.find((q) => q.score_percent > 80)?.created_at ?? null,
      progress: Math.min(1, highScoreQuizzes),
      target: 1,
    },
    {
      id: 'hands_on_builder',
      title: 'Hands-On Builder',
      description: 'Complete 3 Kinesthetic practical exercises',
      unlocked: allExercises >= 3,
      unlockedAt: null,
      progress: Math.min(3, allExercises),
      target: 3,
    },
    {
      id: 'note_scholar',
      title: 'Active Note Scholar',
      description: 'Study or revise 5 summaries or study notes',
      unlocked: allNotesStudied >= 5,
      unlockedAt: null,
      progress: Math.min(5, allNotesStudied),
      target: 5,
    },
    {
      id: 'streak_3',
      title: 'Consistency Streak',
      description: 'Maintain a 3-day active study streak',
      unlocked: dailyStreak >= 3,
      unlockedAt: null,
      progress: Math.min(3, dailyStreak),
      target: 3,
    },
    {
      id: 'multimodal_explorer',
      title: 'VARK Explorer',
      description: 'Learn across all 4 VARK modes (V, A, R, K)',
      unlocked:
        varkActivityCounts.visual > 0 &&
        varkActivityCounts.auditory > 0 &&
        varkActivityCounts.reading > 0 &&
        varkActivityCounts.kinesthetic > 0,
      unlockedAt: null,
      progress: [
        varkActivityCounts.visual > 0,
        varkActivityCounts.auditory > 0,
        varkActivityCounts.reading > 0,
        varkActivityCounts.kinesthetic > 0,
      ].filter(Boolean).length,
      target: 4,
    },
    {
      id: 'xp_500',
      title: 'Knowledge Seeker',
      description: 'Reach 500 cumulative study XP',
      unlocked: cumulativeXp >= 500,
      unlockedAt: null,
      progress: Math.min(500, cumulativeXp),
      target: 500,
    },
  ];

  return {
    range,
    cumulativeXp,
    level,
    xpConfig,
    metrics: {
      totalStudyMinutes,
      topicsCompleted,
      notesStudied,
      quizzesAttempted,
      quizAccuracy,
      conceptsMastered,
      practicalExercisesCompleted,
      dailyStreak,
      weeklyImprovementPct,
    },
    subjectPerformance,
    dailyGoal: {
      todayXp,
      targetXp: xpConfig.dailyTargetXp,
      todayMinutes,
      targetMinutes: xpConfig.dailyTargetMinutes,
      percent: goalPct,
      completedToday,
    },
    timeSeries,
    varkActivityCounts,
    varkProfile,
    quizHistory: quizHistory.slice().reverse(),
    calendarHeatmap,
    badges,
    recentActivities: activities.slice(-20).reverse(),
  };
}

// =========================================================================
// Study Notes Workspace (Reading / Writing Mode)
// =========================================================================

export async function listStudyNotes(
  userId: string,
  searchQuery?: string
): Promise<StudyNoteRecord[]> {
  const db = await getDb();
  const q = searchQuery?.trim().toLowerCase();
  const rows = queryAll<{
    id: string;
    user_id: string;
    title: string;
    subject: string;
    content: string;
    source_type: StudyNoteRecord['source_type'];
    source_id: string | null;
    tags_json: string;
    studied_count: number;
    created_at: string;
    updated_at: string;
  }>(
    db,
    q
      ? `SELECT * FROM study_notes
         WHERE user_id = ? AND (LOWER(title) LIKE ? OR LOWER(subject) LIKE ? OR LOWER(content) LIKE ? OR LOWER(tags_json) LIKE ?)
         ORDER BY updated_at DESC`
      : 'SELECT * FROM study_notes WHERE user_id = ? ORDER BY updated_at DESC',
    q ? [userId, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`] : [userId]
  );

  return rows.map((r) => {
    let tags: string[] = [];
    try {
      const parsed = JSON.parse(r.tags_json || '[]');
      if (Array.isArray(parsed)) tags = parsed.map(String);
    } catch {
      tags = [];
    }
    return {
      id: r.id,
      user_id: r.user_id,
      title: r.title,
      subject: r.subject,
      content: r.content,
      source_type: r.source_type,
      source_id: r.source_id,
      tags,
      studied_count: r.studied_count,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  });
}

export async function createStudyNote(
  userId: string,
  params: {
    title: string;
    subject?: string;
    content: string;
    sourceType?: StudyNoteRecord['source_type'];
    sourceId?: string | null;
    tags?: string[];
  }
): Promise<StudyNoteRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const note: StudyNoteRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    title: params.title.trim().slice(0, 140) || 'Untitled Study Note',
    subject: (params.subject || 'General').trim().slice(0, 60) || 'General',
    content: params.content,
    source_type: params.sourceType ?? 'manual',
    source_id: params.sourceId ?? null,
    tags: Array.isArray(params.tags)
      ? params.tags.map((t) => t.trim()).filter(Boolean).slice(0, 10)
      : [],
    studied_count: 0,
    created_at: now,
    updated_at: now,
  };

  db.run(
    `INSERT INTO study_notes (
      id, user_id, title, subject, content, source_type, source_id, tags_json, studied_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      note.id,
      userId,
      note.title,
      note.subject,
      note.content,
      note.source_type,
      note.source_id,
      JSON.stringify(note.tags),
      note.created_at,
      note.updated_at,
    ]
  );
  persistDb();
  return note;
}

export async function updateStudyNote(
  userId: string,
  id: string,
  updates: {
    title?: string;
    subject?: string;
    content?: string;
    tags?: string[];
    incrementStudied?: boolean;
  }
): Promise<StudyNoteRecord | null> {
  const db = await getDb();
  const notes = await listStudyNotes(userId);
  const existing = notes.find((n) => n.id === id);
  if (!existing) return null;

  const nextTitle = updates.title?.trim()
    ? updates.title.trim().slice(0, 140)
    : existing.title;
  const nextSubject = updates.subject?.trim()
    ? updates.subject.trim().slice(0, 60)
    : existing.subject;
  const nextContent =
    typeof updates.content === 'string' ? updates.content : existing.content;
  const nextTags = Array.isArray(updates.tags)
    ? updates.tags.map((t) => t.trim()).filter(Boolean).slice(0, 10)
    : existing.tags;
  const nextStudiedCount = existing.studied_count + (updates.incrementStudied ? 1 : 0);
  const now = new Date().toISOString();

  db.run(
    `UPDATE study_notes
     SET title = ?, subject = ?, content = ?, tags_json = ?, studied_count = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      nextTitle,
      nextSubject,
      nextContent,
      JSON.stringify(nextTags),
      nextStudiedCount,
      now,
      id,
      userId,
    ]
  );
  persistDb();

  return {
    ...existing,
    title: nextTitle,
    subject: nextSubject,
    content: nextContent,
    tags: nextTags,
    studied_count: nextStudiedCount,
    updated_at: now,
  };
}

export async function deleteStudyNote(userId: string, id: string): Promise<void> {
  const db = await getDb();
  db.run('DELETE FROM study_notes WHERE id = ? AND user_id = ?', [id, userId]);
  persistDb();
}

// =========================================================================
// Unified Full-Text Search Across Messages, Documents & Notes
// =========================================================================

export async function searchWorkspaceContent(
  userId: string,
  rawQuery: string
): Promise<{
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
}> {
  const q = rawQuery.trim();
  if (!q) {
    return { query: '', messages: [], documents: [], notes: [] };
  }
  const db = await getDb();
  const like = `%${q.toLowerCase()}%`;

  const msgRows = queryAll<{
    id: string;
    session_id: string;
    session_title: string;
    role: string;
    message: string;
    vark_style: VarkStyle;
    created_at: string;
  }>(
    db,
    `SELECT m.id, m.session_id, s.session_title, m.role, m.message, m.vark_style, m.created_at
     FROM chat_messages m
     INNER JOIN chat_sessions s ON s.id = m.session_id
     WHERE s.user_id = ? AND (LOWER(m.message) LIKE ? OR LOWER(s.session_title) LIKE ?)
     ORDER BY m.created_at DESC
     LIMIT 20`,
    [userId, like, like]
  );

  const docRows = queryAll<{
    id: string;
    document_id: string;
    document_name: string;
    page_number: number;
    section_name: string;
    chunk_text: string;
  }>(
    db,
    `SELECT id, document_id, document_name, page_number, section_name, chunk_text
     FROM document_chunks
     WHERE user_id = ? AND (LOWER(chunk_text) LIKE ? OR LOWER(document_name) LIKE ? OR LOWER(section_name) LIKE ?)
     LIMIT 15`,
    [userId, like, like, like]
  );

  const notes = await listStudyNotes(userId, q);

  const makeSnippet = (text: string) => {
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return text.slice(0, 180);
    const start = Math.max(0, idx - 60);
    const end = Math.min(text.length, idx + q.length + 120);
    return (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
  };

  return {
    query: q,
    messages: msgRows.map((m) => ({
      id: m.id,
      session_id: m.session_id,
      session_title: m.session_title,
      role: m.role,
      snippet: makeSnippet(m.message),
      vark_style: m.vark_style ?? 'balanced',
      created_at: m.created_at,
    })),
    documents: docRows.map((d) => ({
      id: d.id,
      document_id: d.document_id,
      document_name: d.document_name,
      page_number: d.page_number,
      section_name: d.section_name,
      snippet: makeSnippet(d.chunk_text),
    })),
    notes: notes.slice(0, 15),
  };
}

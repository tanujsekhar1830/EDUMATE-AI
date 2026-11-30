import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  calculateLevelInfo,
  createStudyNote,
  deleteStudyNote,
  getProgressDashboard,
  getVarkProfile,
  listStudyNotes,
  recordQuizCompletion,
  recordStudyActivity,
  resolveAdaptiveVarkForTurn,
  saveVarkQuestionnaire,
  searchWorkspaceContent,
  updateStudyNote,
  updateXpConfig,
} from '../server/db/progress.js';
import {
  createChatSession,
  deleteChatSession,
  flushDbSync,
  getDb,
  insertChatMessage,
  upsertKnowledgeNode,
} from '../server/db/database.js';

const TEST_USER_A = `test-vark-user-a-${crypto.randomUUID()}`;
const TEST_USER_B = `test-vark-user-b-${crypto.randomUUID()}`;

after(async () => {
  const db = await getDb();
  for (const uid of [TEST_USER_A, TEST_USER_B]) {
    db.run('DELETE FROM study_activities WHERE user_id = ?', [uid]);
    db.run('DELETE FROM quiz_attempts WHERE user_id = ?', [uid]);
    db.run('DELETE FROM study_notes WHERE user_id = ?', [uid]);
    db.run('DELETE FROM vark_profiles WHERE user_id = ?', [uid]);
    db.run('DELETE FROM xp_configs WHERE user_id = ?', [uid]);
    db.run('DELETE FROM knowledge_nodes WHERE user_id = ?', [uid]);
    db.run(
      'DELETE FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE user_id = ?)',
      [uid]
    );
    db.run('DELETE FROM chat_sessions WHERE user_id = ?', [uid]);
  }
  flushDbSync();
});

describe('Progress Level Tiers & XP Anti-Duplicate Rules', () => {
  it('computes all 7 level tiers accurately', () => {
    assert.equal(calculateLevelInfo(0).level, 1);
    assert.equal(calculateLevelInfo(0).title, 'Beginner');
    assert.equal(calculateLevelInfo(100).level, 2);
    assert.equal(calculateLevelInfo(100).title, 'Explorer');
    assert.equal(calculateLevelInfo(250).level, 3);
    assert.equal(calculateLevelInfo(500).level, 4);
    assert.equal(calculateLevelInfo(900).level, 5);
    assert.equal(calculateLevelInfo(1400).level, 6);
    assert.equal(calculateLevelInfo(2000).level, 7);
    assert.equal(calculateLevelInfo(2500).title, 'Master Learner');
    assert.equal(calculateLevelInfo(2500).nextLevelXp, null);
  });

  it('prevents duplicate XP for the same topic and triggers daily goal bonus once', async () => {
    await updateXpConfig(TEST_USER_A, {
      topicComplete: 20,
      noteStudied: 10,
      dailyGoal: 50,
      dailyTargetXp: 30,
      dailyTargetMinutes: 30,
    });

    const first = await recordStudyActivity(TEST_USER_A, {
      activityType: 'topic_complete',
      topic: 'Binary Search Trees',
      subject: 'Algorithms',
      minutesSpent: 15,
      varkMode: 'visual',
    });
    assert.equal(first.duplicatePrevented, false);
    assert.equal(first.xpAwarded, 20);
    assert.equal(first.dailyGoalCompletedNow, false);

    // Repeating the exact same topic should yield 0 XP
    const duplicate = await recordStudyActivity(TEST_USER_A, {
      activityType: 'topic_complete',
      topic: 'Binary   Search Trees',
      subject: 'Algorithms',
      minutesSpent: 5,
      varkMode: 'visual',
    });
    assert.equal(duplicate.duplicatePrevented, true);
    assert.equal(duplicate.xpAwarded, 0);

    // Completing a note pushes today's XP to 30 -> unlocks daily_goal (+50 XP) once
    const noteRes = await recordStudyActivity(TEST_USER_A, {
      activityType: 'note_studied',
      topic: 'BST Rotations',
      subject: 'Algorithms',
      minutesSpent: 10,
      varkMode: 'reading',
      entityId: 'note-bst-1',
    });
    assert.equal(noteRes.duplicatePrevented, false);
    assert.equal(noteRes.dailyGoalCompletedNow, true);
    assert.equal(noteRes.xpAwarded, 60); // 10 note + 50 daily goal

    // Another activity on same day must NOT award daily_goal again
    const secondTopic = await recordStudyActivity(TEST_USER_A, {
      activityType: 'topic_complete',
      topic: 'AVL Trees',
      subject: 'Algorithms',
      minutesSpent: 10,
      varkMode: 'kinesthetic',
    });
    assert.equal(secondTopic.dailyGoalCompletedNow, false);
    assert.equal(secondTopic.xpAwarded, 20);
  });
});

describe('Dynamic Quiz Mastery & Bonus XP', () => {
  it('increases mastery & awards >80% bonus on strong score, and decreases mastery on weak score', async () => {
    const initialNode = await upsertKnowledgeNode(TEST_USER_A, {
      label: 'Dynamic Programming',
      domain: 'Algorithms',
      initialScore: 50,
      scoreDelta: 0,
      sourceType: 'chat',
    });
    assert.ok(initialNode);
    assert.equal(initialNode.mastery_score, 50);

    const highQuiz = await recordQuizCompletion(TEST_USER_A, {
      topic: 'Dynamic Programming',
      subject: 'Algorithms',
      scorePercent: 90,
      correctCount: 9,
      totalCount: 10,
      minutesSpent: 8,
    });
    assert.equal(highQuiz.bonusAwarded, true);
    assert.equal(highQuiz.xpAwarded, 40); // 25 quiz + 15 (>80% bonus)
    assert.equal(highQuiz.node?.mastery_score, 72); // 50 + 22

    const lowQuiz = await recordQuizCompletion(TEST_USER_A, {
      topic: 'Dynamic Programming',
      subject: 'Algorithms',
      scorePercent: 25,
      correctCount: 1,
      totalCount: 4,
      minutesSpent: 5,
    });
    assert.equal(lowQuiz.bonusAwarded, false);
    assert.equal(lowQuiz.xpAwarded, 25);
    assert.equal(lowQuiz.node?.mastery_score, 58); // 72 - 14
  });
});

describe('VARK Questionnaire & Auto Adaptive Routing', () => {
  it('saves VARK questionnaire scores and routes adaptive queries appropriately', async () => {
    const profile = await saveVarkQuestionnaire(
      TEST_USER_A,
      { visual: 80, auditory: 40, reading: 60, kinesthetic: 70 },
      { q1: 'visual' }
    );
    assert.equal(profile.questionnaireCompleted, true);
    assert.equal(profile.scores.visual, 80);

    const fetched = await getVarkProfile(TEST_USER_A);
    assert.equal(fetched.scores.kinesthetic, 70);

    const codeRoute = await resolveAdaptiveVarkForTurn(
      TEST_USER_A,
      'Help me debug this Python binary search code',
      'adaptive'
    );
    assert.equal(codeRoute.effectiveVark, 'kinesthetic');
    assert.ok(codeRoute.adaptiveReason);

    const diagramRoute = await resolveAdaptiveVarkForTurn(
      TEST_USER_A,
      'Show me a flowchart comparing BFS and DFS',
      'adaptive'
    );
    assert.equal(diagramRoute.effectiveVark, 'visual');

    const explicitRoute = await resolveAdaptiveVarkForTurn(
      TEST_USER_A,
      'Show me a flowchart',
      'auditory'
    );
    assert.equal(explicitRoute.effectiveVark, 'auditory');
  });
});

describe('Study Notes, Unified Search & User Isolation', () => {
  it('creates, updates, searches, and isolates notes and chat messages per user', async () => {
    const created = await createStudyNote(TEST_USER_A, {
      title: 'Thermodynamics Entropy Summary',
      subject: 'Physics',
      content: 'Second law of thermodynamics: isolated system entropy never decreases.',
      sourceType: 'manual',
      tags: ['entropy', 'physics'],
    });

    const updated = await updateStudyNote(TEST_USER_A, created.id, {
      incrementStudied: true,
    });
    assert.equal(updated?.studied_count, 1);

    const sessionId = crypto.randomUUID();
    const userASession = await createChatSession(
      TEST_USER_A,
      sessionId,
      'Entropy Discussion',
      'detailed',
      'open_ai',
      'reading',
      'English'
    );
    await insertChatMessage(TEST_USER_A, {
      id: crypto.randomUUID(),
      session_id: userASession.id,
      role: 'assistant',
      message: 'Entropy measures microscopic disorder in thermodynamic ensembles.',
      answerable: true,
      confidence: 'high',
      study_mode: 'detailed',
      chat_mode: 'open_ai',
      vark_style: 'reading',
      language: 'English',
      retrieval_latency_ms: 10,
      generation_latency_ms: 25,
      citations: [],
      video_lectures: [],
      created_at: new Date().toISOString(),
    });

    const userASearch = await searchWorkspaceContent(TEST_USER_A, 'entropy');
    assert.equal(userASearch.notes.length, 1);
    assert.equal(userASearch.messages.length, 1);

    // User B must NOT see User A's notes or chat messages
    const userBSearch = await searchWorkspaceContent(TEST_USER_B, 'entropy');
    assert.equal(userBSearch.notes.length, 0);
    assert.equal(userBSearch.messages.length, 0);

    const userBNotes = await listStudyNotes(TEST_USER_B);
    assert.equal(userBNotes.length, 0);

    const dashboard = await getProgressDashboard(TEST_USER_A, 'weekly');
    assert.ok(dashboard.cumulativeXp > 0);
    assert.equal(dashboard.calendarHeatmap.length, 84);
    assert.equal(dashboard.badges.length, 7);

    await deleteStudyNote(TEST_USER_A, created.id);
    await deleteChatSession(TEST_USER_A, userASession.id);
  });
});

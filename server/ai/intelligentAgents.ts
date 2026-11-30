import { getKnowledgeGraph } from '../db/database.js';
import { getProgressDashboard } from '../db/progress.js';
import { getGeminiClient, isGeminiConfigured } from '../rag/geminiClient.js';
import {
  AgentArchitectureSimulation,
  AgentArchitectureType,
  MultiAgentTraceResult,
} from '../types.js';
import { buildTopicFramesWithMastery, evaluateExpertSystem } from './knowledgeReasoning.js';
import {
  computeTopicHeuristic,
  DEFAULT_CSE276_SEARCH_GRAPH,
  optimizeStudyScheduleHillClimbing,
  runSearchAlgorithm,
} from './searchAlgorithms.js';

export async function runAgentCoordinator(
  userId: string,
  params: {
    request: string;
    examDaysLeft?: number;
    dailyHours?: number;
  }
): Promise<MultiAgentTraceResult> {
  const reqText = params.request.trim() || 'Analyze my CSE276 progress and plan my next study steps';
  const q = reqText.toLowerCase();
  const examDays = Math.max(1, Math.min(60, Math.round(params.examDaysLeft ?? 7)));
  const dailyHours = Math.max(1, Math.min(10, Number(params.dailyHours ?? 3)));

  // Step 1: Progress Agent reads real SQLite progress & Knowledge Graph
  const tProg0 = performance.now();
  const [dashboard, graph] = await Promise.all([
    getProgressDashboard(userId, 'weekly'),
    getKnowledgeGraph(userId),
  ]);
  const frames = buildTopicFramesWithMastery(graph.nodes);
  const weakNodes = graph.nodes.filter((n) => n.mastery_score < 65);
  const strongNodes = graph.nodes.filter((n) => n.mastery_score >= 75);
  const avgMastery =
    graph.nodes.length > 0
      ? Math.round(
          graph.nodes.reduce((s, n) => s + n.mastery_score, 0) / graph.nodes.length
        )
      : 45;
  const incompletePrereqs = frames
    .filter((f) => f.prerequisites.length === 0 && f.masteryLevel < 60)
    .map((f) => f.topic);
  const tProgMs = Math.max(0.1, Math.round((performance.now() - tProg0) * 100) / 100);

  const activeAgents: MultiAgentTraceResult['activeAgents'] = [
    {
      agentName: 'Progress Agent',
      role: 'Reads real SQLite XP, quiz accuracy, and Knowledge Graph mastery',
      inputSummary: `User progress snapshot (${graph.nodes.length} concepts tracked)`,
      outputSummary: `XP ${dashboard.cumulativeXp}, Quiz Accuracy ${dashboard.metrics.quizAccuracy}%, Avg Mastery ${avgMastery}%, Weak Topics: ${weakNodes.length}`,
      executionTimeMs: tProgMs,
    },
  ];

  // Step 2: Recommendation Agent evaluates Expert System IF-THEN rules & Heuristic Priority
  const tRec0 = performance.now();
  const expert = evaluateExpertSystem({
    quizAccuracy: dashboard.metrics.quizAccuracy,
    masteryScore: avgMastery,
    examDaysLeft: examDays,
    incompletePrerequisites: incompletePrereqs,
    weakTopics: weakNodes.map((n) => n.label),
    strongTopics: strongNodes.map((n) => n.label),
  });
  const topHeuristic = computeTopicHeuristic({
    mastery: weakNodes[0]?.mastery_score ?? avgMastery,
    difficulty: 4,
    examDaysLeft: examDays,
    prerequisiteWeight: 3,
    quizAccuracy: dashboard.metrics.quizAccuracy || 60,
  });
  const tRecMs = Math.max(0.1, Math.round((performance.now() - tRec0) * 100) / 100);

  activeAgents.push({
    agentName: 'Recommendation Agent',
    role: 'Evaluates IF-THEN Production Rules & Heuristic Topic Priority',
    inputSummary: `Quiz=${dashboard.metrics.quizAccuracy}%, ExamDays=${examDays}, Weak=${weakNodes.length}`,
    outputSummary: `${expert.triggeredRules.length} rule(s) triggered · Top Heuristic Priority=${topHeuristic.priorityScore}`,
    executionTimeMs: tRecMs,
  });

  // Classify intent & dispatch specialized agents
  const wantsPlan = /\b(plan|schedule|path|roadmap|exam|days|prepare|optimize)\b/.test(q);
  const wantsRevision = /\b(revis|weak|forget|remember|review|gap)\b/.test(q);
  const wantsAssessment = /\b(quiz|test|assess|viva|mcq|practice|check)\b/.test(q);
  const wantsTutor = /\b(explain|what is|how does|teach|define|help me understand)\b/.test(q) || (!wantsPlan && !wantsRevision && !wantsAssessment);

  let intent = 'General Academic Guidance';
  const summaryLines: string[] = [];

  if (wantsPlan) {
    intent = 'Goal-Based Study Planning (A* + Hill Climbing)';
    const tPlan0 = performance.now();
    const astarPath = runSearchAlgorithm('astar', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    const hcSchedule = optimizeStudyScheduleHillClimbing({
      topics: frames.slice(0, 5).map((f) => ({
        topic: f.topic,
        subject: f.subject,
        mastery: f.masteryLevel || 45,
        difficulty: f.difficulty,
        examDaysLeft: examDays,
        revisionNeeded: f.masteryLevel < 65,
      })),
      dailyHours,
      totalDays: Math.min(7, examDays),
    });
    const tPlanMs = Math.max(0.1, Math.round((performance.now() - tPlan0) * 100) / 100);

    activeAgents.push({
      agentName: 'Study Planner Agent',
      role: 'Runs A* Optimal Prerequisite Path & Hill Climbing Schedule Optimizer',
      inputSummary: `${dailyHours}h/day over ${Math.min(7, examDays)} days`,
      outputSummary: `A* path (${astarPath.solutionLabels.length} steps, cost ${astarPath.totalCost}) · Hill Climbing score ${hcSchedule.initialScore} -> ${hcSchedule.optimizedScore}`,
      executionTimeMs: tPlanMs,
    });
    summaryLines.push(
      `A* Optimal Concept Sequence: ${astarPath.solutionLabels.join(' -> ')} (total cost ${astarPath.totalCost}).`,
      `Hill Climbing Optimized Day-1 Focus: ${hcSchedule.schedule[0]?.topic} (${hcSchedule.schedule[0]?.action}).`
    );
  }

  if (wantsRevision || weakNodes.length > 0) {
    const tRev0 = performance.now();
    const revTargets = (weakNodes.length > 0 ? weakNodes : graph.nodes).slice(0, 3);
    const tRevMs = Math.max(0.1, Math.round((performance.now() - tRev0) * 100) / 100);
    activeAgents.push({
      agentName: 'Revision Agent',
      role: 'Detects low-mastery & decaying topics for spaced repetition',
      inputSummary: `${graph.nodes.length} graph concepts scanned`,
      outputSummary:
        revTargets.length > 0
          ? `Revision queue: ${revTargets.map((n) => `${n.label} (${n.mastery_score}%)`).join(', ')}`
          : 'No weak graph nodes recorded yet; seeded CSE276 fundamentals ready.',
      executionTimeMs: tRevMs,
    });
    if (revTargets.length > 0) {
      summaryLines.push(
        `Revision Priorities: ${revTargets.map((n) => `${n.label} (${n.mastery_score}% mastery)`).join(', ')}.`
      );
    }
  }

  if (wantsAssessment) {
    intent = 'Diagnostic Assessment & Error Identification';
    const tAss0 = performance.now();
    const recentQuizzes = dashboard.quizHistory.slice(-5);
    const trend =
      recentQuizzes.length >= 2
        ? recentQuizzes[recentQuizzes.length - 1].score_percent - recentQuizzes[0].score_percent
        : 0;
    const tAssMs = Math.max(0.1, Math.round((performance.now() - tAss0) * 100) / 100);
    activeAgents.push({
      agentName: 'Assessment Agent',
      role: 'Analyzes quiz accuracy & recommends targeted diagnostic drills',
      inputSummary: `${dashboard.metrics.quizzesAttempted} recent quiz attempts`,
      outputSummary: `Avg accuracy ${dashboard.metrics.quizAccuracy}% (${trend >= 0 ? '+' : ''}${trend}% delta across recent attempts)`,
      executionTimeMs: tAssMs,
    });
    summaryLines.push(
      `Assessment Readiness: ${dashboard.metrics.quizAccuracy}% average quiz accuracy across ${dashboard.metrics.quizzesAttempted} attempt(s).`
    );
  }

  if (wantsTutor) {
    if (intent === 'General Academic Guidance') intent = 'Concept Tutoring & Explanation';
    const tTut0 = performance.now();
    let tutorText = `Focusing on "${reqText}" using your VARK profile (${dashboard.varkProfile.recommendedMode} recommended).`;
    if (isGeminiConfigured()) {
      try {
        const ai = getGeminiClient();
        const resp = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `You are EduMate's Tutor Agent. Student request: "${reqText}". Student quiz accuracy: ${dashboard.metrics.quizAccuracy}%, weak topics: ${weakNodes.map((w) => w.label).join(', ') || 'None yet'}. Provide a crisp 3-4 sentence beginner-friendly answer plus 1 actionable study tip.`,
        });
        if (resp.text?.trim()) {
          tutorText = resp.text.trim();
        }
      } catch {
        // Fallback to deterministic synthesis if transient Gemini limit hits
      }
    }
    const tTutMs = Math.max(0.1, Math.round((performance.now() - tTut0) * 100) / 100);
    activeAgents.push({
      agentName: 'Tutor Agent',
      role: 'Generates beginner-friendly explanations adapted to student mastery',
      inputSummary: `Topic prompt + VARK mode (${dashboard.varkProfile.recommendedMode})`,
      outputSummary: tutorText.slice(0, 140) + (tutorText.length > 140 ? '...' : ''),
      executionTimeMs: tTutMs,
    });
    summaryLines.push(tutorText);
  }

  return {
    request: reqText,
    intent,
    coordinatorDecision: `Agent Coordinator classified intent as "${intent}" and orchestrated ${activeAgents.length} cooperating agents.`,
    activeAgents,
    peas: {
      performanceMeasure: [
        `Quiz Accuracy (${dashboard.metrics.quizAccuracy}%)`,
        `Concept Mastery (${avgMastery}%)`,
        `Daily XP Goal (${dashboard.dailyGoal.todayXp}/${dashboard.dailyGoal.targetXp} XP)`,
      ],
      environment: [
        'Student Dashboard & Study Sessions',
        `CSE276 & Custom Knowledge Graph (${graph.nodes.length} nodes)`,
        'Indexed Course Documents & Quizzes',
      ],
      actuators: [
        'Tutor Explanations & VARK Formatting',
        'A* / Hill-Climbing Study Plans',
        'Expert-Rule Recommendations & Practice Quizzes',
      ],
      sensors: [
        'Student Natural Language Prompts',
        'Quiz Answers & Accuracy Scores',
        'Study Duration & Revision Signals',
      ],
    },
    finalResponse: summaryLines.join('\n\n') || expert.summary,
    recommendations: expert.triggeredRules,
  };
}

export function simulateAgentArchitecture(params: {
  architecture: AgentArchitectureType;
  quizScore: number;
  mastery: number;
  examDaysLeft: number;
  hoursAvailable: number;
  consecutiveFailures?: number;
}): AgentArchitectureSimulation {
  const { architecture, quizScore, mastery, examDaysLeft, hoursAvailable } = params;
  const failures = params.consecutiveFailures ?? (quizScore < 50 ? 2 : 0);

  if (architecture === 'simple_reflex') {
    let chosenAction = 'Continue balanced study lesson';
    const steps = [
      `Percept received: quizScore=${quizScore}%, hoursAvailable=${hoursAvailable}h.`,
      'Evaluated condition-action table directly (no internal history stored):',
    ];
    if (quizScore < 40) {
      chosenAction = 'IF quiz < 40% THEN switch immediately to Visual Basic Tutorial';
      steps.push('Matched rule: quizScore < 40% -> Visual Basic Tutorial.');
    } else if (quizScore >= 85) {
      chosenAction = 'IF quiz >= 85% THEN advance to Coding Challenge Lab';
      steps.push('Matched rule: quizScore >= 85% -> Coding Challenge Lab.');
    } else if (hoursAvailable < 1.5) {
      chosenAction = 'IF time < 1.5h THEN run 10-card Flashcard Sprint';
      steps.push('Matched rule: time < 1.5h -> Flashcard Sprint.');
    } else {
      steps.push('Matched default rule -> Balanced Study Lesson.');
    }
    return {
      architecture,
      percepts: { quizScore, hoursAvailable },
      chosenAction,
      reasoningSteps: steps,
    };
  }

  if (architecture === 'model_based_reflex') {
    const fatigue = hoursAvailable > 5 ? 'High' : 'Low';
    const trend = failures >= 2 ? 'Declining / Struggling' : 'Stable';
    const internalState = {
      estimatedFatigue: fatigue,
      consecutiveFailures: failures,
      knowledgeTrend: trend,
      lastKnownMastery: mastery,
    };
    const chosenAction =
      failures >= 2
        ? 'Trigger Prerequisite Remediation + Worked Examples (internal state flagged repeated errors)'
        : fatigue === 'High'
          ? 'Schedule Audio Podcast Summary + Light Flashcards (fatigue model prevents overload)'
          : 'Proceed to Standard Practice & Quiz';

    return {
      architecture,
      percepts: { quizScore, hoursAvailable, mastery },
      internalState,
      chosenAction,
      reasoningSteps: [
        `Updated internal world model: fatigue=${fatigue}, consecutiveFailures=${failures}, trend=${trend}.`,
        'Unlike Simple Reflex, decision depends on tracked failure history and fatigue state.',
        `Selected action: ${chosenAction}.`,
      ],
    };
  }

  if (architecture === 'goal_based') {
    const startId = mastery < 50 ? 'uninformed' : mastery < 75 ? 'heuristics' : 'dl_nn';
    const astar = runSearchAlgorithm('astar', DEFAULT_CSE276_SEARCH_GRAPH, startId, 'genai_rag');
    return {
      architecture,
      percepts: { currentMastery: mastery, targetGoal: 'GenAI & RAG Goal (100%)' },
      internalState: { currentGraphState: startId, goalState: 'genai_rag' },
      chosenAction: `Execute A* Goal Path: ${astar.solutionLabels.join(' -> ')}`,
      reasoningSteps: [
        `Mapped current mastery (${mastery}%) to initial state "${startId}".`,
        `Executed A* search toward goal "GenAI & RAG Goal" minimizing total learning cost.`,
        `Planned ${astar.solutionLabels.length}-step path with total cost ${astar.totalCost}.`,
      ],
    };
  }

  if (architecture === 'utility_based') {
    const urgency = Math.max(0.5, (30 - Math.min(29, examDaysLeft)) / 10);
    const gap = (100 - mastery) / 100;
    const candidates = [
      {
        action: 'Focused Weak-Topic Practice Quiz',
        masteryGain: Math.round((14 * gap + 6) * 10) / 10,
        effortCost: Math.round((3.5 / Math.max(0.5, hoursAvailable)) * 10) / 10,
      },
      {
        action: 'Visual Flowchart + Concept Summary',
        masteryGain: Math.round((10 * gap + 5) * 10) / 10,
        effortCost: Math.round((2.0 / Math.max(0.5, hoursAvailable)) * 10) / 10,
      },
      {
        action: 'Kinesthetic Coding & Algorithm Lab',
        masteryGain: Math.round((16 * (1 - gap * 0.4) + 4) * 10) / 10,
        effortCost: Math.round((4.8 / Math.max(0.5, hoursAvailable)) * 10) / 10,
      },
    ].map((c) => ({
      ...c,
      utility: Math.round((c.masteryGain * urgency - c.effortCost * 1.6) * 100) / 100,
    }));
    candidates.sort((a, b) => b.utility - a.utility);

    return {
      architecture,
      percepts: { mastery, examDaysLeft, hoursAvailable },
      chosenAction: `Maximize Utility: ${candidates[0].action} (U = ${candidates[0].utility})`,
      utilityBreakdown: candidates,
      reasoningSteps: [
        `Computed exam urgency multiplier = ${urgency.toFixed(2)} and knowledge gap = ${(gap * 100).toFixed(0)}%.`,
        `Evaluated expected utility U(action) = MasteryGain × Urgency - 1.6 × EffortCost across 3 actions.`,
        `Selected argmax U = "${candidates[0].action}" (${candidates[0].utility}).`,
      ],
    };
  }

  // learning_agent
  const reward = quizScore >= 75 ? +12 : quizScore >= 50 ? +3 : -8;
  const oldQ = 10.0;
  const alpha = 0.25;
  const newQ = Math.round((oldQ + alpha * (reward - oldQ)) * 100) / 100;
  return {
    architecture,
    percepts: { quizScore, mastery },
    internalState: {
      criticSignal: reward > 0 ? 'Positive Reward' : 'Negative Penalty',
      reward,
      oldQ,
      updatedQ: newQ,
    },
    chosenAction:
      reward < 0
        ? 'Problem Generator explores Visual + Kinesthetic Lab; Q-policy penalized prior action'
        : 'Performance Element reinforces current strategy after positive Critic reward',
    qUpdateNote: `Q(s,a) updated from ${oldQ} -> ${newQ} via TD update (alpha=${alpha}, reward=${reward})`,
    reasoningSteps: [
      `Critic evaluated performance (quizScore=${quizScore}%) against target (75%) -> reward = ${reward}.`,
      `Learning Element updated Q-estimate: Q_new = ${oldQ} + ${alpha} × (${reward} - ${oldQ}) = ${newQ}.`,
      `Problem Generator recommends exploratory VARK modality shift if reward < 0.`,
    ],
  };
}

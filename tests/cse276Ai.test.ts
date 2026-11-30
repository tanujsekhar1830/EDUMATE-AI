import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  compareAllSearchAlgorithms,
  computeTopicHeuristic,
  DEFAULT_CSE276_SEARCH_GRAPH,
  optimizeStudyScheduleHillClimbing,
  runSearchAlgorithm,
} from '../server/ai/searchAlgorithms.js';
import {
  computeBayesianMastery,
  evaluateExpertSystem,
  evaluatePropositionalFormula,
  runFolInference,
} from '../server/ai/knowledgeReasoning.js';
import { simulateAgentArchitecture } from '../server/ai/intelligentAgents.js';
import {
  runKMeansClustering,
  runQLearningDemo,
  trainAndPredictNeuralNet,
  trainAndPredictSupervised,
} from '../server/ai/mlEngine.js';

const TEST_USER = `test-cse276-${crypto.randomUUID()}`;

describe('Unit I & II: Search Algorithms & State-Space Optimization', () => {
  it('runs BFS, DFS, Best-First, A*, and Hill Climbing on the default CSE276 graph with A* finding optimal cost 12', () => {
    const bfs = runSearchAlgorithm('bfs', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    const dfs = runSearchAlgorithm('dfs', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    const bestFirst = runSearchAlgorithm('best_first', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    const astar = runSearchAlgorithm('astar', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    const hill = runSearchAlgorithm('hill_climbing', DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');

    assert.equal(bfs.found, true);
    assert.equal(dfs.found, true);
    assert.equal(bestFirst.found, true);
    assert.equal(astar.found, true);
    assert.equal(hill.found, true);

    assert.equal(astar.admissibleHeuristic, true);
    assert.equal(astar.optimalGuaranteed, true);
    assert.equal(astar.totalCost, 12);
    assert.equal(astar.solutionPath[0], 'ai_intro');
    assert.equal(astar.solutionPath[astar.solutionPath.length - 1], 'genai_rag');

    const rows = compareAllSearchAlgorithms(DEFAULT_CSE276_SEARCH_GRAPH, 'ai_intro', 'genai_rag');
    assert.equal(rows.length, 5);
  });

  it('detects inadmissible heuristics when h(n) exceeds true remaining shortest distance', () => {
    const modifiedGraph = {
      ...DEFAULT_CSE276_SEARCH_GRAPH,
      nodes: DEFAULT_CSE276_SEARCH_GRAPH.nodes.map((n) =>
        n.id === 'dl_nn' ? { ...n, heuristic: 50 } : n
      ),
    };
    const res = runSearchAlgorithm('astar', modifiedGraph, 'ai_intro', 'genai_rag');
    assert.equal(res.admissibleHeuristic, false);
    assert.equal(res.optimalGuaranteed, false);
  });

  it('computes topic heuristic breakdown and improves schedule utility via Hill Climbing', () => {
    const h = computeTopicHeuristic({
      mastery: 35,
      difficulty: 4,
      examDaysLeft: 4,
      prerequisiteWeight: 3,
      quizAccuracy: 45,
    });
    assert.ok(h.priorityScore > 50);
    assert.equal(h.breakdown.length, 5);

    const opt = optimizeStudyScheduleHillClimbing({
      topics: [
        { topic: 'Foundations', subject: 'CSE276', mastery: 90, difficulty: 1, examDaysLeft: 12 },
        { topic: 'A* Heuristics', subject: 'CSE276', mastery: 30, difficulty: 5, examDaysLeft: 3, revisionNeeded: true },
        { topic: 'Bayes & Logic', subject: 'CSE276', mastery: 40, difficulty: 4, examDaysLeft: 4, revisionNeeded: true },
      ],
      dailyHours: 4,
      totalDays: 5,
    });

    assert.equal(opt.schedule.length, 5);
    assert.ok(opt.optimizedScore >= opt.initialScore);
    assert.ok(opt.scoreHistory.length >= 1);
  });
});

describe('Unit II: Knowledge Representation, Logic, Bayes & Expert System', () => {
  it('parses propositional formulas and classifies tautologies, contradictions, and contingencies', () => {
    const tautology = evaluatePropositionalFormula('(P -> Q) <-> (NOT P OR Q)');
    assert.equal(tautology.classification, 'Tautology');
    assert.equal(tautology.trueCount, 4);
    assert.equal(tautology.totalRows, 4);

    const contradiction = evaluatePropositionalFormula('P AND NOT P');
    assert.equal(contradiction.classification, 'Contradiction');
    assert.equal(contradiction.trueCount, 0);

    assert.throws(() => evaluatePropositionalFormula('INVALID_VAR AND Q'));
  });

  it('runs FOL unification & forward chaining to entail derived academic predicates', () => {
    const res = runFolInference({});
    assert.equal(res.entailed, true);
    assert.ok(res.derivedFacts.includes('CanStudy(Student, AStar)'));
    assert.ok(res.derivedFacts.includes('Recommend(Student, AdmissibleHeuristics)'));
  });

  it('computes exact Bayesian posterior probability updates', () => {
    // Prior P(M)=0.5, P(E|M)=0.88, P(E|~M)=0.22 => P(E)=0.55 => P(M|E)=0.44/0.55=0.80
    const res = computeBayesianMastery({
      topic: 'Bayes Theorem',
      priorMastery: 0.5,
      quizPassed: true,
      likelihoodCorrectGivenMastery: 0.88,
      likelihoodCorrectGivenNonMastery: 0.22,
    });
    assert.equal(res.evidenceProbability, 0.55);
    assert.equal(res.posteriorMastery, 0.8);
    assert.equal(res.deltaPercent, 30);
  });

  it('triggers appropriate IF-THEN production rules in the XAI Expert System', () => {
    const evalRes = evaluateExpertSystem({
      quizAccuracy: 32,
      masteryScore: 45,
      examDaysLeft: 5,
      incompletePrerequisites: ['Foundations of AI'],
      weakTopics: ['A* Search'],
      strongTopics: [],
      daysSinceLastRevision: 6,
    });
    const triggeredIds = evalRes.triggeredRules.map((r) => r.ruleId);
    assert.ok(triggeredIds.includes('R1'));
    assert.ok(triggeredIds.includes('R2'));
    assert.ok(triggeredIds.includes('R3'));
    assert.ok(triggeredIds.includes('R5'));
    assert.ok(!triggeredIds.includes('R4'));
  });
});

describe('Unit III & IV: Intelligent Agent Architectures & ML/DL/RL Engines', () => {
  it('simulates all 5 intelligent agent architectures deterministically', () => {
    const types = [
      'simple_reflex',
      'model_based_reflex',
      'goal_based',
      'utility_based',
      'learning_agent',
    ] as const;

    for (const architecture of types) {
      const sim = simulateAgentArchitecture({
        architecture,
        quizScore: 38,
        mastery: 45,
        examDaysLeft: 4,
        hoursAvailable: 3,
      });
      assert.equal(sim.architecture, architecture);
      assert.ok(sim.chosenAction.length > 0);
      assert.ok(sim.reasoningSteps.length >= 2);
      if (architecture === 'utility_based') {
        assert.ok(Array.isArray(sim.utilityBreakdown) && sim.utilityBreakdown.length === 3);
      }
    }
  });

  it('trains Ridge Regression with additive Linear SHAP explanations', async () => {
    const ml = await trainAndPredictSupervised(TEST_USER, {
      studyHours: 6,
      prevQuizScore: 65,
      topicsCompleted: 4,
      revisionFrequency: 3,
      quizAccuracy: 68,
    });

    assert.equal(ml.dataSource, 'synthetic_demonstration');
    assert.ok(ml.metrics.r2 > 0.85);
    assert.equal(ml.shapContributions.length, 5);

    const baselinePred = ml.features.reduce(
      (sum, f, idx) => sum + ml.coefficients[f] * ml.shapContributions[idx].baselineMean,
      ml.intercept
    );
    const shapSum = ml.shapContributions.reduce((s, c) => s + c.shapValue, 0);
    assert.ok(Math.abs(baselinePred + shapSum - ml.prediction) < 0.35);
  });

  it('clusters topics via K-Means, learns optimal Q-policy, and reduces Backprop MLP loss', async () => {
    const km = await runKMeansClustering(TEST_USER, 3);
    assert.equal(km.clusters.length, 3);
    const totalMembers = km.clusters.reduce((s, c) => s + c.members.length, 0);
    assert.ok(totalMembers >= 8);

    const ql = runQLearningDemo({ episodes: 120, alpha: 0.25, gamma: 0.9, epsilon: 0.2 });
    assert.equal(ql.qTable.length, 3);
    assert.ok(['Review Fundamentals', 'Visual Concept Map'].includes(ql.qTable[0].bestAction));
    assert.ok(ql.qTable[0].values[ql.qTable[0].bestAction] > ql.qTable[0].values['Coding Challenge Lab']);
    assert.equal(ql.qTable[1].bestAction, 'Interactive Quiz');
    assert.equal(ql.qTable[2].bestAction, 'Coding Challenge Lab');

    const nn = trainAndPredictNeuralNet({
      studyHours: 8,
      prevQuizScore: 80,
      topicsCompleted: 6,
      revisionFrequency: 4,
      quizAccuracy: 82,
      epochs: 100,
      learningRate: 0.08,
      activation: 'tanh',
    });
    assert.ok(nn.lossHistory.length > 2);
    assert.ok(nn.finalLoss < nn.lossHistory[0].loss);
    assert.ok(nn.prediction > 60 && nn.prediction <= 100);
  });
});

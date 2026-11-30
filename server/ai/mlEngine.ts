import { getProgressDashboard } from '../db/progress.js';
import {
  DeepLearningMlpResult,
  KMeansClusterResult,
  QLearningResult,
  SupervisedMlResult,
} from '../types.js';

// Deterministic synthetic academic training samples (clearly labeled as synthetic when user data < 6 rows)
// Features: [studyHoursPerWeek, prevQuizScore, topicsCompleted, revisionFrequency, quizAccuracy] -> target examScore
const SYNTHETIC_ACADEMIC_DATASET: Array<[number, number, number, number, number, number]> = [
  [2.5, 42, 2, 1, 45, 48],
  [4.0, 55, 3, 2, 58, 60],
  [5.5, 62, 4, 2, 65, 67],
  [3.0, 48, 2, 1, 50, 52],
  [7.0, 74, 5, 3, 76, 78],
  [8.5, 80, 6, 4, 82, 85],
  [6.0, 68, 5, 3, 70, 73],
  [9.5, 88, 7, 5, 89, 92],
  [1.5, 35, 1, 0, 38, 40],
  [4.5, 58, 4, 2, 60, 63],
  [10.0, 91, 8, 5, 92, 95],
  [6.5, 70, 5, 3, 72, 75],
  [3.5, 50, 3, 1, 52, 55],
  [7.5, 77, 6, 4, 79, 82],
  [5.0, 60, 4, 2, 62, 65],
  [8.0, 82, 6, 4, 84, 87],
  [2.0, 40, 1, 1, 42, 44],
  [9.0, 85, 7, 4, 86, 89],
  [6.2, 66, 4, 3, 68, 71],
  [4.8, 54, 3, 2, 56, 59],
  [7.8, 79, 6, 3, 81, 83],
  [11.0, 94, 8, 5, 95, 97],
  [3.2, 45, 2, 1, 47, 50],
  [5.8, 64, 4, 2, 67, 69],
];

const FEATURE_NAMES = [
  'Study Duration (hrs/wk)',
  'Previous Quiz Score (%)',
  'Topics Completed',
  'Revision Sessions',
  'Assessment Accuracy (%)',
];

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) {
        pivot = row;
      }
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];

    const diag = Math.abs(M[col][col]) < 1e-10 ? 1e-10 : M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= diag;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

export async function trainAndPredictSupervised(
  userId: string,
  input: {
    studyHours: number;
    prevQuizScore: number;
    topicsCompleted: number;
    revisionFrequency: number;
    quizAccuracy: number;
  }
): Promise<SupervisedMlResult> {
  const dashboard = await getProgressDashboard(userId, 'all');
  const realRows: Array<[number, number, number, number, number, number]> = [];

  if (dashboard.quizHistory.length >= 6) {
    for (let i = 1; i < dashboard.quizHistory.length; i++) {
      const prev = dashboard.quizHistory[i - 1];
      const cur = dashboard.quizHistory[i];
      realRows.push([
        Math.max(1, dashboard.metrics.totalStudyMinutes / 60),
        prev.score_percent,
        dashboard.metrics.topicsCompleted,
        dashboard.metrics.notesStudied,
        dashboard.metrics.quizAccuracy,
        cur.score_percent,
      ]);
    }
  }

  const usingReal = realRows.length >= 6;
  const dataset = usingReal ? realRows : SYNTHETIC_ACADEMIC_DATASET;
  const n = dataset.length;
  const p = FEATURE_NAMES.length;

  // Build design matrix X with intercept column 1
  const X = dataset.map((row) => [1, row[0], row[1], row[2], row[3], row[4]]);
  const y = dataset.map((row) => row[5]);

  // Ridge-stabilized OLS normal equation: (X^T X + lambda*I) w = X^T y
  const dims = p + 1;
  const XtX: number[][] = Array.from({ length: dims }, () => Array(dims).fill(0));
  const Xty: number[] = Array(dims).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < dims; j++) {
      Xty[j] += X[i][j] * y[i];
      for (let k = 0; k < dims; k++) {
        XtX[j][k] += X[i][j] * X[i][k];
      }
    }
  }
  for (let j = 1; j < dims; j++) XtX[j][j] += 0.05;

  const weights = solveLinearSystem(XtX, Xty);
  const intercept = weights[0];
  const beta = weights.slice(1);

  const predictRow = (feats: number[]) =>
    Math.max(0, Math.min(100, intercept + feats.reduce((s, f, idx) => s + f * beta[idx], 0)));

  const preds = dataset.map((r) => predictRow(r.slice(0, p)));
  const yMean = y.reduce((s, v) => s + v, 0) / n;
  let ssRes = 0;
  let ssTot = 0;
  let absErr = 0;
  for (let i = 0; i < n; i++) {
    const err = y[i] - preds[i];
    ssRes += err * err;
    ssTot += (y[i] - yMean) * (y[i] - yMean);
    absErr += Math.abs(err);
  }
  const r2 = ssTot > 1e-6 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const mae = absErr / n;
  const rmse = Math.sqrt(ssRes / n);

  const queryFeats = [
    input.studyHours,
    input.prevQuizScore,
    input.topicsCompleted,
    input.revisionFrequency,
    input.quizAccuracy,
  ];
  const prediction = Math.round(predictRow(queryFeats) * 10) / 10;

  // Exact Linear SHAP values: phi_j = beta_j * (x_j - E[X_j])
  const featureMeans = FEATURE_NAMES.map(
    (_, j) => dataset.reduce((s, r) => s + r[j], 0) / n
  );
  const shapContributions = FEATURE_NAMES.map((feature, j) => ({
    feature,
    value: queryFeats[j],
    baselineMean: Math.round(featureMeans[j] * 100) / 100,
    shapValue: Math.round(beta[j] * (queryFeats[j] - featureMeans[j]) * 100) / 100,
  }));

  const coefficients: Record<string, number> = {};
  FEATURE_NAMES.forEach((f, j) => {
    coefficients[f] = Math.round(beta[j] * 1000) / 1000;
  });

  return {
    modelName: 'Ridge-Stabilized Multiple Linear Regression + Linear SHAP',
    dataSource: usingReal ? 'real_student_data' : 'synthetic_demonstration',
    sampleCount: n,
    features: FEATURE_NAMES,
    coefficients,
    intercept: Math.round(intercept * 1000) / 1000,
    metrics: {
      r2: Math.round(r2 * 1000) / 1000,
      mae: Math.round(mae * 100) / 100,
      rmse: Math.round(rmse * 100) / 100,
    },
    prediction,
    shapContributions,
    limitations: usingReal
      ? 'Fitted on your recorded quiz history; linear models assume additive independent effects and may underestimate sudden mastery leaps.'
      : 'Trained on a clearly labeled 24-sample synthetic academic demonstration dataset because fewer than 6 real sequential quiz attempts exist yet. Results are illustrative.',
    runtime: 'typescript',
  };
}

export async function runKMeansClustering(
  userId: string,
  requestedK = 3
): Promise<KMeansClusterResult> {
  const dashboard = await getProgressDashboard(userId, 'all');
  const k = Math.max(2, Math.min(4, Math.round(requestedK)));

  const realPoints = dashboard.subjectPerformance.map((s) => ({
    name: s.subject,
    mastery: s.mastery,
    studyMinutes: Math.max(5, s.studyMinutes),
    quizAccuracy: s.quizAccuracy ?? s.mastery,
  }));

  const usingReal = realPoints.length >= k + 2;
  const points = usingReal
    ? realPoints
    : [
        { name: 'AI Problem Formulation', mastery: 84, studyMinutes: 95, quizAccuracy: 88 },
        { name: 'BFS & DFS Search', mastery: 78, studyMinutes: 85, quizAccuracy: 82 },
        { name: 'Intelligent Agents', mastery: 72, studyMinutes: 70, quizAccuracy: 74 },
        { name: 'A* & Admissible Heuristics', mastery: 56, studyMinutes: 55, quizAccuracy: 58 },
        { name: 'Propositional & FOL Logic', mastery: 48, studyMinutes: 40, quizAccuracy: 50 },
        { name: 'Bayesian Reasoning', mastery: 35, studyMinutes: 25, quizAccuracy: 38 },
        { name: 'Backpropagation MLP', mastery: 32, studyMinutes: 20, quizAccuracy: 34 },
        { name: 'RAG & Hallucination Guard', mastery: 68, studyMinutes: 65, quizAccuracy: 72 },
      ];

  // Deterministic K-means++ style spread initialization from sorted mastery quantiles
  const sorted = [...points].sort((a, b) => a.mastery - b.mastery);
  let centroids = Array.from({ length: k }, (_, idx) => {
    const pick = sorted[Math.min(sorted.length - 1, Math.floor((idx * (sorted.length - 1)) / Math.max(1, k - 1)))];
    return { mastery: pick.mastery, studyMinutes: pick.studyMinutes, quizAccuracy: pick.quizAccuracy };
  });

  let assignments = Array(points.length).fill(0);
  let iterations = 0;

  const distSq = (
    p: { mastery: number; studyMinutes: number; quizAccuracy: number },
    c: { mastery: number; studyMinutes: number; quizAccuracy: number }
  ) =>
    Math.pow(p.mastery - c.mastery, 2) +
    Math.pow((p.studyMinutes - c.studyMinutes) * 0.8, 2) +
    Math.pow(p.quizAccuracy - c.quizAccuracy, 2);

  for (let iter = 0; iter < 25; iter++) {
    iterations++;
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = distSq(points[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }

    const sums = Array.from({ length: k }, () => ({ m: 0, s: 0, q: 0, count: 0 }));
    for (let i = 0; i < points.length; i++) {
      const c = assignments[i];
      sums[c].m += points[i].mastery;
      sums[c].s += points[i].studyMinutes;
      sums[c].q += points[i].quizAccuracy;
      sums[c].count++;
    }
    centroids = centroids.map((old, c) =>
      sums[c].count > 0
        ? {
            mastery: Math.round((sums[c].m / sums[c].count) * 10) / 10,
            studyMinutes: Math.round((sums[c].s / sums[c].count) * 10) / 10,
            quizAccuracy: Math.round((sums[c].q / sums[c].count) * 10) / 10,
          }
        : old
    );

    if (!changed) break;
  }

  let inertia = 0;
  for (let i = 0; i < points.length; i++) {
    inertia += distSq(points[i], centroids[assignments[i]]);
  }

  const clusters = centroids
    .map((centroid, cId) => {
      const members = points.filter((_, i) => assignments[i] === cId);
      const label =
        centroid.mastery >= 72
          ? 'Strong & Consistent'
          : centroid.mastery >= 50
            ? 'Developing / Practice Ready'
            : 'Priority Remediation Needed';
      return { clusterId: cId + 1, label, centroid, members };
    })
    .sort((a, b) => b.centroid.mastery - a.centroid.mastery);

  return {
    k,
    dataSource: usingReal ? 'real_student_data' : 'synthetic_demonstration',
    iterations,
    inertia: Math.round(inertia * 10) / 10,
    clusters,
    runtime: 'typescript',
  };
}

export function runQLearningDemo(params: {
  episodes?: number;
  alpha?: number;
  gamma?: number;
  epsilon?: number;
}): QLearningResult {
  const states = ['Low Mastery (<40%)', 'Intermediate (40-75%)', 'High Mastery (>75%)'];
  const actions = ['Visual Concept Map', 'Review Fundamentals', 'Interactive Quiz', 'Coding Challenge Lab'];
  const episodes = Math.max(20, Math.min(250, Math.round(params.episodes ?? 80)));
  const alpha = Math.max(0.05, Math.min(0.8, Number(params.alpha ?? 0.25)));
  const gamma = Math.max(0.1, Math.min(0.99, Number(params.gamma ?? 0.9)));
  const epsilon = Math.max(0.05, Math.min(0.5, Number(params.epsilon ?? 0.2)));

  // Deterministic pseudo-random generator for reproducible educational runs
  let seed = episodes * 97 + Math.round(alpha * 100) + Math.round(gamma * 100);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // True environment transition rewards (grounded educational intuition):
  // Low mastery benefits most from Review Fundamentals / Visual Map;
  // Intermediate benefits most from Interactive Quiz;
  // High mastery benefits most from Coding Challenge Lab.
  const rewardMatrix: number[][] = [
    [+7, +11, +1, -4], // Low Mastery
    [+5, +3, +12, +6], // Intermediate
    [+2, -2, +6, +14], // High Mastery
  ];

  const Q: number[][] = Array.from({ length: states.length }, () =>
    Array(actions.length).fill(0)
  );
  const rewardHistory: Array<{ episode: number; totalReward: number; avgReward: number }> = [];
  let runningReward = 0;

  for (let ep = 1; ep <= episodes; ep++) {
    let s = ep % states.length;
    let epReward = 0;
    const effectiveEpsilon = Math.max(epsilon, 0.85 * (1 - ep / episodes));
    for (let step = 0; step < 4; step++) {
      let a = 0;
      if (rand() < effectiveEpsilon) {
        a = Math.floor(rand() * actions.length);
      } else {
        let bestVal = -Infinity;
        for (let cand = 0; cand < actions.length; cand++) {
          if (Q[s][cand] > bestVal) {
            bestVal = Q[s][cand];
            a = cand;
          }
        }
      }

      const noise = (rand() - 0.5) * 1.5;
      const r = rewardMatrix[s][a] + noise;
      const nextS = r > 6 ? Math.min(states.length - 1, s + 1) : r < 0 ? Math.max(0, s - 1) : s;
      const maxNextQ = Math.max(...Q[nextS]);
      Q[s][a] = Q[s][a] + alpha * (r + gamma * maxNextQ - Q[s][a]);
      epReward += r;
      s = nextS;
    }

    runningReward += epReward;
    if (ep === 1 || ep % Math.max(1, Math.floor(episodes / 20)) === 0 || ep === episodes) {
      rewardHistory.push({
        episode: ep,
        totalReward: Math.round(epReward * 10) / 10,
        avgReward: Math.round((runningReward / ep) * 10) / 10,
      });
    }
  }

  const qTable = states.map((state, sIdx) => {
    const values: Record<string, number> = {};
    let bestAction = actions[0];
    let bestVal = -Infinity;
    actions.forEach((act, aIdx) => {
      const val = Math.round(Q[sIdx][aIdx] * 100) / 100;
      values[act] = val;
      if (val > bestVal) {
        bestVal = val;
        bestAction = act;
      }
    });
    return { state, values, bestAction };
  });

  return {
    states,
    actions,
    episodes,
    alpha,
    gamma,
    epsilon,
    qTable,
    rewardHistory,
    policySummary: qTable.map((row) => `${row.state} -> ${row.bestAction}`).join(' | '),
  };
}

export function trainAndPredictNeuralNet(params: {
  studyHours: number;
  prevQuizScore: number;
  topicsCompleted: number;
  revisionFrequency: number;
  quizAccuracy: number;
  epochs?: number;
  learningRate?: number;
  activation?: 'relu' | 'tanh' | 'sigmoid';
}): DeepLearningMlpResult {
  const epochs = Math.max(25, Math.min(200, Math.round(params.epochs ?? 100)));
  const lr = Math.max(0.005, Math.min(0.25, Number(params.learningRate ?? 0.06)));
  const activation = params.activation ?? 'tanh';

  // Normalize features to [0, 1]
  const scales = [12, 100, 10, 6, 100];
  const normalize = (feats: number[]) => feats.map((v, i) => Math.max(0, Math.min(1, v / scales[i])));

  const X = SYNTHETIC_ACADEMIC_DATASET.map((r) => normalize(r.slice(0, 5)));
  const Y = SYNTHETIC_ACADEMIC_DATASET.map((r) => r[5] / 100);

  // Architecture: 5 inputs -> 4 hidden -> 1 output
  const inSize = 5;
  const hidSize = 4;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return (seed / 4294967296) * 2 - 1;
  };

  const W1: number[][] = Array.from({ length: hidSize }, () =>
    Array.from({ length: inSize }, () => rand() * 0.4)
  );
  const b1: number[] = Array(hidSize).fill(0);
  const W2: number[] = Array.from({ length: hidSize }, () => rand() * 0.4);
  let b2 = 0.35;

  const act = (z: number) => {
    if (activation === 'relu') return Math.max(0, z);
    if (activation === 'sigmoid') return 1 / (1 + Math.exp(-z));
    return Math.tanh(z);
  };
  const actDeriv = (z: number, a: number) => {
    if (activation === 'relu') return z > 0 ? 1 : 0;
    if (activation === 'sigmoid') return a * (1 - a);
    return 1 - a * a;
  };
  const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));

  const lossHistory: Array<{ epoch: number; loss: number }> = [];
  const n = X.length;

  const forward = (x: number[]) => {
    const z1 = W1.map((row, h) => row.reduce((s, w, i) => s + w * x[i], b1[h]));
    const a1 = z1.map(act);
    const z2 = a1.reduce((s, a, h) => s + a * W2[h], b2);
    const yHat = sigmoid(z2);
    return { z1, a1, z2, yHat };
  };

  for (let ep = 1; ep <= epochs; ep++) {
    let totalLoss = 0;
    for (let idx = 0; idx < n; idx++) {
      const x = X[idx];
      const y = Y[idx];
      const { z1, a1, yHat } = forward(x);
      const err = yHat - y;
      totalLoss += err * err;

      // Backpropagation gradients (MSE + Sigmoid output)
      const dZ2 = 2 * err * yHat * (1 - yHat);
      for (let h = 0; h < hidSize; h++) {
        const dH = dZ2 * W2[h] * actDeriv(z1[h], a1[h]);
        W2[h] -= lr * dZ2 * a1[h];
        b1[h] -= lr * dH;
        for (let i = 0; i < inSize; i++) {
          W1[h][i] -= lr * dH * x[i];
        }
      }
      b2 -= lr * dZ2;
    }

    const mse = totalLoss / n;
    if (ep === 1 || ep % Math.max(1, Math.floor(epochs / 20)) === 0 || ep === epochs) {
      lossHistory.push({ epoch: ep, loss: Math.round(mse * 100000) / 100000 });
    }
  }

  let absErr = 0;
  for (let i = 0; i < n; i++) {
    absErr += Math.abs(forward(X[i]).yHat * 100 - Y[i] * 100);
  }
  const validationMae = Math.round((absErr / n) * 100) / 100;

  const queryX = normalize([
    params.studyHours,
    params.prevQuizScore,
    params.topicsCompleted,
    params.revisionFrequency,
    params.quizAccuracy,
  ]);
  const queryOut = forward(queryX);
  const prediction = Math.round(queryOut.yHat * 1000) / 10;

  return {
    architecture: `MLP (5 -> ${hidSize} [${activation.toUpperCase()}] -> 1 [Sigmoid])`,
    activation,
    epochs,
    learningRate: lr,
    dataSource: 'synthetic_demonstration',
    sampleCount: n,
    finalLoss: lossHistory[lossHistory.length - 1]?.loss ?? 0,
    validationMae,
    prediction,
    lossHistory,
    layerActivations: [
      { layerName: 'Input Layer (5 normalized features)', values: queryX.map((v) => Math.round(v * 100) / 100) },
      { layerName: `Hidden Layer (${hidSize} neurons)`, values: queryOut.a1.map((v) => Math.round(v * 100) / 100) },
      { layerName: 'Output Neuron (Predicted Score)', values: [Math.round(queryOut.yHat * 100) / 100] },
    ],
    limitations:
      'Experimental educational neural network trained on 24 synthetic records. Small sample sizes do not guarantee reliable generalization on real high-stakes exams.',
    runtime: 'typescript',
  };
}

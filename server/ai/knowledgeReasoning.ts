import {
  BayesMasteryResult,
  ExpertRuleEvaluation,
  FolInferenceResult,
  KnowledgeNodeRecord,
  PropositionalLogicResult,
  TopicFrameRecord,
} from '../types.js';

export const CSE276_TOPIC_FRAMES: Omit<TopicFrameRecord, 'masteryLevel'>[] = [
  {
    id: 'ai_intro',
    topic: 'Foundations of AI & Problem Formulation',
    subject: 'CSE276 Unit I',
    unit: 'Unit I',
    difficulty: 1,
    prerequisites: [],
    estimatedMinutes: 35,
    learningResources: ['AI vs ML vs DL vs Data Science comparison', 'State-space representation'],
    semanticRelations: [
      { relation: 'prerequisite_of', target: 'State Space & Uninformed Search' },
      { relation: 'prerequisite_of', target: 'Intelligent Agents & PEAS' },
    ],
  },
  {
    id: 'uninformed',
    topic: 'Uninformed Search (BFS & DFS)',
    subject: 'CSE276 Unit II',
    unit: 'Unit II',
    difficulty: 2,
    prerequisites: ['Foundations of AI & Problem Formulation'],
    estimatedMinutes: 45,
    learningResources: ['FIFO Queue BFS Trace', 'LIFO Stack DFS Trace'],
    semanticRelations: [
      { relation: 'extends', target: 'Foundations of AI & Problem Formulation' },
      { relation: 'prerequisite_of', target: 'Heuristic Search (Best-First, A*, Hill Climbing)' },
    ],
  },
  {
    id: 'heuristics',
    topic: 'Heuristic Search (Best-First, A*, Hill Climbing)',
    subject: 'CSE276 Unit II',
    unit: 'Unit II',
    difficulty: 4,
    prerequisites: ['Uninformed Search (BFS & DFS)'],
    estimatedMinutes: 60,
    learningResources: ['f(n) = g(n) + h(n) Admissibility Proof', 'Hill Climbing Schedule Optimizer'],
    semanticRelations: [
      { relation: 'uses', target: 'Admissible Heuristic Functions' },
      { relation: 'prerequisite_of', target: 'Knowledge Representation & Reasoning' },
    ],
  },
  {
    id: 'knowledge_rep',
    topic: 'Knowledge Representation, Logic & Bayes',
    subject: 'CSE276 Unit II',
    unit: 'Unit II',
    difficulty: 4,
    prerequisites: ['Foundations of AI & Problem Formulation'],
    estimatedMinutes: 55,
    learningResources: ['Semantic Networks & Frames', 'Truth Table & FOL Inference', 'Bayes Theorem'],
    semanticRelations: [
      { relation: 'includes', target: 'Propositional & First-Order Logic' },
      { relation: 'includes', target: 'Bayesian Mastery Inference' },
    ],
  },
  {
    id: 'agents',
    topic: 'Intelligent Agents & PEAS Architecture',
    subject: 'CSE276 Unit III',
    unit: 'Unit III',
    difficulty: 3,
    prerequisites: ['Foundations of AI & Problem Formulation', 'Heuristic Search (Best-First, A*, Hill Climbing)'],
    estimatedMinutes: 50,
    learningResources: ['5 Agent Types Matrix', 'Multi-Agent Coordinator Lab'],
    semanticRelations: [
      { relation: 'governed_by', target: 'PEAS Framework' },
      { relation: 'coordinates', target: 'Tutor, Planner, Assessment, Revision Agents' },
    ],
  },
  {
    id: 'ml_core',
    topic: 'Supervised, Unsupervised & Reinforcement Learning',
    subject: 'CSE276 Unit IV',
    unit: 'Unit IV',
    difficulty: 4,
    prerequisites: ['Knowledge Representation, Logic & Bayes'],
    estimatedMinutes: 65,
    learningResources: ['Linear Regression & R²/MAE', 'K-Means Clustering', 'Q-Learning Policy'],
    semanticRelations: [
      { relation: 'prerequisite_of', target: 'Neural Networks & Deep Learning' },
      { relation: 'explained_by', target: 'SHAP Feature Attribution' },
    ],
  },
  {
    id: 'dl_nn',
    topic: 'Neural Networks & Modern AI Paradigms',
    subject: 'CSE276 Unit IV',
    unit: 'Unit IV',
    difficulty: 5,
    prerequisites: ['Supervised, Unsupervised & Reinforcement Learning'],
    estimatedMinutes: 70,
    learningResources: ['Backpropagation MLP Trainer', 'Foundation Models vs Edge vs Tiny AI'],
    semanticRelations: [
      { relation: 'prerequisite_of', target: 'Generative AI, LLMs & RAG' },
    ],
  },
  {
    id: 'genai_rag',
    topic: 'Generative AI, Prompting, RAG & Responsible AI',
    subject: 'CSE276 Unit V',
    unit: 'Unit V',
    difficulty: 4,
    prerequisites: ['Neural Networks & Modern AI Paradigms'],
    estimatedMinutes: 60,
    learningResources: ['Prompt Engineering Playground', 'Cosine Vector RAG & Hallucination Guard'],
    semanticRelations: [
      { relation: 'grounded_by', target: 'Responsible & Explainable AI' },
    ],
  },
  {
    id: 'ecosystem',
    topic: 'AI Ecosystem, Libraries, AGI & Sustainable AI',
    subject: 'CSE276 Unit VI',
    unit: 'Unit VI',
    difficulty: 2,
    prerequisites: ['Generative AI, Prompting, RAG & Responsible AI'],
    estimatedMinutes: 40,
    learningResources: ['Python/TS AI Stack Matrix', 'MLOps Lifecycle & Green AI'],
    semanticRelations: [
      { relation: 'synthesizes', target: 'All CSE276 Units I-V' },
    ],
  },
];

export function buildTopicFramesWithMastery(
  nodes: KnowledgeNodeRecord[]
): TopicFrameRecord[] {
  const byLabel = new Map<string, number>();
  for (const n of nodes) {
    byLabel.set(n.label.toLowerCase(), n.mastery_score);
  }

  return CSE276_TOPIC_FRAMES.map((frame) => {
    let matched = 0;
    for (const [label, score] of byLabel.entries()) {
      if (
        frame.topic.toLowerCase().includes(label) ||
        label.includes(frame.id.replace('_', ' '))
      ) {
        matched = Math.max(matched, score);
      }
    }
    return {
      ...frame,
      masteryLevel: matched,
    };
  });
}

export function evaluateExpertSystem(params: {
  quizAccuracy: number;
  masteryScore: number;
  examDaysLeft: number;
  incompletePrerequisites: string[];
  weakTopics: string[];
  strongTopics: string[];
  daysSinceLastRevision?: number;
}): {
  triggeredRules: ExpertRuleEvaluation[];
  allRules: ExpertRuleEvaluation[];
  summary: string;
} {
  const daysRevision = params.daysSinceLastRevision ?? 4;
  const rules: ExpertRuleEvaluation[] = [
    {
      ruleId: 'R1',
      condition: 'IF quiz_score < 40%',
      action: 'THEN recommend foundational concept walkthrough & beginner examples',
      triggered: params.quizAccuracy > 0 && params.quizAccuracy < 40,
      reason:
        params.quizAccuracy > 0 && params.quizAccuracy < 40
          ? `Triggered because recent quiz accuracy is ${params.quizAccuracy}% (< 40% threshold).`
          : `Not triggered (quiz accuracy ${params.quizAccuracy}% >= 40% or no quiz yet).`,
      priority: 100,
      recommendedActionType: 'basics',
      targetTopics: params.weakTopics.slice(0, 3),
    },
    {
      ruleId: 'R2',
      condition: 'IF incomplete_prerequisites > 0',
      action: 'THEN schedule prerequisite topics before dependent advanced units',
      triggered: params.incompletePrerequisites.length > 0,
      reason:
        params.incompletePrerequisites.length > 0
          ? `Triggered because ${params.incompletePrerequisites.length} prerequisite topic(s) remain below mastery: ${params.incompletePrerequisites.slice(0, 3).join(', ')}.`
          : 'Not triggered (all tracked prerequisites satisfied).',
      priority: 95,
      recommendedActionType: 'prerequisite',
      targetTopics: params.incompletePrerequisites.slice(0, 3),
    },
    {
      ruleId: 'R3',
      condition: 'IF exam_days_left <= 7 AND weak_topics_exist',
      action: 'THEN prioritize weak & high-weightage exam topics immediately',
      triggered: params.examDaysLeft <= 7 && params.weakTopics.length > 0,
      reason:
        params.examDaysLeft <= 7 && params.weakTopics.length > 0
          ? `Triggered because exam is in ${params.examDaysLeft} day(s) and weak topics exist (${params.weakTopics.slice(0, 2).join(', ')}).`
          : `Not triggered (exam window ${params.examDaysLeft} days or no weak topics flagged).`,
      priority: 90,
      recommendedActionType: 'exam_focus',
      targetTopics: params.weakTopics.slice(0, 3),
    },
    {
      ruleId: 'R4',
      condition: 'IF mastery > 80%',
      action: 'THEN recommend advanced topics, multi-concept synthesis & coding labs',
      triggered: params.masteryScore > 80,
      reason:
        params.masteryScore > 80
          ? `Triggered because topic mastery is ${params.masteryScore}% (> 80%).`
          : `Not triggered (current mastery ${params.masteryScore}% <= 80%).`,
      priority: 65,
      recommendedActionType: 'advanced',
      targetTopics: params.strongTopics.slice(0, 3),
    },
    {
      ruleId: 'R5',
      condition: 'IF days_since_revision >= 4 AND mastery BETWEEN 40% AND 80%',
      action: 'THEN schedule spaced-repetition revision & quick recall flashcards',
      triggered:
        daysRevision >= 4 && params.masteryScore >= 40 && params.masteryScore <= 80,
      reason:
        daysRevision >= 4 && params.masteryScore >= 40 && params.masteryScore <= 80
          ? `Triggered because ${daysRevision} days passed since revision with intermediate mastery (${params.masteryScore}%).`
          : `Not triggered (revision gap ${daysRevision}d, mastery ${params.masteryScore}%).`,
      priority: 75,
      recommendedActionType: 'revision',
      targetTopics: params.weakTopics.length > 0 ? params.weakTopics.slice(0, 2) : ['Core Course Topics'],
    },
  ];

  const triggeredRules = rules
    .filter((r) => r.triggered)
    .sort((a, b) => b.priority - a.priority);

  const summary =
    triggeredRules.length > 0
      ? `${triggeredRules.length} expert rule(s) fired: ${triggeredRules.map((r) => r.ruleId).join(', ')}. Top recommendation: ${triggeredRules[0].action}.`
      : 'No urgent remediation rules triggered; continue balanced VARK progression across upcoming units.';

  return { triggeredRules, allRules: rules, summary };
}

// =========================================================================
// Propositional Logic Lexer, Recursive-Descent Parser & Truth Table
// =========================================================================

type PropToken =
  | { type: 'VAR'; value: string }
  | { type: 'NOT' }
  | { type: 'AND' }
  | { type: 'OR' }
  | { type: 'XOR' }
  | { type: 'IMPLIES' }
  | { type: 'IFF' }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' };

function tokenizeProp(formula: string): PropToken[] {
  const tokens: PropToken[] = [];
  let i = 0;
  const s = formula.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }
    if (s.slice(i, i + 3) === '<->' || ch === '↔') {
      tokens.push({ type: 'IFF' });
      i += ch === '↔' ? 1 : 3;
      continue;
    }
    if (s.slice(i, i + 2) === '->' || ch === '→') {
      tokens.push({ type: 'IMPLIES' });
      i += ch === '→' ? 1 : 2;
      continue;
    }
    if (ch === '!' || ch === '~' || ch === '¬') {
      tokens.push({ type: 'NOT' });
      i++;
      continue;
    }
    if (s.slice(i, i + 2) === '&&' || ch === '&' || ch === '∧') {
      tokens.push({ type: 'AND' });
      i += s.slice(i, i + 2) === '&&' ? 2 : 1;
      continue;
    }
    if (s.slice(i, i + 2) === '||' || ch === '|' || ch === '∨') {
      tokens.push({ type: 'OR' });
      i += s.slice(i, i + 2) === '||' ? 2 : 1;
      continue;
    }
    if (ch === '^' || ch === '⊕') {
      tokens.push({ type: 'XOR' });
      i++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let word = '';
      while (i < s.length && /[A-Za-z]/.test(s[i])) {
        word += s[i];
        i++;
      }
      const upper = word.toUpperCase();
      if (upper === 'NOT') tokens.push({ type: 'NOT' });
      else if (upper === 'AND') tokens.push({ type: 'AND' });
      else if (upper === 'OR') tokens.push({ type: 'OR' });
      else if (upper === 'XOR') tokens.push({ type: 'XOR' });
      else if (upper === 'IMPLIES') tokens.push({ type: 'IMPLIES' });
      else if (upper === 'IFF') tokens.push({ type: 'IFF' });
      else if (upper.length === 1) tokens.push({ type: 'VAR', value: upper });
      else throw new Error(`Unsupported token "${word}". Use single-letter variables (P, Q, R, S) and operators (AND, OR, NOT, XOR, ->, <->).`);
      continue;
    }
    throw new Error(`Unexpected symbol "${ch}" in propositional formula.`);
  }
  return tokens;
}

type PropAst =
  | { kind: 'var'; name: string }
  | { kind: 'not'; expr: PropAst }
  | { kind: 'bin'; op: 'AND' | 'OR' | 'XOR' | 'IMPLIES' | 'IFF'; left: PropAst; right: PropAst };

function parsePropTokens(tokens: PropToken[]): PropAst {
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseIff = (): PropAst => {
    let left = parseImplies();
    while (peek()?.type === 'IFF') {
      consume();
      left = { kind: 'bin', op: 'IFF', left, right: parseImplies() };
    }
    return left;
  };
  const parseImplies = (): PropAst => {
    const left = parseOr();
    if (peek()?.type === 'IMPLIES') {
      consume();
      return { kind: 'bin', op: 'IMPLIES', left, right: parseImplies() };
    }
    return left;
  };
  const parseOr = (): PropAst => {
    let left = parseXor();
    while (peek()?.type === 'OR') {
      consume();
      left = { kind: 'bin', op: 'OR', left, right: parseXor() };
    }
    return left;
  };
  const parseXor = (): PropAst => {
    let left = parseAnd();
    while (peek()?.type === 'XOR') {
      consume();
      left = { kind: 'bin', op: 'XOR', left, right: parseAnd() };
    }
    return left;
  };
  const parseAnd = (): PropAst => {
    let left = parseNot();
    while (peek()?.type === 'AND') {
      consume();
      left = { kind: 'bin', op: 'AND', left, right: parseNot() };
    }
    return left;
  };
  const parseNot = (): PropAst => {
    if (peek()?.type === 'NOT') {
      consume();
      return { kind: 'not', expr: parseNot() };
    }
    return parsePrimary();
  };
  const parsePrimary = (): PropAst => {
    const t = peek();
    if (!t) throw new Error('Unexpected end of formula.');
    if (t.type === 'VAR') {
      consume();
      return { kind: 'var', name: t.value };
    }
    if (t.type === 'LPAREN') {
      consume();
      const inner = parseIff();
      if (peek()?.type !== 'RPAREN') throw new Error('Missing closing parenthesis ")".');
      consume();
      return inner;
    }
    throw new Error(`Unexpected token "${t.type}" in formula.`);
  };

  const ast = parseIff();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing symbols in formula.');
  }
  return ast;
}

function evalAst(ast: PropAst, env: Record<string, boolean>): boolean {
  if (ast.kind === 'var') return Boolean(env[ast.name]);
  if (ast.kind === 'not') return !evalAst(ast.expr, env);
  const l = evalAst(ast.left, env);
  const r = evalAst(ast.right, env);
  switch (ast.op) {
    case 'AND':
      return l && r;
    case 'OR':
      return l || r;
    case 'XOR':
      return l !== r;
    case 'IMPLIES':
      return !l || r;
    case 'IFF':
      return l === r;
  }
}

export function evaluatePropositionalFormula(formula: string): PropositionalLogicResult {
  const clean = formula.trim() || '(P -> Q) AND (NOT Q -> NOT P)';
  const tokens = tokenizeProp(clean);
  if (tokens.length === 0) {
    throw new Error('Please enter a propositional logic formula, e.g. (P AND Q) -> R.');
  }
  const ast = parsePropTokens(tokens);
  const vars = Array.from(
    new Set(
      tokens
        .filter((t): t is { type: 'VAR'; value: string } => t.type === 'VAR')
        .map((t) => t.value)
    )
  ).sort();

  if (vars.length === 0) {
    throw new Error('Formula must include at least one variable (e.g., P, Q).');
  }
  if (vars.length > 4) {
    throw new Error('Truth table generator supports up to 4 variables (16 rows) for clear display.');
  }

  const totalRows = 1 << vars.length;
  const rows: PropositionalLogicResult['rows'] = [];
  let trueCount = 0;

  for (let mask = totalRows - 1; mask >= 0; mask--) {
    const values: Record<string, boolean> = {};
    for (let idx = 0; idx < vars.length; idx++) {
      values[vars[idx]] = Boolean((mask >> (vars.length - 1 - idx)) & 1);
    }
    const result = evalAst(ast, values);
    if (result) trueCount++;
    rows.push({ values, result });
  }

  const classification: PropositionalLogicResult['classification'] =
    trueCount === totalRows
      ? 'Tautology'
      : trueCount === 0
        ? 'Contradiction'
        : 'Contingency';

  return {
    formula: clean,
    variables: vars,
    rows,
    classification,
    trueCount,
    totalRows,
  };
}

// =========================================================================
// First-Order Predicate Logic (FOL) Unification & Forward Chaining
// =========================================================================

interface Atom {
  pred: string;
  args: string[];
}

function parseAtom(raw: string): Atom | null {
  const m = raw.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\(([^)]+)\)$/);
  if (!m) return null;
  return {
    pred: m[1],
    args: m[2].split(',').map((a) => a.trim()),
  };
}

function formatAtom(a: Atom): string {
  return `${a.pred}(${a.args.join(', ')})`;
}

function isVariable(term: string): boolean {
  return /^[a-z]$|^[A-Z]$/.test(term) || term.startsWith('?');
}

function unifyAtom(pattern: Atom, fact: Atom, subst: Record<string, string>): Record<string, string> | null {
  if (pattern.pred !== fact.pred || pattern.args.length !== fact.args.length) return null;
  const next = { ...subst };
  for (let i = 0; i < pattern.args.length; i++) {
    const pArg = pattern.args[i];
    const fArg = fact.args[i];
    if (isVariable(pArg)) {
      if (pArg in next) {
        if (next[pArg] !== fArg) return null;
      } else {
        next[pArg] = fArg;
      }
    } else if (pArg !== fArg) {
      return null;
    }
  }
  return next;
}

export function runFolInference(params: {
  facts?: string[];
  rules?: string[];
  query?: string;
}): FolInferenceResult {
  const defaultFacts = [
    'Prerequisite(BFS, AStar)',
    'Prerequisite(AStar, MultiAgentPlanner)',
    'Mastered(Student, BFS)',
    'ScoreLow(Student, Heuristics)',
    'ExamSoon(CSE276)',
  ];
  const defaultRules = [
    'Prerequisite(X, Y) AND Mastered(S, X) -> CanStudy(S, Y)',
    'ScoreLow(S, T) AND ExamSoon(CSE276) -> NeedsRevision(S, T)',
    'CanStudy(S, AStar) AND ScoreLow(S, Heuristics) -> Recommend(S, AdmissibleHeuristics)',
  ];

  const facts = (params.facts?.length ? params.facts : defaultFacts).map((f) => f.trim()).filter(Boolean);
  const rules = (params.rules?.length ? params.rules : defaultRules).map((r) => r.trim()).filter(Boolean);
  const query = (params.query || 'CanStudy(Student, AStar)').trim();

  const factSet = new Set<string>(facts);
  const parsedFacts: Atom[] = facts.map(parseAtom).filter((x): x is Atom => x !== null);
  const derivedFacts: string[] = [];
  const proofTrace: string[] = [`Loaded ${parsedFacts.length} ground fact(s) into knowledge base.`];

  let changed = true;
  let pass = 0;
  while (changed && pass < 8) {
    changed = false;
    pass++;
    for (const ruleStr of rules) {
      const parts = ruleStr.split(/->|→/);
      if (parts.length !== 2) continue;
      const bodyAtoms = parts[0]
        .split(/\bAND\b|&&|∧/i)
        .map(parseAtom)
        .filter((x): x is Atom => x !== null);
      const headAtom = parseAtom(parts[1]);
      if (!headAtom || bodyAtoms.length === 0) continue;

      let bindings: Array<Record<string, string>> = [{}];
      for (const bodyAtom of bodyAtoms) {
        const nextBindings: Array<Record<string, string>> = [];
        for (const subst of bindings) {
          for (const fact of parsedFacts) {
            const unified = unifyAtom(bodyAtom, fact, subst);
            if (unified) nextBindings.push(unified);
          }
        }
        bindings = nextBindings;
      }

      for (const subst of bindings) {
        const derivedAtom: Atom = {
          pred: headAtom.pred,
          args: headAtom.args.map((a) => (isVariable(a) && subst[a] ? subst[a] : a)),
        };
        const formatted = formatAtom(derivedAtom);
        if (!factSet.has(formatted)) {
          factSet.add(formatted);
          parsedFacts.push(derivedAtom);
          derivedFacts.push(formatted);
          changed = true;
          proofTrace.push(
            `Pass ${pass}: Applied "${ruleStr}" with substitution ${JSON.stringify(subst)} => derived ${formatted}`
          );
        }
      }
    }
  }

  const entailed = factSet.has(query);
  proofTrace.push(
    entailed
      ? `Query "${query}" is ENTAILED by the knowledge base.`
      : `Query "${query}" could not be derived from the current facts and rules.`
  );

  return {
    facts,
    rules,
    query,
    entailed,
    derivedFacts,
    proofTrace,
  };
}

// =========================================================================
// Bayesian Mastery Reasoning
// =========================================================================

export function computeBayesianMastery(params: {
  topic: string;
  priorMastery: number;
  quizPassed: boolean;
  likelihoodCorrectGivenMastery?: number;
  likelihoodCorrectGivenNonMastery?: number;
}): BayesMasteryResult {
  const pA = Math.max(0.02, Math.min(0.98, params.priorMastery));
  const sens = Math.max(0.55, Math.min(0.99, params.likelihoodCorrectGivenMastery ?? 0.88));
  const fpr = Math.max(0.02, Math.min(0.45, params.likelihoodCorrectGivenNonMastery ?? 0.22));

  // Evidence E is either "Passed / Correct" or "Missed / Incorrect"
  const pBGivenA = params.quizPassed ? sens : 1 - sens;
  const pBGivenNotA = params.quizPassed ? fpr : 1 - fpr;
  const pB = pBGivenA * pA + pBGivenNotA * (1 - pA);
  const posterior = (pBGivenA * pA) / Math.max(1e-9, pB);

  const r = (v: number) => Math.round(v * 10000) / 10000;
  const deltaPercent = Math.round((posterior - pA) * 1000) / 10;

  return {
    topic: params.topic.trim() || 'CSE276 Topic',
    priorMastery: r(pA),
    likelihoodGivenMastery: r(pBGivenA),
    likelihoodGivenNonMastery: r(pBGivenNotA),
    evidenceProbability: r(pB),
    posteriorMastery: r(posterior),
    deltaPercent,
    calibrationNote:
      'Illustrative Bayesian Knowledge Tracing parameters (customizable sensitivity P(Correct|Mastered) and guess rate P(Correct|Not Mastered)).',
    steps: [
      `1. Prior belief P(Mastery) = ${(pA * 100).toFixed(1)}%`,
      `2. Evidence observed: ${params.quizPassed ? 'Correct / Passed Assessment' : 'Incorrect / Missed Assessment'}`,
      `3. Likelihood P(Evidence | Mastery) = ${r(pBGivenA)}, False/Slip rate P(Evidence | ¬Mastery) = ${r(pBGivenNotA)}`,
      `4. Marginal probability P(Evidence) = (${r(pBGivenA)} × ${r(pA)}) + (${r(pBGivenNotA)} × ${r(1 - pA)}) = ${r(pB)}`,
      `5. Posterior P(Mastery | Evidence) = (${r(pBGivenA)} × ${r(pA)}) / ${r(pB)} = ${(posterior * 100).toFixed(2)}% (${deltaPercent >= 0 ? '+' : ''}${deltaPercent}% update)`,
    ],
  };
}

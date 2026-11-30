import {
  HillClimbingScheduleItem,
  HillClimbingScheduleResult,
  SearchAlgorithmId,
  SearchComparisonRow,
  SearchExecutionResult,
  SearchGraphDefinition,
  SearchGraphNode,
  SearchStepSnapshot,
} from '../types.js';

export const DEFAULT_CSE276_SEARCH_GRAPH: SearchGraphDefinition = {
  directed: true,
  nodes: [
    { id: 'ai_intro', label: 'Foundations of AI', x: 70, y: 170, heuristic: 10, difficulty: 1, mastery: 80, estimatedMinutes: 30 },
    { id: 'state_space', label: 'State Space Search', x: 220, y: 85, heuristic: 8, difficulty: 2, mastery: 65, estimatedMinutes: 40 },
    { id: 'agents', label: 'Intelligent Agents', x: 220, y: 255, heuristic: 7, difficulty: 2, mastery: 70, estimatedMinutes: 35 },
    { id: 'uninformed', label: 'BFS & DFS', x: 380, y: 55, heuristic: 7, difficulty: 2, mastery: 60, estimatedMinutes: 45 },
    { id: 'heuristics', label: 'Heuristics & A*', x: 380, y: 170, heuristic: 5, difficulty: 4, mastery: 45, estimatedMinutes: 60 },
    { id: 'knowledge_rep', label: 'Knowledge & Logic', x: 380, y: 280, heuristic: 5, difficulty: 3, mastery: 55, estimatedMinutes: 50 },
    { id: 'bayes', label: 'Bayesian Reasoning', x: 540, y: 255, heuristic: 4, difficulty: 4, mastery: 40, estimatedMinutes: 55 },
    { id: 'ml_core', label: 'Machine Learning', x: 540, y: 110, heuristic: 3, difficulty: 4, mastery: 50, estimatedMinutes: 65 },
    { id: 'dl_nn', label: 'Neural Networks', x: 700, y: 90, heuristic: 2, difficulty: 5, mastery: 35, estimatedMinutes: 70 },
    { id: 'genai_rag', label: 'GenAI & RAG Goal', x: 840, y: 175, heuristic: 0, difficulty: 5, mastery: 30, estimatedMinutes: 60 },
  ],
  edges: [
    { from: 'ai_intro', to: 'state_space', cost: 2 },
    { from: 'ai_intro', to: 'agents', cost: 3 },
    { from: 'state_space', to: 'uninformed', cost: 2 },
    { from: 'state_space', to: 'heuristics', cost: 4 },
    { from: 'agents', to: 'heuristics', cost: 3 },
    { from: 'agents', to: 'knowledge_rep', cost: 2 },
    { from: 'uninformed', to: 'ml_core', cost: 5 },
    { from: 'heuristics', to: 'ml_core', cost: 3 },
    { from: 'heuristics', to: 'bayes', cost: 3 },
    { from: 'knowledge_rep', to: 'bayes', cost: 2 },
    { from: 'ml_core', to: 'dl_nn', cost: 2 },
    { from: 'bayes', to: 'genai_rag', cost: 5 },
    { from: 'dl_nn', to: 'genai_rag', cost: 3 },
  ],
};

class MinHeap<T> {
  private items: T[] = [];
  constructor(private compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  toArray(): T[] {
    return [...this.items].sort(this.compare);
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.compare(this.items[idx], this.items[parent]) < 0) {
        [this.items[idx], this.items[parent]] = [this.items[parent], this.items[idx]];
        idx = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(idx: number): void {
    const n = this.items.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;
      if (left < n && this.compare(this.items[left], this.items[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && this.compare(this.items[right], this.items[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === idx) break;
      [this.items[idx], this.items[smallest]] = [this.items[smallest], this.items[idx]];
      idx = smallest;
    }
  }
}

function buildAdjacency(graph: SearchGraphDefinition): {
  nodeMap: Map<string, SearchGraphNode>;
  adj: Map<string, Array<{ to: string; cost: number }>>;
  revAdj: Map<string, Array<{ to: string; cost: number }>>;
} {
  const nodeMap = new Map<string, SearchGraphNode>();
  const adj = new Map<string, Array<{ to: string; cost: number }>>();
  const revAdj = new Map<string, Array<{ to: string; cost: number }>>();

  for (const n of graph.nodes) {
    nodeMap.set(n.id, n);
    adj.set(n.id, []);
    revAdj.set(n.id, []);
  }

  for (const e of graph.edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
    const cost = Math.max(0.1, Number(e.cost) || 1);
    adj.get(e.from)!.push({ to: e.to, cost });
    revAdj.get(e.to)!.push({ to: e.from, cost });
    if (graph.directed === false) {
      adj.get(e.to)!.push({ to: e.from, cost });
      revAdj.get(e.from)!.push({ to: e.to, cost });
    }
  }

  return { nodeMap, adj, revAdj };
}

function reconstructPath(
  parent: Map<string, string | null>,
  goalId: string,
  nodeMap: Map<string, SearchGraphNode>,
  adj: Map<string, Array<{ to: string; cost: number }>>
): { path: string[]; labels: string[]; totalCost: number } {
  const path: string[] = [];
  let cur: string | null | undefined = goalId;
  const guard = new Set<string>();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    path.unshift(cur);
    cur = parent.get(cur);
  }
  let totalCost = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const edge = adj.get(path[i])?.find((e) => e.to === path[i + 1]);
    totalCost += edge ? edge.cost : 0;
  }
  return {
    path,
    labels: path.map((id) => nodeMap.get(id)?.label ?? id),
    totalCost: Math.round(totalCost * 100) / 100,
  };
}

/**
 * Verifies whether every node's heuristic h(n) <= true shortest path cost to goalId
 * by running reverse Dijkstra from goalId.
 */
function checkHeuristicAdmissibility(
  graph: SearchGraphDefinition,
  goalId: string
): boolean {
  const { nodeMap, revAdj } = buildAdjacency(graph);
  if (!nodeMap.has(goalId)) return false;

  const dist = new Map<string, number>();
  for (const id of nodeMap.keys()) dist.set(id, Infinity);
  dist.set(goalId, 0);

  const pq = new MinHeap<{ id: string; d: number }>((a, b) => a.d - b.d);
  pq.push({ id: goalId, d: 0 });

  while (pq.size > 0) {
    const cur = pq.pop()!;
    if (cur.d > (dist.get(cur.id) ?? Infinity)) continue;
    for (const prev of revAdj.get(cur.id) ?? []) {
      const nextDist = cur.d + prev.cost;
      if (nextDist < (dist.get(prev.to) ?? Infinity)) {
        dist.set(prev.to, nextDist);
        pq.push({ id: prev.to, d: nextDist });
      }
    }
  }

  for (const node of graph.nodes) {
    const trueDist = dist.get(node.id) ?? Infinity;
    if (Number.isFinite(trueDist) && node.heuristic > trueDist + 1e-6) {
      return false;
    }
  }
  return true;
}

export function runSearchAlgorithm(
  algorithm: SearchAlgorithmId,
  graph: SearchGraphDefinition,
  startId: string,
  goalId: string
): SearchExecutionResult {
  const t0 = performance.now();
  const { nodeMap, adj } = buildAdjacency(graph);
  const startNode = nodeMap.get(startId);
  const goalNode = nodeMap.get(goalId);

  if (!startNode || !goalNode) {
    throw new Error('Selected start or goal node does not exist in the graph.');
  }

  const admissible = checkHeuristicAdmissibility(graph, goalId);
  const visitedOrder: string[] = [];
  const visitedSet = new Set<string>();
  const parent = new Map<string, string | null>();
  const gScore: Record<string, number> = { [startId]: 0 };
  const fScore: Record<string, number> = { [startId]: startNode.heuristic };
  const steps: SearchStepSnapshot[] = [];

  const hOf = (id: string) => nodeMap.get(id)?.heuristic ?? 0;
  const labelOf = (id: string) => nodeMap.get(id)?.label ?? id;

  let found = false;
  let notes = '';

  if (algorithm === 'bfs') {
    const queue: string[] = [startId];
    const inQueue = new Set<string>([startId]);
    parent.set(startId, null);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      inQueue.delete(cur);
      if (visitedSet.has(cur)) continue;
      visitedSet.add(cur);
      visitedOrder.push(cur);

      if (cur === goalId) {
        found = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur,
          currentLabel: labelOf(cur),
          frontier: queue.map((id) => ({ id, label: labelOf(id), g: gScore[id] ?? 0, h: hOf(id), f: gScore[id] ?? 0 })),
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Dequeued goal node "${labelOf(cur)}" from FIFO queue. Goal reached level by level!`,
        });
        break;
      }

      const newlyQueued: string[] = [];
      for (const edge of adj.get(cur) ?? []) {
        if (!visitedSet.has(edge.to) && !inQueue.has(edge.to)) {
          inQueue.add(edge.to);
          parent.set(edge.to, cur);
          gScore[edge.to] = (gScore[cur] ?? 0) + edge.cost;
          fScore[edge.to] = gScore[edge.to];
          queue.push(edge.to);
          newlyQueued.push(labelOf(edge.to));
        }
      }

      steps.push({
        step: steps.length + 1,
        currentNode: cur,
        currentLabel: labelOf(cur),
        frontier: queue.map((id) => ({ id, label: labelOf(id), g: gScore[id] ?? 0, h: hOf(id), f: gScore[id] ?? 0 })),
        visited: [...visitedOrder],
        gScore: { ...gScore },
        fScore: { ...fScore },
        explanation:
          newlyQueued.length > 0
            ? `Dequeued "${labelOf(cur)}" (FIFO) and enqueued unvisited neighbors: ${newlyQueued.join(', ')}.`
            : `Dequeued "${labelOf(cur)}" (FIFO); no new unvisited neighbors to enqueue.`,
      });
    }
    notes = 'BFS guarantees the fewest-hop path on unweighted graphs, exploring each depth level before going deeper.';
  } else if (algorithm === 'dfs') {
    const stack: string[] = [startId];
    parent.set(startId, null);

    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (visitedSet.has(cur)) continue;
      visitedSet.add(cur);
      visitedOrder.push(cur);

      if (cur === goalId) {
        found = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur,
          currentLabel: labelOf(cur),
          frontier: [...stack].reverse().map((id) => ({ id, label: labelOf(id), g: gScore[id] ?? 0, h: hOf(id), f: gScore[id] ?? 0 })),
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Popped goal node "${labelOf(cur)}" from LIFO stack. Deep traversal complete!`,
        });
        break;
      }

      const neighbors = [...(adj.get(cur) ?? [])].reverse();
      const pushed: string[] = [];
      for (const edge of neighbors) {
        if (!visitedSet.has(edge.to)) {
          if (!parent.has(edge.to)) parent.set(edge.to, cur);
          gScore[edge.to] = (gScore[cur] ?? 0) + edge.cost;
          fScore[edge.to] = gScore[edge.to];
          stack.push(edge.to);
          pushed.push(labelOf(edge.to));
        }
      }

      steps.push({
        step: steps.length + 1,
        currentNode: cur,
        currentLabel: labelOf(cur),
        frontier: [...stack].reverse().map((id) => ({ id, label: labelOf(id), g: gScore[id] ?? 0, h: hOf(id), f: gScore[id] ?? 0 })),
        visited: [...visitedOrder],
        gScore: { ...gScore },
        fScore: { ...fScore },
        explanation:
          pushed.length > 0
            ? `Popped "${labelOf(cur)}" (LIFO) and pushed deeper neighbors onto stack: ${pushed.reverse().join(', ')}.`
            : `Popped "${labelOf(cur)}" (LIFO); leaf/dead-end reached, backtracking via stack.`,
      });
    }
    notes = 'DFS explores deep branches using a LIFO stack; memory-efficient O(bd) but does not guarantee shortest cost path.';
  } else if (algorithm === 'best_first') {
    const pq = new MinHeap<{ id: string; h: number }>((a, b) => a.h - b.h);
    pq.push({ id: startId, h: startNode.heuristic });
    parent.set(startId, null);

    while (pq.size > 0) {
      const cur = pq.pop()!;
      if (visitedSet.has(cur.id)) continue;
      visitedSet.add(cur.id);
      visitedOrder.push(cur.id);

      if (cur.id === goalId) {
        found = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur.id,
          currentLabel: labelOf(cur.id),
          frontier: pq.toArray().map((x) => ({ id: x.id, label: labelOf(x.id), g: gScore[x.id] ?? 0, h: x.h, f: x.h })),
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Selected lowest heuristic goal "${labelOf(cur.id)}" (h=${cur.h}).`,
        });
        break;
      }

      const added: string[] = [];
      for (const edge of adj.get(cur.id) ?? []) {
        if (!visitedSet.has(edge.to)) {
          if (!parent.has(edge.to)) parent.set(edge.to, cur.id);
          gScore[edge.to] = (gScore[cur.id] ?? 0) + edge.cost;
          const h = hOf(edge.to);
          fScore[edge.to] = h;
          pq.push({ id: edge.to, h });
          added.push(`${labelOf(edge.to)}(h=${h})`);
        }
      }

      steps.push({
        step: steps.length + 1,
        currentNode: cur.id,
        currentLabel: labelOf(cur.id),
        frontier: pq.toArray().map((x) => ({ id: x.id, label: labelOf(x.id), g: gScore[x.id] ?? 0, h: x.h, f: x.h })),
        visited: [...visitedOrder],
        gScore: { ...gScore },
        fScore: { ...fScore },
        explanation: `Expanded greedy minimum-heuristic node "${labelOf(cur.id)}" (h=${cur.h})${added.length ? `, queued ${added.join(', ')}` : ''}.`,
      });
    }
    notes = 'Greedy Best-First Search orders priority queue solely by h(n); fast toward goal but ignores accumulated path cost g(n).';
  } else if (algorithm === 'astar') {
    const pq = new MinHeap<{ id: string; f: number; g: number }>((a, b) =>
      a.f !== b.f ? a.f - b.f : a.g - b.g
    );
    pq.push({ id: startId, f: startNode.heuristic, g: 0 });
    parent.set(startId, null);

    while (pq.size > 0) {
      const cur = pq.pop()!;
      if (visitedSet.has(cur.id)) continue;
      if (cur.g > (gScore[cur.id] ?? Infinity)) continue;

      visitedSet.add(cur.id);
      visitedOrder.push(cur.id);

      if (cur.id === goalId) {
        found = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur.id,
          currentLabel: labelOf(cur.id),
          frontier: pq.toArray().map((x) => ({ id: x.id, label: labelOf(x.id), g: x.g, h: hOf(x.id), f: x.f })),
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Expanded goal "${labelOf(cur.id)}" with optimal f(n) = g(${cur.g}) + h(0) = ${cur.f}.`,
        });
        break;
      }

      const relaxed: string[] = [];
      for (const edge of adj.get(cur.id) ?? []) {
        const tentativeG = (gScore[cur.id] ?? 0) + edge.cost;
        if (tentativeG < (gScore[edge.to] ?? Infinity)) {
          parent.set(edge.to, cur.id);
          gScore[edge.to] = Math.round(tentativeG * 100) / 100;
          const h = hOf(edge.to);
          const f = Math.round((tentativeG + h) * 100) / 100;
          fScore[edge.to] = f;
          pq.push({ id: edge.to, f, g: gScore[edge.to] });
          relaxed.push(`${labelOf(edge.to)}(g=${gScore[edge.to]},h=${h},f=${f})`);
        }
      }

      steps.push({
        step: steps.length + 1,
        currentNode: cur.id,
        currentLabel: labelOf(cur.id),
        frontier: pq.toArray().map((x) => ({ id: x.id, label: labelOf(x.id), g: x.g, h: hOf(x.id), f: x.f })),
        visited: [...visitedOrder],
        gScore: { ...gScore },
        fScore: { ...fScore },
        explanation: `Expanded "${labelOf(cur.id)}" (g=${cur.g}, h=${hOf(cur.id)}, f=${cur.f})${relaxed.length ? `; relaxed ${relaxed.join(', ')}` : ''}.`,
      });
    }
    notes = admissible
      ? 'Heuristic h(n) satisfies admissibility (h(n) <= true shortest remaining cost), so A* guarantees the minimum-cost optimal path.'
      : 'Warning: One or more nodes have h(n) > true remaining distance (inadmissible heuristic), so A* optimality is not strictly guaranteed on this graph.';
  } else {
    // Hill Climbing (Steepest local move toward lowest h(n))
    let cur = startId;
    parent.set(startId, null);
    let stuck = false;

    while (!stuck) {
      visitedSet.add(cur);
      visitedOrder.push(cur);

      if (cur === goalId) {
        found = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur,
          currentLabel: labelOf(cur),
          frontier: [],
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Reached goal "${labelOf(cur)}" (h=0) via greedy local ascent.`,
        });
        break;
      }

      const candidates = (adj.get(cur) ?? []).filter((e) => !visitedSet.has(e.to));
      if (candidates.length === 0) {
        stuck = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur,
          currentLabel: labelOf(cur),
          frontier: [],
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Local dead-end at "${labelOf(cur)}": no unvisited neighbors remain.`,
        });
        break;
      }

      let bestEdge = candidates[0];
      for (const c of candidates) {
        if (hOf(c.to) < hOf(bestEdge.to)) bestEdge = c;
      }

      if (hOf(bestEdge.to) >= hOf(cur)) {
        stuck = true;
        steps.push({
          step: steps.length + 1,
          currentNode: cur,
          currentLabel: labelOf(cur),
          frontier: candidates.map((c) => ({
            id: c.to,
            label: labelOf(c.to),
            g: (gScore[cur] ?? 0) + c.cost,
            h: hOf(c.to),
            f: hOf(c.to),
          })),
          visited: [...visitedOrder],
          gScore: { ...gScore },
          fScore: { ...fScore },
          explanation: `Local optimum / plateau reached at "${labelOf(cur)}" (h=${hOf(cur)}); best neighbor "${labelOf(bestEdge.to)}" has h=${hOf(bestEdge.to)} >= ${hOf(cur)}. Hill Climbing stops without backtracking.`,
        });
        break;
      }

      parent.set(bestEdge.to, cur);
      gScore[bestEdge.to] = (gScore[cur] ?? 0) + bestEdge.cost;
      fScore[bestEdge.to] = hOf(bestEdge.to);

      steps.push({
        step: steps.length + 1,
        currentNode: cur,
        currentLabel: labelOf(cur),
        frontier: candidates.map((c) => ({
          id: c.to,
          label: labelOf(c.to),
          g: (gScore[cur] ?? 0) + c.cost,
          h: hOf(c.to),
          f: hOf(c.to),
        })),
        visited: [...visitedOrder],
        gScore: { ...gScore },
        fScore: { ...fScore },
        explanation: `Moved from "${labelOf(cur)}" (h=${hOf(cur)}) to steeper neighbor "${labelOf(bestEdge.to)}" (h=${hOf(bestEdge.to)}).`,
      });
      cur = bestEdge.to;
    }
    notes = found
      ? 'Hill Climbing reached the goal with O(1) frontier memory because heuristics decreased monotonically along the local path.'
      : 'Hill Climbing halted at a local optimum or dead-end because it commits to one neighbor without keeping a backtracking frontier.';
  }

  const executionTimeMs = Math.max(0.01, Math.round((performance.now() - t0) * 1000) / 1000);
  const reconstructed = found
    ? reconstructPath(parent, goalId, nodeMap, adj)
    : { path: [], labels: [], totalCost: 0 };

  const names: Record<SearchAlgorithmId, string> = {
    bfs: 'Breadth-First Search (BFS)',
    dfs: 'Depth-First Search (DFS)',
    best_first: 'Greedy Best-First Search',
    astar: 'A* Search (f = g + h)',
    hill_climbing: 'Hill Climbing Local Search',
  };

  const frontierTypes: Record<SearchAlgorithmId, SearchExecutionResult['frontierType']> = {
    bfs: 'FIFO Queue',
    dfs: 'LIFO Stack',
    best_first: 'Priority Queue (h)',
    astar: 'Priority Queue (f=g+h)',
    hill_climbing: 'Local Best Neighbor',
  };

  return {
    algorithm,
    algorithmName: names[algorithm],
    found,
    startNode: startId,
    goalNode: goalId,
    visitedOrder,
    solutionPath: reconstructed.path,
    solutionLabels: reconstructed.labels,
    totalCost: reconstructed.totalCost,
    nodesExpanded: visitedOrder.length,
    executionTimeMs,
    admissibleHeuristic: admissible,
    optimalGuaranteed: algorithm === 'astar' && admissible,
    frontierType: frontierTypes[algorithm],
    steps,
    notes,
    runtime: 'typescript',
  };
}

export function compareAllSearchAlgorithms(
  graph: SearchGraphDefinition,
  startId: string,
  goalId: string
): SearchComparisonRow[] {
  const specs: Array<{
    id: SearchAlgorithmId;
    name: string;
    timeComplexity: string;
    spaceComplexity: string;
  }> = [
    { id: 'bfs', name: 'BFS (Queue)', timeComplexity: 'O(V + E)', spaceComplexity: 'O(V)' },
    { id: 'dfs', name: 'DFS (Stack)', timeComplexity: 'O(V + E)', spaceComplexity: 'O(V)' },
    { id: 'best_first', name: 'Best-First (PQ)', timeComplexity: 'O(E log V)', spaceComplexity: 'O(V)' },
    { id: 'astar', name: 'A* (f = g + h)', timeComplexity: 'O(E log V)', spaceComplexity: 'O(V)' },
    { id: 'hill_climbing', name: 'Hill Climbing', timeComplexity: 'O(b · d)', spaceComplexity: 'O(1)' },
  ];

  return specs.map((spec) => {
    const res = runSearchAlgorithm(spec.id, graph, startId, goalId);
    return {
      algorithm: spec.id,
      name: spec.name,
      found: res.found,
      nodesExpanded: res.nodesExpanded,
      pathLength: res.solutionPath.length,
      totalCost: res.totalCost,
      executionTimeMs: res.executionTimeMs,
      optimalGuaranteed: res.optimalGuaranteed,
      timeComplexity: spec.timeComplexity,
      spaceComplexity: spec.spaceComplexity,
    };
  });
}

export function computeTopicHeuristic(params: {
  mastery: number;
  difficulty: number;
  examDaysLeft: number;
  prerequisiteWeight: number;
  quizAccuracy: number;
}): {
  priorityScore: number;
  heuristicCostRemaining: number;
  breakdown: Array<{ factor: string; contribution: number; detail: string }>;
} {
  const masteryGap = Math.max(0, 100 - params.mastery) * 0.35;
  const quizGap = Math.max(0, 100 - params.quizAccuracy) * 0.25;
  const difficultyLoad = Math.max(1, Math.min(5, params.difficulty)) * 4.5;
  const examUrgency = Math.max(0, 30 - Math.min(30, params.examDaysLeft)) * 0.85;
  const prereqImportance = Math.max(1, Math.min(5, params.prerequisiteWeight)) * 4;

  const priorityScore = Math.round(
    (masteryGap + quizGap + difficultyLoad + examUrgency + prereqImportance) * 10
  ) / 10;
  const heuristicCostRemaining = Math.max(
    1,
    Math.round(((100 - params.mastery) / 18 + params.difficulty * 0.6) * 10) / 10
  );

  return {
    priorityScore,
    heuristicCostRemaining,
    breakdown: [
      { factor: 'Knowledge Gap (100 - Mastery)', contribution: Math.round(masteryGap * 10) / 10, detail: `Mastery is ${params.mastery}%` },
      { factor: 'Quiz Accuracy Deficit', contribution: Math.round(quizGap * 10) / 10, detail: `Recent quiz accuracy ${params.quizAccuracy}%` },
      { factor: 'Exam Urgency', contribution: Math.round(examUrgency * 10) / 10, detail: `${params.examDaysLeft} days until exam` },
      { factor: 'Difficulty Weight', contribution: Math.round(difficultyLoad * 10) / 10, detail: `Difficulty level ${params.difficulty}/5` },
      { factor: 'Prerequisite Criticality', contribution: Math.round(prereqImportance * 10) / 10, detail: `Unlocks ${params.prerequisiteWeight} downstream topic(s)` },
    ],
  };
}

export function optimizeStudyScheduleHillClimbing(params: {
  topics: Array<{
    topic: string;
    subject: string;
    mastery: number;
    difficulty: number;
    examDaysLeft: number;
    revisionNeeded?: boolean;
  }>;
  dailyHours: number;
  totalDays: number;
}): HillClimbingScheduleResult {
  const topics = params.topics.length > 0
    ? params.topics
    : [
        { topic: 'Search Algorithms (BFS/DFS/A*)', subject: 'CSE276 Unit II', mastery: 55, difficulty: 4, examDaysLeft: 5, revisionNeeded: true },
        { topic: 'Knowledge Representation & Logic', subject: 'CSE276 Unit II', mastery: 45, difficulty: 4, examDaysLeft: 5, revisionNeeded: true },
        { topic: 'Intelligent Agents & PEAS', subject: 'CSE276 Unit III', mastery: 70, difficulty: 2, examDaysLeft: 8, revisionNeeded: false },
        { topic: 'Supervised & Unsupervised ML', subject: 'CSE276 Unit IV', mastery: 40, difficulty: 5, examDaysLeft: 6, revisionNeeded: true },
        { topic: 'Generative AI & RAG Pipeline', subject: 'CSE276 Unit V', mastery: 62, difficulty: 3, examDaysLeft: 10, revisionNeeded: false },
      ];

  const totalDays = Math.max(2, Math.min(14, Math.round(params.totalDays || 5)));
  const dailyHours = Math.max(1, Math.min(10, Number(params.dailyHours || 3)));

  // Build initial greedy/naive schedule items (one per day, rotating topics)
  const buildScheduleItems = (order: typeof topics): HillClimbingScheduleItem[] => {
    const items: HillClimbingScheduleItem[] = [];
    for (let d = 0; d < totalDays; d++) {
      const t = order[d % order.length];
      const action =
        t.mastery < 45
          ? 'Core Concept Study + Visual Map'
          : t.revisionNeeded || t.mastery < 75
            ? 'Active Practice Quiz & Revision'
            : 'Timed Mock Viva & Synthesis';
      items.push({
        day: d + 1,
        topic: t.topic,
        subject: t.subject,
        hours: dailyHours,
        difficulty: t.difficulty,
        mastery: t.mastery,
        examDaysLeft: t.examDaysLeft,
        action,
      });
    }
    return items;
  };

  // Objective evaluation function: higher is better
  // Rewards scheduling urgent/weak topics earlier (smaller day index) and spacing difficult subjects
  const evaluate = (items: HillClimbingScheduleItem[]): number => {
    let score = 100;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const urgency = Math.max(1, 20 - item.examDaysLeft);
      const weakness = (100 - item.mastery) / 20;
      const earlyWeight = (items.length - i) / items.length;
      score += (urgency * 1.4 + weakness * 2.2) * earlyWeight;

      // Penalize scheduling urgent exam topic after its exam window
      if (item.day > item.examDaysLeft) {
        score -= 25;
      }
      // Penalize consecutive heavy difficulty (>=4) without spacing when mixed options exist
      if (i > 0 && item.difficulty >= 4 && items[i - 1].difficulty >= 4 && item.topic !== items[i - 1].topic) {
        score -= 3.5;
      }
      // Bonus for revisiting low-mastery topics
      if (item.mastery < 60 && item.day <= Math.ceil(items.length / 2)) {
        score += 6;
      }
    }
    return Math.round(score * 100) / 100;
  };

  // Start intentionally with hardest/highest-mastery or reversed urgency order so Hill Climbing demonstrably optimizes
  let current = buildScheduleItems([...topics].sort((a, b) => b.mastery - a.mastery));
  const initialScore = evaluate(current);
  let currentScore = initialScore;
  const scoreHistory: Array<{ iteration: number; score: number }> = [{ iteration: 0, score: initialScore }];

  let iterations = 0;
  let improved = true;
  while (improved && iterations < 40) {
    improved = false;
    let bestNeighbor = current;
    let bestScore = currentScore;

    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const candidate = current.map((item) => ({ ...item }));
        const tempTopic = { ...candidate[i] };
        candidate[i] = { ...candidate[j], day: candidate[i].day };
        candidate[j] = { ...tempTopic, day: candidate[j].day };
        const s = evaluate(candidate);
        if (s > bestScore + 0.01) {
          bestScore = s;
          bestNeighbor = candidate;
        }
      }
    }

    if (bestScore > currentScore) {
      current = bestNeighbor;
      currentScore = bestScore;
      iterations++;
      scoreHistory.push({ iteration: iterations, score: bestScore });
      improved = true;
    }
  }

  return {
    initialScore,
    optimizedScore: currentScore,
    iterations,
    scoreHistory,
    schedule: current,
    explanation: `Hill Climbing evaluated pairwise day swaps over ${iterations} improving step(s), increasing schedule utility from ${initialScore} to ${currentScore} by prioritizing low-mastery and exam-urgent topics earlier while spacing high-difficulty load.`,
  };
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import {
  SearchAlgorithmId,
  SearchComparisonRow,
  SearchExecutionResult,
  SearchGraphDefinition,
} from '../types';

const ALGO_OPTIONS: Array<{
  id: SearchAlgorithmId;
  label: string;
  structure: string;
  summary: string;
}> = [
  {
    id: 'bfs',
    label: 'Breadth-First Search (BFS)',
    structure: 'FIFO Queue',
    summary: 'Explores level by level; guaranteed fewest-edge path.',
  },
  {
    id: 'dfs',
    label: 'Depth-First Search (DFS)',
    structure: 'LIFO Stack',
    summary: 'Explores deep along branches first; minimal path memory.',
  },
  {
    id: 'best_first',
    label: 'Greedy Best-First Search',
    structure: 'Priority Queue on h(n)',
    summary: 'Expands lowest heuristic h(n) toward goal; fast but non-optimal.',
  },
  {
    id: 'astar',
    label: 'A* Search (f = g + h)',
    structure: 'Min-Heap on g(n)+h(n)',
    summary: 'Combines path cost g(n) + admissible h(n); optimal path.',
  },
  {
    id: 'hill_climbing',
    label: 'Hill Climbing',
    structure: 'Greedy Local Neighbor',
    summary: 'Moves only to strictly better h(n) neighbor; can hit local optima.',
  },
];

const CODE_SNIPPETS: Record<SearchAlgorithmId, { ts: string; py: string }> = {
  bfs: {
    ts: `const queue = [startId];
const visited = new Set([startId]);
while (queue.length > 0) {
  const current = queue.shift()!;
  if (current === goalId) break;
  for (const edge of neighbors(current)) {
    if (!visited.has(edge.to)) {
      visited.add(edge.to);
      parent[edge.to] = current;
      queue.push(edge.to);
    }
  }
}`,
    py: `from collections import deque
queue = deque([start_id])
visited = {start_id}
while queue:
    current = queue.popleft()
    if current == goal_id: break
    for nxt, cost in adj[current]:
        if nxt not in visited:
            visited.add(nxt)
            parent[nxt] = current
            queue.append(nxt)`,
  },
  dfs: {
    ts: `const stack = [startId];
const visited = new Set<string>();
while (stack.length > 0) {
  const current = stack.pop()!;
  if (visited.has(current)) continue;
  visited.add(current);
  if (current === goalId) break;
  for (const edge of [...neighbors(current)].reverse()) {
    if (!visited.has(edge.to)) stack.push(edge.to);
  }
}`,
    py: `stack = [start_id]
visited = set()
while stack:
    current = stack.pop()
    if current in visited: continue
    visited.add(current)
    if current == goal_id: break
    for nxt, cost in reversed(adj[current]):
        if nxt not in visited:
            stack.append(nxt)`,
  },
  best_first: {
    ts: `const pq = new MinHeap((a, b) => a.h - b.h);
pq.push({ id: startId, h: heuristic(startId) });
while (pq.size > 0) {
  const { id: current } = pq.pop()!;
  if (current === goalId) break;
  for (const edge of neighbors(current)) {
    if (!visited.has(edge.to)) {
      pq.push({ id: edge.to, h: heuristic(edge.to) });
    }
  }
}`,
    py: `import heapq
pq = [(h[start_id], start_id)]
while pq:
    _, current = heapq.heappop(pq)
    if current == goal_id: break
    for nxt, _ in adj[current]:
        if nxt not in visited:
            heapq.heappush(pq, (h[nxt], nxt))`,
  },
  astar: {
    ts: `const pq = new MinHeap((a, b) => a.f - b.f);
gScore[startId] = 0;
pq.push({ id: startId, f: h(startId) });
while (pq.size > 0) {
  const { id: u } = pq.pop()!;
  if (u === goalId) break;
  for (const edge of neighbors(u)) {
    const tentativeG = gScore[u] + edge.cost;
    if (tentativeG < gScore[edge.to]) {
      parent[edge.to] = u;
      gScore[edge.to] = tentativeG;
      pq.push({ id: edge.to, f: tentativeG + h(edge.to) });
    }
  }
}`,
    py: `import heapq
pq = [(h[start_id], 0, start_id)]
g_score = {start_id: 0}
while pq:
    f, g, u = heapq.heappop(pq)
    if u == goal_id: break
    for v, w in adj[u]:
        if g + w < g_score.get(v, float("inf")):
            g_score[v] = g + w
            parent[v] = u
            heapq.heappush(pq, (g_score[v] + h[v], g_score[v], v))`,
  },
  hill_climbing: {
    ts: `let current = startId;
while (current !== goalId) {
  const best = neighbors(current).sort((a, b) => h(a.to) - h(b.to))[0];
  if (!best || h(best.to) >= h(current)) break; // Local optimum reached
  current = best.to;
}`,
    py: `current = start_id
while current != goal_id:
    nxt = min(adj[current], key=lambda e: h[e[0]], default=None)
    if not nxt or h[nxt[0]] >= h[current]:
        break # Local optimum plateau
    current = nxt[0]`,
  },
};

export const AiAlgorithmLabView: React.FC = () => {
  const [graph, setGraph] = useState<SearchGraphDefinition | null>(null);
  const [algorithm, setAlgorithm] = useState<SearchAlgorithmId>('astar');
  const [startId, setStartId] = useState('ai_intro');
  const [goalId, setGoalId] = useState('genai_rag');
  const [result, setResult] = useState<SearchExecutionResult | null>(null);
  const [comparison, setComparison] = useState<SearchComparisonRow[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(750);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [codeLang, setCodeLang] = useState<'ts' | 'py'>('py');
  const [preferPython, setPreferPython] = useState(false);

  // Custom graph builder form
  const [showBuilder, setShowBuilder] = useState(false);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeHeuristic, setNewNodeHeuristic] = useState(4);
  const [edgeFrom, setEdgeFrom] = useState('');
  const [edgeTo, setEdgeTo] = useState('');
  const [edgeCost, setEdgeCost] = useState(2);

  const executeSearch = async (
    targetAlgo: SearchAlgorithmId,
    targetGraph: SearchGraphDefinition,
    sId: string,
    gId: string,
    usePy: boolean
  ) => {
    setRunning(true);
    setPlaying(false);
    setErrorMsg(null);
    try {
      const res = await api.runSearchAlgorithm({
        algorithm: targetAlgo,
        graph: targetGraph,
        startId: sId,
        goalId: gId,
        compareAll: true,
        preferPython: usePy,
      });
      setResult(res.result);
      setComparison(Array.isArray(res.comparison) ? res.comparison : []);
      setStepIdx(Math.max(0, (res.result.steps?.length ?? 1) - 1));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search execution failed.');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const loadDefault = async () => {
      setLoading(true);
      try {
        const res = await api.getDefaultSearchGraph();
        setGraph(res.graph);
        const firstId = res.graph.nodes[0]?.id ?? 'ai_intro';
        const lastId = res.graph.nodes[res.graph.nodes.length - 1]?.id ?? 'genai_rag';
        setStartId(firstId);
        setGoalId(lastId);
        setEdgeFrom(firstId);
        setEdgeTo(res.graph.nodes[1]?.id ?? lastId);
        await executeSearch('astar', res.graph, firstId, lastId, false);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load default search graph.');
      } finally {
        setLoading(false);
      }
    };
    void loadDefault();
  }, []);

  useEffect(() => {
    if (!playing || !result || result.steps.length === 0) return;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= result.steps.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => clearInterval(timer);
  }, [playing, speedMs, result]);

  const activeStep = result?.steps[stepIdx] ?? null;

  const solutionEdgeSet = useMemo(() => {
    const set = new Set<string>();
    if (!result?.found || result.solutionPath.length < 2) return set;
    for (let i = 0; i < result.solutionPath.length - 1; i++) {
      set.add(`${result.solutionPath[i]}->${result.solutionPath[i + 1]}`);
    }
    return set;
  }, [result]);

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!graph || !newNodeLabel.trim()) return;
    const id =
      newNodeLabel
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 24) +
      '_' +
      (graph.nodes.length + 1);
    const col = graph.nodes.length % 4;
    const row = Math.floor(graph.nodes.length / 4);
    const nextGraph: SearchGraphDefinition = {
      ...graph,
      nodes: [
        ...graph.nodes,
        {
          id,
          label: newNodeLabel.trim().slice(0, 28),
          x: 110 + col * 220,
          y: 75 + (row % 3) * 105,
          heuristic: Math.max(0, Math.min(30, newNodeHeuristic)),
        },
      ],
    };
    setGraph(nextGraph);
    setNewNodeLabel('');
    void executeSearch(algorithm, nextGraph, startId, goalId, preferPython);
  };

  const handleAddEdge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!graph || !edgeFrom || !edgeTo || edgeFrom === edgeTo) return;
    const exists = graph.edges.some((ed) => ed.from === edgeFrom && ed.to === edgeTo);
    const nextEdges = exists
      ? graph.edges.map((ed) =>
          ed.from === edgeFrom && ed.to === edgeTo ? { ...ed, cost: Math.max(1, edgeCost) } : ed
        )
      : [...graph.edges, { from: edgeFrom, to: edgeTo, cost: Math.max(1, edgeCost) }];
    const nextGraph = { ...graph, edges: nextEdges };
    setGraph(nextGraph);
    void executeSearch(algorithm, nextGraph, startId, goalId, preferPython);
  };

  const handleUpdateHeuristic = (nodeId: string, hVal: number) => {
    if (!graph) return;
    const nextGraph: SearchGraphDefinition = {
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === nodeId ? { ...n, heuristic: Math.max(0, Math.min(30, hVal)) } : n
      ),
    };
    setGraph(nextGraph);
  };

  const handleResetDefault = async () => {
    const res = await api.getDefaultSearchGraph();
    setGraph(res.graph);
    const firstId = res.graph.nodes[0]?.id ?? 'ai_intro';
    const lastId = res.graph.nodes[res.graph.nodes.length - 1]?.id ?? 'genai_rag';
    setStartId(firstId);
    setGoalId(lastId);
    await executeSearch(algorithm, res.graph, firstId, lastId, preferPython);
  };

  if (loading || !graph) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] animate-pulse" />
        <div className="h-96 rounded-xl bg-white dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A] animate-pulse" />
      </div>
    );
  }

  const visitedSet = new Set(activeStep?.visited ?? []);
  const frontierSet = new Set((activeStep?.frontier ?? []).map((f) => f.id));
  const solutionNodeSet = new Set(
    stepIdx === (result?.steps.length ?? 1) - 1 && result?.found ? result.solutionPath : []
  );

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA]">
              CSE276 Unit II · State-Space Search &amp; Heuristic Optimization
            </p>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
              Interactive AI Algorithm Lab (BFS, DFS, Best-First, A*, Hill Climbing)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Execute real graph search algorithms step-by-step, inspect Queue/Stack/Priority Queue states, verify heuristic admissibility, and compare runtime metrics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
              {showBuilder ? 'Hide Graph Editor' : 'Customize Graph'}
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset CSE276 Graph
            </button>
          </div>
        </div>

        {/* Algorithm & Start/Goal Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E1833] items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Search Algorithm
            </label>
            <select
              value={algorithm}
              onChange={(e) => {
                const next = e.target.value as SearchAlgorithmId;
                setAlgorithm(next);
                void executeSearch(next, graph, startId, goalId, preferPython);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {ALGO_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Initial State (Start Node)
            </label>
            <select
              value={startId}
              onChange={(e) => {
                setStartId(e.target.value);
                void executeSearch(algorithm, graph, e.target.value, goalId, preferPython);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label} (h={n.heuristic})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Goal Test State (Target Node)
            </label>
            <select
              value={goalId}
              onChange={(e) => {
                setGoalId(e.target.value);
                void executeSearch(algorithm, graph, startId, e.target.value, preferPython);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => void executeSearch(algorithm, graph, startId, goalId, preferPython)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {running ? 'Running...' : 'Run & Trace'}
            </button>
          </div>
        </div>

        {/* Optional Python FastAPI Routing Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {ALGO_OPTIONS.find((a) => a.id === algorithm)?.summary}
          </span>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preferPython}
              onChange={(e) => setPreferPython(e.target.checked)}
              className="accent-[#7C3AED]"
            />
            Prefer Python FastAPI microservice when `PYTHON_AI_BACKEND_URL` is running
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Custom Graph Builder Drawer */}
      {showBuilder && (
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleAddNode} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Add Custom State Node
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="Topic or state label"
                className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={0}
                max={30}
                value={newNodeHeuristic}
                onChange={(e) => setNewNodeHeuristic(Number(e.target.value))}
                placeholder="h(n)"
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              Add Node
            </button>
          </form>

          <form onSubmit={handleAddEdge} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Add / Update Weighted Transition Edge
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={edgeFrom}
                onChange={(e) => setEdgeFrom(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <select
                value={edgeTo}
                onChange={(e) => setEdgeTo(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={50}
                value={edgeCost}
                onChange={(e) => setEdgeCost(Number(e.target.value))}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg border border-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-[#7C3AED]/10 text-xs font-medium cursor-pointer"
              >
                Set Edge
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1 max-h-24 overflow-y-auto">
              {graph.nodes.map((n) => (
                <div
                  key={n.id}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#141122] text-[11px]"
                >
                  <span className="truncate max-w-[100px] text-slate-700 dark:text-slate-300">
                    {n.label}
                  </span>
                  <span className="font-mono text-slate-400">h=</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={n.heuristic}
                    onChange={(e) => handleUpdateHeuristic(n.id, Number(e.target.value))}
                    className="w-10 rounded border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0B0914] px-1 text-center font-mono text-[11px] tabular-nums"
                  />
                  {graph.nodes.length > 2 && n.id !== startId && n.id !== goalId && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextGraph = {
                          ...graph,
                          nodes: graph.nodes.filter((x) => x.id !== n.id),
                          edges: graph.edges.filter((ed) => ed.from !== n.id && ed.to !== n.id),
                        };
                        setGraph(nextGraph);
                        void executeSearch(algorithm, nextGraph, startId, goalId, preferPython);
                      }}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </form>
        </div>
      )}

      {/* Main Split: Animated Graph Canvas + Step/Frontier Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: SVG State-Space Canvas + Playback Controls */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx(0);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#171326] cursor-pointer"
                title="Reset trace to Step 0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={stepIdx <= 0}
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((s) => Math.max(0, s - 1));
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                title="Previous step"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!result || result.steps.length === 0) return;
                  if (!playing && stepIdx >= result.steps.length - 1) {
                    setStepIdx(0);
                  }
                  setPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Play Trace'}
              </button>
              <button
                type="button"
                disabled={!result || stepIdx >= result.steps.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((s) => Math.min((result?.steps.length ?? 1) - 1, s + 1));
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                title="Next step"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 ml-1">
                Step {Math.min(stepIdx + 1, result?.steps.length ?? 1)} / {result?.steps.length ?? 1}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Speed</span>
              {[
                { label: '1x', ms: 900 },
                { label: '2x', ms: 450 },
                { label: '4x', ms: 200 },
              ].map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => setSpeedMs(sp.ms)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono border cursor-pointer ${
                    speedMs === sp.ms
                      ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD]'
                      : 'border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-50/70 dark:bg-[#07060B] overflow-x-auto">
            <svg viewBox="0 0 920 350" className="w-full h-[350px] min-w-[680px] select-none">
              <defs>
                <marker
                  id="algo-arrow"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0 L0,7 L7,3.5 z" fill="#64748B" opacity="0.7" />
                </marker>
                <marker
                  id="algo-arrow-sol"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0 L0,7 L7,3.5 z" fill="#10B981" />
                </marker>
              </defs>

              {graph.edges.map((ed, idx) => {
                const n1 = graph.nodes.find((n) => n.id === ed.from);
                const n2 = graph.nodes.find((n) => n.id === ed.to);
                if (!n1 || !n2) return null;
                const dx = n2.x - n1.x;
                const dy = n2.y - n1.y;
                const dist = Math.hypot(dx, dy) || 1;
                const pad = 27;
                const sx = n1.x + (dx / dist) * pad;
                const sy = n1.y + (dy / dist) * pad;
                const tx = n2.x - (dx / dist) * pad;
                const ty = n2.y - (dy / dist) * pad;
                const mx = (sx + tx) / 2;
                const my = (sy + ty) / 2;
                const isSol =
                  stepIdx === (result?.steps.length ?? 1) - 1 &&
                  solutionEdgeSet.has(`${ed.from}->${ed.to}`);

                return (
                  <g key={`${ed.from}-${ed.to}-${idx}`}>
                    <line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke={isSol ? '#10B981' : '#64748B'}
                      strokeOpacity={isSol ? 0.95 : 0.4}
                      strokeWidth={isSol ? 3 : 1.5}
                      markerEnd={isSol ? 'url(#algo-arrow-sol)' : 'url(#algo-arrow)'}
                    />
                    <rect
                      x={mx - 11}
                      y={my - 9}
                      width={22}
                      height={16}
                      rx={4}
                      className="fill-white dark:fill-[#141122]"
                    />
                    <text
                      x={mx}
                      y={my + 2}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      className={`font-mono ${
                        isSol
                          ? 'fill-emerald-600 dark:fill-emerald-400'
                          : 'fill-slate-600 dark:fill-slate-300'
                      }`}
                    >
                      {ed.cost}
                    </text>
                  </g>
                );
              })}

              {graph.nodes.map((node) => {
                const isCurrent = activeStep?.currentNode === node.id;
                const isSol = solutionNodeSet.has(node.id);
                const isVisited = visitedSet.has(node.id);
                const isFrontier = frontierSet.has(node.id);
                const isGoal = node.id === goalId;
                const isStart = node.id === startId;

                let fill = '#1E1B2E';
                let stroke = '#475569';
                if (isCurrent) {
                  fill = '#7C3AED';
                  stroke = '#DDD6FE';
                } else if (isSol) {
                  fill = '#059669';
                  stroke = '#6EE7B7';
                } else if (isVisited) {
                  fill = '#4C1D95';
                  stroke = '#A78BFA';
                } else if (isFrontier) {
                  fill = '#B45309';
                  stroke = '#FCD34D';
                }

                return (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                    {(isGoal || isStart) && (
                      <circle
                        r={28}
                        fill="none"
                        stroke={isGoal ? '#10B981' : '#A78BFA'}
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle r={22} fill={fill} stroke={stroke} strokeWidth={2.5} />
                    <text
                      y="3"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                      className="font-mono"
                    >
                      h={node.heuristic}
                    </text>
                    <text
                      y={37}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isCurrent || isSol ? '700' : '500'}
                      className="fill-slate-800 dark:fill-slate-200"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#7C3AED]" /> Current Expanded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-700" /> Frontier
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4C1D95]" /> Visited
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> Final Solution Path
              </span>
            </div>
            {activeStep && (
              <span className="font-medium text-[#7C3AED] dark:text-[#C4B5FD]">
                {activeStep.explanation}
              </span>
            )}
          </div>
        </div>

        {/* Right: Data Structure & Cost Inspector */}
        <aside className="lg:col-span-4 space-y-4">
          {result && (
            <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-[#1E1833] pb-3">
                <div>
                  <p className="text-[11px] font-mono text-[#7C3AED] dark:text-[#A78BFA]">
                    {result.frontierType} · Runtime: {result.runtime}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {result.algorithmName}
                  </h3>
                </div>
                {result.found ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Goal Reached
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5" /> Stopped
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Total Path Cost
                  </span>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {result.found ? result.totalCost : 'N/A'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Nodes Expanded
                  </span>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {result.nodesExpanded}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Execution Time
                  </span>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {result.executionTimeMs} ms
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Heuristic Admissible
                  </span>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {result.admissibleHeuristic ? 'Yes (h ≤ h*)' : 'No (Overestimates)'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Solution Path Sequence
                </p>
                <p className="text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#141122] rounded-lg p-2.5 leading-relaxed">
                  {result.solutionLabels.length > 0
                    ? result.solutionLabels.join(' -> ')
                    : 'No complete path found to goal.'}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Active {result.frontierType} Contents ({activeStep?.frontier.length ?? 0})
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {activeStep && activeStep.frontier.length > 0 ? (
                    activeStep.frontier.map((item, idx) => (
                      <div
                        key={`${item.id}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#141122] text-[11px]"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {item.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          g={item.g} · h={item.h} · f={item.f}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Frontier is empty at this step.
                    </p>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {result.notes}
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Comparison Table + Live Algorithm Implementation Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 overflow-x-auto">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              5-Algorithm Benchmark Comparison (Live Run on Current Graph)
            </h3>
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Algorithm</th>
                <th className="py-2 pr-3 font-medium">Path Found</th>
                <th className="py-2 pr-3 font-medium">Expanded</th>
                <th className="py-2 pr-3 font-medium">Total Cost</th>
                <th className="py-2 pr-3 font-medium">Time</th>
                <th className="py-2 pr-3 font-medium">Optimal?</th>
                <th className="py-2 font-medium">Complexity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
              {comparison.map((row) => (
                <tr
                  key={row.algorithm}
                  onClick={() => {
                    setAlgorithm(row.algorithm);
                    void executeSearch(row.algorithm, graph, startId, goalId, preferPython);
                  }}
                  className={`cursor-pointer transition-colors ${
                    row.algorithm === algorithm
                      ? 'bg-[#7C3AED]/10 dark:bg-[#7C3AED]/15'
                      : 'hover:bg-slate-50 dark:hover:bg-[#141122]'
                  }`}
                >
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                    {row.name}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">
                    {row.found ? 'Yes' : 'No'}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">{row.nodesExpanded}</td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">
                    {row.found ? row.totalCost : '—'}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums">{row.executionTimeMs} ms</td>
                  <td className="py-2.5 pr-3">{row.optimalGuaranteed ? 'Yes' : 'No'}</td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {row.timeComplexity} / {row.spaceComplexity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              Algorithm Implementation ({algorithm.toUpperCase()})
            </h3>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#141122] border border-slate-200 dark:border-[#241E3A] text-[11px]">
              <button
                type="button"
                onClick={() => setCodeLang('py')}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  codeLang === 'py'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Python
              </button>
              <button
                type="button"
                onClick={() => setCodeLang('ts')}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  codeLang === 'ts'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                TypeScript
              </button>
            </div>
          </div>
          <pre className="p-3.5 rounded-lg bg-[#090710] text-slate-200 text-[11px] font-mono overflow-x-auto leading-relaxed border border-[#241E3A]">
            <code>{CODE_SNIPPETS[algorithm][codeLang]}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};

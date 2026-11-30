import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Edge as FlowEdge,
  MarkerType,
  MiniMap,
  Node as FlowNode,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  GitBranch,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import {
  BayesMasteryResult,
  FolInferenceResult,
  KnowledgeEdgeRecord,
  KnowledgeNodeRecord,
  MasteryStatus,
  PropositionalLogicResult,
  TopicFrameRecord,
} from '../types';

interface KnowledgeGraphViewProps {
  onStudyConcept: (conceptLabel: string) => void;
  onQuizConcept: (conceptLabel: string) => void;
}

type KnowledgeSubTab = 'graph' | 'frames' | 'propositional' | 'fol' | 'bayes';

const STATUS_META: Record<
  MasteryStatus,
  { label: string; stroke: string; fill: string; textClass: string }
> = {
  mastered: {
    label: 'Mastered',
    stroke: '#A78BFA',
    fill: '#7C3AED',
    textClass: 'text-violet-700 dark:text-violet-300',
  },
  practicing: {
    label: 'Practicing',
    stroke: '#C084FC',
    fill: '#5B21B6',
    textClass: 'text-purple-700 dark:text-purple-300',
  },
  learning: {
    label: 'Learning',
    stroke: '#F59E0B',
    fill: '#78350F',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  not_started: {
    label: 'Not Started',
    stroke: '#64748B',
    fill: '#1E1B2E',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
};

export const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  onStudyConcept,
  onQuizConcept,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<KnowledgeSubTab>('graph');
  const [nodes, setNodes] = useState<KnowledgeNodeRecord[]>([]);
  const [edges, setEdges] = useState<KnowledgeEdgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Topic Frames, Propositional Logic, FOL, Bayes state
  const [frames, setFrames] = useState<TopicFrameRecord[]>([]);
  const [propFormula, setPropFormula] = useState('(P -> Q) AND (NOT Q -> NOT P)');
  const [propResult, setPropResult] = useState<PropositionalLogicResult | null>(null);
  const [propError, setPropError] = useState<string | null>(null);

  const [folFactsText, setFolFactsText] = useState(
    'Prerequisite(BFS, AStar)\nPrerequisite(AStar, MultiAgentPlanner)\nMastered(Student, BFS)\nScoreLow(Student, Heuristics)\nExamSoon(CSE276)'
  );
  const [folRulesText, setFolRulesText] = useState(
    'Prerequisite(X, Y) AND Mastered(S, X) -> CanStudy(S, Y)\nScoreLow(S, T) AND ExamSoon(CSE276) -> NeedsRevision(S, T)\nCanStudy(S, AStar) AND ScoreLow(S, Heuristics) -> Recommend(S, AdmissibleHeuristics)'
  );
  const [folQuery, setFolQuery] = useState('Recommend(Student, AdmissibleHeuristics)');
  const [folResult, setFolResult] = useState<FolInferenceResult | null>(null);

  const [bayesTopic, setBayesTopic] = useState('A* Heuristic Search');
  const [bayesPrior, setBayesPrior] = useState(0.5);
  const [bayesPassed, setBayesPassed] = useState(true);
  const [bayesSens, setBayesSens] = useState(0.88);
  const [bayesFpr, setBayesFpr] = useState(0.22);
  const [bayesResult, setBayesResult] = useState<BayesMasteryResult | null>(null);

  // Add Concept state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newDomain, setNewDomain] = useState('General');
  const [newScore, setNewScore] = useState(25);

  // Add Edge state
  const [edgeTargetId, setEdgeTargetId] = useState('');
  const [edgeRelation, setEdgeRelation] = useState('prerequisite_of');

  const fetchGraph = async () => {
    setLoading(true);
    try {
      const [res, framesRes] = await Promise.all([
        api.getKnowledgeGraph(),
        api.getTopicFrames().catch(() => ({ frames: [] })),
      ]);
      const safeNodes = Array.isArray(res?.nodes) ? res.nodes : [];
      const safeEdges = Array.isArray(res?.edges) ? res.edges : [];
      setNodes(safeNodes);
      setEdges(safeEdges);
      setFrames(Array.isArray(framesRes?.frames) ? framesRes.frames : []);
      if (safeNodes.length > 0 && !selectedNodeId) {
        setSelectedNodeId(safeNodes[0].id);
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to load knowledge graph.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchGraph();
    void api.evaluatePropositionalLogic(propFormula).then((r) => setPropResult(r.result)).catch(() => {});
    void api.runFolInference({ query: folQuery }).then((r) => setFolResult(r.result)).catch(() => {});
    void api
      .computeBayesMastery({
        topic: bayesTopic,
        priorMastery: bayesPrior,
        quizPassed: bayesPassed,
        likelihoodCorrectGivenMastery: bayesSens,
        likelihoodCorrectGivenNonMastery: bayesFpr,
      })
      .then((r) => setBayesResult(r.result))
      .catch(() => {});
  }, []);

  const handleAiSync = async () => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      const res = await api.syncKnowledgeGraph();
      const safeNodes = Array.isArray(res?.nodes) ? res.nodes : [];
      const safeEdges = Array.isArray(res?.edges) ? res.edges : [];
      setNodes(safeNodes);
      setEdges(safeEdges);
      if (safeNodes.length > 0) setSelectedNodeId(safeNodes[0].id);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'AI graph sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAddConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setErrorMsg(null);
    try {
      const res = await api.createKnowledgeNode({
        label: newLabel.trim(),
        domain: newDomain.trim() || 'General',
        mastery_score: newScore,
      });
      setNewLabel('');
      setShowAddForm(false);
      await fetchGraph();
      if (res.node) setSelectedNodeId(res.node.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add concept.');
    }
  };

  const handleUpdateNode = async (
    id: string,
    updates: { mastery_score?: number; status?: MasteryStatus }
  ) => {
    try {
      const res = await api.updateKnowledgeNode(id, updates);
      if (res.node) {
        setNodes((prev) => prev.map((n) => (n.id === id ? res.node : n)));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update concept.');
    }
  };

  const handleDeleteNode = async (id: string) => {
    try {
      await api.deleteKnowledgeNode(id);
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setEdges((prev) => prev.filter((e) => e.source_id !== id && e.target_id !== id));
      if (selectedNodeId === id) setSelectedNodeId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete concept.');
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNodeId || !edgeTargetId || selectedNodeId === edgeTargetId) return;
    try {
      const res = await api.createKnowledgeEdge({
        sourceId: selectedNodeId,
        targetId: edgeTargetId,
        relation: edgeRelation,
      });
      if (res.edge) {
        setEdges((prev) => [res.edge, ...prev]);
        setEdgeTargetId('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect concepts.');
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    try {
      await api.deleteKnowledgeEdge(edgeId);
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    } catch {
      // ignore
    }
  };

  const domains = useMemo(() => {
    const set = new Set(nodes.map((n) => n.domain || 'General'));
    return Array.from(set).sort();
  }, [nodes]);

  const domainProgress = useMemo(() => {
    const map = new Map<string, { totalScore: number; count: number; mastered: number }>();
    for (const n of nodes) {
      const d = n.domain || 'General';
      const cur = map.get(d) ?? { totalScore: 0, count: 0, mastered: 0 };
      cur.totalScore += n.mastery_score;
      cur.count += 1;
      if (n.status === 'mastered') cur.mastered += 1;
      map.set(d, cur);
    }
    return Array.from(map.entries())
      .map(([domain, info]) => ({
        domain,
        avgMastery: Math.round(info.totalScore / info.count),
        count: info.count,
        mastered: info.mastered,
      }))
      .sort((a, b) => b.count - a.count);
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (domainFilter !== 'all' && n.domain !== domainFilter) return false;
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (q && !n.label.toLowerCase().includes(q) && !n.domain.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [nodes, domainFilter, statusFilter, searchQuery]);

  const visibleNodeIds = useMemo(
    () => new Set(filteredNodes.map((n) => n.id)),
    [filteredNodes]
  );

  const filteredEdges = useMemo(
    () =>
      edges.filter(
        (e) => visibleNodeIds.has(e.source_id) && visibleNodeIds.has(e.target_id)
      ),
    [edges, visibleNodeIds]
  );

  // Compute clean non-overlapping SVG coordinates grouped by domain
  const nodePositions = useMemo(() => {
    const width = 820;
    const height = 460;
    const cx = width / 2;
    const cy = height / 2;
    const positions = new Map<string, { x: number; y: number }>();

    if (filteredNodes.length === 0) return { width, height, positions };
    if (filteredNodes.length === 1) {
      positions.set(filteredNodes[0].id, { x: cx, y: cy });
      return { width, height, positions };
    }

    // Group by domain so related concepts cluster naturally
    const grouped = new Map<string, KnowledgeNodeRecord[]>();
    for (const n of filteredNodes) {
      const d = n.domain || 'General';
      const arr = grouped.get(d) ?? [];
      arr.push(n);
      grouped.set(d, arr);
    }
    const ordered = Array.from(grouped.values()).flat();
    const total = ordered.length;

    ordered.forEach((n, idx) => {
      const ring = idx % 2 === 0 ? 1 : 0.62;
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      const rx = 310 * ring;
      const ry = 165 * ring;
      positions.set(n.id, {
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry),
      });
    });

    return { width, height, positions };
  }, [filteredNodes]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return edges.filter(
      (e) => e.source_id === selectedNode.id || e.target_id === selectedNode.id
    );
  }, [edges, selectedNode]);

  const avgMastery =
    nodes.length > 0
      ? Math.round(nodes.reduce((acc, n) => acc + n.mastery_score, 0) / nodes.length)
      : 0;
  const masteredCount = nodes.filter((n) => n.status === 'mastered').length;
  const totalInteractions = nodes.reduce((acc, n) => acc + n.interactions_count, 0);

  const flowNodes = useMemo<FlowNode[]>(() => {
    return filteredNodes.map((node) => {
      const pos = nodePositions.positions.get(node.id) ?? { x: 100, y: 100 };
      const selected = node.id === selectedNodeId;
      const meta = STATUS_META[node.status] ?? STATUS_META.learning;
      return {
        id: node.id,
        position: { x: pos.x, y: pos.y },
        data: {
          label: `${node.label} (${node.mastery_score}%)`,
        },
        style: {
          background: meta.fill,
          color: '#FFFFFF',
          border: selected ? '2px solid #DDD6FE' : `1.5px solid ${meta.stroke}`,
          borderRadius: '10px',
          fontSize: '11px',
          fontWeight: selected ? 700 : 500,
          padding: '8px 12px',
          width: 175,
          boxShadow: selected ? '0 0 0 3px rgba(139,92,246,0.35)' : undefined,
        },
      };
    });
  }, [filteredNodes, nodePositions, selectedNodeId]);

  const flowEdges = useMemo<FlowEdge[]>(() => {
    return filteredEdges.map((edge) => {
      const isHighlighted =
        selectedNodeId === edge.source_id || selectedNodeId === edge.target_id;
      return {
        id: edge.id,
        source: edge.source_id,
        target: edge.target_id,
        label: isHighlighted ? edge.relation : undefined,
        animated: isHighlighted,
        style: {
          stroke: isHighlighted ? '#A78BFA' : '#6D28D9',
          strokeWidth: isHighlighted ? 2.2 : 1.3,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHighlighted ? '#A78BFA' : '#6D28D9',
        },
      };
    });
  }, [filteredEdges, selectedNodeId]);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Knowledge Graph, Frames, Logic &amp; Bayesian Reasoning
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Interactive React Flow concept map plus Topic Frames, Propositional Truth Tables, First-Order Logic unification, and Bayesian mastery inference.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('graph');
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] hover:bg-slate-50 dark:hover:bg-[#171326] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
            Add Concept
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleAiSync}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            <Sparkles className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Mapping Concepts...' : 'Sync Graph with AI'}
          </button>
        </div>
      </div>

      {/* Sub-Tabs for Knowledge Representation & Reasoning */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0E0C17] border border-slate-200 dark:border-[#241E3A]">
        {(
          [
            { id: 'graph', label: 'React Flow Knowledge Graph' },
            { id: 'frames', label: 'Topic Frames & Semantic Net' },
            { id: 'propositional', label: 'Propositional Logic Truth Table' },
            { id: 'fol', label: 'First-Order Predicate Logic (FOL)' },
            { id: 'bayes', label: 'Bayesian Mastery Reasoner' },
          ] as Array<{ id: KnowledgeSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeSubTab === t.id
                ? 'bg-[#7C3AED] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {activeSubTab === 'graph' && (
        <>

      {showAddForm && (
        <form
          onSubmit={handleAddConcept}
          className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Concept Name
            </label>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g., Banker's Algorithm"
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Subject Domain
            </label>
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="e.g., Operating Systems"
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Initial Mastery ({newScore}%)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={newScore}
              onChange={(e) => setNewScore(Number(e.target.value))}
              className="w-full accent-[#7C3AED]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              Save Concept
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Progress Tracking KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Mapped Concepts
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {nodes.length}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {edges.length} semantic links
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Overall Mastery
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {avgMastery}%
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#191529] mt-2 overflow-hidden">
            <div
              className="h-full bg-[#7C3AED]"
              style={{ width: `${avgMastery}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Mastered Topics
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {masteredCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {nodes.filter((n) => n.status === 'practicing').length} practicing ·{' '}
            {nodes.filter((n) => n.status === 'learning').length} learning
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Study Interactions
          </span>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {totalInteractions}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {domains.length} subject domain(s)
          </span>
        </div>
      </section>

      {/* Main Graph Canvas + Concept Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden flex flex-col">
          {/* Filter Controls */}
          <div className="p-4 border-b border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter concepts..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Domains</option>
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Mastery Levels</option>
                <option value="mastered">Mastered</option>
                <option value="practicing">Practicing</option>
                <option value="learning">Learning</option>
                <option value="not_started">Not Started</option>
              </select>
            </div>

            <button
              type="button"
              onClick={fetchGraph}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-[#7C3AED] dark:hover:text-[#A78BFA] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="h-[460px] bg-slate-50 dark:bg-[#09070F] animate-pulse" />
          ) : filteredNodes.length === 0 ? (
            <div className="h-[420px] flex flex-col items-center justify-center p-8 text-center space-y-3">
              <GitBranch className="w-9 h-9 text-[#7C3AED]/70" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {nodes.length === 0
                  ? 'Your Knowledge Graph is ready to grow'
                  : 'No concepts match your current filter'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Ask questions in Study Assistant, complete an AI Quiz, or click &ldquo;Sync Graph with AI&rdquo; to automatically map concepts and prerequisites from your course library.
              </p>
              {nodes.length === 0 && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleAiSync}
                  className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {syncing ? 'Building Graph...' : 'Build Initial Knowledge Graph'}
                </button>
              )}
            </div>
          ) : (
            <div className="h-[460px] w-full bg-slate-50/70 dark:bg-[#07060B]">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                fitView
                onNodeClick={(_e, node) => setSelectedNodeId(node.id)}
                proOptions={{ hideAttribution: true }}
              >
                <Background gap={20} size={1} color="#2B2347" />
                <Controls />
                <MiniMap
                  nodeColor="#7C3AED"
                  maskColor="rgba(6, 5, 10, 0.72)"
                />
              </ReactFlow>
            </div>
          )}

          {/* Legend */}
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" />
                Mastered (75–100%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5B21B6] border border-[#C084FC]" />
                Practicing (35–74%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                Learning (&lt;35%)
              </span>
            </div>
            <span>Click any concept node to inspect or adjust mastery</span>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
            {!selectedNode ? (
              <div className="py-8 text-center space-y-2">
                <Brain className="w-8 h-8 text-[#7C3AED]/70 mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Select a Concept Node
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click a node on the graph to adjust mastery score, add prerequisite connections, or launch a targeted study session.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-[#241E3A] pb-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#7C3AED] dark:text-[#A78BFA]">
                      {selectedNode.domain}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                      {selectedNode.label}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {selectedNode.interactions_count} study session(s) · Source:{' '}
                      {selectedNode.source_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete concept"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Mastery Slider */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Mastery Score
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#7C3AED] dark:text-[#A78BFA]">
                      {selectedNode.mastery_score}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={selectedNode.mastery_score}
                    onChange={(e) =>
                      handleUpdateNode(selectedNode.id, {
                        mastery_score: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#7C3AED]"
                  />
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {(
                      ['learning', 'practicing', 'mastered', 'not_started'] as MasteryStatus[]
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          handleUpdateNode(selectedNode.id, { status: st })
                        }
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                          selectedNode.status === st
                            ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD]'
                            : 'border-slate-200 dark:border-[#2B2347] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {STATUS_META[st].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onStudyConcept(selectedNode.label)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Study Concept
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuizConcept(selectedNode.label)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] hover:bg-slate-50 dark:hover:bg-[#171326] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Take Quiz
                  </button>
                </div>

                {/* Connected Concepts & Edge Creator */}
                <div className="pt-3 border-t border-slate-100 dark:border-[#241E3A] space-y-2.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Connected Concepts ({connectedEdges.length})
                  </p>
                  {connectedEdges.length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {connectedEdges.map((ed) => {
                        const otherId =
                          ed.source_id === selectedNode.id
                            ? ed.target_id
                            : ed.source_id;
                        const otherNode = nodes.find((n) => n.id === otherId);
                        if (!otherNode) return null;
                        const direction =
                          ed.source_id === selectedNode.id ? '→' : '←';
                        return (
                          <div
                            key={ed.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141122] text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(otherNode.id)}
                              className="truncate text-left text-slate-700 dark:text-slate-200 hover:text-[#7C3AED] dark:hover:text-[#A78BFA] cursor-pointer"
                            >
                              {direction} <span className="font-mono text-[10px] text-slate-400">{ed.relation}</span>{' '}
                              {otherNode.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEdge(ed.id)}
                              className="text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {nodes.length > 1 && (
                    <form onSubmit={handleAddEdge} className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={edgeTargetId}
                          onChange={(e) => setEdgeTargetId(e.target.value)}
                          className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2 py-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                        >
                          <option value="">Link to concept...</option>
                          {nodes
                            .filter((n) => n.id !== selectedNode.id)
                            .map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.label}
                              </option>
                            ))}
                        </select>
                        <select
                          value={edgeRelation}
                          onChange={(e) => setEdgeRelation(e.target.value)}
                          className="rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-2 py-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                        >
                          <option value="prerequisite_of">prerequisite_of</option>
                          <option value="part_of">part_of</option>
                          <option value="uses">uses</option>
                          <option value="applies_to">applies_to</option>
                          <option value="contrasts_with">contrasts_with</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={!edgeTargetId}
                        className="w-full py-1.5 rounded-lg border border-[#7C3AED]/40 text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-[#7C3AED]/10 text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        Add Connection
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Domain Mastery Progress Bars */}
          <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Progress by Subject Domain
            </h3>
            {domainProgress.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Study topics or sync your graph to view domain mastery progress.
              </p>
            ) : (
              <div className="space-y-3">
                {domainProgress.map((dp) => (
                  <div key={dp.domain} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {dp.domain}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {dp.avgMastery}% ({dp.mastered}/{dp.count})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-[#191529] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#7C3AED] to-[#A855F7]"
                        style={{ width: `${dp.avgMastery}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
        </>
      )}

      {/* TAB 2: TOPIC FRAMES & SEMANTIC NETWORK */}
      {activeSubTab === 'frames' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {frames.map((frame) => (
            <div
              key={frame.id}
              className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  {frame.subject} · Difficulty {frame.difficulty}/5
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {frame.estimatedMinutes} min
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {frame.topic}
              </h3>
              <div className="space-y-1.5 bg-slate-50 dark:bg-[#141122] rounded-lg p-3">
                <p>
                  <strong>Mastery Slot:</strong>{' '}
                  <span className="font-mono tabular-nums">{frame.masteryLevel}%</span>
                </p>
                <p>
                  <strong>Prerequisites:</strong>{' '}
                  {frame.prerequisites.length > 0 ? frame.prerequisites.join(', ') : 'None (Root Frame)'}
                </p>
                <p>
                  <strong>Resources:</strong> {frame.learningResources.join(' · ')}
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Semantic Relations
                </p>
                {frame.semanticRelations.map((rel, idx) => (
                  <p key={idx} className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    —[{rel.relation}]→ {rel.target}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: PROPOSITIONAL LOGIC TRUTH TABLE */}
      {activeSubTab === 'propositional' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Propositional Logic Formula Evaluator &amp; Truth Table Generator
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports variables (P, Q, R, S) and operators: <code className="font-mono">AND, OR, NOT, XOR, -&gt;, &lt;-&gt;</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              '(P -> Q) AND (NOT Q -> NOT P)',
              '(P AND Q) -> (P OR Q)',
              'P AND NOT P',
              '(P XOR Q) <-> NOT (P <-> Q)',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setPropFormula(preset);
                  setPropError(null);
                  void api
                    .evaluatePropositionalLogic(preset)
                    .then((r) => setPropResult(r.result))
                    .catch((e) => setPropError(e instanceof Error ? e.message : 'Invalid formula'));
                }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#2B2347] text-[11px] font-mono hover:border-[#7C3AED] cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={propFormula}
              onChange={(e) => setPropFormula(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                setPropError(null);
                void api
                  .evaluatePropositionalLogic(propFormula)
                  .then((r) => setPropResult(r.result))
                  .catch((e) => setPropError(e instanceof Error ? e.message : 'Invalid formula'));
              }}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
            >
              Generate Truth Table
            </button>
          </div>
          {propError && <p className="text-xs text-red-500">{propError}</p>}
          {propResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  Classification: {propResult.classification}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {propResult.trueCount} / {propResult.totalRows} rows evaluate to TRUE
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#241E3A] text-slate-500">
                      {propResult.variables.map((v) => (
                        <th key={v} className="py-2 pr-4">{v}</th>
                      ))}
                      <th className="py-2">{propResult.formula}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833]">
                    {propResult.rows.map((row, idx) => (
                      <tr key={idx}>
                        {propResult.variables.map((v) => (
                          <td key={v} className="py-1.5 pr-4">
                            {row.values[v] ? 'T' : 'F'}
                          </td>
                        ))}
                        <td
                          className={`py-1.5 font-semibold ${
                            row.result
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {row.result ? 'TRUE' : 'FALSE'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FIRST-ORDER PREDICATE LOGIC (FOL) */}
      {activeSubTab === 'fol' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              First-Order Predicate Logic Knowledge Base (Unification + Forward Chaining)
            </h3>
            <div>
              <label className="block font-medium mb-1">Ground Facts (one per line)</label>
              <textarea
                rows={4}
                value={folFactsText}
                onChange={(e) => setFolFactsText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] p-2.5 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Implication Rules (single-letter vars X, Y, S, T)</label>
              <textarea
                rows={3}
                value={folRulesText}
                onChange={(e) => setFolRulesText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] p-2.5 font-mono text-[11px]"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={folQuery}
                onChange={(e) => setFolQuery(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  void api
                    .runFolInference({
                      facts: folFactsText.split('\n').map((s) => s.trim()).filter(Boolean),
                      rules: folRulesText.split('\n').map((s) => s.trim()).filter(Boolean),
                      query: folQuery,
                    })
                    .then((r) => setFolResult(r.result))
                }
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-medium cursor-pointer"
              >
                Run Forward Chaining
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-3 text-xs">
            {folResult && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Inference Trace
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      folResult.entailed
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {folResult.entailed ? 'ENTAILED (TRUE)' : 'NOT ENTAILED'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {folResult.proofTrace.map((line, i) => (
                    <div
                      key={i}
                      className="rounded-lg bg-slate-50 dark:bg-[#141122] p-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-200"
                    >
                      {line}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: BAYESIAN MASTERY REASONER */}
      {activeSubTab === 'bayes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bayes&apos; Theorem Mastery Probability Updater
            </h3>
            <input
              type="text"
              value={bayesTopic}
              onChange={(e) => setBayesTopic(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] px-3 py-2"
            />
            <div>
              <div className="flex justify-between mb-1">
                <span>Prior Mastery P(M)</span>
                <span className="font-mono tabular-nums">{(bayesPrior * 100).toFixed(0)}%</span>
              </div>
              <input type="range" min={0.05} max={0.95} step={0.05} value={bayesPrior} onChange={(e) => setBayesPrior(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span>Sensitivity P(Pass | Mastered)</span>
                <span className="font-mono tabular-nums">{(bayesSens * 100).toFixed(0)}%</span>
              </div>
              <input type="range" min={0.6} max={0.98} step={0.02} value={bayesSens} onChange={(e) => setBayesSens(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span>Guess Rate P(Pass | ¬Mastered)</span>
                <span className="font-mono tabular-nums">{(bayesFpr * 100).toFixed(0)}%</span>
              </div>
              <input type="range" min={0.05} max={0.45} step={0.05} value={bayesFpr} onChange={(e) => setBayesFpr(Number(e.target.value))} className="w-full accent-[#7C3AED]" />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBayesPassed(true)}
                className={`flex-1 py-2 rounded-lg border cursor-pointer ${
                  bayesPassed
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-slate-200 dark:border-[#2B2347]'
                }`}
              >
                Observed: Quiz Passed
              </button>
              <button
                type="button"
                onClick={() => setBayesPassed(false)}
                className={`flex-1 py-2 rounded-lg border cursor-pointer ${
                  !bayesPassed
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'border-slate-200 dark:border-[#2B2347]'
                }`}
              >
                Observed: Quiz Missed
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                void api
                  .computeBayesMastery({
                    topic: bayesTopic,
                    priorMastery: bayesPrior,
                    quizPassed: bayesPassed,
                    likelihoodCorrectGivenMastery: bayesSens,
                    likelihoodCorrectGivenNonMastery: bayesFpr,
                  })
                  .then((r) => setBayesResult(r.result))
              }
              className="w-full py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-medium cursor-pointer"
            >
              Compute Posterior Mastery
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] p-5 space-y-4 text-xs">
            {bayesResult && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                    <span className="text-slate-500">Prior P(M)</span>
                    <p className="text-lg font-bold font-mono tabular-nums">
                      {(bayesResult.priorMastery * 100).toFixed(1)}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                    <span className="text-slate-500">Posterior P(M | E)</span>
                    <p className="text-lg font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
                      {(bayesResult.posteriorMastery * 100).toFixed(2)}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3">
                    <span className="text-slate-500">Belief Delta</span>
                    <p
                      className={`text-lg font-bold font-mono tabular-nums ${
                        bayesResult.deltaPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {bayesResult.deltaPercent >= 0 ? '+' : ''}
                      {bayesResult.deltaPercent}%
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {bayesResult.steps.map((s) => (
                    <div key={s} className="rounded-lg bg-slate-50 dark:bg-[#141122] p-3 font-mono text-[11px]">
                      {s}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {bayesResult.calibrationNote}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

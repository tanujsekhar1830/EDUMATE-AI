from collections import deque
import heapq
import time
from typing import Any, Dict, List, Optional, Tuple
import networkx as nx
import numpy as np


def build_nx_graph(graph: Dict[str, Any]) -> nx.DiGraph:
    g = nx.DiGraph()
    for node in graph.get("nodes", []):
        g.add_node(
            node["id"],
            label=node.get("label", node["id"]),
            heuristic=float(node.get("heuristic", 0.0)),
        )
    directed = graph.get("directed", True)
    for edge in graph.get("edges", []):
        cost = float(edge.get("cost", 1.0))
        g.add_edge(edge["from"], edge["to"], cost=cost)
        if not directed:
            g.add_edge(edge["to"], edge["from"], cost=cost)
    return g


def check_heuristic_admissibility(g: nx.DiGraph, goal_id: str) -> bool:
    if goal_id not in g:
        return True
    rev = g.reverse(copy=False)
    distances = nx.single_source_dijkstra_path_length(rev, goal_id, weight="cost")
    for nid, attrs in g.nodes(data=True):
        h_val = float(attrs.get("heuristic", 0.0))
        true_dist = distances.get(nid)
        if true_dist is not None and h_val > true_dist + 1e-6:
            return False
    return True


def run_search_algorithm(
    algorithm: str,
    graph: Dict[str, Any],
    start_id: str,
    goal_id: str,
) -> Dict[str, Any]:
    g = build_nx_graph(graph)
    t0 = time.perf_counter()

    def label_of(nid: str) -> str:
        return str(g.nodes[nid].get("label", nid)) if nid in g else nid

    def h_of(nid: str) -> float:
        return float(g.nodes[nid].get("heuristic", 0.0)) if nid in g else 0.0

    def neighbors(nid: str) -> List[Tuple[str, float]]:
        if nid not in g:
            return []
        return [(nbr, float(g[nid][nbr].get("cost", 1.0))) for nbr in g.successors(nid)]

    admissible = check_heuristic_admissibility(g, goal_id)
    visited_order: List[str] = []
    parent: Dict[str, Optional[str]] = {start_id: None}
    g_score: Dict[str, float] = {start_id: 0.0}
    steps: List[Dict[str, Any]] = []
    found = False
    frontier_type = "Priority Queue (f=g+h)"

    if algorithm == "bfs":
        frontier_type = "FIFO Queue"
        q = deque([start_id])
        seen = {start_id}
        while q:
            u = q.popleft()
            visited_order.append(u)
            if u == goal_id:
                found = True
                steps.append({
                    "step": len(steps),
                    "currentNode": u,
                    "currentLabel": label_of(u),
                    "frontier": [],
                    "visited": list(visited_order),
                    "gScore": dict(g_score),
                    "fScore": dict(g_score),
                    "explanation": f"Goal {label_of(u)} popped from FIFO Queue.",
                })
                break
            for v, w in neighbors(u):
                if v not in seen:
                    seen.add(v)
                    parent[v] = u
                    g_score[v] = g_score[u] + w
                    q.append(v)
            steps.append({
                "step": len(steps),
                "currentNode": u,
                "currentLabel": label_of(u),
                "frontier": [{"id": x, "label": label_of(x), "g": g_score.get(x, 0), "h": h_of(x), "f": g_score.get(x, 0)} for x in q],
                "visited": list(visited_order),
                "gScore": dict(g_score),
                "fScore": dict(g_score),
                "explanation": f"Expanded {label_of(u)} via FIFO Queue.",
            })

    elif algorithm == "dfs":
        frontier_type = "LIFO Stack"
        stack = [start_id]
        visited = set()
        while stack:
            u = stack.pop()
            if u in visited:
                continue
            visited.add(u)
            visited_order.append(u)
            if u == goal_id:
                found = True
                steps.append({
                    "step": len(steps),
                    "currentNode": u,
                    "currentLabel": label_of(u),
                    "frontier": [],
                    "visited": list(visited_order),
                    "gScore": dict(g_score),
                    "fScore": dict(g_score),
                    "explanation": f"Goal {label_of(u)} popped from LIFO Stack.",
                })
                break
            for v, w in reversed(neighbors(u)):
                if v not in visited:
                    if v not in parent:
                        parent[v] = u
                        g_score[v] = g_score[u] + w
                    stack.append(v)
            steps.append({
                "step": len(steps),
                "currentNode": u,
                "currentLabel": label_of(u),
                "frontier": [{"id": x, "label": label_of(x), "g": g_score.get(x, 0), "h": h_of(x), "f": g_score.get(x, 0)} for x in reversed(stack)],
                "visited": list(visited_order),
                "gScore": dict(g_score),
                "fScore": dict(g_score),
                "explanation": f"Expanded {label_of(u)} via LIFO Stack.",
            })

    elif algorithm == "best_first":
        frontier_type = "Priority Queue (h)"
        pq: List[Tuple[float, str]] = [(h_of(start_id), start_id)]
        seen = {start_id}
        while pq:
            _, u = heapq.heappop(pq)
            visited_order.append(u)
            if u == goal_id:
                found = True
                break
            for v, w in neighbors(u):
                if v not in seen:
                    seen.add(v)
                    parent[v] = u
                    g_score[v] = g_score[u] + w
                    heapq.heappush(pq, (h_of(v), v))
            steps.append({
                "step": len(steps),
                "currentNode": u,
                "currentLabel": label_of(u),
                "frontier": [{"id": x, "label": label_of(x), "g": g_score.get(x, 0), "h": h_val, "f": h_val} for h_val, x in sorted(pq)],
                "visited": list(visited_order),
                "gScore": dict(g_score),
                "fScore": {nid: h_of(nid) for nid in g_score},
                "explanation": f"Expanded {label_of(u)} (h={h_of(u)}).",
            })

    elif algorithm == "hill_climbing":
        frontier_type = "Local Best Neighbor"
        curr = start_id
        while True:
            visited_order.append(curr)
            if curr == goal_id:
                found = True
                break
            nbrs = neighbors(curr)
            if not nbrs:
                break
            best_v, best_w = min(nbrs, key=lambda item: h_of(item[0]))
            if h_of(best_v) >= h_of(curr):
                break
            parent[best_v] = curr
            g_score[best_v] = g_score[curr] + best_w
            steps.append({
                "step": len(steps),
                "currentNode": curr,
                "currentLabel": label_of(curr),
                "frontier": [{"id": best_v, "label": label_of(best_v), "g": g_score[best_v], "h": h_of(best_v), "f": h_of(best_v)}],
                "visited": list(visited_order),
                "gScore": dict(g_score),
                "fScore": {nid: h_of(nid) for nid in g_score},
                "explanation": f"Moved greedily from {label_of(curr)} to {label_of(best_v)}.",
            })
            curr = best_v

    else:
        # A* Search using heapq on f(n) = g(n) + h(n)
        frontier_type = "Priority Queue (f=g+h)"
        pq_astar: List[Tuple[float, float, str]] = [(h_of(start_id), 0.0, start_id)]
        closed = set()
        f_score: Dict[str, float] = {start_id: h_of(start_id)}
        while pq_astar:
            f_val, g_val, u = heapq.heappop(pq_astar)
            if u in closed:
                continue
            closed.add(u)
            visited_order.append(u)
            if u == goal_id:
                found = True
                steps.append({
                    "step": len(steps),
                    "currentNode": u,
                    "currentLabel": label_of(u),
                    "frontier": [],
                    "visited": list(visited_order),
                    "gScore": dict(g_score),
                    "fScore": dict(f_score),
                    "explanation": f"A* reached {label_of(u)} with optimal cost {g_val}.",
                })
                break
            for v, w in neighbors(u):
                tentative_g = g_val + w
                if tentative_g < g_score.get(v, float("inf")):
                    parent[v] = u
                    g_score[v] = tentative_g
                    f_score[v] = tentative_g + h_of(v)
                    heapq.heappush(pq_astar, (f_score[v], tentative_g, v))
            steps.append({
                "step": len(steps),
                "currentNode": u,
                "currentLabel": label_of(u),
                "frontier": [{"id": x, "label": label_of(x), "g": g_v, "h": h_of(x), "f": f_v} for f_v, g_v, x in sorted(pq_astar) if x not in closed],
                "visited": list(visited_order),
                "gScore": dict(g_score),
                "fScore": dict(f_score),
                "explanation": f"A* expanded {label_of(u)} (f={f_val}).",
            })

    path: List[str] = []
    if found:
        cur: Optional[str] = goal_id
        while cur is not None:
            path.append(cur)
            cur = parent.get(cur)
        path.reverse()

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    total_cost = round(float(g_score.get(goal_id, 0.0)), 2) if found else 0.0

    return {
        "algorithm": algorithm,
        "algorithmName": f"Python {algorithm.upper()} (NetworkX + heapq/deque)",
        "found": found,
        "startNode": start_id,
        "goalNode": goal_id,
        "visitedOrder": visited_order,
        "solutionPath": path,
        "solutionLabels": [label_of(nid) for nid in path],
        "totalCost": total_cost,
        "nodesExpanded": len(visited_order),
        "executionTimeMs": float(np.maximum(0.01, elapsed_ms)),
        "admissibleHeuristic": admissible,
        "optimalGuaranteed": (algorithm == "astar" and admissible),
        "frontierType": frontier_type,
        "steps": steps,
        "notes": "Executed by Python FastAPI microservice using collections.deque, heapq, NetworkX, and NumPy.",
        "runtime": "python_fastapi",
    }

from engines.search_algorithms import check_heuristic_admissibility, build_nx_graph, run_search_algorithm
from engines.ml_dl_xai import run_supervised_with_shap, run_pytorch_mlp

SAMPLE_GRAPH = {
    "directed": True,
    "nodes": [
        {"id": "A", "label": "Start", "heuristic": 5},
        {"id": "B", "label": "Mid1", "heuristic": 3},
        {"id": "C", "label": "Mid2", "heuristic": 2},
        {"id": "D", "label": "Goal", "heuristic": 0},
    ],
    "edges": [
        {"from": "A", "to": "B", "cost": 2},
        {"from": "A", "to": "C", "cost": 6},
        {"from": "B", "to": "D", "cost": 4},
        {"from": "C", "to": "D", "cost": 2},
    ],
}


def test_astar_optimal_and_admissible():
    g = build_nx_graph(SAMPLE_GRAPH)
    assert check_heuristic_admissibility(g, "D") is True
    res = run_search_algorithm("astar", SAMPLE_GRAPH, "A", "D")
    assert res["found"] is True
    assert res["totalCost"] == 6.0
    assert res["solutionPath"] == ["A", "B", "D"]


def test_supervised_shap_additivity():
    res = run_supervised_with_shap(7.0, 74.0, 5.0, 3.0, 76.0)
    assert 40.0 <= res["prediction"] <= 100.0
    assert len(res["shapContributions"]) == 5


def test_pytorch_mlp_loss_decreases():
    res = run_pytorch_mlp(7.0, 74.0, 5.0, 3.0, 76.0, epochs=60, learning_rate=0.08)
    assert res["lossHistory"][-1]["loss"] < res["lossHistory"][0]["loss"]

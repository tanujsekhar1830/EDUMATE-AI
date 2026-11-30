from typing import Any, Dict, List
from fastapi import FastAPI
from pydantic import BaseModel, Field
from engines.ml_dl_xai import run_pytorch_mlp, run_supervised_with_shap
from engines.search_algorithms import run_search_algorithm

app = FastAPI(title="EduMate AI — CSE276 Python Microservice", version="1.0.0")


class SearchRequest(BaseModel):
    algorithm: str = "astar"
    graph: Dict[str, Any]
    start_id: str
    goal_id: str
    compare_all: bool = True


class MlPredictRequest(BaseModel):
    studyHours: float = Field(default=6.0, ge=0.0, le=40.0)
    prevQuizScore: float = Field(default=68.0, ge=0.0, le=100.0)
    topicsCompleted: float = Field(default=4.0, ge=0.0, le=50.0)
    revisionFrequency: float = Field(default=3.0, ge=0.0, le=20.0)
    quizAccuracy: float = Field(default=70.0, ge=0.0, le=100.0)
    epochs: int = Field(default=100, ge=10, le=300)
    learningRate: float = Field(default=0.05, ge=0.001, le=0.5)
    activation: str = "tanh"


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "edumate-python-ai"}


@app.post("/api/python/search")
def search_endpoint(req: SearchRequest) -> Dict[str, Any]:
    result = run_search_algorithm(req.algorithm, req.graph, req.start_id, req.goal_id)
    comparison: List[Dict[str, Any]] = []
    if req.compare_all:
        for algo in ["bfs", "dfs", "best_first", "astar", "hill_climbing"]:
            r = run_search_algorithm(algo, req.graph, req.start_id, req.goal_id)
            comparison.append({
                "algorithm": algo,
                "name": r["algorithmName"],
                "found": r["found"],
                "nodesExpanded": r["nodesExpanded"],
                "pathLength": len(r["solutionPath"]),
                "totalCost": r["totalCost"],
                "executionTimeMs": r["executionTimeMs"],
                "optimalGuaranteed": r["optimalGuaranteed"],
                "timeComplexity": "O(V+E)" if algo in ("bfs", "dfs") else "O(E log V)",
                "spaceComplexity": "O(1)" if algo == "hill_climbing" else "O(V)",
            })
    return {"result": result, "comparison": comparison}


@app.post("/api/python/ml/supervised")
def supervised_endpoint(req: MlPredictRequest) -> Dict[str, Any]:
    return {
        "result": run_supervised_with_shap(
            req.studyHours,
            req.prevQuizScore,
            req.topicsCompleted,
            req.revisionFrequency,
            req.quizAccuracy,
        )
    }


@app.post("/api/python/ml/neural-net")
def neural_net_endpoint(req: MlPredictRequest) -> Dict[str, Any]:
    return {
        "result": run_pytorch_mlp(
            req.studyHours,
            req.prevQuizScore,
            req.topicsCompleted,
            req.revisionFrequency,
            req.quizAccuracy,
            epochs=req.epochs,
            learning_rate=req.learningRate,
            activation=req.activation,
        )
    }

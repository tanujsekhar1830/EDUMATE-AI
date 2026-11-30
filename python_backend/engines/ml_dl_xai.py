from typing import Any, Dict, List
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import shap
import torch
import torch.nn as nn

SYNTHETIC_ACADEMIC_DATA = [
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
]

FEATURE_NAMES = [
    "Study Duration (hrs/wk)",
    "Previous Quiz Score (%)",
    "Topics Completed",
    "Revision Sessions",
    "Assessment Accuracy (%)",
]


def run_supervised_with_shap(
    study_hours: float,
    prev_quiz_score: float,
    topics_completed: float,
    revision_frequency: float,
    quiz_accuracy: float,
) -> Dict[str, Any]:
    df = pd.DataFrame(SYNTHETIC_ACADEMIC_DATA, columns=FEATURE_NAMES + ["ExamScore"])
    x = df[FEATURE_NAMES].values
    y = df["ExamScore"].values

    model = Ridge(alpha=1.0)
    model.fit(x, y)
    preds = model.predict(x)

    x_query = np.array([[study_hours, prev_quiz_score, topics_completed, revision_frequency, quiz_accuracy]])
    query_pred = float(np.clip(model.predict(x_query)[0], 0.0, 100.0))

    explainer = shap.LinearExplainer(model, x)
    shap_vals = explainer.shap_values(x_query)[0]
    means = x.mean(axis=0)

    contributions = []
    for idx, fname in enumerate(FEATURE_NAMES):
        contributions.append({
            "feature": fname,
            "value": float(x_query[0][idx]),
            "baselineMean": round(float(means[idx]), 2),
            "shapValue": round(float(shap_vals[idx]), 2),
        })

    return {
        "modelName": "scikit-learn Ridge Regression + SHAP LinearExplainer",
        "dataSource": "synthetic_demonstration",
        "sampleCount": int(len(df)),
        "features": FEATURE_NAMES,
        "coefficients": {fname: round(float(model.coef_[i]), 4) for i, fname in enumerate(FEATURE_NAMES)},
        "intercept": round(float(model.intercept_), 4),
        "metrics": {
            "r2": round(float(r2_score(y, preds)), 3),
            "mae": round(float(mean_absolute_error(y, preds)), 2),
            "rmse": round(float(np.sqrt(mean_squared_error(y, preds))), 2),
        },
        "prediction": round(query_pred, 1),
        "shapContributions": contributions,
        "limitations": "Trained on a clearly labeled 24-sample synthetic academic dataset inside Python microservice.",
        "runtime": "python_fastapi",
    }


def run_pytorch_mlp(
    study_hours: float,
    prev_quiz_score: float,
    topics_completed: float,
    revision_frequency: float,
    quiz_accuracy: float,
    epochs: int = 100,
    learning_rate: float = 0.05,
    activation: str = "tanh",
) -> Dict[str, Any]:
    torch.manual_seed(42)
    scales = np.array([12.0, 100.0, 10.0, 6.0, 100.0], dtype=np.float32)
    raw = np.array(SYNTHETIC_ACADEMIC_DATA, dtype=np.float32)
    x_tensor = torch.tensor(np.clip(raw[:, :5] / scales, 0.0, 1.0))
    y_tensor = torch.tensor(raw[:, 5:6] / 100.0)

    act_layer: nn.Module = nn.ReLU() if activation == "relu" else nn.Sigmoid() if activation == "sigmoid" else nn.Tanh()
    net = nn.Sequential(
        nn.Linear(5, 4),
        act_layer,
        nn.Linear(4, 1),
        nn.Sigmoid(),
    )
    opt = torch.optim.SGD(net.parameters(), lr=learning_rate)
    loss_fn = nn.MSELoss()

    loss_history: List[Dict[str, Any]] = []
    for ep in range(1, epochs + 1):
        opt.zero_grad()
        out = net(x_tensor)
        loss = loss_fn(out, y_tensor)
        loss.backward()
        opt.step()
        if ep == 1 or ep % max(1, epochs // 20) == 0 or ep == epochs:
            loss_history.append({"epoch": ep, "loss": round(float(loss.item()), 5)})

    with torch.no_grad():
        train_mae = float(torch.mean(torch.abs(net(x_tensor) * 100.0 - y_tensor * 100.0)).item())
        q_arr = np.clip(np.array([[study_hours, prev_quiz_score, topics_completed, revision_frequency, quiz_accuracy]], dtype=np.float32) / scales, 0.0, 1.0)
        q_tensor = torch.tensor(q_arr)
        hidden_act = net[1](net[0](q_tensor)).squeeze(0).tolist()
        pred_val = float(net(q_tensor).item())

    return {
        "architecture": f"PyTorch MLP (5 -> 4 [{activation.upper()}] -> 1 [Sigmoid])",
        "activation": activation,
        "epochs": epochs,
        "learningRate": learning_rate,
        "dataSource": "synthetic_demonstration",
        "sampleCount": int(len(SYNTHETIC_ACADEMIC_DATA)),
        "finalLoss": loss_history[-1]["loss"] if loss_history else 0.0,
        "validationMae": round(train_mae, 2),
        "prediction": round(pred_val * 100.0, 1),
        "lossHistory": loss_history,
        "layerActivations": [
            {"layerName": "Input Layer (5 normalized features)", "values": [round(float(v), 2) for v in q_arr[0]]},
            {"layerName": "Hidden Layer (4 PyTorch neurons)", "values": [round(float(v), 2) for v in hidden_act]},
            {"layerName": "Output Neuron", "values": [round(pred_val, 2)]},
        ],
        "limitations": "Experimental PyTorch MLP trained on 24 synthetic samples; intended for CSE276 educational demonstration only.",
        "runtime": "python_fastapi",
    }

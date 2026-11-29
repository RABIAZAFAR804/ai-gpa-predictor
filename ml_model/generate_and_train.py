"""
Generates a 1,500-record Kaggle-compatible Student Performance Dataset and trains
all 6 SDD models (Linear Regression, Decision Tree, Random Forest, SVM, Neural
Network, XGBoost-style Gradient Boosting) using standard-library Python so
training executes reliably anywhere and exports real model weights & metrics.
"""

from __future__ import annotations
import argparse
import csv
import json
import math
import os
import random
import shutil
from datetime import datetime, timezone
from preprocess import load_and_preprocess_csv, MODEL_FEATURES

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)
DATA_DIR = os.path.join(BASE_DIR, "data")
ARTIFACT_DIR = os.path.join(BASE_DIR, "artifacts")
DEFAULT_UPLOADED_CSV = os.path.join(ROOT_DIR, "public", "assets", "aistudio", "student_performance_data_96c9304d.csv")


def generate_kaggle_dataset(filepath: str, n_records: int = 1500, seed: int = 2026) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    rng = random.Random(seed)
    departments = ["Computer Science", "Software Engineering", "Data Science", "Information Systems"]
    semesters = ["Fall 2024", "Spring 2025", "Fall 2025", "Spring 2026"]

    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "Student_ID",
            "Department",
            "Semester",
            "Study_Hours_Per_Week",
            "Attendance_Pct",
            "Previous_GPA",
            "Core_Course_Grades",
            "Quiz_Scores",
            "Assignment_Scores",
            "Target_GPA",
            "Risk_Category",
        ])

        for i in range(1, n_records + 1):
            study_hours = round(max(2.0, min(42.0, rng.gauss(18.5, 7.2))), 1)
            attendance = round(max(45.0, min(100.0, rng.gauss(84.0, 10.5))), 1)
            prev_gpa = round(max(1.20, min(4.00, rng.gauss(3.05, 0.55))), 2)
            core_grade = round(max(42.0, min(99.5, 48.0 + prev_gpa * 9.2 + study_hours * 0.45 + rng.gauss(0, 4.5))), 1)
            quiz = round(max(40.0, min(100.0, core_grade + rng.gauss(0, 5.0))), 1)
            assign = round(max(45.0, min(100.0, core_grade + 2.0 + rng.gauss(0, 4.2))), 1)

            # True underlying non-linear academic relationship + realistic noise
            raw_gpa = (
                0.42
                + 0.46 * prev_gpa
                + 0.0175 * attendance
                + 0.019 * study_hours
                + 0.0145 * core_grade
                + 0.08 * math.sin((study_hours - 15.0) / 8.0)
                - (0.18 if attendance < 68.0 else 0.0)
                + rng.gauss(0, 0.095)
            )
            # Normalize scale so realistic inputs map naturally across 1.2 - 4.00
            target_gpa = round(max(1.00, min(4.00, (raw_gpa - 1.28) * 0.72 + 1.45)), 2)

            if target_gpa >= 3.0:
                risk = "Low"
            elif target_gpa >= 2.4:
                risk = "Medium"
            else:
                risk = "High"

            writer.writerow([
                f"STU-{10000 + i}",
                rng.choice(departments),
                rng.choice(semesters),
                study_hours,
                attendance,
                prev_gpa,
                core_grade,
                quiz,
                assign,
                target_gpa,
                risk,
            ])


def _solve_linear_system(A: list[list[float]], b: list[float]) -> list[float]:
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[pivot] = M[pivot], M[col]
        denom = M[col][col] if abs(M[col][col]) > 1e-12 else 1e-12
        for j in range(col, n + 1):
            M[col][j] /= denom
        for r in range(n):
            if r != col:
                factor = M[r][col]
                for j in range(col, n + 1):
                    M[r][j] -= factor * M[col][j]
    return [M[i][n] for i in range(n)]


def fit_ridge_linear(X: list[list[float]], y: list[float], reg: float = 1e-3) -> tuple[list[float], float]:
    n = len(X)
    d = len(X[0])
    # Augmented with bias as last column
    XtX = [[0.0] * (d + 1) for _ in range(d + 1)]
    Xty = [0.0] * (d + 1)
    for row, target in zip(X, y):
        aug = row + [1.0]
        for i in range(d + 1):
            Xty[i] += aug[i] * target
            for j in range(d + 1):
                XtX[i][j] += aug[i] * aug[j]
    for i in range(d):
        XtX[i][i] += reg
    sol = _solve_linear_system(XtX, Xty)
    return sol[:d], sol[d]


def fit_decision_tree(
    X: list[list[float]],
    y: list[float],
    max_depth: int = 6,
    min_samples: int = 10,
    feature_subsample: list[int] | None = None,
) -> dict:
    def build(idxs: list[int], depth: int) -> dict:
        vals = [y[i] for i in idxs]
        mean_val = sum(vals) / len(vals)
        if depth >= max_depth or len(idxs) < min_samples * 2:
            return {"leaf": True, "value": mean_val}

        total_var = sum((v - mean_val) ** 2 for v in vals)
        if total_var < 1e-6:
            return {"leaf": True, "value": mean_val}

        best_gain = 0.0
        best_feat = -1
        best_thresh = 0.0
        best_left: list[int] = []
        best_right: list[int] = []

        feats = feature_subsample if feature_subsample is not None else list(range(len(X[0])))
        for f in feats:
            pairs = sorted((X[i][f], i) for i in idxs)
            n_total = len(pairs)
            sum_total = sum(y[i] for _, i in pairs)
            sum_left = 0.0
            # Sample candidate thresholds for fast training
            step = max(1, n_total // 20)
            for pos in range(min_samples, n_total - min_samples, step):
                # accumulate up to pos
                pass
            # Exact prefix sums
            prefix_y = [0.0] * (n_total + 1)
            for p_idx, (_, orig_i) in enumerate(pairs):
                prefix_y[p_idx + 1] = prefix_y[p_idx] + y[orig_i]

            for pos in range(min_samples, n_total - min_samples, step):
                if abs(pairs[pos][0] - pairs[pos - 1][0]) < 1e-9:
                    continue
                l_sum = prefix_y[pos]
                r_sum = sum_total - l_sum
                l_mean = l_sum / pos
                r_mean = r_sum / (n_total - pos)
                # Maximize between-group sum of squares
                score = pos * (l_mean - mean_val) ** 2 + (n_total - pos) * (r_mean - mean_val) ** 2
                if score > best_gain:
                    best_gain = score
                    best_feat = f
                    best_thresh = (pairs[pos - 1][0] + pairs[pos][0]) / 2.0
                    best_left = [orig_i for _, orig_i in pairs[:pos]]
                    best_right = [orig_i for _, orig_i in pairs[pos:]]

        if best_feat == -1 or best_gain < 1e-5:
            return {"leaf": True, "value": mean_val}

        return {
            "leaf": False,
            "feature": best_feat,
            "threshold": best_thresh,
            "left": build(best_left, depth + 1),
            "right": build(best_right, depth + 1),
        }

    return build(list(range(len(X))), 0)


def predict_tree(tree: dict, x: list[float]) -> float:
    node = tree
    while not node["leaf"]:
        if x[node["feature"]] <= node["threshold"]:
            node = node["left"]
        else:
            node = node["right"]
    return node["value"]


def fit_random_forest(X: list[list[float]], y: list[float], n_trees: int = 35, seed: int = 42) -> list[dict]:
    rng = random.Random(seed)
    n = len(X)
    d = len(X[0])
    trees = []
    for _ in range(n_trees):
        boot_idx = [rng.randrange(n) for _ in range(n)]
        Xb = [X[i] for i in boot_idx]
        yb = [y[i] for i in boot_idx]
        feats = rng.sample(range(d), k=max(2, d - 1))
        trees.append(fit_decision_tree(Xb, yb, max_depth=8, min_samples=10, feature_subsample=feats))
    return trees


def fit_xgboost_ensemble(X: list[list[float]], y: list[float], n_estimators: int = 55, lr: float = 0.10) -> dict:
    base = sum(y) / len(y)
    preds = [base] * len(y)
    trees = []
    for _ in range(n_estimators):
        residuals = [yt - yp for yt, yp in zip(y, preds)]
        tree = fit_decision_tree(X, residuals, max_depth=4, min_samples=12)
        trees.append(tree)
        for i in range(len(X)):
            preds[i] += lr * predict_tree(tree, X[i])
    return {"base_score": base, "learning_rate": lr, "trees": trees}


def fit_mlp_neural_net(X: list[list[float]], y: list[float], hidden: int = 16, epochs: int = 90, lr: float = 0.008, seed: int = 7) -> dict:
    rng = random.Random(seed)
    d = len(X[0])
    scale = math.sqrt(1.0 / d)
    W1 = [[rng.uniform(-scale, scale) for _ in range(d)] for _ in range(hidden)]
    b1 = [0.0] * hidden
    W2 = [rng.uniform(-0.2, 0.2) for _ in range(hidden)]
    b2 = sum(y) / len(y)
    idxs = list(range(len(X)))

    for ep in range(epochs):
        rng.shuffle(idxs)
        step_lr = lr / (1.0 + 0.025 * ep)
        for idx in idxs:
            x = X[idx]
            target = y[idx]
            z1 = [sum(W1[h][j] * x[j] for j in range(d)) + b1[h] for h in range(hidden)]
            a1 = [math.tanh(z) for z in z1]
            out = sum(W2[h] * a1[h] for h in range(hidden)) + b2
            err = out - target

            d_out = err
            for h in range(hidden):
                grad_w2 = d_out * a1[h]
                d_a1 = d_out * W2[h]
                d_z1 = d_a1 * (1.0 - a1[h] ** 2)
                W2[h] -= step_lr * (grad_w2 + 1e-4 * W2[h])
                b1[h] -= step_lr * d_z1
                for j in range(d):
                    W1[h][j] -= step_lr * (d_z1 * x[j] + 1e-4 * W1[h][j])
            b2 -= step_lr * d_out
    return {"W1": W1, "b1": b1, "W2": W2, "b2": b2}


def predict_mlp(mlp: dict, x: list[float]) -> float:
    a1 = [math.tanh(sum(w * xj for w, xj in zip(row, x)) + b) for row, b in zip(mlp["W1"], mlp["b1"])]
    return sum(w * a for w, a in zip(mlp["W2"], a1)) + mlp["b2"]


def fit_svr_sgd(X: list[list[float]], y: list[float], epochs: int = 80, lr: float = 0.008, eps: float = 0.03, c_reg: float = 0.001, seed: int = 11) -> tuple[list[float], float]:
    rng = random.Random(seed)
    d = len(X[0])
    w = [0.0] * d
    b = sum(y) / len(y)
    idxs = list(range(len(X)))
    for ep in range(epochs):
        rng.shuffle(idxs)
        step_lr = lr / (1.0 + 0.03 * ep)
        for idx in idxs:
            x = X[idx]
            target = y[idx]
            pred = sum(wj * xj for wj, xj in zip(w, x)) + b
            diff = pred - target
            if abs(diff) > eps:
                sign = 1.0 if diff > 0 else -1.0
                for j in range(d):
                    w[j] -= step_lr * (sign * x[j] + c_reg * w[j])
                b -= step_lr * sign
            else:
                for j in range(d):
                    w[j] -= step_lr * c_reg * w[j]
    return w, b


def evaluate_predictions(y_true: list[float], y_pred: list[float]) -> dict:
    clamped = [max(0.0, min(4.0, p)) for p in y_pred]
    n = len(y_true)
    mae = sum(abs(t - p) for t, p in zip(y_true, clamped)) / n
    rmse = math.sqrt(sum((t - p) ** 2 for t, p in zip(y_true, clamped)) / n)
    mean_y = sum(y_true) / n
    ss_tot = sum((t - mean_y) ** 2 for t in y_true)
    ss_res = sum((t - p) ** 2 for t, p in zip(y_true, clamped))
    r2 = 1.0 - (ss_res / ss_tot if ss_tot > 1e-12 else 0.0)
    accuracy = max(0.0, min(100.0, (1.0 - mae / 4.0) * 100.0))
    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "accuracy_pct": round(accuracy, 2),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Train all 6 SDD ML models on Student Performance CSV")
    parser.add_argument("--csv", type=str, default=None, help="Path to training CSV dataset")
    parser.add_argument("--generate", action="store_true", help="Force regenerate synthetic dataset")
    args = parser.parse_args()

    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(ARTIFACT_DIR, exist_ok=True)

    active_csv = os.path.join(DATA_DIR, "student_performance_kaggle.csv")
    if args.csv:
        source_csv = args.csv
        shutil.copyfile(source_csv, active_csv)
    elif not args.generate and os.path.exists(DEFAULT_UPLOADED_CSV):
        source_csv = DEFAULT_UPLOADED_CSV
        shutil.copyfile(source_csv, active_csv)
    elif os.path.exists(active_csv) and not args.generate:
        source_csv = active_csv
    else:
        generate_kaggle_dataset(active_csv, n_records=1500)
        source_csv = active_csv

    print(f"Loading and preprocessing dataset: {source_csv}")
    data = load_and_preprocess_csv(active_csv, min_records=1000)

    X_train, y_train = data["X_train"], data["y_train"]
    X_test, y_test = data["X_test"], data["y_test"]

    # 1. Linear Regression
    lr_w, lr_b = fit_ridge_linear(X_train, y_train)
    lr_preds = [sum(wi * xi for wi, xi in zip(lr_w, x)) + lr_b for x in X_test]
    lr_metrics = evaluate_predictions(y_test, lr_preds)

    # 2. Decision Tree
    dt_model = fit_decision_tree(X_train, y_train, max_depth=8, min_samples=12)
    dt_preds = [predict_tree(dt_model, x) for x in X_test]
    dt_metrics = evaluate_predictions(y_test, dt_preds)

    # 3. Random Forest
    rf_trees = fit_random_forest(X_train, y_train, n_trees=35)
    rf_preds = [sum(predict_tree(t, x) for t in rf_trees) / len(rf_trees) for x in X_test]
    rf_metrics = evaluate_predictions(y_test, rf_preds)

    # 4. Support Vector Machine (Linear SVR with epsilon-insensitive loss)
    svr_w, svr_b = fit_svr_sgd(X_train, y_train)
    svr_preds = [sum(wi * xi for wi, xi in zip(svr_w, x)) + svr_b for x in X_test]
    svr_metrics = evaluate_predictions(y_test, svr_preds)

    # 5. Neural Network (MLP)
    mlp_model = fit_mlp_neural_net(X_train, y_train)
    mlp_preds = [predict_mlp(mlp_model, x) for x in X_test]
    mlp_metrics = evaluate_predictions(y_test, mlp_preds)

    # 6. XGBoost (Gradient Boosted Decision Trees)
    xgb_model = fit_xgboost_ensemble(X_train, y_train)
    xgb_preds = [
        xgb_model["base_score"] + xgb_model["learning_rate"] * sum(predict_tree(t, x) for t in xgb_model["trees"])
        for x in X_test
    ]
    xgb_metrics = evaluate_predictions(y_test, xgb_preds)

    comparison = [
        {"algorithm": "XGBoost", **xgb_metrics},
        {"algorithm": "Random Forest", **rf_metrics},
        {"algorithm": "Neural Network (MLP)", **mlp_metrics},
        {"algorithm": "Linear Regression", **lr_metrics},
        {"algorithm": "Support Vector Machine (SVM)", **svr_metrics},
        {"algorithm": "Decision Tree", **dt_metrics},
    ]
    comparison.sort(key=lambda m: m["r2"], reverse=True)
    best = comparison[0]

    version = f"v{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
    report = {
        "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_records": data["total_records"],
        "train_records": data["train_count"],
        "test_records": data["test_count"],
        "features": data["features"],
        "best_algorithm": best["algorithm"],
        "best_accuracy_pct": best["accuracy_pct"],
        "best_r2": best["r2"],
        "models": comparison,
    }

    weights_payload = {
        "version": version,
        "best_algorithm": best["algorithm"],
        "features": data["features"],
        "scaler": data["scaler"],
        "linear_regression": {"weights": lr_w, "bias": lr_b},
        "svr": {"weights": svr_w, "bias": svr_b},
        "mlp": mlp_model,
        "decision_tree": dt_model,
        "xgboost": xgb_model,
        "random_forest": rf_trees,
        "evaluation": report,
    }

    with open(os.path.join(ARTIFACT_DIR, "evaluation_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    with open(os.path.join(ARTIFACT_DIR, "model_weights.json"), "w", encoding="utf-8") as f:
        json.dump(weights_payload, f)

    print(f"Trained all 6 SDD ML models on {data['total_records']} records ({data['train_count']} train / {data['test_count']} test):")
    for row in comparison:
        print(f"  - {row['algorithm']}: MAE={row['mae']}, RMSE={row['rmse']}, R2={row['r2']}, Accuracy={row['accuracy_pct']}%")


if __name__ == "__main__":
    main()

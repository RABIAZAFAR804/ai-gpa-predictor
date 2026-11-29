"""
Production Scikit-Learn & XGBoost Model Training Pipeline (SDD FR-3.1)
Trains all 6 SDD supervised regression models on Kaggle/Institutional CSV data:
  1. Linear Regression
  2. Decision Tree Regressor
  3. Random Forest Regressor
  4. Support Vector Machine (SVR)
  5. Neural Network (MLPRegressor)
  6. XGBoost Regressor
Evaluates MAE, RMSE, R^2, and Accuracy %, selects best performer (>= 85% target),
and saves versioned artifacts for the Flask backend.
"""

from __future__ import annotations
import json
import os
from datetime import datetime, timezone
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor
from xgboost import XGBRegressor

FEATURES = ["study_hours", "attendance", "previous_gpa", "core_course_grades", "class_participation"]
TARGET = "target_gpa"


def train_and_evaluate(csv_path: str, artifact_dir: str = "artifacts") -> dict:
    os.makedirs(artifact_dir, exist_ok=True)
    df = pd.read_csv(csv_path)

    # Column normalization for Kaggle & user Student Performance datasets
    rename_map = {
        "Study_Hours_Per_Week": "study_hours",
        "Hours_Studied": "study_hours",
        "StudyTimeWeekly": "study_hours",
        "Attendance_Pct": "attendance",
        "Attendance": "attendance",
        "Previous_GPA": "previous_gpa",
        "Previous_Scores": "previous_gpa",
        "past_cgpa": "previous_gpa",
        "Core_Course_Grades": "core_course_grades",
        "Assignment_Scores": "core_course_grades",
        "Exam_Score": "core_course_grades",
        "quiz_performance": "core_course_grades",
        "Class_Participation": "class_participation",
        "Target_GPA": "target_gpa",
        "GPA": "target_gpa",
        "final_gpa": "target_gpa",
    }
    df = df.rename(columns={k: v for k, v in rename_map.items() if k in df.columns})
    if "class_participation" not in df.columns:
        df["class_participation"] = 7.0

    for col in FEATURES + [TARGET]:
        if col not in df.columns:
            raise ValueError(f"Missing required column: {col}")
        df[col] = pd.to_numeric(df[col], errors="coerce")
        df[col] = df[col].fillna(df[col].median())

    if df["previous_gpa"].max() > 4.0:
        df["previous_gpa"] = (df["previous_gpa"] / 100.0) * 4.0
    if df["target_gpa"].max() > 4.0:
        df["target_gpa"] = (df["target_gpa"] / 100.0) * 4.0

    if len(df) < 1000:
        raise ValueError(f"Minimum 1000 records required (SDD FR-2.2). Found {len(df)}.")

    X = df[FEATURES].values
    y = df[TARGET].clip(0.0, 4.0).values

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.20, random_state=42)
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    models = {
        "Linear Regression": LinearRegression(),
        "Decision Tree": DecisionTreeRegressor(max_depth=8, min_samples_leaf=5, random_state=42),
        "Random Forest": RandomForestRegressor(n_estimators=150, max_depth=10, random_state=42),
        "Support Vector Machine (SVM)": SVR(kernel="rbf", C=2.0, epsilon=0.05),
        "Neural Network (MLP)": MLPRegressor(hidden_layer_sizes=(64, 32), max_iter=500, random_state=42),
        "XGBoost": XGBRegressor(n_estimators=160, max_depth=5, learning_rate=0.06, random_state=42),
    }

    results = []
    best_name = None
    best_model = None
    best_r2 = -999.0

    for name, model in models.items():
        model.fit(X_train_s, y_train)
        preds = np.clip(model.predict(X_test_s), 0.0, 4.0)
        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
        r2 = float(r2_score(y_test, preds))
        accuracy_pct = float(max(0.0, min(100.0, (1.0 - (mae / 4.0)) * 100.0)))

        results.append({
            "algorithm": name,
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "r2": round(r2, 4),
            "accuracy_pct": round(accuracy_pct, 2),
        })

        if r2 > best_r2:
            best_r2 = r2
            best_name = name
            best_model = model

    version = f"v{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
    joblib.dump({"model": best_model, "scaler": scaler, "features": FEATURES}, os.path.join(artifact_dir, "best_model.pkl"))

    report = {
        "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_records": int(len(df)),
        "train_records": int(len(X_train)),
        "test_records": int(len(X_test)),
        "best_algorithm": best_name,
        "best_r2": round(best_r2, 4),
        "models": sorted(results, key=lambda r: r["r2"], reverse=True),
    }
    with open(os.path.join(artifact_dir, "evaluation_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    return report


if __name__ == "__main__":
    default_csv = os.path.join(os.path.dirname(__file__), "data", "student_performance_kaggle.csv")
    out = train_and_evaluate(default_csv, os.path.join(os.path.dirname(__file__), "artifacts"))
    print(json.dumps(out, indent=2))

"""
Data Preprocessing Module for AI Based GPA Prediction System (SDD FR-2.1, FR-2.2)
Handles missing values, duplicate removal, flexible Kaggle column mapping,
feature normalization, and 80/20 train-test splitting.
"""

from __future__ import annotations
import csv
import math
import random
from typing import Any, Dict, List, Tuple

REQUIRED_FEATURES = [
    "study_hours",
    "attendance",
    "previous_gpa",
    "core_course_grades",
]

OPTIONAL_FEATURES = [
    "class_participation",
]

MODEL_FEATURES = REQUIRED_FEATURES + OPTIONAL_FEATURES

COLUMN_ALIASES = {
    "study_hours": ["study_hours", "study_hours_per_week", "hours_studied", "studytimeweekly", "study_time"],
    "attendance": ["attendance", "attendance_pct", "attendance_percentage", "attendance_rate"],
    "previous_gpa": ["previous_gpa", "past_cgpa", "prev_gpa", "previous_semester_gpa", "prior_gpa", "previous_scores"],
    "core_course_grades": ["core_course_grades", "quiz_performance", "core_grades", "assignment_scores", "exam_score", "quiz_scores", "course_avg"],
    "class_participation": ["class_participation", "participation", "participation_score"],
    "target_gpa": ["target_gpa", "final_gpa", "gpa", "cgpa", "grade_point"],
    "semester": ["semester", "term"],
    "department": ["department", "major", "program"],
    "student_id": ["student_id", "studentid", "id"],
}


def _resolve_column(headers: List[str], canonical: str) -> str | None:
    lower_map = {h.strip().lower().replace(" ", "_"): h for h in headers}
    for alias in COLUMN_ALIASES.get(canonical, [canonical]):
        if alias in lower_map:
            return lower_map[alias]
    return None


def load_and_preprocess_csv(
    filepath: str,
    min_records: int = 1000,
    test_ratio: float = 0.2,
    seed: int = 42,
) -> Dict[str, Any]:
    with open(filepath, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames:
            raise ValueError("Dataset CSV has no header row.")
        headers = list(reader.fieldnames)
        raw_rows = list(reader)

    col_map = {k: _resolve_column(headers, k) for k in COLUMN_ALIASES}
    missing_cols = [c for c in REQUIRED_FEATURES + ["target_gpa"] if col_map[c] is None]
    if missing_cols:
        raise ValueError(f"Missing required dataset columns: {', '.join(missing_cols)}")

    has_participation = col_map["class_participation"] is not None
    active_features = MODEL_FEATURES if has_participation else MODEL_FEATURES
    numeric_cols = active_features + ["target_gpa"]

    cleaned: List[Dict[str, float]] = []
    seen_keys = set()
    parsed_raw: List[Dict[str, Any]] = []
    col_values: Dict[str, List[float]] = {c: [] for c in numeric_cols}

    has_student_id = col_map["student_id"] is not None

    for idx, row in enumerate(raw_rows):
        if has_student_id:
            sid = str(row.get(col_map["student_id"] or "", "")).strip()
            sem = str(row.get(col_map["semester"] or "", "Fall")).strip()
            dedup_key = (sid, sem, row.get(col_map["previous_gpa"] or "", ""), row.get(col_map["attendance"] or "", ""))
            if sid and dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)

        item: Dict[str, Any] = {}
        for c in numeric_cols:
            mapped_col = col_map.get(c)
            if mapped_col is None:
                # Default neutral participation when older 4-feature CSVs are uploaded
                val = 7.0 if c == "class_participation" else None
            else:
                raw_val = (row.get(mapped_col) or "").strip()
                try:
                    val = float(raw_val)
                    if math.isnan(val) or math.isinf(val):
                        val = None
                except (ValueError, TypeError):
                    val = None

            if val is not None:
                if c in ("previous_gpa", "target_gpa") and val > 4.0:
                    val = round((val / 100.0) * 4.0, 3)
                col_values[c].append(val)
            item[c] = val
        parsed_raw.append(item)

    if len(parsed_raw) < min_records:
        raise ValueError(
            f"SDD FR-2.2 requires at least {min_records} valid records after preprocessing; found {len(parsed_raw)}."
        )

    medians = {}
    for c in numeric_cols:
        vals = sorted(col_values[c])
        medians[c] = vals[len(vals) // 2] if vals else (7.0 if c == "class_participation" else 0.0)

    for item in parsed_raw:
        row_clean = {}
        for c in numeric_cols:
            v = item[c] if item[c] is not None else medians[c]
            if c == "study_hours":
                v = max(0.0, min(80.0, v))
            elif c in ("attendance", "core_course_grades"):
                v = max(0.0, min(100.0, v))
            elif c == "class_participation":
                v = max(0.0, min(10.0, v))
            elif c in ("previous_gpa", "target_gpa"):
                v = max(0.0, min(4.0, v))
            row_clean[c] = v
        cleaned.append(row_clean)

    # Compute normalization statistics (mean/std/median)
    stats: Dict[str, Dict[str, float]] = {}
    for c in active_features:
        vals = [r[c] for r in cleaned]
        mean = sum(vals) / len(vals)
        var = sum((x - mean) ** 2 for x in vals) / len(vals)
        std = math.sqrt(var) if var > 1e-9 else 1.0
        stats[c] = {"mean": mean, "std": std, "median": medians[c]}

    # 80/20 deterministic shuffle split
    rng = random.Random(seed)
    indices = list(range(len(cleaned)))
    rng.shuffle(indices)
    split_idx = int(len(indices) * (1.0 - test_ratio))

    train_rows = [cleaned[i] for i in indices[:split_idx]]
    test_rows = [cleaned[i] for i in indices[split_idx:]]

    def to_xy(rows: List[Dict[str, float]]) -> Tuple[List[List[float]], List[float]]:
        X = [[(r[c] - stats[c]["mean"]) / stats[c]["std"] for c in active_features] for r in rows]
        y = [r["target_gpa"] for r in rows]
        return X, y

    X_train, y_train = to_xy(train_rows)
    X_test, y_test = to_xy(test_rows)

    return {
        "total_records": len(cleaned),
        "train_count": len(train_rows),
        "test_count": len(test_rows),
        "features": active_features,
        "scaler": stats,
        "medians": medians,
        "X_train": X_train,
        "y_train": y_train,
        "X_test": X_test,
        "y_test": y_test,
        "raw_train": train_rows,
        "raw_test": test_rows,
    }

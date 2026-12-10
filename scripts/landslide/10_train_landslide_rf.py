import os
import json
import joblib
import pandas as pd

from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    confusion_matrix,
    classification_report,
)


# ============================================================
# PATHS
# ============================================================

INPUT_FILE = r"data\landslide_ml_ready.csv"

CLEAN_FILE = r"data\landslide_ml_ready_deduplicated.csv"

MODEL_DIR = r"models\landslide"
MODEL_FILE = os.path.join(MODEL_DIR, "landslide_random_forest.pkl")

METRICS_FILE = os.path.join(MODEL_DIR, "landslide_model_metrics.json")


# ============================================================
# CONFIGURATION
# ============================================================

RANDOM_STATE = 42
TEST_SIZE = 0.20

FEATURES = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
]

TARGET = "landslide"


# ============================================================
# CREATE MODEL DIRECTORY
# ============================================================

os.makedirs(MODEL_DIR, exist_ok=True)


# ============================================================
# LOAD DATA
# ============================================================

print("=" * 70)
print("LANDSLIDE RANDOM FOREST TRAINING")
print("=" * 70)

print("\nLoading dataset:")
print(INPUT_FILE)

df = pd.read_csv(INPUT_FILE)

print(f"\nOriginal rows: {len(df)}")


# ============================================================
# VALIDATE COLUMNS
# ============================================================

required_columns = FEATURES + [TARGET]

missing_columns = [
    column for column in required_columns
    if column not in df.columns
]

if missing_columns:
    raise ValueError(
        f"Missing required columns: {missing_columns}"
    )

print("\nRequired columns verified.")


# ============================================================
# CHECK MISSING VALUES
# ============================================================

missing_values = df[required_columns].isna().sum()

print("\nMissing values:")
print(missing_values)

if missing_values.sum() > 0:
    raise ValueError(
        "Dataset contains missing values. "
        "Do not train until they are resolved."
    )


# ============================================================
# REMOVE EXACT DUPLICATE MODELING ROWS
# ============================================================

before_dedup = len(df)

df = df.drop_duplicates(
    subset=FEATURES + [TARGET],
    keep="first"
).reset_index(drop=True)

after_dedup = len(df)

duplicates_removed = before_dedup - after_dedup

print("\nDuplicate handling:")
print(f"Rows before deduplication: {before_dedup}")
print(f"Duplicate rows removed:    {duplicates_removed}")
print(f"Rows after deduplication:  {after_dedup}")


# ============================================================
# SAVE DEDUPLICATED DATASET
# ============================================================

df.to_csv(CLEAN_FILE, index=False)

print("\nDeduplicated dataset saved:")
print(CLEAN_FILE)


# ============================================================
# TARGET DISTRIBUTION
# ============================================================

print("\nTarget distribution:")

target_counts = df[TARGET].value_counts().sort_index()

print(target_counts)

positive_count = int(target_counts.get(1, 0))
negative_count = int(target_counts.get(0, 0))

print(f"\nLandslide = 1: {positive_count}")
print(f"Landslide = 0: {negative_count}")


# ============================================================
# PREPARE FEATURES AND TARGET
# ============================================================

X = df[FEATURES].copy()
y = df[TARGET].copy()


# ============================================================
# TRAIN / TEST SPLIT
# ============================================================

print("\nCreating train/test split...")
print(f"Test size: {TEST_SIZE * 100:.0f}%")
print(f"Random state: {RANDOM_STATE}")
print("Stratification: enabled")

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=TEST_SIZE,
    random_state=RANDOM_STATE,
    stratify=y,
)


print("\nSplit results:")
print(f"Training samples: {len(X_train)}")
print(f"Testing samples:  {len(X_test)}")

print("\nTraining target distribution:")
print(y_train.value_counts().sort_index())

print("\nTesting target distribution:")
print(y_test.value_counts().sort_index())


# ============================================================
# TRAIN RANDOM FOREST
# ============================================================

print("\n" + "=" * 70)
print("TRAINING RANDOM FOREST")
print("=" * 70)

model = RandomForestClassifier(
    n_estimators=200,
    random_state=RANDOM_STATE,
    class_weight="balanced",
    n_jobs=-1,
)

model.fit(X_train, y_train)

print("\nRandom Forest training completed.")


# ============================================================
# PREDICTIONS
# ============================================================

y_pred = model.predict(X_test)

y_probability = model.predict_proba(X_test)[:, 1]


# ============================================================
# EVALUATION
# ============================================================

accuracy = accuracy_score(y_test, y_pred)

precision = precision_score(
    y_test,
    y_pred,
    zero_division=0
)

recall = recall_score(
    y_test,
    y_pred,
    zero_division=0
)

f1 = f1_score(
    y_test,
    y_pred,
    zero_division=0
)

roc_auc = roc_auc_score(
    y_test,
    y_probability
)

cm = confusion_matrix(y_test, y_pred)


# ============================================================
# PRINT RESULTS
# ============================================================

print("\n" + "=" * 70)
print("MODEL EVALUATION")
print("=" * 70)

print(f"\nAccuracy : {accuracy:.4f}")
print(f"Precision: {precision:.4f}")
print(f"Recall   : {recall:.4f}")
print(f"F1-score : {f1:.4f}")
print(f"ROC-AUC  : {roc_auc:.4f}")

print("\nConfusion Matrix:")
print(cm)

print("\nClassification Report:")
print(
    classification_report(
        y_test,
        y_pred,
        target_names=[
            "No Landslide",
            "Landslide"
        ],
        zero_division=0
    )
)


# ============================================================
# FEATURE IMPORTANCE
# ============================================================

feature_importance = pd.DataFrame({
    "feature": FEATURES,
    "importance": model.feature_importances_
}).sort_values(
    "importance",
    ascending=False
)

print("\nFeature Importance:")
print(feature_importance.to_string(index=False))


# ============================================================
# SAVE MODEL
# ============================================================

joblib.dump(model, MODEL_FILE)

print("\nModel saved:")
print(MODEL_FILE)


# ============================================================
# SAVE METRICS
# ============================================================

metrics = {
    "model": "RandomForestClassifier",
    "random_state": RANDOM_STATE,
    "n_estimators": 200,
    "class_weight": "balanced",
    "test_size": TEST_SIZE,

    "dataset": {
        "original_rows": int(before_dedup),
        "duplicates_removed": int(duplicates_removed),
        "final_rows": int(after_dedup),
        "positive_samples": int(positive_count),
        "negative_samples": int(negative_count),
        "training_samples": int(len(X_train)),
        "testing_samples": int(len(X_test)),
    },

    "features": FEATURES,

    "metrics": {
        "accuracy": float(accuracy),
        "precision": float(precision),
        "recall": float(recall),
        "f1_score": float(f1),
        "roc_auc": float(roc_auc),
    },

    "confusion_matrix": cm.tolist(),

    "feature_importance": {
        row["feature"]: float(row["importance"])
        for _, row in feature_importance.iterrows()
    },
}

with open(METRICS_FILE, "w", encoding="utf-8") as f:
    json.dump(metrics, f, indent=4)

print("\nMetrics saved:")
print(METRICS_FILE)

print("\n" + "=" * 70)
print("LANDSLIDE MODEL TRAINING COMPLETE")
print("=" * 70)

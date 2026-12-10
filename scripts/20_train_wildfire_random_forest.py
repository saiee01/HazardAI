import pandas as pd
import numpy as np
from pathlib import Path

from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    confusion_matrix,
    classification_report
)

import joblib


# ============================================================
# CONFIGURATION
# ============================================================

BASE_DIR = Path(r"C:\Users\ADMIN\MultiHazard_data_training")
DATA_DIR = BASE_DIR / "data"
MODEL_DIR = BASE_DIR / "models" / "wildfire"

DATA_FILE = DATA_DIR / "wildfire_ml_ready.csv"

MODEL_DIR.mkdir(
    parents=True,
    exist_ok=True
)

MODEL_FILE = MODEL_DIR / "wildfire_random_forest.pkl"


# ============================================================
# STEP 1 — LOAD DATA
# ============================================================

print("=" * 70)
print("STEP 1: Loading ML-ready wildfire dataset")
print("=" * 70)

if not DATA_FILE.exists():
    raise FileNotFoundError(
        f"Dataset not found:\n{DATA_FILE}"
    )

df = pd.read_csv(DATA_FILE)

print("Dataset rows:", len(df))
print("Dataset columns:", df.columns.tolist())


# ============================================================
# STEP 2 — DEFINE FEATURES AND TARGET
# ============================================================

print("\n" + "=" * 70)
print("STEP 2: Selecting features and target")
print("=" * 70)

features = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
    "temperature",
    "humidity",
    "wind_speed",
    "wind_direction"
]

target = "fire"

X = df[features]
y = df[target]

print("\nFeatures:")
for feature in features:
    print(" -", feature)

print("\nTarget:", target)


# ============================================================
# STEP 3 — CHECK DATA
# ============================================================

print("\n" + "=" * 70)
print("STEP 3: Checking data")
print("=" * 70)

print("\nMissing values:")
print(X.isna().sum())

print("\nTarget distribution:")
print(y.value_counts())

print("\nTarget percentages:")
print(
    y.value_counts(normalize=True)
    .mul(100)
    .round(2)
)


# ============================================================
# STEP 4 — TRAIN/TEST SPLIT
# ============================================================

print("\n" + "=" * 70)
print("STEP 4: Splitting dataset")
print("=" * 70)

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

print("Training rows:", len(X_train))
print("Testing rows: ", len(X_test))

print("\nTraining class distribution:")
print(y_train.value_counts())

print("\nTesting class distribution:")
print(y_test.value_counts())


# ============================================================
# STEP 5 — CREATE RANDOM FOREST
# ============================================================

print("\n" + "=" * 70)
print("STEP 5: Creating Random Forest")
print("=" * 70)

model = RandomForestClassifier(
    n_estimators=200,
    max_depth=15,
    min_samples_split=5,
    min_samples_leaf=2,
    class_weight="balanced",
    random_state=42,
    n_jobs=-1
)

print("Model configuration:")
print(" - Number of trees: 200")
print(" - Maximum depth: 15")
print(" - Class weight: balanced")
print(" - Random state: 42")


# ============================================================
# STEP 6 — TRAIN MODEL
# ============================================================

print("\n" + "=" * 70)
print("STEP 6: Training Random Forest")
print("=" * 70)

model.fit(
    X_train,
    y_train
)

print("\nTraining completed successfully!")


# ============================================================
# STEP 7 — MAKE PREDICTIONS
# ============================================================

print("\n" + "=" * 70)
print("STEP 7: Making predictions")
print("=" * 70)

y_pred = model.predict(X_test)

# Probability of fire = 1
y_probability = model.predict_proba(X_test)[:, 1]

print("Predictions completed.")


# ============================================================
# STEP 8 — CALCULATE METRICS
# ============================================================

print("\n" + "=" * 70)
print("STEP 8: Model evaluation")
print("=" * 70)

accuracy = accuracy_score(
    y_test,
    y_pred
)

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

print("\nModel Metrics")
print("-" * 40)

print(f"Accuracy : {accuracy:.4f}")
print(f"Precision: {precision:.4f}")
print(f"Recall   : {recall:.4f}")
print(f"F1-score : {f1:.4f}")
print(f"ROC-AUC  : {roc_auc:.4f}")


# ============================================================
# STEP 9 — CONFUSION MATRIX
# ============================================================

print("\n" + "=" * 70)
print("STEP 9: Confusion Matrix")
print("=" * 70)

cm = confusion_matrix(
    y_test,
    y_pred
)

print("\nConfusion Matrix:")
print(cm)

print("\nFormat:")
print("[[True Negative, False Positive]")
print(" [False Negative, True Positive]]")


# ============================================================
# STEP 10 — CLASSIFICATION REPORT
# ============================================================

print("\n" + "=" * 70)
print("STEP 10: Classification Report")
print("=" * 70)

print(
    classification_report(
        y_test,
        y_pred,
        target_names=[
            "No Fire",
            "Fire"
        ],
        zero_division=0
    )
)


# ============================================================
# STEP 11 — FEATURE IMPORTANCE
# ============================================================

print("\n" + "=" * 70)
print("STEP 11: Feature Importance")
print("=" * 70)

importance = pd.DataFrame({
    "feature": features,
    "importance": model.feature_importances_
})

importance = importance.sort_values(
    "importance",
    ascending=False
)

print("\nFeature importance:")
print(importance.to_string(index=False))


# ============================================================
# STEP 12 — SAVE MODEL
# ============================================================

print("\n" + "=" * 70)
print("STEP 12: Saving trained model")
print("=" * 70)

joblib.dump(
    model,
    MODEL_FILE
)

print("\nModel saved to:")
print(MODEL_FILE)


# ============================================================
# STEP 13 — SAVE FEATURE IMPORTANCE
# ============================================================

IMPORTANCE_FILE = MODEL_DIR / "feature_importance.csv"

importance.to_csv(
    IMPORTANCE_FILE,
    index=False
)

print("\nFeature importance saved to:")
print(IMPORTANCE_FILE)


# ============================================================
# FINAL SUMMARY
# ============================================================

print("\n" + "=" * 70)
print("WILDFIRE MODEL TRAINING COMPLETE")
print("=" * 70)

print("\nDataset:")
print(DATA_FILE)

print("\nModel:")
print(MODEL_FILE)

print("\nTraining rows:", len(X_train))
print("Testing rows: ", len(X_test))

print("\nFinal metrics:")
print(f"Accuracy : {accuracy:.4f}")
print(f"Precision: {precision:.4f}")
print(f"Recall   : {recall:.4f}")
print(f"F1-score : {f1:.4f}")
print(f"ROC-AUC  : {roc_auc:.4f}")

print("\nNext step:")
print("Create the wildfire risk map using predicted probabilities.")

print("=" * 70)
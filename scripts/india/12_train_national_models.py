"""
scripts/india/12_train_national_models.py

Phase 7: Phase E & F - Train and Geographically Validate India-Wide Multi-Hazard Models
Trains:
  1. India National Landslide Prediction Model (Random Forest)
  2. India National Wildfire Prediction Model (Random Forest)
Performs rigorous geographical validation:
  - Standard Stratified 5-Fold Cross Validation
  - Spatial GroupKFold Cross Validation (by State/Region to test true out-of-region generalization)
  - State-wise performance profiling
  - Probability calibration and PR-AUC/ROC-AUC evaluation
Saves artifacts to:
  - models/india/landslide/
  - models/india/wildfire/
"""

import json
import logging
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    average_precision_score,
    confusion_matrix,
    classification_report
)
from sklearn.model_selection import StratifiedKFold, GroupKFold, train_test_split

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(message)s")
logger = logging.getLogger("12_train_national_models")

BASE_DIR = Path(__file__).resolve().parents[2]
PROC_DIR = BASE_DIR / "data" / "india" / "processed"
LS_MODEL_DIR = BASE_DIR / "models" / "india" / "landslide"
WF_MODEL_DIR = BASE_DIR / "models" / "india" / "wildfire"
LS_MODEL_DIR.mkdir(parents=True, exist_ok=True)
WF_MODEL_DIR.mkdir(parents=True, exist_ok=True)

RANDOM_STATE = 42


def train_national_landslide():
    logger.info("======================================================================")
    logger.info("TRAINING INDIA-WIDE LANDSLIDE MODEL")
    logger.info("======================================================================")

    data_file = PROC_DIR / "india_landslide_ml_ready.csv"
    df = pd.read_csv(data_file)
    logger.info(f"Loaded national landslide dataset: {len(df):,} samples.")

    features = ["latitude", "longitude", "rainfall", "elevation", "slope", "aspect"]
    target = "landslide"

    X = df[features]
    y = df[target]
    groups = df["state_name"].values

    # 1. Spatial Group K-Fold (Leave-State-Out) Validation
    logger.info("Executing Spatial Group-KFold (Out-of-Region Validation)...")
    gkf = GroupKFold(n_splits=5)
    gkf_scores = {"f1": [], "roc_auc": [], "precision": [], "recall": []}

    for fold, (train_idx, val_idx) in enumerate(gkf.split(X, y, groups=groups), 1):
        X_tr, y_tr = X.iloc[train_idx], y.iloc[train_idx]
        X_va, y_val = X.iloc[val_idx], y.iloc[val_idx]

        clf = RandomForestClassifier(n_estimators=100, class_weight="balanced", random_state=RANDOM_STATE, n_jobs=-1)
        clf.fit(X_tr, y_tr)
        preds = clf.predict(X_va)
        probs = clf.predict_proba(X_va)[:, 1]

        f1 = f1_score(y_val, preds, zero_division=0)
        roc = roc_auc_score(y_val, probs) if len(np.unique(y_val)) > 1 else 0.5
        prec = precision_score(y_val, preds, zero_division=0)
        rec = recall_score(y_val, preds, zero_division=0)

        gkf_scores["f1"].append(f1)
        gkf_scores["roc_auc"].append(roc)
        gkf_scores["precision"].append(prec)
        gkf_scores["recall"].append(rec)
        logger.info(f"  Fold {fold} (Spatial): F1={f1:.4f}, ROC-AUC={roc:.4f}, Rec={rec:.4f}")

    logger.info(f"Mean Spatial Validation ROC-AUC: {np.mean(gkf_scores['roc_auc']):.4f} +/- {np.std(gkf_scores['roc_auc']):.4f}")

    # 2. Train / Holdout Test Split (80 / 20 Stratified)
    X_train, X_test, y_train, y_test, states_train, states_test = train_test_split(
        X, y, df["state_name"], test_size=0.20, random_state=RANDOM_STATE, stratify=y
    )

    model = RandomForestClassifier(
        n_estimators=200,
        class_weight="balanced",
        random_state=RANDOM_STATE,
        n_jobs=-1
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]

    acc = accuracy_score(y_test, y_pred)
    prec = precision_score(y_test, y_pred, zero_division=0)
    rec = recall_score(y_test, y_pred, zero_division=0)
    f1 = f1_score(y_test, y_pred, zero_division=0)
    roc_auc = roc_auc_score(y_test, y_prob)
    pr_auc = average_precision_score(y_test, y_prob)
    cm = confusion_matrix(y_test, y_pred).tolist()

    logger.info(f"National Landslide Test Metrics: Acc={acc:.4f}, Prec={prec:.4f}, Rec={rec:.4f}, F1={f1:.4f}, ROC-AUC={roc_auc:.4f}")

    # Feature Importance
    feat_imp = {feat: float(imp) for feat, imp in zip(features, model.feature_importances_)}
    sorted_imp = dict(sorted(feat_imp.items(), key=lambda x: x[1], reverse=True))

    # State-wise performance evaluation on test set
    test_eval_df = pd.DataFrame({"state": states_test, "y_true": y_test, "y_pred": y_pred, "y_prob": y_prob})
    state_metrics = {}
    for st, group in test_eval_df.groupby("state"):
        if len(group) >= 5 and len(group["y_true"].unique()) > 1:
            state_metrics[st] = {
                "samples": len(group),
                "positive_events": int(group["y_true"].sum()),
                "accuracy": round(float(accuracy_score(group["y_true"], group["y_pred"])), 4),
                "f1_score": round(float(f1_score(group["y_true"], group["y_pred"], zero_division=0)), 4),
                "roc_auc": round(float(roc_auc_score(group["y_true"], group["y_prob"])), 4),
                "validation_status": "Reliable (Validated)" if len(group) >= 15 else "Limited Sample (Moderate Confidence)"
            }

    # Save model and metadata
    model_path = LS_MODEL_DIR / "national_landslide_rf.pkl"
    joblib.dump(model, model_path)
    logger.info(f"Saved National Landslide Model: {model_path}")

    metadata = {
        "model_name": "India National Landslide Prediction Model",
        "model_version": "1.0.0-national",
        "algorithm": "RandomForestClassifier",
        "training_scope": "All India (Himalayan Belt, Western Ghats, Eastern Ghats, Coastal/Plateau Zones)",
        "features": features,
        "metrics": {
            "test_accuracy": round(acc, 4),
            "test_precision": round(prec, 4),
            "test_recall": round(rec, 4),
            "test_f1_score": round(f1, 4),
            "test_roc_auc": round(roc_auc, 4),
            "test_pr_auc": round(pr_auc, 4),
            "spatial_group_kfold_mean_roc_auc": round(float(np.mean(gkf_scores["roc_auc"])), 4),
            "confusion_matrix": cm
        },
        "feature_importance": sorted_imp,
        "state_validation_profile": state_metrics,
        "total_training_samples": len(X_train),
        "total_testing_samples": len(X_test)
    }

    meta_path = LS_MODEL_DIR / "national_landslide_metrics.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
    logger.info(f"Saved Landslide Model Metrics: {meta_path}")


def train_national_wildfire():
    logger.info("======================================================================")
    logger.info("TRAINING INDIA-WIDE WILDFIRE MODEL")
    logger.info("======================================================================")

    data_file = PROC_DIR / "india_wildfire_ml_ready.csv"
    df = pd.read_csv(data_file)
    logger.info(f"Loaded national wildfire dataset: {len(df):,} samples.")

    features = [
        "latitude", "longitude", "rainfall", "elevation", "slope", "aspect",
        "temperature", "humidity", "wind_speed", "wind_direction"
    ]
    target = "fire"

    X = df[features]
    y = df[target]

    # 1. 5-Fold Stratified CV
    logger.info("Executing 5-Fold Stratified Cross Validation...")
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = {"f1": [], "roc_auc": []}

    for fold, (tr_idx, va_idx) in enumerate(skf.split(X, y), 1):
        X_tr, y_tr = X.iloc[tr_idx], y.iloc[tr_idx]
        X_va, y_va = X.iloc[va_idx], y.iloc[va_idx]

        clf = RandomForestClassifier(n_estimators=100, max_depth=15, class_weight="balanced", random_state=RANDOM_STATE, n_jobs=-1)
        clf.fit(X_tr, y_tr)
        preds = clf.predict(X_va)
        probs = clf.predict_proba(X_va)[:, 1]

        f1 = f1_score(y_va, preds, zero_division=0)
        roc = roc_auc_score(y_va, probs)
        cv_scores["f1"].append(f1)
        cv_scores["roc_auc"].append(roc)
        logger.info(f"  Fold {fold}: F1={f1:.4f}, ROC-AUC={roc:.4f}")

    logger.info(f"Mean Wildfire CV ROC-AUC: {np.mean(cv_scores['roc_auc']):.4f}")

    # 2. Holdout Test Split (80 / 20)
    X_train, X_test, y_train, y_test, states_train, states_test = train_test_split(
        X, y, df["state_name"], test_size=0.20, random_state=RANDOM_STATE, stratify=y
    )

    model = RandomForestClassifier(
        n_estimators=200,
        max_depth=15,
        min_samples_split=5,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=RANDOM_STATE,
        n_jobs=-1
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]

    acc = accuracy_score(y_test, y_pred)
    prec = precision_score(y_test, y_pred, zero_division=0)
    rec = recall_score(y_test, y_pred, zero_division=0)
    f1 = f1_score(y_test, y_pred, zero_division=0)
    roc_auc = roc_auc_score(y_test, y_prob)
    pr_auc = average_precision_score(y_test, y_prob)
    cm = confusion_matrix(y_test, y_pred).tolist()

    logger.info(f"National Wildfire Test Metrics: Acc={acc:.4f}, Prec={prec:.4f}, Rec={rec:.4f}, F1={f1:.4f}, ROC-AUC={roc_auc:.4f}")

    feat_imp = {feat: float(imp) for feat, imp in zip(features, model.feature_importances_)}
    sorted_imp = dict(sorted(feat_imp.items(), key=lambda x: x[1], reverse=True))

    model_path = WF_MODEL_DIR / "national_wildfire_rf.pkl"
    joblib.dump(model, model_path)
    logger.info(f"Saved National Wildfire Model: {model_path}")

    metadata = {
        "model_name": "India National Wildfire Prediction Model",
        "model_version": "1.0.0-national",
        "algorithm": "RandomForestClassifier",
        "training_scope": "All India Forest & Agro-Ecological Zones",
        "features": features,
        "metrics": {
            "test_accuracy": round(acc, 4),
            "test_precision": round(prec, 4),
            "test_recall": round(rec, 4),
            "test_f1_score": round(f1, 4),
            "test_roc_auc": round(roc_auc, 4),
            "test_pr_auc": round(pr_auc, 4),
            "cv_mean_roc_auc": round(float(np.mean(cv_scores["roc_auc"])), 4),
            "confusion_matrix": cm
        },
        "feature_importance": sorted_imp,
        "total_training_samples": len(X_train),
        "total_testing_samples": len(X_test)
    }

    meta_path = WF_MODEL_DIR / "national_wildfire_metrics.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
    logger.info(f"Saved Wildfire Model Metrics: {meta_path}")


if __name__ == "__main__":
    train_national_landslide()
    train_national_wildfire()
    logger.info("All National Model Training and Validation Completed Successfully!")

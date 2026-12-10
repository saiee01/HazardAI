"""
verify_backend.py -- READ-ONLY verification of the backend.

Does NOT modify anything.
Does NOT retrain anything.
Does NOT save or overwrite model files.

Run from project root:

    python backend/verify_backend.py

Server must be running on:

    http://127.0.0.1:8000
"""

import ast
import json
import pathlib
import sys
from datetime import datetime

import httpx
import joblib
import pandas as pd


# ============================================================
# PATHS / CONFIGURATION
# ============================================================

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"

WILDFIRE_MODEL_PATH = (
    ROOT
    / "models"
    / "wildfire"
    / "wildfire_random_forest.pkl"
)

LANDSLIDE_MODEL_PATH = (
    ROOT
    / "models"
    / "landslide"
    / "landslide_random_forest.pkl"
)

BASE = "http://127.0.0.1:8000"

results = []


# ============================================================
# HELPER
# ============================================================

def check(num, title, passed, detail=""):
    icon = "[PASS]" if passed else "[FAIL]"

    line = f"{icon}  Check {num:02d}: {title}"

    if detail:
        line += f"\n         {detail}"

    print(line)

    results.append((num, title, passed))


# ============================================================
# EXPECTED WILDFIRE FEATURES
# ============================================================

FEATURE_NAMES = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
    "temperature",
    "humidity",
    "wind_speed",
    "wind_direction",
]


# Exact example used for direct model/API comparison.
spec_input = {
    "latitude": 30.0668,
    "longitude": 79.0193,
    "rainfall": 2.4,
    "elevation": 1450,
    "slope": 25.3,
    "aspect": 180,
    "temperature": 28.5,
    "humidity": 42,
    "wind_speed": 4.8,
    "wind_direction": 210,
}


# ============================================================
# STATIC CODE VERIFICATION
# ============================================================

print()
print("=" * 65)
print("STATIC CODE VERIFICATION")
print("=" * 65)


# ------------------------------------------------------------
# CHECK 03 — Wildfire model exists
# ------------------------------------------------------------

pkl_exists = WILDFIRE_MODEL_PATH.exists()

pkl_size_mb = (
    round(WILDFIRE_MODEL_PATH.stat().st_size / 1_048_576, 2)
    if pkl_exists
    else 0
)

check(
    3,
    "wildfire_random_forest.pkl exists on disk",
    pkl_exists,
    f"Path: {WILDFIRE_MODEL_PATH}  |  Size: {pkl_size_mb} MB",
)


# ------------------------------------------------------------
# CHECK 09 — Wildfire model path in main.py
# ------------------------------------------------------------

main_src = (BACKEND / "main.py").read_text(
    encoding="utf-8"
)

expected_path_fragments = [
    "WILDFIRE_MODEL_PATH",
    '"models"',
    '"wildfire"',
    '"wildfire_random_forest.pkl"',
]

path_in_code = all(
    fragment in main_src
    for fragment in expected_path_fragments
)

check(
    9,
    "WILDFIRE_MODEL_PATH in main.py resolves to models/wildfire/wildfire_random_forest.pkl",
    path_in_code,
    "Checked WILDFIRE_MODEL_PATH definition in main.py",
)


# ------------------------------------------------------------
# CHECK 04 — predict_proba()
# ------------------------------------------------------------

predictor_src = (
    BACKEND / "predictor.py"
).read_text(encoding="utf-8")

uses_predict_proba = "predict_proba" in predictor_src

check(
    4,
    "predict_proba() is called in predictor.py",
    uses_predict_proba,
    "Grep: 'predict_proba' found in backend/predictor.py",
)


# ------------------------------------------------------------
# CHECK 08a — No retraining
# ------------------------------------------------------------

no_fit = (
    ".fit(" not in main_src
    and ".fit(" not in predictor_src
    and "fit(" not in main_src
    and "fit(" not in predictor_src
)

check(
    8,
    "No model.fit() call in backend source (no retraining at startup)",
    no_fit,
    "No fit() call found in main.py or predictor.py",
)


# ------------------------------------------------------------
# CHECK 08b — No model overwrite
# ------------------------------------------------------------

no_dump = (
    "joblib.dump" not in main_src
    and "joblib.dump" not in predictor_src
)

check(
    8,
    "No joblib.dump() call in backend source (model file never overwritten)",
    no_dump,
    "No joblib.dump() call found in main.py or predictor.py",
)


# ------------------------------------------------------------
# CHECK 06 — WildfireInput does not contain target variable
# ------------------------------------------------------------

schemas_src = (
    BACKEND / "schemas.py"
).read_text(encoding="utf-8")

tree = ast.parse(schemas_src)

wildfire_input_fields = []

for node in ast.walk(tree):

    if (
        isinstance(node, ast.ClassDef)
        and node.name == "WildfireInput"
    ):

        for item in node.body:

            if (
                isinstance(item, ast.AnnAssign)
                and isinstance(item.target, ast.Name)
            ):
                wildfire_input_fields.append(
                    item.target.id
                )


fire_not_in_input = (
    "fire" not in wildfire_input_fields
)

check(
    6,
    "'fire' is NOT a field on WildfireInput (target variable excluded from input)",
    fire_not_in_input,
    f"WildfireInput fields: {wildfire_input_fields}",
)


# ------------------------------------------------------------
# CHECK 02 — Exactly 10 wildfire features
# ------------------------------------------------------------

has_10_features = (
    wildfire_input_fields == FEATURE_NAMES
)

check(
    2,
    "WildfireInput has exactly 10 features in the correct order",
    has_10_features,
    f"Found: {wildfire_input_fields}",
)


# ============================================================
# BACKEND FILE INVENTORY
# ============================================================

print()
print("=" * 65)
print("CHECK 10: Backend files inventory")
print("=" * 65)

backend_files = sorted(
    BACKEND.glob("*")
)

for f in backend_files:

    if not f.name.startswith("__"):

        size_kb = round(
            f.stat().st_size / 1024,
            1,
        )

        mtime = f.stat().st_mtime

        dt = datetime.fromtimestamp(
            mtime
        ).strftime("%Y-%m-%d %H:%M")

        print(
            f"  {f.name:<22}"
            f"{size_kb:>8.1f} KB   "
            f"last modified: {dt}"
        )


existing_files = [
    f.name
    for f in backend_files
    if not f.name.startswith("__")
]

expected_files = {
    "main.py",
    "predictor.py",
    "schemas.py",
    "README.md",
    "test_api.py",
    "verify_backend.py",
}

check(
    10,
    "All expected backend files present",
    expected_files.issubset(set(existing_files)),
    f"Found: {existing_files}",
)


# ============================================================
# DIRECT MODEL VERIFICATION
# ============================================================

print()
print("=" * 65)
print("DIRECT MODEL VERIFICATION (joblib.load, no server)")
print("=" * 65)


# ------------------------------------------------------------
# Wildfire model
# ------------------------------------------------------------

wildfire_model = joblib.load(
    WILDFIRE_MODEL_PATH
)

wildfire_model_class = (
    type(wildfire_model).__name__
)

check(
    3,
    f"Wildfire joblib.load succeeded, model type = {wildfire_model_class}",
    wildfire_model_class == "RandomForestClassifier",
    f"type(model).__name__ = '{wildfire_model_class}'",
)


# ------------------------------------------------------------
# Wildfire predict_proba()
# ------------------------------------------------------------

df = pd.DataFrame(
    [spec_input],
    columns=FEATURE_NAMES,
)

wildfire_proba = (
    wildfire_model.predict_proba(df)
)

direct_prob = round(
    float(wildfire_proba[0][1]),
    5,
)

check(
    4,
    f"Wildfire predict_proba() returns fire probability = {direct_prob}",
    0.0 <= direct_prob <= 1.0,
    f"proba array: {wildfire_proba}",
)


# ------------------------------------------------------------
# Landslide model
# ------------------------------------------------------------

landslide_exists = LANDSLIDE_MODEL_PATH.exists()

landslide_size_mb = (
    round(
        LANDSLIDE_MODEL_PATH.stat().st_size
        / 1_048_576,
        2,
    )
    if landslide_exists
    else 0
)

check(
    11,
    "landslide_random_forest.pkl exists on disk",
    landslide_exists,
    f"Path: {LANDSLIDE_MODEL_PATH}  | "
    f"Size: {landslide_size_mb} MB",
)


if landslide_exists:

    landslide_model = joblib.load(
        LANDSLIDE_MODEL_PATH
    )

    landslide_model_class = (
        type(landslide_model).__name__
    )

    check(
        11,
        f"Landslide joblib.load succeeded, model type = {landslide_model_class}",
        landslide_model_class == "RandomForestClassifier",
        f"type(model).__name__ = '{landslide_model_class}'",
    )


# ============================================================
# LIVE API VERIFICATION
# ============================================================

print()
print("=" * 65)
print(
    "LIVE API VERIFICATION  "
    "(http://127.0.0.1:8000)"
)
print("=" * 65)


try:

    # --------------------------------------------------------
    # CHECK 01 — /health
    # --------------------------------------------------------

    r = httpx.get(
        f"{BASE}/health",
        timeout=10,
    )

    health = r.json()

    print(
        f"  GET /health -> {r.status_code}  "
        f"{json.dumps(health)}"
    )

    health_ok = (
        r.status_code == 200
        and health.get("status") == "ok"
        and health.get("wildfire_model_loaded") is True
        and health.get("landslide_model_loaded") is True
        and health.get("wildfire_model_type")
        == "RandomForestClassifier"
        and health.get("landslide_model_type")
        == "RandomForestClassifier"
    )

    check(
        1,
        "GET /health returns 200 and both models are loaded",
        health_ok,
        (
            f"status={health.get('status')}  "
            f"wildfire_loaded="
            f"{health.get('wildfire_model_loaded')}  "
            f"landslide_loaded="
            f"{health.get('landslide_model_loaded')}  "
            f"wildfire_type="
            f"{health.get('wildfire_model_type')}  "
            f"landslide_type="
            f"{health.get('landslide_model_type')}"
        ),
    )


    # --------------------------------------------------------
    # CHECK 02 — Wildfire API
    # --------------------------------------------------------

    r2 = httpx.post(
        f"{BASE}/predict/wildfire",
        json=spec_input,
        timeout=30,
    )

    pred = r2.json()

    print(
        f"  POST /predict/wildfire -> "
        f"{r2.status_code}  "
        f"{json.dumps(pred)}"
    )

    check(
        2,
        "POST /predict/wildfire accepts 10 features and returns 200",
        (
            r2.status_code == 200
            and "fire_probability" in pred
            and "risk_level" in pred
        ),
        (
            f"fire_probability="
            f"{pred.get('fire_probability')}  "
            f"risk_level="
            f"{pred.get('risk_level')}"
        ),
    )


    # --------------------------------------------------------
    # CHECK 05 — API/direct probability comparison
    # --------------------------------------------------------

    api_prob = pred.get(
        "fire_probability"
    )

    probs_match = (
        api_prob == direct_prob
    )

    check(
        5,
        (
            f"API fire_probability ({api_prob}) "
            f"matches direct predict_proba() "
            f"({direct_prob})"
        ),
        probs_match,
        "Both rounded to 5 decimal places",
    )


    # --------------------------------------------------------
    # CHECK 06 — Extra 'fire' field ignored
    # --------------------------------------------------------

    input_with_fire = dict(
        spec_input,
        fire=1,
    )

    r3 = httpx.post(
        f"{BASE}/predict/wildfire",
        json=input_with_fire,
        timeout=30,
    )

    pred3 = r3.json()

    fire_ignored = (
        r3.status_code == 200
        and pred3.get("fire_probability")
        == api_prob
    )

    check(
        6,
        "'fire' sent as extra field is silently ignored",
        fire_ignored,
        (
            f"status={r3.status_code}  "
            f"probability unchanged: "
            f"{pred3.get('fire_probability')}"
        ),
    )


    # --------------------------------------------------------
    # CHECK 07a — Invalid humidity
    # --------------------------------------------------------

    bad_humidity = dict(
        spec_input,
        humidity=999,
    )

    r4 = httpx.post(
        f"{BASE}/predict/wildfire",
        json=bad_humidity,
        timeout=10,
    )

    check(
        7,
        "Invalid humidity=999 (>100) returns HTTP 422",
        r4.status_code == 422,
        (
            f"status={r4.status_code}  "
            f"detail={r4.json().get('detail', '')}"
        ),
    )


    # --------------------------------------------------------
    # CHECK 07b — Missing temperature
    # --------------------------------------------------------

    missing_temp = {
        k: v
        for k, v in spec_input.items()
        if k != "temperature"
    }

    r5 = httpx.post(
        f"{BASE}/predict/wildfire",
        json=missing_temp,
        timeout=10,
    )

    check(
        7,
        "Missing 'temperature' field returns HTTP 422",
        r5.status_code == 422,
        f"status={r5.status_code}",
    )


    # --------------------------------------------------------
    # CHECK 07c — Negative rainfall
    # --------------------------------------------------------

    bad_rainfall = dict(
        spec_input,
        rainfall=-5.0,
    )

    r6 = httpx.post(
        f"{BASE}/predict/wildfire",
        json=bad_rainfall,
        timeout=10,
    )

    check(
        7,
        "Negative rainfall=-5.0 (< 0) returns HTTP 422",
        r6.status_code == 422,
        f"status={r6.status_code}",
    )


    # ========================================================
    # LANDSLIDE API
    # ========================================================

    landslide_input = {
        "latitude": 30.0668,
        "longitude": 79.0193,
        "rainfall": 35.29,
        "elevation": 1450,
        "slope": 25.3,
        "aspect": 180,
    }

    # --------------------------------------------------------
    # CHECK 12 — Landslide API
    # --------------------------------------------------------

    r7 = httpx.post(
        f"{BASE}/predict/landslide",
        json=landslide_input,
        timeout=30,
    )

    landslide_pred = r7.json()

    print(
        f"  POST /predict/landslide -> "
        f"{r7.status_code}  "
        f"{json.dumps(landslide_pred)}"
    )

    landslide_api_ok = (
        r7.status_code == 200
        and "landslide_probability"
        in landslide_pred
        and "risk_level"
        in landslide_pred
    )

    check(
        12,
        "POST /predict/landslide returns probability and risk level",
        landslide_api_ok,
        (
            f"landslide_probability="
            f"{landslide_pred.get('landslide_probability')}  "
            f"risk_level="
            f"{landslide_pred.get('risk_level')}"
        ),
    )


except httpx.ConnectError:

    print(
        "  ERROR: Cannot connect to "
        "http://127.0.0.1:8000"
    )

    print(
        "  Start server with:"
    )

    print(
        "  cd backend"
    )

    print(
        "  uvicorn main:app --port 8000"
    )

    for num in [
        1,
        2,
        5,
        6,
        7,
        12,
    ]:
        results.append(
            (
                num,
                "LIVE CHECK SKIPPED - server not running",
                False,
            )
        )


except Exception as exc:

    print()
    print(
        f"  ERROR during live API verification: "
        f"{type(exc).__name__}: {exc}"
    )

    for num in [
        1,
        2,
        5,
        6,
        7,
        12,
    ]:
        results.append(
            (
                num,
                "LIVE CHECK ERROR",
                False,
            )
        )


# ============================================================
# SUMMARY
# ============================================================

print()
print("=" * 65)
print("VERIFICATION SUMMARY")
print("=" * 65)

passed = sum(
    1
    for _, _, ok in results
    if ok
)

failed = sum(
    1
    for _, _, ok in results
    if not ok
)

for num, title, ok in results:

    icon = "[PASS]" if ok else "[FAIL]"

    print(
        f"  {icon}  {title[:58]}"
    )

print()
print(
    f"  Total: {passed} passed, "
    f"{failed} failed out of {len(results)} checks"
)

print("=" * 65)

sys.exit(
    0 if failed == 0 else 1
)
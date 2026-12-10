import pandas as pd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_rainfall.csv"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_ml_ready.csv"
)

FEATURE_COLUMNS = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
]

TARGET_COLUMN = "landslide"

REQUIRED_COLUMNS = (
    FEATURE_COLUMNS
    + [TARGET_COLUMN]
)

print("Loading landslide rainfall dataset...")

df = pd.read_csv(
    INPUT_FILE,
    parse_dates=["event_date"]
)

print(f"Input rows: {len(df):,}")

# ------------------------------------------------------------
# Check required columns
# ------------------------------------------------------------

missing_columns = [
    column
    for column in REQUIRED_COLUMNS
    if column not in df.columns
]

if missing_columns:
    raise ValueError(
        f"Missing required columns: {missing_columns}"
    )

# ------------------------------------------------------------
# Check missing values
# ------------------------------------------------------------

missing_values = (
    df[REQUIRED_COLUMNS]
    .isna()
    .sum()
)

print("\nMissing values:")
print(missing_values)

if missing_values.sum() != 0:
    raise ValueError(
        "Missing values found in ML features/target."
    )

# ------------------------------------------------------------
# Check target
# ------------------------------------------------------------

print("\nTarget distribution:")

print(
    df[TARGET_COLUMN]
    .value_counts()
    .sort_index()
)

invalid_target = ~df[TARGET_COLUMN].isin([0, 1])

if invalid_target.any():
    raise ValueError(
        "Target contains values other than 0 and 1."
    )

# ------------------------------------------------------------
# Check duplicates
# ------------------------------------------------------------

duplicate_count = df.duplicated(
    subset=REQUIRED_COLUMNS
).sum()

print(
    f"\nDuplicate modeling rows: "
    f"{duplicate_count:,}"
)

# ------------------------------------------------------------
# Check numeric values
# ------------------------------------------------------------

for column in FEATURE_COLUMNS:

    if not pd.api.types.is_numeric_dtype(
        df[column]
    ):
        raise ValueError(
            f"{column} is not numeric."
        )

    if not df[column].map(
        pd.api.types.is_number
    ).all():
        raise ValueError(
            f"{column} contains non-numeric values."
        )

# ------------------------------------------------------------
# Create ML-ready dataset
# ------------------------------------------------------------

ml_df = df[
    REQUIRED_COLUMNS
].copy()

# Convert target explicitly to integer
ml_df[TARGET_COLUMN] = (
    ml_df[TARGET_COLUMN]
    .astype(int)
)

# ------------------------------------------------------------
# Final checks
# ------------------------------------------------------------

print("\n========== FINAL ML CHECK ==========")

print(
    f"Rows: {len(ml_df):,}"
)

print(
    f"Columns: {len(ml_df.columns):,}"
)

print("\nColumns:")

for column in ml_df.columns:
    print(f"  - {column}")

print("\nFeature summary:")

print(
    ml_df[FEATURE_COLUMNS]
    .describe()
    .round(3)
)

print("\nTarget distribution:")

print(
    ml_df[TARGET_COLUMN]
    .value_counts()
    .sort_index()
)

# ------------------------------------------------------------
# Save
# ------------------------------------------------------------

ml_df.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

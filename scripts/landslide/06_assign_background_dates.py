import pandas as pd
import numpy as np
from pathlib import Path


# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_with_terrain.csv"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_with_dates_terrain.csv"
)


# ---------------------------------------------------------
# Settings
# ---------------------------------------------------------

RANDOM_SEED = 42

rng = np.random.default_rng(RANDOM_SEED)


# ---------------------------------------------------------
# Load data
# ---------------------------------------------------------

print("Loading landslide terrain dataset...")

df = pd.read_csv(
    INPUT_FILE,
    parse_dates=["event_date"]
)

print(f"Input rows: {len(df):,}")


# ---------------------------------------------------------
# Separate positive/background samples
# ---------------------------------------------------------

positive = df[
    df["landslide"] == 1
].copy()

background = df[
    df["landslide"] == 0
].copy()

print(f"Positive samples:   {len(positive):,}")
print(f"Background samples: {len(background):,}")


# ---------------------------------------------------------
# Check positive dates
# ---------------------------------------------------------

if positive["event_date"].isna().any():
    raise ValueError(
        "Positive landslide samples contain missing dates."
    )


# ---------------------------------------------------------
# Build year distribution
# ---------------------------------------------------------

positive_years = positive["event_date"].dt.year

year_counts = positive_years.value_counts().sort_index()

print("\nObserved landslide year distribution:")

print(year_counts)


# ---------------------------------------------------------
# Sample background years
# ---------------------------------------------------------

years = year_counts.index.to_numpy()

probabilities = (
    year_counts.values
    / year_counts.values.sum()
)

background_years = rng.choice(
    years,
    size=len(background),
    replace=True,
    p=probabilities
)


# ---------------------------------------------------------
# Generate random dates within selected years
# ---------------------------------------------------------

background_dates = []

for year in background_years:

    start = pd.Timestamp(
        f"{year}-01-01"
    )

    end = pd.Timestamp(
        f"{year}-12-31"
    )

    days = (
        end - start
    ).days + 1

    random_day = rng.integers(
        0,
        days
    )

    date = (
        start
        + pd.Timedelta(
            days=int(random_day)
        )
    )

    background_dates.append(date)


background["event_date"] = pd.to_datetime(
    background_dates
)


# ---------------------------------------------------------
# Combine
# ---------------------------------------------------------

result = pd.concat(
    [
        positive,
        background
    ],
    ignore_index=True
)


# ---------------------------------------------------------
# Sort by date
# ---------------------------------------------------------

result = result.sort_values(
    "event_date"
).reset_index(drop=True)


# ---------------------------------------------------------
# Final checks
# ---------------------------------------------------------

print("\n========== DATE CHECK ==========")

print(
    f"Total rows: {len(result):,}"
)

print(
    f"Missing dates: "
    f"{result['event_date'].isna().sum():,}"
)

print("\nFinal year distribution:")

print(
    result[
        result["landslide"] == 1
    ]["event_date"]
    .dt.year
    .value_counts()
    .sort_index()
)

print("\nBackground year distribution:")

print(
    result[
        result["landslide"] == 0
    ]["event_date"]
    .dt.year
    .value_counts()
    .sort_index()
)


# ---------------------------------------------------------
# Save
# ---------------------------------------------------------

result.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

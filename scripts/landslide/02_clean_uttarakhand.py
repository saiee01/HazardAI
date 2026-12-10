import pandas as pd
from pathlib import Path


# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = BASE_DIR / "data" / "landslide_uttarakhand_raw.csv"
OUTPUT_FILE = BASE_DIR / "data" / "landslide_uttarakhand_clean.csv"


# ---------------------------------------------------------
# Load data
# ---------------------------------------------------------

print("Loading Uttarakhand landslide data...")

df = pd.read_csv(INPUT_FILE)

print(f"Input rows: {len(df):,}")


# ---------------------------------------------------------
# Convert important columns
# ---------------------------------------------------------

print("\nConverting data types...")

df["event_date"] = pd.to_datetime(
    df["event_date"],
    errors="coerce"
)

df["latitude"] = pd.to_numeric(
    df["latitude"],
    errors="coerce"
)

df["longitude"] = pd.to_numeric(
    df["longitude"],
    errors="coerce"
)


# ---------------------------------------------------------
# Check missing values before cleaning
# ---------------------------------------------------------

print("\nMissing values before cleaning:")

print(
    df[
        [
            "event_id",
            "event_date",
            "latitude",
            "longitude"
        ]
    ].isna().sum()
)


# ---------------------------------------------------------
# Remove invalid dates
# ---------------------------------------------------------

before = len(df)

df = df.dropna(
    subset=[
        "event_date",
        "latitude",
        "longitude"
    ]
).copy()

print(
    f"\nRemoved rows with invalid date/coordinates: "
    f"{before - len(df)}"
)


# ---------------------------------------------------------
# Coordinate sanity check
# ---------------------------------------------------------

before = len(df)

df = df[
    (df["latitude"] >= 28.0) &
    (df["latitude"] <= 32.0) &
    (df["longitude"] >= 77.0) &
    (df["longitude"] <= 82.0)
].copy()

print(
    f"Removed rows outside broad Uttarakhand coordinate range: "
    f"{before - len(df)}"
)


# ---------------------------------------------------------
# Remove duplicate event IDs
# ---------------------------------------------------------

before = len(df)

df = df.drop_duplicates(
    subset=["event_id"],
    keep="first"
).copy()

print(
    f"Removed duplicate event IDs: "
    f"{before - len(df)}"
)


# ---------------------------------------------------------
# Create landslide target
# ---------------------------------------------------------

df["landslide"] = 1


# ---------------------------------------------------------
# Keep required columns
# ---------------------------------------------------------

columns_to_keep = [
    "event_id",
    "event_date",
    "latitude",
    "longitude",
    "landslide_category",
    "landslide_trigger",
    "landslide_size",
    "landslide_setting",
    "landslide"
]

df = df[columns_to_keep].copy()


# ---------------------------------------------------------
# Sort by date
# ---------------------------------------------------------

df = df.sort_values(
    by="event_date"
).reset_index(drop=True)


# ---------------------------------------------------------
# Final checks
# ---------------------------------------------------------

print("\n========== FINAL CHECK ==========")

print(f"Final rows: {len(df):,}")

print(f"Missing values: {df.isna().sum().sum():,}")

print(
    f"Duplicate event IDs: "
    f"{df['event_id'].duplicated().sum():,}"
)

print(
    f"Latitude range: "
    f"{df['latitude'].min():.6f} to "
    f"{df['latitude'].max():.6f}"
)

print(
    f"Longitude range: "
    f"{df['longitude'].min():.6f} to "
    f"{df['longitude'].max():.6f}"
)

print(
    f"Date range: "
    f"{df['event_date'].min().date()} to "
    f"{df['event_date'].max().date()}"
)

print("\nLandslide target:")
print(df["landslide"].value_counts())


# ---------------------------------------------------------
# Save
# ---------------------------------------------------------

df.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

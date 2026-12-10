import pandas as pd
from pathlib import Path

# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = BASE_DIR / "data" / "landslide_global_catalog.csv"
OUTPUT_FILE = BASE_DIR / "data" / "landslide_uttarakhand_raw.csv"


# ---------------------------------------------------------
# Load dataset
# ---------------------------------------------------------

print("Loading landslide dataset...")

df = pd.read_csv(INPUT_FILE)

print(f"Original rows: {len(df):,}")
print(f"Original columns: {len(df.columns)}")

print("\nColumns:")
print(df.columns.tolist())


# ---------------------------------------------------------
# Filter India
# ---------------------------------------------------------

india = df[
    df["country_name"]
    .astype(str)
    .str.strip()
    .str.lower()
    == "india"
].copy()

print(f"\nIndia records: {len(india):,}")


# ---------------------------------------------------------
# Filter Uttarakhand
# ---------------------------------------------------------

uttarakhand = india[
    india["admin_division_name"]
    .astype(str)
    .str.strip()
    .str.lower()
    .isin(["uttarakhand", "uttaranchal"])
].copy()

print(f"Uttarakhand records: {len(uttarakhand):,}")


# ---------------------------------------------------------
# Date information
# ---------------------------------------------------------

uttarakhand["event_date"] = pd.to_datetime(
    uttarakhand["event_date"],
    errors="coerce"
)

print("\nDate range:")

if uttarakhand["event_date"].notna().any():
    print(
        uttarakhand["event_date"].min(),
        "to",
        uttarakhand["event_date"].max()
    )

print("\nYear distribution:")
print(
    uttarakhand["event_date"]
    .dt.year
    .value_counts()
    .sort_index()
)


# ---------------------------------------------------------
# Landslide categories
# ---------------------------------------------------------

print("\nLandslide categories:")
print(
    uttarakhand["landslide_category"]
    .value_counts(dropna=False)
)


# ---------------------------------------------------------
# Landslide triggers
# ---------------------------------------------------------

print("\nLandslide triggers:")
print(
    uttarakhand["landslide_trigger"]
    .value_counts(dropna=False)
)


# ---------------------------------------------------------
# Save
# ---------------------------------------------------------

uttarakhand.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

print(f"\nFinal Uttarakhand rows: {len(uttarakhand):,}")

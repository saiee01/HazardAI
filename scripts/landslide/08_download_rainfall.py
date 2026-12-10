import time
from pathlib import Path

import pandas as pd
import requests


# ============================================================
# PATHS
# ============================================================

BASE_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_with_dates_terrain.csv"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_rainfall.csv"
)

API_URL = (
    "https://power.larc.nasa.gov/api/temporal/daily/point"
)

# ============================================================
# SETTINGS
# ============================================================

REQUEST_DELAY = 0.15
TIMEOUT = 60
MAX_RETRIES = 5

# ============================================================
# LOAD DATA
# ============================================================

print("Loading landslide dataset...")

df = pd.read_csv(
    INPUT_FILE,
    parse_dates=["event_date"]
)

print(f"Input rows: {len(df):,}")

required_columns = [
    "latitude",
    "longitude",
    "event_date",
    "landslide",
]

missing_columns = [
    column
    for column in required_columns
    if column not in df.columns
]

if missing_columns:
    raise ValueError(
        f"Missing required columns: {missing_columns}"
    )

if df["event_date"].isna().any():
    raise ValueError(
        "Dataset contains missing event dates."
    )

# ============================================================
# PREPARE UNIQUE REQUESTS
# ============================================================

requests_df = (
    df[
        [
            "latitude",
            "longitude",
            "event_date",
        ]
    ]
    .copy()
)

requests_df["date_string"] = (
    requests_df["event_date"]
    .dt.strftime("%Y%m%d")
)

# Round coordinates to 4 decimal places.
# This reduces unnecessary duplicate API requests
# while retaining approximately 10 m coordinate precision.
requests_df["latitude_request"] = (
    requests_df["latitude"].round(4)
)

requests_df["longitude_request"] = (
    requests_df["longitude"].round(4)
)

unique_requests = (
    requests_df[
        [
            "latitude_request",
            "longitude_request",
            "date_string",
        ]
    ]
    .drop_duplicates()
    .reset_index(drop=True)
)

print(
    f"Unique rainfall requests: "
    f"{len(unique_requests):,}"
)

# ============================================================
# NASA POWER FUNCTION
# ============================================================

session = requests.Session()


def get_rainfall(latitude, longitude, date_string):

    params = {
        "parameters": "PRECTOTCORR",
        "community": "AG",
        "longitude": longitude,
        "latitude": latitude,
        "start": date_string,
        "end": date_string,
        "format": "JSON",
    }

    for attempt in range(1, MAX_RETRIES + 1):

        try:

            response = session.get(
                API_URL,
                params=params,
                timeout=TIMEOUT,
            )

            response.raise_for_status()

            data = response.json()

            rainfall_data = (
                data[
                    "properties"
                ][
                    "parameter"
                ][
                    "PRECTOTCORR"
                ]
            )

            rainfall = rainfall_data.get(
                date_string
            )

            if rainfall is None:
                raise ValueError(
                    "Rainfall value missing "
                    f"for {date_string}"
                )

            return float(rainfall)

        except Exception as error:

            print(
                f"  Attempt {attempt}/{MAX_RETRIES} "
                f"failed: {error}"
            )

            if attempt < MAX_RETRIES:
                time.sleep(2)

    return None


# ============================================================
# LOAD CACHE IF PREVIOUS RUN EXISTS
# ============================================================

cache_dict = {}
if OUTPUT_FILE.exists():
    try:
        df_prev = pd.read_csv(OUTPUT_FILE)
        if "rainfall" in df_prev.columns:
            df_prev["_ds"] = pd.to_datetime(df_prev["event_date"]).dt.strftime("%Y%m%d")
            for _, r in df_prev[df_prev["rainfall"].notna()].iterrows():
                k = (
                    round(float(r["latitude"]), 4),
                    round(float(r["longitude"]), 4),
                    str(r["_ds"]),
                )
                cache_dict[k] = float(r["rainfall"])
    except Exception:
        pass


# ============================================================
# DOWNLOAD
# ============================================================

results = []

total = len(unique_requests)

print("\nStarting NASA POWER rainfall download...")
print(
    "This may take several minutes depending "
    "on API response time.\n"
)

for index, row in unique_requests.iterrows():

    latitude = row["latitude_request"]
    longitude = row["longitude_request"]
    date_string = row["date_string"]

    cache_key = (
        round(float(latitude), 4),
        round(float(longitude), 4),
        str(date_string),
    )

    if cache_key in cache_dict:
        rainfall = cache_dict[cache_key]
    else:
        rainfall = get_rainfall(
            latitude,
            longitude,
            date_string,
        )
        if rainfall is not None:
            cache_dict[cache_key] = rainfall
        time.sleep(REQUEST_DELAY)

    results.append(
        {
            "latitude_request": latitude,
            "longitude_request": longitude,
            "date_string": date_string,
            "rainfall": rainfall,
        }
    )

    if (
        (index + 1) % 25 == 0
        or index == 0
        or index + 1 == total
    ):

        successful = sum(
            result["rainfall"] is not None
            for result in results
        )

        print(
            f"Progress: {index + 1:,}/{total:,} "
            f"| Successful: {successful:,}"
        )


# ============================================================
# SAVE RAINFALL RESULTS
# ============================================================

rainfall_df = pd.DataFrame(results)

print("\n========== DOWNLOAD CHECK ==========")

print(
    f"Unique requests: "
    f"{len(rainfall_df):,}"
)

print(
    f"Successful rainfall values: "
    f"{rainfall_df['rainfall'].notna().sum():,}"
)

print(
    f"Missing rainfall values: "
    f"{rainfall_df['rainfall'].isna().sum():,}"
)

if rainfall_df["rainfall"].isna().any():

    print("\nWARNING: Some rainfall values are missing.")

    print(
        rainfall_df[
            rainfall_df["rainfall"].isna()
        ].head(20)
    )

else:

    print("\nAll rainfall requests succeeded.")

# ============================================================
# MERGE BACK TO ORIGINAL DATA
# ============================================================

merged = requests_df.merge(
    rainfall_df,
    on=[
        "latitude_request",
        "longitude_request",
        "date_string",
    ],
    how="left",
)

merged["rainfall"] = pd.to_numeric(
    merged["rainfall"],
    errors="coerce",
)

# Restore original row identity/order
df["_original_row"] = range(len(df))

merged["_original_row"] = range(len(merged))

final = df.merge(
    merged[
        [
            "_original_row",
            "rainfall",
        ]
    ],
    on="_original_row",
    how="left",
)

final = (
    final
    .sort_values("_original_row")
    .drop(columns="_original_row")
    .reset_index(drop=True)
)

# ============================================================
# FINAL VALIDATION
# ============================================================

print("\n========== FINAL DATASET CHECK ==========")

print(
    f"Rows: {len(final):,}"
)

print(
    f"Missing rainfall: "
    f"{final['rainfall'].isna().sum():,}"
)

print(
    f"Minimum rainfall: "
    f"{final['rainfall'].min():.2f} mm/day"
)

print(
    f"Maximum rainfall: "
    f"{final['rainfall'].max():.2f} mm/day"
)

print(
    f"Mean rainfall: "
    f"{final['rainfall'].mean():.2f} mm/day"
)

print("\nSample results:")

print(
    final[
        [
            "latitude",
            "longitude",
            "event_date",
            "landslide",
            "rainfall",
        ]
    ]
    .head(10)
    .to_string(index=False)
)

# ============================================================
# SAVE
# ============================================================

final.to_csv(
    OUTPUT_FILE,
    index=False,
)

print("\nSaved:")
print(OUTPUT_FILE)

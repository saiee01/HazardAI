import pandas as pd
import geopandas as gpd
import numpy as np

from pathlib import Path
from shapely.geometry import Point


# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

LANDSLIDE_FILE = (
    BASE_DIR
    / "data"
    / "landslide_boundary_checked.csv"
)

BOUNDARY_FILE = (
    BASE_DIR
    / "data"
    / "uttarakhand_boundary.geojson"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_samples.csv"
)


# ---------------------------------------------------------
# Settings
# ---------------------------------------------------------

RANDOM_SEED = 42

POSITIVE_COUNT = 185

BACKGROUND_RATIO = 3

BACKGROUND_COUNT = (
    POSITIVE_COUNT * BACKGROUND_RATIO
)

MIN_DISTANCE_METERS = 2000

MAX_ATTEMPTS = 2_000_000


# ---------------------------------------------------------
# Random generator
# ---------------------------------------------------------

rng = np.random.default_rng(RANDOM_SEED)


# ---------------------------------------------------------
# Load boundary-checked landslide data
# ---------------------------------------------------------

print("Loading landslide data...")

df = pd.read_csv(LANDSLIDE_FILE)

print(f"Input records: {len(df):,}")


# ---------------------------------------------------------
# Keep only geographically verified positives
# ---------------------------------------------------------

if "inside_uttarakhand" not in df.columns:
    raise ValueError(
        "Column 'inside_uttarakhand' was not found."
    )

positive = df[
    df["inside_uttarakhand"] == True
].copy()


# ---------------------------------------------------------
# Verify positive count
# ---------------------------------------------------------

print(
    f"Verified landslide points: "
    f"{len(positive):,}"
)

if len(positive) != POSITIVE_COUNT:
    raise ValueError(
        f"Expected {POSITIVE_COUNT} positive points "
        f"but found {len(positive)}."
    )


# ---------------------------------------------------------
# Load Uttarakhand boundary
# ---------------------------------------------------------

print("\nLoading Uttarakhand boundary...")

boundary = gpd.read_file(
    BOUNDARY_FILE
)

if boundary.crs is None:
    boundary = boundary.set_crs("EPSG:4326")

boundary = boundary.to_crs("EPSG:4326")


# ---------------------------------------------------------
# Combine boundary geometry
# ---------------------------------------------------------

try:
    boundary_geometry = boundary.geometry.union_all()
except AttributeError:
    boundary_geometry = boundary.geometry.unary_union


# ---------------------------------------------------------
# Create positive point GeoDataFrame
# ---------------------------------------------------------

positive_gdf = gpd.GeoDataFrame(
    positive,
    geometry=gpd.points_from_xy(
        positive["longitude"],
        positive["latitude"]
    ),
    crs="EPSG:4326"
)


# ---------------------------------------------------------
# Project to UTM Zone 44N
# ---------------------------------------------------------

positive_utm = positive_gdf.to_crs(
    "EPSG:32644"
)

boundary_utm = gpd.GeoSeries(
    [boundary_geometry],
    crs="EPSG:4326"
).to_crs(
    "EPSG:32644"
).iloc[0]


# ---------------------------------------------------------
# Generate background points
# ---------------------------------------------------------

print("\nGenerating background points...")

minx, miny, maxx, maxy = boundary_utm.bounds

background_points = []

attempts = 0


while (
    len(background_points) < BACKGROUND_COUNT
    and attempts < MAX_ATTEMPTS
):

    attempts += 1

    # Random point inside boundary bounding box
    x = rng.uniform(minx, maxx)
    y = rng.uniform(miny, maxy)

    candidate = Point(x, y)

    # Must be inside Uttarakhand
    if not boundary_utm.contains(candidate):
        continue

    # Must be at least 2 km from known landslides
    distances = positive_utm.geometry.distance(
        candidate
    )

    if distances.min() < MIN_DISTANCE_METERS:
        continue

    background_points.append(candidate)

    if len(background_points) % 50 == 0:
        print(
            f"Generated "
            f"{len(background_points):,}/"
            f"{BACKGROUND_COUNT:,}"
        )


# ---------------------------------------------------------
# Check generation success
# ---------------------------------------------------------

if len(background_points) < BACKGROUND_COUNT:

    raise RuntimeError(
        "\nCould not generate enough background "
        "points.\n"
        f"Generated: {len(background_points)}\n"
        f"Required: {BACKGROUND_COUNT}\n"
        f"Attempts: {attempts}\n"
        "Consider reducing the minimum distance."
    )


# ---------------------------------------------------------
# Convert background points back to WGS84
# ---------------------------------------------------------

background_gdf = gpd.GeoDataFrame(
    {
        "landslide": [0] * len(background_points)
    },
    geometry=background_points,
    crs="EPSG:32644"
)

background_gdf = background_gdf.to_crs(
    "EPSG:4326"
)


# ---------------------------------------------------------
# Build background dataframe
# ---------------------------------------------------------

background_df = pd.DataFrame(
    {
        "event_id": [
            f"background_{i+1:04d}"
            for i in range(BACKGROUND_COUNT)
        ],

        "event_date": pd.NaT,

        "latitude": background_gdf.geometry.y,

        "longitude": background_gdf.geometry.x,

        "landslide_category": "background",

        "landslide_trigger": "background",

        "landslide_size": "background",

        "landslide_setting": "background",

        "landslide": 0
    }
)


# ---------------------------------------------------------
# Prepare positive dataframe
# ---------------------------------------------------------

positive_output = positive[
    [
        "event_id",
        "event_date",
        "latitude",
        "longitude",
        "landslide_category",
        "landslide_trigger",
        "landslide_size",
        "landslide_setting"
    ]
].copy()

positive_output["landslide"] = 1


# ---------------------------------------------------------
# Combine positive + background
# ---------------------------------------------------------

samples = pd.concat(
    [
        positive_output,
        background_df
    ],
    ignore_index=True
)


# ---------------------------------------------------------
# Shuffle dataset
# ---------------------------------------------------------

samples = samples.sample(
    frac=1,
    random_state=RANDOM_SEED
).reset_index(drop=True)


# ---------------------------------------------------------
# Final checks
# ---------------------------------------------------------

print("\n========== FINAL SAMPLE CHECK ==========")

print(
    f"Positive samples: "
    f"{(samples['landslide'] == 1).sum():,}"
)

print(
    f"Background samples: "
    f"{(samples['landslide'] == 0).sum():,}"
)

print(
    f"Total samples: "
    f"{len(samples):,}"
)

print(
    f"Missing values: "
    f"{samples.isna().sum().sum():,}"
)

print(
    f"Duplicate event IDs: "
    f"{samples['event_id'].duplicated().sum():,}"
)


# ---------------------------------------------------------
# Save
# ---------------------------------------------------------

samples.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

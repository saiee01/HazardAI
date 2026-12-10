import pandas as pd
import geopandas as gpd
from pathlib import Path


# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

SAMPLES_FILE = (
    BASE_DIR
    / "data"
    / "landslide_samples.csv"
)

TERRAIN_FILE = (
    BASE_DIR
    / "data"
    / "terrain_uttarakhand.csv"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_with_terrain.csv"
)


# ---------------------------------------------------------
# Load samples
# ---------------------------------------------------------

print("Loading landslide samples...")

samples = pd.read_csv(SAMPLES_FILE)

print(f"Samples: {len(samples):,}")


# ---------------------------------------------------------
# Load terrain
# ---------------------------------------------------------

print("\nLoading terrain dataset...")

terrain = pd.read_csv(TERRAIN_FILE)

print(f"Terrain rows: {len(terrain):,}")

print("\nTerrain columns:")
print(terrain.columns.tolist())


# ---------------------------------------------------------
# Create GeoDataFrames
# ---------------------------------------------------------

samples_gdf = gpd.GeoDataFrame(
    samples,
    geometry=gpd.points_from_xy(
        samples["longitude"],
        samples["latitude"]
    ),
    crs="EPSG:4326"
)


terrain_gdf = gpd.GeoDataFrame(
    terrain,
    geometry=gpd.points_from_xy(
        terrain["longitude"],
        terrain["latitude"]
    ),
    crs="EPSG:4326"
)


# ---------------------------------------------------------
# Project to UTM 44N
# ---------------------------------------------------------

print("\nProjecting to UTM Zone 44N...")

samples_utm = samples_gdf.to_crs(
    "EPSG:32644"
)

terrain_utm = terrain_gdf.to_crs(
    "EPSG:32644"
)


# ---------------------------------------------------------
# Nearest terrain point
# ---------------------------------------------------------

print("\nMatching terrain to landslide samples...")

matched = gpd.sjoin_nearest(
    samples_utm,
    terrain_utm[
        [
            "elevation",
            "slope",
            "aspect",
            "geometry"
        ]
    ],
    how="left",
    distance_col="terrain_distance_m"
)


# ---------------------------------------------------------
# Remove geometry
# ---------------------------------------------------------

matched = matched.drop(
    columns=[
        "geometry",
        "index_right"
    ],
    errors="ignore"
)


# ---------------------------------------------------------
# Check results
# ---------------------------------------------------------

print("\n========== TERRAIN MATCH CHECK ==========")

print(
    f"Output rows: {len(matched):,}"
)

print("\nMissing terrain values:")

print(
    matched[
        [
            "elevation",
            "slope",
            "aspect"
        ]
    ].isna().sum()
)

print("\nTerrain distance statistics:")

print(
    matched["terrain_distance_m"].describe()
)

print("\nMaximum terrain distance:")

print(
    f"{matched['terrain_distance_m'].max():.2f} meters"
)


# ---------------------------------------------------------
# Save
# ---------------------------------------------------------

matched.to_csv(
    OUTPUT_FILE,
    index=False
)

print("\nSaved:")
print(OUTPUT_FILE)

import pandas as pd
import geopandas as gpd
from pathlib import Path


# ---------------------------------------------------------
# Paths
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

LANDSLIDE_FILE = (
    BASE_DIR
    / "data"
    / "landslide_uttarakhand_clean.csv"
)

BOUNDARY_FILE = (
    BASE_DIR
    / "data"
    / "uttarakhand_boundary.geojson"
)

OUTPUT_FILE = (
    BASE_DIR
    / "data"
    / "landslide_boundary_checked.csv"
)


# ---------------------------------------------------------
# Load landslide data
# ---------------------------------------------------------

print("Loading landslide data...")

df = pd.read_csv(LANDSLIDE_FILE)

print(f"Landslide records: {len(df):,}")


# ---------------------------------------------------------
# Create GeoDataFrame
# ---------------------------------------------------------

gdf_points = gpd.GeoDataFrame(
    df,
    geometry=gpd.points_from_xy(
        df["longitude"],
        df["latitude"]
    ),
    crs="EPSG:4326"
)


# ---------------------------------------------------------
# Load Uttarakhand boundary
# ---------------------------------------------------------

print("\nLoading Uttarakhand boundary...")

boundary = gpd.read_file(BOUNDARY_FILE)

print(f"Boundary CRS: {boundary.crs}")
print(f"Boundary features: {len(boundary)}")


# ---------------------------------------------------------
# Ensure same CRS
# ---------------------------------------------------------

if boundary.crs is None:
    boundary = boundary.set_crs("EPSG:4326")

boundary = boundary.to_crs("EPSG:4326")


# ---------------------------------------------------------
# Point-in-polygon check
# ---------------------------------------------------------

print("\nChecking landslide points against Uttarakhand boundary...")

joined = gpd.sjoin(
    gdf_points,
    boundary[["geometry"]],
    how="left",
    predicate="within"
)


# ---------------------------------------------------------
# Determine inside/outside
# ---------------------------------------------------------

joined["inside_uttarakhand"] = (
    joined["index_right"].notna()
)


inside_count = int(
    joined["inside_uttarakhand"].sum()
)

outside_count = len(joined) - inside_count


# ---------------------------------------------------------
# Results
# ---------------------------------------------------------

print("\n========== BOUNDARY CHECK ==========")

print(f"Total landslide records: {len(joined):,}")
print(f"Inside Uttarakhand:      {inside_count:,}")
print(f"Outside Uttarakhand:     {outside_count:,}")


# ---------------------------------------------------------
# Show outside records
# ---------------------------------------------------------

if outside_count > 0:

    print("\nOutside-boundary records:")

    outside = joined[
        ~joined["inside_uttarakhand"]
    ]

    print(
        outside[
            [
                "event_id",
                "event_date",
                "latitude",
                "longitude"
            ]
        ].to_string(index=False)
    )


# ---------------------------------------------------------
# Remove spatial join columns
# ---------------------------------------------------------

result = joined.drop(
    columns=[
        "geometry",
        "index_right"
    ],
    errors="ignore"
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

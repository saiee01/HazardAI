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


# ---------------------------------------------------------
# Load landslide data
# ---------------------------------------------------------

df = pd.read_csv(LANDSLIDE_FILE)

points = gpd.GeoDataFrame(
    df,
    geometry=gpd.points_from_xy(
        df["longitude"],
        df["latitude"]
    ),
    crs="EPSG:4326"
)


# ---------------------------------------------------------
# Load boundary
# ---------------------------------------------------------

boundary = gpd.read_file(BOUNDARY_FILE)

if boundary.crs is None:
    boundary = boundary.set_crs("EPSG:4326")

boundary = boundary.to_crs("EPSG:4326")


# ---------------------------------------------------------
# Combine boundary polygons
# ---------------------------------------------------------

boundary_union = boundary.geometry.union_all()


# ---------------------------------------------------------
# Check within / covered_by
# ---------------------------------------------------------

points["within"] = points.geometry.within(
    boundary_union
)

points["covered_by"] = points.geometry.covered_by(
    boundary_union
)


# ---------------------------------------------------------
# Calculate distance in meters
# ---------------------------------------------------------

points_utm = points.to_crs("EPSG:32644")

boundary_utm = boundary_union

boundary_utm = gpd.GeoSeries(
    [boundary_utm],
    crs="EPSG:4326"
).to_crs("EPSG:32644").iloc[0]

points_utm["distance_to_boundary_m"] = (
    points_utm.geometry.distance(boundary_utm)
)


# ---------------------------------------------------------
# Show outside records
# ---------------------------------------------------------

outside = points[
    ~points["within"]
].copy()

outside_utm = points_utm[
    ~points["within"]
].copy()

result = outside[
    [
        "event_id",
        "event_date",
        "latitude",
        "longitude",
        "within",
        "covered_by"
    ]
].copy()

result["distance_to_boundary_m"] = (
    outside_utm["distance_to_boundary_m"].values
)


# ---------------------------------------------------------
# Output
# ---------------------------------------------------------

print("\n========== BOUNDARY DIAGNOSIS ==========")

print(f"Total records: {len(points):,}")
print(f"Within boundary: {points['within'].sum():,}")
print(f"Covered by boundary: {points['covered_by'].sum():,}")

print("\nRecords outside using 'within':")

print(
    result.to_string(index=False)
)


print("\nDistance interpretation:")
print(
    "Small distance = point is close to the boundary."
)


# ---------------------------------------------------------
# Save diagnostic result
# ---------------------------------------------------------

output_file = (
    BASE_DIR
    / "data"
    / "landslide_boundary_diagnosis.csv"
)

result.to_csv(
    output_file,
    index=False
)

print("\nSaved:")
print(output_file)

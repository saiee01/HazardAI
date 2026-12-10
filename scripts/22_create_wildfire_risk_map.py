import pandas as pd
import matplotlib.pyplot as plt

# ============================================================
# 1. File paths
# ============================================================

INPUT_PATH = r"C:\Users\ADMIN\MultiHazard_data_training\data\wildfire_risk_predictions.csv"

OUTPUT_PATH = r"C:\Users\ADMIN\MultiHazard_data_training\results\wildfire_risk_map.png"


# ============================================================
# 2. Load predictions
# ============================================================

print("Loading wildfire predictions...")

df = pd.read_csv(INPUT_PATH)

print("Rows loaded:", len(df))


# ============================================================
# 3. Create figure
# ============================================================

plt.figure(figsize=(10, 10))


# ============================================================
# 4. Plot wildfire probability
# ============================================================

scatter = plt.scatter(
    df["longitude"],
    df["latitude"],
    c=df["wildfire_probability"],
    cmap="RdYlGn_r",
    vmin=0,
    vmax=1,
    s=5
)


# ============================================================
# 5. Add labels
# ============================================================

plt.xlabel("Longitude")
plt.ylabel("Latitude")

plt.title("AI-Predicted Wildfire Risk — Uttarakhand")

plt.colorbar(
    scatter,
    label="Wildfire Probability"
)


# ============================================================
# 6. Save map
# ============================================================

plt.tight_layout()

plt.savefig(
    OUTPUT_PATH,
    dpi=300
)

plt.show()

print("\nMap saved to:")
print(OUTPUT_PATH)
import pandas as pd
import joblib
import os

# ============================================================
# 1. File paths
# ============================================================

DATA_PATH = r"C:\Users\ADMIN\MultiHazard_data_training\data\wildfire_ml_ready.csv"

MODEL_PATH = r"C:\Users\ADMIN\MultiHazard_data_training\models\wildfire\wildfire_random_forest.pkl"

OUTPUT_PATH = r"C:\Users\ADMIN\MultiHazard_data_training\data\wildfire_risk_predictions.csv"


# ============================================================
# 2. Load dataset
# ============================================================

print("Loading wildfire dataset...")

df = pd.read_csv(DATA_PATH)

print("Dataset loaded.")
print("Rows:", len(df))
print("Columns:", list(df.columns))


# ============================================================
# 3. Define the model features
# ============================================================

features = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
    "temperature",
    "humidity",
    "wind_speed",
    "wind_direction"
]


# ============================================================
# 4. Check that all required features exist
# ============================================================

missing_features = [feature for feature in features if feature not in df.columns]

if missing_features:
    raise ValueError(
        f"Missing required features: {missing_features}"
    )

print("\nAll 10 model features are present.")


# ============================================================
# 5. Prepare input data
# ============================================================

# IMPORTANT:
# We are NOT deleting the 'fire' column from the CSV.
# We are simply creating X without the target column.

X = df[features]

print("\nInput features:")
print(list(X.columns))

print("\nInput shape:")
print(X.shape)


# ============================================================
# 6. Load trained Random Forest model
# ============================================================

print("\nLoading trained Random Forest model...")

model = joblib.load(MODEL_PATH)

print("Model loaded successfully.")


# ============================================================
# 7. Generate fire probabilities
# ============================================================

print("\nGenerating wildfire probabilities...")

probabilities = model.predict_proba(X)[:, 1]

print("Predictions generated successfully.")


# ============================================================
# 8. Add probability to the original dataframe
# ============================================================

df["wildfire_probability"] = probabilities


# ============================================================
# 9. Convert probability into risk category
# ============================================================

def classify_risk(probability):

    if probability < 0.25:
        return "Low"

    elif probability < 0.50:
        return "Moderate"

    elif probability < 0.75:
        return "High"

    else:
        return "Very High"


df["wildfire_risk"] = df["wildfire_probability"].apply(classify_risk)


# ============================================================
# 10. Save predictions
# ============================================================

df.to_csv(OUTPUT_PATH, index=False)

print("\n==============================================")
print("Wildfire prediction completed successfully!")
print("==============================================")

print("\nOutput file:")
print(OUTPUT_PATH)

print("\nNumber of rows:", len(df))

print("\nProbability range:")
print("Minimum:", df["wildfire_probability"].min())
print("Maximum:", df["wildfire_probability"].max())

print("\nRisk category counts:")
print(df["wildfire_risk"].value_counts())

print("\nFirst 10 predictions:")
print(
    df[
        [
            "latitude",
            "longitude",
            "wildfire_probability",
            "wildfire_risk"
        ]
    ].head(10)
)

print("\nFile saved successfully.")
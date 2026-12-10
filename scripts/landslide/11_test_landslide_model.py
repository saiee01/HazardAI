import os
import joblib
import pandas as pd


MODEL_FILE = r"models\landslide\landslide_random_forest.pkl"

DATA_FILE = r"data\landslide_ml_ready_deduplicated.csv"


FEATURES = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
]


print("=" * 70)
print("LANDSLIDE RANDOM FOREST MODEL TEST")
print("=" * 70)


# ------------------------------------------------------------
# Check model file
# ------------------------------------------------------------

if not os.path.exists(MODEL_FILE):
    raise FileNotFoundError(
        f"Model not found: {MODEL_FILE}"
    )


# ------------------------------------------------------------
# Load model
# ------------------------------------------------------------

model = joblib.load(MODEL_FILE)

print("\nModel loaded successfully:")
print(MODEL_FILE)

print("\nModel type:")
print(type(model).__name__)


# ------------------------------------------------------------
# Check expected features
# ------------------------------------------------------------

print("\nExpected features:")
print(FEATURES)


# ------------------------------------------------------------
# Load data
# ------------------------------------------------------------

df = pd.read_csv(DATA_FILE)

X = df[FEATURES]


# ------------------------------------------------------------
# Predict probabilities
# ------------------------------------------------------------

probabilities = model.predict_proba(X)[:, 1]

predictions = model.predict(X)


# ------------------------------------------------------------
# Basic validation
# ------------------------------------------------------------

print("\nProbability range:")
print(f"Minimum: {probabilities.min():.6f}")
print(f"Maximum: {probabilities.max():.6f}")

print("\nFirst 10 predictions:")

for i in range(min(10, len(df))):
    print(
        f"Sample {i + 1}: "
        f"actual={df.iloc[i]['landslide']} | "
        f"probability={probabilities[i]:.6f} | "
        f"prediction={predictions[i]}"
    )


# ------------------------------------------------------------
# Test one explicit sample
# ------------------------------------------------------------

sample = pd.DataFrame([{
    "latitude": 30.5570,
    "longitude": 79.5600,
    "rainfall": 35.29,
    "elevation": 2000.0,
    "slope": 30.0,
    "aspect": 180.0,
}])

sample_probability = model.predict_proba(sample[FEATURES])[0, 1]
sample_prediction = model.predict(sample[FEATURES])[0]


print("\n" + "=" * 70)
print("SINGLE SAMPLE TEST")
print("=" * 70)

print("\nInput:")
print(sample.to_string(index=False))

print(f"\nLandslide probability: {sample_probability:.6f}")
print(f"Predicted class:       {sample_prediction}")


# ------------------------------------------------------------
# Risk level
# ------------------------------------------------------------

def risk_level(probability):

    if probability < 0.25:
        return "Low"

    elif probability < 0.50:
        return "Moderate"

    elif probability < 0.75:
        return "High"

    else:
        return "Very High"


print(f"Risk level:             {risk_level(sample_probability)}")


# ------------------------------------------------------------
# Final
# ------------------------------------------------------------

print("\n" + "=" * 70)
print("MODEL TEST COMPLETE")
print("=" * 70)

# Wildfire Prediction API

## Model

Model name:
Wildfire Random Forest

Model file:
wildfire_random_forest.pkl

Model type:
Random Forest Classifier

The backend must load the existing trained model.
The backend must NOT retrain the model.

---

## Endpoint

POST /predict/wildfire

---

## Input Features

The API accepts exactly these 10 features:

1. latitude
2. longitude
3. rainfall
4. elevation
5. slope
6. aspect
7. temperature
8. humidity
9. wind_speed
10. wind_direction

---

## Example Request

{
    "latitude": 30.0668,
    "longitude": 79.0193,
    "rainfall": 2.4,
    "elevation": 1450,
    "slope": 25.3,
    "aspect": 180,
    "temperature": 28.5,
    "humidity": 42,
    "wind_speed": 4.8,
    "wind_direction": 210
}

---

## Processing

Input environmental features
        ↓
Wildfire Random Forest
        ↓
Fire probability
        ↓
Risk classification

---

## Output

{
    "fire_probability": 0.40018,
    "risk_level": "Moderate"
}

---

## Risk Classification

Prototype thresholds:

0.00 - 0.25 → Low

0.25 - 0.50 → Moderate

0.50 - 0.75 → High

0.75 - 1.00 → Very High

These thresholds are prototype thresholds and are
not intended to represent an official wildfire
warning standard.

---

## Model Input Order

The model expects:

latitude
longitude
rainfall
elevation
slope
aspect
temperature
humidity
wind_speed
wind_direction
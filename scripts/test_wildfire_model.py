import joblib
import pandas as pd

model = joblib.load(
    r"C:\Users\ADMIN\MultiHazard_data_training\models\wildfire\wildfire_random_forest.pkl"
)

sample = pd.DataFrame([{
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
}])

probability = model.predict_proba(sample)[0][1]

print("Fire probability:", probability)
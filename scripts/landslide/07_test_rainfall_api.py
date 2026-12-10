import requests
import pandas as pd

LATITUDE = 30.5570
LONGITUDE = 79.5600
DATE = "20070730"

URL = "https://power.larc.nasa.gov/api/temporal/daily/point"

params = {
    "parameters": "PRECTOTCORR",
    "community": "AG",
    "longitude": LONGITUDE,
    "latitude": LATITUDE,
    "start": DATE,
    "end": DATE,
    "format": "JSON",
}

print("Requesting NASA POWER rainfall data...")
print(f"Latitude:  {LATITUDE}")
print(f"Longitude: {LONGITUDE}")
print(f"Date:      {DATE}")

try:
    response = requests.get(
        URL,
        params=params,
        timeout=60
    )

    print("\nHTTP status:", response.status_code)

    response.raise_for_status()

    data = response.json()

    print("\nAPI response received successfully.")

    parameter_data = data["properties"]["parameter"]["PRECTOTCORR"]

    print("\nRaw precipitation response:")
    print(parameter_data)

    rainfall = list(parameter_data.values())[0]

    print("\n========== RESULT ==========")
    print(f"Rainfall: {rainfall} mm/day")

except Exception as e:
    print("\nERROR:")
    print(type(e).__name__, str(e))

import time
import random
import requests
from datetime import datetime

URL = "http://127.0.0.1:8000/sensor"
NUM_MOTORS = 50

# حالة كل موتور لوحده
motors = []
for i in range(1, NUM_MOTORS + 1):
    motors.append({
        "device_id": f"esp32_motor_{i:02d}",
        "temperature": random.uniform(60, 70),
        "vibration": random.uniform(1.5, 2.5),
    })

session = requests.Session()

while True:
    for motor in motors:
        motor["temperature"] += random.uniform(0, 1.5)
        motor["vibration"] += random.uniform(0, 0.4)

        if motor["temperature"] > 96:
            motor["temperature"] = random.uniform(60, 70)
            motor["vibration"] = random.uniform(1.5, 2.5)

        status = "WARNING" if motor["temperature"] > 88 or motor["vibration"] > 7 else "NORMAL"

        data = {
            "device_id": motor["device_id"],
            "timestamp": datetime.now().isoformat(),
            "temperature": round(motor["temperature"], 2),
            "vibration": round(motor["vibration"], 2),
            "status": status
        }

        try:
            response = session.post(URL, json=data, timeout=1)
            print(data["device_id"], response.json())
        except requests.exceptions.ConnectionError:
            print("Server is offline. Start FastAPI first.")
            break
        except requests.exceptions.Timeout:
            print(data["device_id"], "timed out. Skipping...")
        except ValueError:
            print("Invalid response from server:", response.text)

    time.sleep(2)

import asyncio, random, math
from collections import deque, defaultdict
from datetime import datetime, timezone, timedelta

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

TEMP_LIMIT = 75
VIB_LIMIT = 7
MOTOR_COUNT = 50
UPDATE_SECONDS = 2

# state per motor: temp, vib, and a slow drift so a few go bad then recover
motors = {}
for i in range(1, MOTOR_COUNT + 1):
    motors[i] = {
        "temperature": random.uniform(45, 62),
        "vibration": random.uniform(1.5, 4.0),
        "phase": random.uniform(0, math.tau),
        "speed": random.uniform(0.01, 0.05),
    }

latest = {}
history = defaultdict(lambda: deque(maxlen=100))
real_devices = set()   # motors sending real readings, simulator leaves them alone

def make_row(i, when):
    m = motors[i]
    temp = round(m["temperature"], 2)
    vib = round(m["vibration"], 2)
    return {
        "device_id": f"esp32_motor_{i:02d}",
        "temperature": temp,
        "vibration": vib,
        "status": "WARNING" if temp >= TEMP_LIMIT or vib >= VIB_LIMIT else "NORMAL",
        "timestamp": when.isoformat(),
    }

def step():
    now = datetime.now(timezone.utc)
    for i, m in motors.items():
        if f"esp32_motor_{i:02d}" in real_devices:
            continue
        m["phase"] += m["speed"]
        # smooth wave: most stay normal, a few cross the limit and come back
        target_temp = 58 + 20 * math.sin(m["phase"])
        target_vib = 3.8 + 3.6 * math.sin(m["phase"] + 0.6)
        m["temperature"] += (target_temp - m["temperature"]) * 0.15 + random.uniform(-0.4, 0.4)
        m["vibration"] += (target_vib - m["vibration"]) * 0.15 + random.uniform(-0.15, 0.15)
        m["temperature"] = max(35, min(95, m["temperature"]))
        m["vibration"] = max(0.5, min(12, m["vibration"]))
        row = make_row(i, now)
        latest[row["device_id"]] = row
        history[row["device_id"]].appendleft(row)

# prefill history so charts are full the moment React opens
for back in range(30, 0, -1):
    step()
    past = datetime.now(timezone.utc) - timedelta(seconds=back * UPDATE_SECONDS)
    for device_id in list(history):
        history[device_id][0]["timestamp"] = past.isoformat()

async def simulator():
    while True:
        await asyncio.sleep(UPDATE_SECONDS)
        step()

@app.on_event("startup")
async def start():
    asyncio.create_task(simulator())

class Reading(BaseModel):
    device_id: str
    temperature: float
    vibration: float

@app.post("/sensor")
def receive_sensor(r: Reading):
    real_devices.add(r.device_id)
    row = {
        "device_id": r.device_id,
        "temperature": r.temperature,
        "vibration": r.vibration,
        "status": "WARNING" if r.temperature >= TEMP_LIMIT or r.vibration >= VIB_LIMIT else "NORMAL",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    latest[r.device_id] = row
    history[r.device_id].appendleft(row)
    return {"ok": True}

@app.get("/api/motors")
def get_motors():
    return [latest[k] for k in sorted(latest)]

@app.get("/api/motors/{device_id}/history")
def get_history(device_id: str):
    return list(history[device_id])
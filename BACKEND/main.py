import asyncio
import random
import math
import os
from collections import deque, defaultdict
from datetime import datetime, timezone, timedelta

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from groq import AsyncGroq

load_dotenv()
client = AsyncGroq(api_key=os.getenv("GROQ_API_KEY"))

with open("manual.txt", encoding="utf-8") as f:
    MANUAL = f.read()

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
diagnoses = {}
previous_status = {}
diagnosis_cache = {}
waiting = defaultdict(list)


def fault_type(row):
    hot = row["temperature"] >= TEMP_LIMIT
    vib = row["vibration"] >= VIB_LIMIT
    if hot and vib:
        return "temp_and_vibration"
    return "temperature" if hot else "vibration"


def save_diagnosis(row, text):
    diagnoses[row["device_id"]] = {
        "device_id": row["device_id"],
        "diagnosis": text,
        "temperature": row["temperature"],
        "vibration": row["vibration"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


async def diagnose(row):
    ftype = fault_type(row)
    prompt = f"""You are a motor fault diagnosis assistant.
Use only the manual below. Reply in Arabic, briefly: possible cause and recommended action.

Manual:
{MANUAL}

Fault type: {ftype}
Temperature: {row['temperature']} C
Vibration: {row['vibration']}
"""
    try:
        res = await client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
        )
        text = res.choices[0].message.content
        diagnosis_cache[ftype] = text
        print("AI diagnosis:", ftype)
        for waiting_row in waiting.pop(ftype, []):
            save_diagnosis(waiting_row, text)
    except Exception as e:
        print("Groq error:", e)
        waiting.pop(ftype, None)


def register_row(row):
    device_id = row["device_id"]
    prev = previous_status.get(device_id, "NORMAL")
    latest[device_id] = row
    history[device_id].appendleft(row)
    previous_status[device_id] = row["status"]
    # AI runs once per fault type, only when a motor turns WARNING
    if row["status"] == "WARNING" and prev == "NORMAL":
        print("WARNING detected:", device_id,
              row["temperature"], row["vibration"])
        ftype = fault_type(row)
        if ftype in diagnosis_cache:
            save_diagnosis(row, diagnosis_cache[ftype])
            print("Diagnosis from cache:", device_id)
        elif waiting[ftype]:
            waiting[ftype].append(row)
        else:
            waiting[ftype].append(row)
            try:
                asyncio.get_running_loop()
                asyncio.create_task(diagnose(row))
            except RuntimeError:
                waiting.pop(ftype, None)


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
        m["temperature"] += (target_temp - m["temperature"]) * \
            0.15 + random.uniform(-0.4, 0.4)
        m["vibration"] += (target_vib - m["vibration"]) * \
            0.15 + random.uniform(-0.15, 0.15)
        m["temperature"] = max(35, min(95, m["temperature"]))
        m["vibration"] = max(0.5, min(12, m["vibration"]))
        row = make_row(i, now)
        register_row(row)


# prefill history so charts are full the moment React opens
for back in range(30, 0, -1):
    step()
    past = datetime.now(timezone.utc) - \
        timedelta(seconds=back * UPDATE_SECONDS)
    for device_id in list(history):
        history[device_id][0]["timestamp"] = past.isoformat()

# reset so motors already in WARNING get diagnosed on the first live step
previous_status.clear()
waiting.clear()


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
    register_row(row)
    return {"ok": True}


@app.get("/api/motors")
def get_motors():
    return [latest[k] for k in sorted(latest)]


@app.get("/api/motors/{device_id}/history")
def get_history(device_id: str):
    return list(history[device_id])


@app.get("/api/motors/{device_id}/diagnosis")
def get_diagnosis(device_id: str):
    return diagnoses.get(device_id, {"device_id": device_id, "diagnosis": None})

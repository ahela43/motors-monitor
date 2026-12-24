import os
import threading
import requests
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

TEMP_LIMIT = 75
VIB_LIMIT = 7

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MANUAL = (Path(__file__).parent / "manual.txt").read_text(encoding="utf-8")

latest = {}    # device_id -> latest reading
history = {}   # device_id -> list of readings

diagnosis_cache = {}
diagnosis_lock = threading.Lock()

FALLBACK = {
    "high_temperature": "Stop the motor, check ventilation and bearings. Do not restart until temperature drops below 60C.",
    "high_vibration": "Reduce load, tighten mounting bolts, check shaft alignment and bearings.",
    "both": "Critical fault. Stop the motor immediately and do a full mechanical inspection.",
}

def detect_fault(temp, vib):
    high_temp = temp > TEMP_LIMIT
    high_vib = vib > VIB_LIMIT
    if high_temp and high_vib:
        return "both"
    if high_temp:
        return "high_temperature"
    if high_vib:
        return "high_vibration"
    return None

def ask_ai(fault_type):
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return FALLBACK[fault_type]
    try:
        response = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": "You are a motor maintenance expert. Answer only from this manual:\n" + MANUAL},
                    {"role": "user", "content": f"A motor has this fault: {fault_type}. Give the likely cause and the action to take, in 2 short sentences."},
                ],
            },
            timeout=30,
        )
        return response.json()["choices"][0]["message"]["content"]
    except Exception:
        return FALLBACK[fault_type]

def ensure_diagnosis(fault_type):
    with diagnosis_lock:
        if fault_type in diagnosis_cache:
            return
        diagnosis_cache[fault_type] = "AI is analyzing the fault..."

    def run():
        result = ask_ai(fault_type)
        with diagnosis_lock:
            diagnosis_cache[fault_type] = result

    threading.Thread(target=run, daemon=True).start()

@app.post("/sensor")
async def receive_sensor(request: Request):
    data = await request.json()

    device_id = data.get("device_id") or data.get("id") or "esp32_motor_01"
    temperature = float(data.get("temperature", data.get("temp", 0)))
    vibration = float(data.get("vibration", data.get("vib", 0)))

    fault = detect_fault(temperature, vibration)
    if fault:
        ensure_diagnosis(fault)

    reading = {
        "device_id": device_id,
        "temperature": temperature,
        "vibration": vibration,
        "status": "WARNING" if fault else "NORMAL",
        "fault_type": fault,
        "diagnosis": diagnosis_cache.get(fault) if fault else None,
        "timestamp": datetime.now().isoformat(),
    }

    latest[device_id] = reading
    history.setdefault(device_id, []).append(reading)
    history[device_id] = history[device_id][-50:]

    return {"ok": True}

@app.get("/api/motors")
def get_motors():
    # Refresh diagnosis from cache so the AI result appears
    # as soon as it is ready, without waiting for a new reading
    motors = []
    for reading in latest.values():
        item = dict(reading)
        if item["fault_type"]:
            item["diagnosis"] = diagnosis_cache.get(item["fault_type"])
        motors.append(item)
    return motors

@app.get("/api/motors/{device_id}/history")
def get_history(device_id: str):
    return list(reversed(history.get(device_id, [])))
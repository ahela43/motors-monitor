# Motors Monitor

A real-time predictive maintenance system built with ESP32, FastAPI, and React. The system collects sensor data from industrial motors, processes it in the backend, and displays it on a live web dashboard to detect faults early and reduce downtime.

## Demo

🎥 [Watch the demo video](docs/video_dashboard.mp4)

## Features

- Real-time monitoring of motor temperature and vibration
- Live dashboard with charts, safe-limit lines, and motor status
- Motors ranked automatically by danger level, most dangerous first
- Search motors by number or status
- Sound alarm and Follow Danger mode that tracks the most dangerous motor
- Alerts when readings exceed safe thresholds (75°C / 7 mm/s)
- LLM fault diagnosis based on the maintenance manual (`manual.txt`), shown directly under each faulty motor
- Event-driven LLM with caching: the model is called only once per fault type, then the result is served from cache
- Historical readings per motor for analysis and maintenance planning
- Scalable design that supports monitoring multiple motors

## Tech Stack

| Layer           | Technology      |
| --------------- | --------------- |
| Embedded        | ESP32           |
| Backend         | Python, FastAPI |
| Frontend        | React           |
| AI              | Groq API (LLM)  |
| Version Control | Git, GitHub     |

## How the LLM Diagnosis Works

1. Sensor readings are sent to the backend (`POST /sensor`)
2. The backend compares readings against safe thresholds
3. When a fault is detected, the LLM reads the maintenance manual (`manual.txt`) and generates a diagnosis with the likely cause and recommended action
4. The diagnosis is cached per fault type, so repeated faults do not trigger new LLM calls
5. The solution is displayed directly under the faulty motor on the dashboard

**Example:** If temperature exceeds 75°C and vibration exceeds 7 mm/s, the system indicates a possible bearing failure and recommends stopping the motor, checking lubrication, and inspecting the bearing for wear. The motor should not be restarted until the temperature drops below 60°C.

## Architecture

![Architecture](docs/architecture.png)

## Dashboard

![Dashboard](docs/img_dashboard.png)

## Wiring

![Wiring](docs/wiring.png)

# Motors Monitor

A real-time motor monitoring system built with ESP32, FastAPI, and React. The system collects sensor data from industrial motors, processes it in the backend, and displays it on a live web dashboard to help detect faults early and reduce downtime.

## Features

- Real-time monitoring of motor temperature, vibration, current, and RPM
- Live web dashboard with charts and motor status
- Alerts when readings exceed safe thresholds
- AI-assisted fault diagnosis based on the motor manual (`manual.txt`)
- Historical data storage for analysis and maintenance planning
- Scalable design that supports monitoring multiple motors

## Tech Stack

| Layer           | Technology      |
| --------------- | --------------- |
| Embedded        | ESP32           |
| Backend         | Python, FastAPI |
| Frontend        | React           |
| Version Control | Git, GitHub     |

## Fault Diagnosis

The system compares live sensor readings against the motor manual to identify possible faults and recommend actions.

**Example:** If temperature exceeds 88°C and vibration exceeds 7.5, the system indicates a possible bearing failure and recommends stopping the motor, checking the lubrication oil level, and inspecting the bearing for wear. The motor should not be restarted until the temperature drops below 60°C.

## Architecture

![Architecture](docs/architecture.png)

## Dashboard

![Dashboard](docs/dashboard.png)

## Wiring

![Wiring](docs/wiring.png)

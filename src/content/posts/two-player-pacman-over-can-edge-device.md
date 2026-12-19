---
title: "Designing a two-node game over CAN: protocol, timing and software architecture"
description: "How two Raspberry Pi boards share one Pac-Man game over a CAN bus: the frame layouts, the timing model, the software structure, and where the implementation meets the requirements."
date: 2026-12-19T15:00:00
tags: ["Embedded", "Systems"]
---

For the Case Study Edge Device Architecture course, our group of three built a two-player Pac-Man game that runs across two Raspberry Pi 1 Model B+ boards. One board runs the game and the display. The other reads the second player's controller and sends it over a direct CAN link, with no router, PC or phone involved. The documents and code are in [Edge-Device-Architecture-Case-Study](https://github.com/Mutyam3/Edge-Device-Architecture-Case-Study).

My assigned part was the software and function architecture and the project plan (with Kedarnath), plus the research the team did together. This post walks through that architecture. The work-distribution sheet does not assign implementation to individuals, so I describe the code as the team's work.

## At a glance

- **Problem:** two players on separate single-board computers, one shared game state, near-real-time input.
- **Design:** one main node owns all game state and rendering. A remote node is a thin input and telemetry source, connected by two CAN message types.
- **Stack:** Python 3, Pygame, python-can on Linux SocketCAN, ADS1115 over I²C, GPIO, psutil.
- **Skills shown:** embedded system architecture, CAN protocol design, timing and state-machine design, hardware and software interfaces, requirements traceability.

## Architecture

<figure class="diagram">
  <img class="for-light" src="/images/edge-architecture-light.svg" alt="Architecture of the two-node system: a main Raspberry Pi with display, USB export and a CAN module, linked over CAN to a remote Raspberry Pi that reads player two's controller" />
  <img class="for-dark" src="/images/edge-architecture-dark.svg" alt="" aria-hidden="true" />
  <figcaption>The main node holds all game state. The remote node only samples its controller and reports metrics.</figcaption>
</figure>

The key decision is that **only the main node holds state**. The maze, positions, ghosts, scores, lives and the session record all live on the main Pi. The remote Pi never simulates anything. It samples its controller and reports what it saw, so there is no state to synchronise and nothing to reconcile if a frame is late.

The display and the CAN module share SPI signals on the main Pi, so they need separate chip-select handling. The hardware architecture considers a software-defined chip select on SPI0, or moving CAN to SPI1, and assigning a GPIO pin to the CAN interrupt.

## The CAN protocol

Two message types carry everything between the boards. Both use standard 11-bit IDs, and both programs open the SocketCAN interface `can0`.

| ID | Direction | Payload | Rate |
|---|---|---|---|
| `0x100` | Remote → main | 3 bytes: `dx`, `dy`, `status` | Every 50 ms |
| `0x200` | Remote → main | 1 byte metric ID, then up to 7 ASCII bytes | 8 frames every 3 s |

**Input frame (`0x100`).** The two direction bytes are unsigned, and a movement of −1 is sent as `255` (an 8-bit two's-complement value) so that the frame is always three plain bytes:

```python
# remote node: encode
input_payload = struct.pack('BBB', p2_dx, p2_dy, status_byte)    # p2_dx, p2_dy in {0, 1, 255}
msg = can.Message(arbitration_id=0x100, data=input_payload, is_extended_id=False)

# main node: decode
p2_x_raw, p2_y_raw, status_byte = struct.unpack('BBB', msg.data)
p2_dx = -1 if p2_x_raw == 255 else p2_x_raw
```

The status byte packs two flags: bit 0 means both controller switches are pressed (the "join" gesture in the lobby), and bit 1 means exactly one is pressed. The sender builds them so the two can never be set together.

**Telemetry frame (`0x200`).** A classic CAN frame carries at most 8 data bytes. One byte identifies the metric (1 to 8: CPU, RAM, disk, uptime, software version, connection, temperature, packet errors) and the other seven hold the value as text, truncated to 7 characters. The receiver keeps the latest value per metric and invalidates its cached status screen when one arrives.

**Priority.** CAN arbitration favours the lower ID, so if both message types want the bus at once, the input frame `0x100` wins over telemetry `0x200`.

## Reading the controller

Each node reads its joystick through the ADS1115, a 16-bit ADC on I²C, and its switches on GPIO. A stick counts as pushed only when the reading is more than 3000 counts from the centre value of 13350, which gives a dead zone that stops a resting stick from drifting the character:

```python
if y_val > JOY_CENTER + JOY_DEADZONE:   p2_dx = 255
elif y_val < JOY_CENTER - JOY_DEADZONE: p2_dx = 1
```

## The timing model

The main program is a single-threaded loop that ticks at 20 FPS, so one frame is 50 ms. It matches the 50 ms rate of the input frames, so on average one new input frame is available per game frame. All game timing is counted in frames rather than wall-clock time:

| Mechanism | Frames | At 20 FPS |
|---|---|---|
| A player moves one tile | 4 | 200 ms, so 5 tiles/s |
| A ghost moves one tile | 8 | 400 ms |
| Frightened-ghost power-up | 50 | 2.5 s |
| Name-entry navigation cooldown | 3 | 150 ms |

Each frame the loop polls player one's joystick, drains the CAN receive queue, advances the lobby timer, handles events, renders the current state, and then sleeps to the 20 FPS tick. The queue is drained without blocking:

```python
while True:
    msg = can_bus.recv(0.0)        # non-blocking
    if msg is None:
        break
    if msg.arbitration_id == 0x100:
        ...                        # decode input, move player 2
    elif msg.arbitration_id == 0x200:
        ...                        # store one telemetry metric
```

Draining the whole queue every frame means a burst of telemetry frames cannot back up and starve input handling.

## State machine and resilience

The application is an explicit state machine: `MAIN_MENU`, `NAME_INPUT`, `LOBBY_CHECK`, `PLAYING`, `GAMING_DATA`, `BOARD_STATS` and `EXPORT_DATA`. Both players enter their names through the same on-screen character grid, with player two's stick events arriving over CAN. In the lobby, player two confirms by pressing both switches. After a 1.5 s delay the session timer starts and the state changes to `PLAYING`.

The software is built to degrade gracefully when hardware is missing:

- Hardware imports are guarded, and a flag records whether the ADC initialised.
- If the CAN bus fails to open, the bus object is `None` and the program keeps running, with the menus and status screens still available, instead of crashing.
- Remote metrics default to "Offline" until frames arrive.
- On the main Pi, the connection check falls back to `vcan0` (a virtual CAN interface) if `can0` is down, which lets the software run on a development machine.

## Modules

| File | Responsibility |
|---|---|
| `main2.py` | Game loop, state machine, rendering, CAN receive, collisions, ghost AI |
| `secondnode.py` | Remote controller sampling and CAN transmit for input and metrics |
| `board_stats.py` | CPU, RAM, disk, uptime, software version, CAN link state, temperature, packet errors, latency estimate |
| `session_manager.py` | Session timing and persistent records in `gaming_data.json` |
| `export_manager.py` | USB discovery and JSON export |

The metrics come from the operating system: CPU, RAM and disk from psutil, temperature from `/sys/class/thermal`, and packet errors as the sum of the CAN interface's receive and transmit error and drop counters.

The session record holds the high score and its holder, the three most recent session lengths, total play time and the latest latency figures. The export finds the first writable drive under `/media/<user>/`, `/media/pi/` or `/media/`, writes game data and board metrics into one JSON file named `game_log_YYYY-MM-DD_HH-mm-ss.json`, and calls `os.sync()` so the data is flushed to the drive before it can be removed.

## Estimating latency

The main node estimates link latency from the spacing of incoming input frames. Frames are expected 50 ms apart, so any excess over that is treated as delay, and an exponential moving average smooths it:

$$
L_n = 0.8\,L_{n-1} + 0.2\,\max(0,\ \Delta t_n - 50\ \text{ms})
$$

where Δt is the time between two consecutive `0x100` frames. The result appears on the status screen and is stored as the session's transport delay.

## Requirements and how the design meets them

| Area | Requirement | Design and implementation |
|---|---|---|
| Display | 30 FPS target | Pygame loop on a 480 × 320 SPI display, ticking at 20 FPS to match the 50 ms input interval |
| CAN communication | Below 50 ms, no packet loss | Dedicated input frame every 50 ms, non-blocking receive that drains the queue each frame, and a CAN error and drop counter on the status screen |
| Controller response | Below 100 ms | Remote node samples and transmits every 50 ms, and the main node applies the input in the next game frame |
| ADC | At least 12-bit | 16-bit ADS1115 with a dead zone around the stick centre |
| Monitoring | Nine board metrics | CPU, RAM, disk, uptime, software version, link state, temperature, packet errors and latency, shown for both boards |
| Records | Persistent records and export | JSON session records and a timestamped export to USB |

## Team

This was a group project with Rohit Purushottam Sorte and Balabolu Kedarnath. Rohit took the hardware architecture and the circuit diagram, Kedarnath the technical requirements and, with me, the project plan. The case study received a grade of 1.0 on the German scale.
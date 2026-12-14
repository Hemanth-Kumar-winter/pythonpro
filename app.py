from __future__ import annotations
import hashlib, json, os, threading, time, uuid
from collections import defaultdict
from pathlib import Path
from typing import Dict, Set
from flask import Flask, send_from_directory
from flask_sock import Sock

BASE = Path(__file__).parent
STATIC_DIR = BASE / "static"

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")
sock = Sock(app)

# Demo relay: keeps no plaintext and does not persist message bodies.
rooms: Dict[str, Set] = defaultdict(set)
rooms_lock = threading.Lock()
ledger_lock = threading.Lock()
ledger_path = BASE / "demo_ledger.jsonl"
last_hash = "0" * 64


def ledger_event(event: str, details: dict):
    """Small local tamper-evident demo log; not a Hyperledger Fabric deployment."""
    global last_hash
    with ledger_lock:
        record = {
            "time": int(time.time()),
            "event": event,
            "details": details,
            "previous_hash": last_hash,
        }
        encoded = json.dumps(record, sort_keys=True, separators=(",", ":")).encode()
        last_hash = hashlib.sha256(encoded).hexdigest()
        record["hash"] = last_hash
        with ledger_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(record, separators=(",", ":")) + "\n")


@app.get("/")
def home():
    return send_from_directory(STATIC_DIR, "index.html")


@app.get("/styles.css")
def root_styles():
    return send_from_directory(STATIC_DIR, "styles.css")


@app.get("/app.js")
def root_js():
    return send_from_directory(STATIC_DIR, "app.js")


@sock.route("/ws/<room_id>/<device_id>")
def websocket_endpoint(ws, room_id: str, device_id: str):
    with rooms_lock:
        rooms[room_id].add(ws)
    ledger_event("device_connected", {"room": room_id, "device": device_id[:12]})
    try:
        while True:
            raw = ws.receive()
            if raw is None:
                break
            try:
                packet = json.loads(raw)
            except json.JSONDecodeError:
                continue

            # Only ciphertext packets are relayed. Never log or store payload content.
            if packet.get("type") == "message":
                # Educational onion-routing simulation:
                # the same encrypted payload passes through three logical relay
                # stages. Each stage receives only the opaque packet and a
                # one-time route label; this is NOT a real Tor network.
                route = [
                    {"hop": 1, "name": "Entry relay", "route_tag": uuid.uuid4().hex[:8]},
                    {"hop": 2, "name": "Middle relay", "route_tag": uuid.uuid4().hex[:8]},
                    {"hop": 3, "name": "Exit relay", "route_tag": uuid.uuid4().hex[:8]},
                ]
                for _stage in route:
                    time.sleep(0.12)
                    # Deliberately do not log message content or route tags.

                packet["route_demo"] = {
                    "simulated": True,
                    "hops": [stage["name"] for stage in route],
                    "note": "Educational relay simulation; not Tor or anonymity protection.",
                }
                relayed = json.dumps(packet, separators=(",", ":"))
                with rooms_lock:
                    peers = [peer for peer in rooms[room_id] if peer is not ws]
                for peer in peers:
                    try:
                        peer.send(relayed)
                    except Exception:
                        with rooms_lock:
                            rooms[room_id].discard(peer)

            elif packet.get("type") == "ledger_event":
                ledger_event(
                    packet.get("event", "client_event"),
                    {
                        "room": room_id,
                        "device": device_id[:12],
                        "commitment": packet.get("commitment", "")[:128],
                    },
                )
    except Exception:
        pass
    finally:
        with rooms_lock:
            rooms[room_id].discard(ws)
            if not rooms[room_id]:
                rooms.pop(room_id, None)
        ledger_event("device_disconnected", {"room": room_id, "device": device_id[:12]})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=False)

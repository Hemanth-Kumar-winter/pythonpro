# GhostChain — Private Messaging Prototype

A beginner-friendly two-device messaging demo based on the supplied GhostChain presentation and abstract.

## Run on Windows
1. Install Python 3.10+.
2. Extract this folder.
3. Double-click `run_windows.bat`, or run:
   ```powershell
   py -m pip install -r requirements.txt
   py app.py
   ```
   (Or run via Flask CLI: `py -m flask --app app run --host 0.0.0.0 --port 8000`)
4. Open `http://127.0.0.1:8000` in two separate browser tabs/windows.
5. Choose **My Device** in one tab and **Other Device** in the other. Use the same room name and shared demo passphrase.
6. For a second physical device on the same Wi-Fi, open `http://YOUR_COMPUTER_LAN_IP:8000` on that device. For browser encryption on another device, configure HTTPS; do not expose this demo directly to the public internet.

## What works
- Two separate browser sessions can chat through the Python Flask relay.
- Browser-side AES-GCM encryption and decryption using Web Crypto.
- A three-stage **simulated relay route** (Entry → Middle → Exit) is shown as a learning demonstration.
- Optional message expiry and read-once display behavior.
- A local hash-chained demo event log for connection and integrity events.
- Plain-language white interface designed for non-technical users.

## Important prototype boundaries
- The three relay stages are simulated inside one Python server. This is **not Tor**, does not use separate relay machines, does not create onion-encrypted layers, and does not provide anonymity or traffic-analysis resistance.
- The shared passphrase is a demonstration key-establishment method, not verified identity/key exchange. Anyone who knows it can decrypt messages.
- Web Crypto requires a secure context: `localhost` is accepted; for another device on a LAN, use HTTPS.
- The local JSONL hash chain is an illustrative tamper-evident log, not a Hyperledger Fabric network.
- No PostgreSQL, real Tor routing, audited identity verification, forward secrecy, or formal security review is included.
- Expiry is best-effort and cannot remove screenshots, backups, or copies outside this app.

This project is for demonstration and learning, not production-secure communication.


## Opening the interface
You can double-click `static/index.html` to preview the styling. For actual messaging,
encryption and relay simulation, start `run_windows.bat` and open
`http://127.0.0.1:8000` instead. The chat server cannot run from a `file://` page.


## If Windows says `'py' or 'python' is not recognized`
Install Python 3.11+ from https://www.python.org/downloads/windows/.
During setup, enable **Add python.exe to PATH**. Reopen the terminal and run
`run_windows.bat` again. The launcher checks `python`, `py`, and `python3`.

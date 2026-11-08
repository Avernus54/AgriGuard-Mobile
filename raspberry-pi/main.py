import os
import time
import cv2
import uuid
import sqlite3
import requests
import board
import busio
import digitalio
import adafruit_rfm9x
import threading

from datetime import datetime, timezone
from picamera2 import Picamera2
from ultralytics import YOLO
import servo_control


# =====================================================
# AGRIGUARD CONFIGURATION
# =====================================================

MODEL_PATH = os.path.expanduser("~/final/models/my_model.pt")
DB_PATH = os.path.expanduser("~/agriguard_offline.db")

DEVICE_ID = "RASPI_01"
MODEL_NAME = "YOLOv8"
EXPECTED_LORA_NODES = {"NODE_01"}

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "")
SUPABASE_READY = bool(SUPABASE_URL and SUPABASE_KEY)

if SUPABASE_READY:
    CONTROL_URL = (
        f"{SUPABASE_URL}/rest/v1/bird_repellent_control"
        "?id=eq.1&select=manual_active"
    )
    BIRD_URL = f"{SUPABASE_URL}/rest/v1/bird_activity?on_conflict=event_id"
    SOIL_URL = f"{SUPABASE_URL}/rest/v1/soil_moisture?on_conflict=event_id"
    LORA_STATUS_URL = f"{SUPABASE_URL}/rest/v1/lora_module_status?id=eq.1"
else:
    CONTROL_URL = None
    BIRD_URL = None
    SOIL_URL = None
    LORA_STATUS_URL = None


# =====================================================
# CAMERA / YOLO SETTINGS
# =====================================================

CAMERA_WIDTH = 1920
CAMERA_HEIGHT = 1080
CONFIDENCE = 0.20
IMAGE_SIZE = 640
BIRD_CLASS_NAMES = {"bird"}


# =====================================================
# SYSTEM TIMING
# =====================================================

CONTROL_POLL_INTERVAL = 5.0
BIRD_COOLDOWN = 2.0
DETECTION_LOG_COOLDOWN = 30.0
SYNC_INTERVAL = 30.0
SYNC_BATCH_SIZE = 20

# LoRa packets are expected about every 10 seconds.
LORA_RECEIVE_TIMEOUT = 0.5
LORA_HEARTBEAT_TIMEOUT = 30.0
LORA_STATUS_PUBLISH_INTERVAL = 5.0


# =====================================================
# SHARED LORA HEARTBEAT STATE
# =====================================================

lora_state_lock = threading.Lock()
lora_last_seen = {}  # node_id -> Unix timestamp of last valid packet
lora_stop_event = threading.Event()


# =====================================================
# TIMESTAMP
# =====================================================

def current_timestamp():
    return datetime.now(timezone.utc).isoformat()


def timestamp_from_epoch(epoch_seconds):
    return datetime.fromtimestamp(epoch_seconds, timezone.utc).isoformat()


# =====================================================
# LORA CONFIGURATION
# Raspberry Pi wiring remains unchanged:
# SCK GPIO11, MISO GPIO9, MOSI GPIO10, CS GPIO22, RESET GPIO25
# =====================================================

def initialize_lora():
    print("Initializing LoRa receiver...")

    spi = busio.SPI(board.SCK, MOSI=board.MOSI, MISO=board.MISO)
    cs = digitalio.DigitalInOut(board.D22)
    reset = digitalio.DigitalInOut(board.D25)

    radio = adafruit_rfm9x.RFM9x(
        spi,
        cs,
        reset,
        433.0,
        baudrate=1000000,
    )

    radio.spreading_factor = 7
    radio.signal_bandwidth = 125000
    radio.coding_rate = 5
    radio.preamble_length = 8
    radio.sync_word = 0x12
    radio.enable_crc = True

    print("LoRa initialized successfully!")
    print("Frequency: 433 MHz | SF7 | BW125kHz | CR4/5 | Sync 0x12")
    return radio


# =====================================================
# LOCAL SQLITE DATABASE
# =====================================================

def initialize_database():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    try:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA synchronous=FULL")

        conn.execute("""
            CREATE TABLE IF NOT EXISTS bird_detections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT UNIQUE NOT NULL,
                device_id TEXT NOT NULL,
                confidence REAL NOT NULL,
                model_name TEXT NOT NULL,
                detected_at TEXT NOT NULL,
                synced INTEGER DEFAULT 0
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS soil_readings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT UNIQUE NOT NULL,
                device_id TEXT NOT NULL,
                packet_number INTEGER,
                raw_adc INTEGER NOT NULL,
                moisture_level REAL NOT NULL,
                ts TEXT NOT NULL,
                synced INTEGER DEFAULT 0
            )
        """)

        # Migrate an older soil_readings table without deleting its records.
        columns = {
            row[1] for row in conn.execute("PRAGMA table_info(soil_readings)").fetchall()
        }
        if "packet_number" not in columns:
            conn.execute("ALTER TABLE soil_readings ADD COLUMN packet_number INTEGER")
            print("SQLite migration: added soil_readings.packet_number")

        conn.commit()
    finally:
        conn.close()

    print("SQLite database initialized!")


# =====================================================
# SUPABASE SESSION
# Uses the Supabase publishable/anon key in the apikey header.
# =====================================================

def create_session():
    session = requests.Session()
    if SUPABASE_READY:
        session.headers.update({
            "apikey": SUPABASE_KEY,
            "Content-Type": "application/json",
            "Prefer": "resolution=ignore-duplicates,return=minimal",
        })
    return session


# =====================================================
# SAVE BIRD DETECTION LOCALLY
# =====================================================

def save_bird_detection(confidence):
    event_id = str(uuid.uuid4())
    conn = sqlite3.connect(DB_PATH, timeout=10)
    try:
        conn.execute("""
            INSERT INTO bird_detections (
                event_id, device_id, confidence, model_name, detected_at, synced
            ) VALUES (?, ?, ?, ?, ?, 0)
        """, (
            event_id,
            DEVICE_ID,
            float(confidence),
            MODEL_NAME,
            current_timestamp(),
        ))
        conn.commit()
    finally:
        conn.close()

    print("BIRD DETECTION SAVED LOCALLY!")
    print("Event ID:", event_id)
    print("Confidence:", round(confidence, 4))


# =====================================================
# SAVE SOIL MOISTURE LOCALLY
# =====================================================

def save_soil_reading(node_id, packet_number, raw_adc, moisture):
    event_id = str(uuid.uuid4())
    timestamp = current_timestamp()
    conn = sqlite3.connect(DB_PATH, timeout=10)
    try:
        conn.execute("""
            INSERT INTO soil_readings (
                event_id, device_id, packet_number, raw_adc,
                moisture_level, ts, synced
            ) VALUES (?, ?, ?, ?, ?, ?, 0)
        """, (
            event_id,
            node_id,
            packet_number,
            raw_adc,
            moisture,
            timestamp,
        ))
        conn.commit()
    finally:
        conn.close()

    print("\nSOIL DATA SAVED LOCALLY!")
    print("Node:", node_id)
    print("Packet:", packet_number)
    print("Raw ADC:", raw_adc)
    print("Moisture:", moisture, "%")
    print("Timestamp:", timestamp)


# =====================================================
# LORA PACKET VALIDATION AND RECEIVER THREAD
# Expected payload: AG1,NODE_01,5,3023,9
# RadioHead packet header: TO, FROM, ID, FLAGS (first 4 bytes)
# =====================================================

def process_lora_packet(packet, radio):
    if packet is None:
        return

    if len(packet) < 5:
        print("Invalid LoRa packet: too short")
        return

    payload = bytes(packet[4:])
    message = payload.decode("ascii").strip()

    print("\nLORA PACKET RECEIVED!")
    print("Data:", message)
    print("RSSI:", radio.last_rssi, "dBm")

    parts = message.split(",")
    if len(parts) != 5:
        print("Invalid packet format!")
        return

    version, node_id = parts[0], parts[1]

    try:
        packet_number = int(parts[2])
        raw_adc = int(parts[3])
        moisture = float(parts[4])
    except ValueError:
        print("Invalid numeric data in LoRa packet!")
        return

    if version != "AG1":
        print("Unknown LoRa protocol:", version)
        return

    if node_id not in EXPECTED_LORA_NODES:
        print("Invalid node ID:", node_id)
        print("Expected one of:", sorted(EXPECTED_LORA_NODES))
        return

    if packet_number < 1:
        print("Invalid packet number!")
        return

    if not 0 <= raw_adc <= 4095:
        print("Invalid ADC value!")
        return

    if not 0 <= moisture <= 100:
        print("Invalid moisture percentage!")
        return

    # Only a valid packet refreshes the heartbeat.
    with lora_state_lock:
        lora_last_seen[node_id] = time.time()

    save_soil_reading(node_id, packet_number, raw_adc, moisture)


def lora_receiver_worker(radio):
    print("[LORA] Dedicated receiver thread started.")

    while not lora_stop_event.is_set():
        try:
            packet = radio.receive(
                timeout=LORA_RECEIVE_TIMEOUT,
                with_header=True,
            )
            if packet is not None:
                process_lora_packet(packet, radio)
        except (ValueError, UnicodeDecodeError) as exc:
            print("Invalid LoRa data:", exc)
        except Exception as exc:
            if not lora_stop_event.is_set():
                print("LoRa receiver error:", exc)
                time.sleep(1)

    print("[LORA] Receiver thread stopped.")


# =====================================================
# PUBLISH LORA HEARTBEAT TO SUPABASE
# Table required: lora_module_status
# Row required: id = 1
# Columns: id, is_active, last_heartbeat, updated_at
# =====================================================

def publish_lora_status(session, is_active, last_heartbeat_epoch=None):
    if not SUPABASE_READY:
        return False

    payload = {
        "is_active": bool(is_active),
        "updated_at": current_timestamp(),
    }

    # Refresh last_heartbeat only when a valid ESP32 packet was received.
    if is_active and last_heartbeat_epoch is not None:
        payload["last_heartbeat"] = timestamp_from_epoch(last_heartbeat_epoch)

    try:
        response = session.patch(
            LORA_STATUS_URL,
            json=payload,
            timeout=5,
        )
        response.raise_for_status()
        print("[SUPABASE] LoRa module status:", "ACTIVE" if is_active else "INACTIVE")
        return True
    except requests.RequestException as exc:
        print("[SUPABASE] LoRa heartbeat update failed:", exc)
        if getattr(exc, "response", None) is not None:
            print("[SUPABASE] Response:", exc.response.text[:500])
        return False


def lora_status_publisher_worker():
    # Use a separate requests session in this thread.
    session = create_session()
    last_published_active = None
    last_published_heartbeat = 0.0

    try:
        while not lora_stop_event.wait(LORA_STATUS_PUBLISH_INTERVAL):
            now = time.time()
            with lora_state_lock:
                latest_seen = max(lora_last_seen.values()) if lora_last_seen else None

            is_active = (
                latest_seen is not None
                and (now - latest_seen) <= LORA_HEARTBEAT_TIMEOUT
            )

            # Publish on state change, or periodically refresh the cloud timestamp
            # while valid ESP32 packets continue to arrive.
            heartbeat_due = (
                is_active
                and latest_seen is not None
                and latest_seen > last_published_heartbeat
            )
            state_changed = is_active != last_published_active

            if state_changed or heartbeat_due:
                if publish_lora_status(
                    session,
                    is_active,
                    latest_seen if is_active else None,
                ):
                    last_published_active = is_active
                    if is_active and latest_seen is not None:
                        last_published_heartbeat = latest_seen
    finally:
        session.close()


# =====================================================
# SUPABASE MANUAL CONTROL
# =====================================================

def read_manual_state(session):
    response = session.get(CONTROL_URL, timeout=3)
    response.raise_for_status()
    rows = response.json()

    if not rows:
        raise RuntimeError("Control row id=1 not found.")

    return bool(rows[0]["manual_active"])


# =====================================================
# SYNC LOCAL DATABASE TO SUPABASE
# =====================================================

def sync_table(session, local_table, cloud_url):
    # Only these two internal table names are passed to this function.
    if local_table not in {"bird_detections", "soil_readings"}:
        raise ValueError("Unsupported local table")

    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        records = conn.execute(
            f"""
            SELECT * FROM {local_table}
            WHERE synced = 0
            ORDER BY id ASC
            LIMIT ?
            """,
            (SYNC_BATCH_SIZE,),
        ).fetchall()
    finally:
        conn.close()

    if not records:
        return

    uploaded = 0

    for record in records:
        if local_table == "bird_detections":
            data = {
                "event_id": record["event_id"],
                "device_id": record["device_id"],
                "confidence": record["confidence"],
                "model_name": record["model_name"],
                "detected_at": record["detected_at"],
            }
        else:
            data = {
                "event_id": record["event_id"],
                "device_id": record["device_id"],
                "moisture_level": record["moisture_level"],
                "ts": record["ts"],
            }

        try:
            response = session.post(cloud_url, json=data, timeout=5)
            response.raise_for_status()

            conn = sqlite3.connect(DB_PATH, timeout=10)
            try:
                conn.execute(
                    f"UPDATE {local_table} SET synced = 1 WHERE event_id = ?",
                    (record["event_id"],),
                )
                conn.commit()
            finally:
                conn.close()

            uploaded += 1
        except requests.RequestException as exc:
            print("SYNC FAILED:", exc)
            if getattr(exc, "response", None) is not None:
                print("SYNC RESPONSE:", exc.response.text[:500])
            print("Record retained locally.")
            break

    if uploaded:
        print(f"{local_table}: {uploaded} records synchronized.")


def sync_all_data(session):
    if not SUPABASE_READY:
        return

    sync_table(session, "bird_detections", BIRD_URL)
    sync_table(session, "soil_readings", SOIL_URL)


# =====================================================
# PENDING RECORD COUNTS
# =====================================================

def show_pending_records():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    try:
        birds = conn.execute(
            "SELECT COUNT(*) FROM bird_detections WHERE synced = 0"
        ).fetchone()[0]
        soil = conn.execute(
            "SELECT COUNT(*) FROM soil_readings WHERE synced = 0"
        ).fetchone()[0]
    finally:
        conn.close()

    print("Pending bird records:", birds)
    print("Pending soil records:", soil)


# =====================================================
# YOLO BIRD DETECTION
# =====================================================

def get_bird_confidence(results):
    confidences = []

    for result in results:
        if result.boxes is None:
            continue

        for box in result.boxes:
            confidence = float(box.conf[0])
            class_id = int(box.cls[0])
            class_name = str(result.names[class_id]).strip().lower()

            if confidence >= CONFIDENCE and class_name in BIRD_CLASS_NAMES:
                confidences.append(confidence)

    return max(confidences) if confidences else None


# =====================================================
# MAIN PROGRAM
# =====================================================

def main():
    if not os.path.isfile(MODEL_PATH):
        raise FileNotFoundError(MODEL_PATH)

    print("================================")
    print("       AGRIGUARD SYSTEM")
    print("================================")

    initialize_database()

    print("Loading YOLO model...")
    model = YOLO(MODEL_PATH)
    print("Model classes:", model.names)

    session = create_session()
    radio = None
    camera = None
    servo_initialized = False
    receiver_thread = None
    heartbeat_thread = None

    try:
        # Initialize LoRa
        try:
            radio = initialize_lora()
        except Exception as exc:
            print("LORA INITIALIZATION ERROR:", exc)
            print("Bird detection will continue without LoRa.")

        # Initialize camera
        print("Initializing IMX519 camera...")
        camera = Picamera2()
        camera_config = camera.create_preview_configuration(
            main={
                "size": (CAMERA_WIDTH, CAMERA_HEIGHT),
                "format": "RGB888",
            },
            buffer_count=4,
        )
        camera.configure(camera_config)

        # Initialize servos
        print("Initializing servo...")
        servo_control.initialize()
        servo_initialized = True

        # Start dedicated LoRa receiver and heartbeat publisher threads.
        lora_stop_event.clear()
        if radio is not None:
            receiver_thread = threading.Thread(
                target=lora_receiver_worker,
                args=(radio,),
                daemon=True,
                name="LoRaReceiver",
            )
            receiver_thread.start()

            heartbeat_thread = threading.Thread(
                target=lora_status_publisher_worker,
                daemon=True,
                name="LoRaHeartbeatPublisher",
            )
            heartbeat_thread.start()
        elif SUPABASE_READY:
            # Mark the module inactive if the Raspberry Pi cannot initialize its radio.
            publish_lora_status(session, False)

        manual_active = False
        last_poll = 0.0
        last_bird_trigger = 0.0
        last_detection_log = 0.0
        last_sync = 0.0
        last_error_print = 0.0

        print("Starting camera...")
        camera.start()
        time.sleep(2)

        print("Camera resolution:", CAMERA_WIDTH, "x", CAMERA_HEIGHT)
        print("AGRIGUARD IS RUNNING!")
        print("Bird detection: ENABLED")
        print("LoRa receiver:", "ENABLED" if radio else "DISABLED")
        print("LoRa heartbeat timeout:", LORA_HEARTBEAT_TIMEOUT, "seconds")
        print("Offline storage: ENABLED")
        print("Automatic sync: ENABLED")
        print("Supabase:", "CONNECTED CONFIGURED" if SUPABASE_READY else "NOT CONFIGURED")

        while True:
            now = time.monotonic()

            # SUPABASE MANUAL CONTROL
            if SUPABASE_READY and now - last_poll >= CONTROL_POLL_INTERVAL:
                last_poll = now
                try:
                    new_state = read_manual_state(session)
                    if new_state != manual_active:
                        manual_active = new_state
                        servo_control.set_manual(manual_active)
                        print("Manual control:", "ON" if manual_active else "OFF")
                except requests.RequestException as exc:
                    if now - last_error_print >= 30:
                        print("Manual control offline:", exc)
                        last_error_print = now
                except (ValueError, KeyError, RuntimeError) as exc:
                    print("Manual control error:", exc)

            # CAMERA CAPTURE
            rgb_frame = camera.capture_array()
            frame = cv2.cvtColor(rgb_frame, cv2.COLOR_RGB2BGR)

            # YOLO DETECTION
            results = model.predict(
                source=frame,
                imgsz=IMAGE_SIZE,
                conf=CONFIDENCE,
                verbose=False,
            )
            bird_confidence = get_bird_confidence(results)
            now = time.monotonic()

            if bird_confidence is not None:
                if now - last_bird_trigger >= BIRD_COOLDOWN:
                    print("\nBIRD DETECTED!")
                    servo_control.bird_detected()
                    last_bird_trigger = now

                if now - last_detection_log >= DETECTION_LOG_COOLDOWN:
                    save_bird_detection(bird_confidence)
                    last_detection_log = now

            # AUTOMATIC SYNCHRONIZATION
            now = time.monotonic()
            if now - last_sync >= SYNC_INTERVAL:
                last_sync = now
                if SUPABASE_READY:
                    sync_all_data(session)
                show_pending_records()

    finally:
        print("\nStopping AGRIGUARD...")
        lora_stop_event.set()

        if receiver_thread is not None:
            receiver_thread.join(timeout=2)
        if heartbeat_thread is not None:
            heartbeat_thread.join(timeout=2)

        # Mark LoRa inactive on a normal shutdown when Supabase is reachable.
        if SUPABASE_READY:
            publish_lora_status(session, False)

        if camera is not None:
            try:
                camera.stop()
                camera.close()
            except Exception as exc:
                print("Camera cleanup error:", exc)

        session.close()

        if servo_initialized:
            servo_control.shutdown()

        print("AGRIGUARD stopped safely.")


# =====================================================
# PROGRAM ENTRY POINT
# =====================================================

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nAGRIGUARD STOPPED BY USER.")
    except Exception as exc:
        print("AGRIGUARD ERROR:", exc)
        raise

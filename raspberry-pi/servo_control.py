
from gpiozero import AngularServo
from gpiozero.pins.lgpio import LGPIOFactory
from time import sleep
from threading import Thread, Lock

# Servo signal pins — LoRa pins are unchanged
SERVO1_PIN = 23
SERVO2_PIN = 24

# Servo movement settings
MIN_ANGLE = 0
MAX_ANGLE = 180
CENTER_ANGLE = 90

STEP = 5
STEP_DELAY = 0.01
SWEEP_CYCLES = 3

factory = None
servo1 = None
servo2 = None

manual_active = False
initialized = False
movement_lock = Lock()
movement_thread = None


def initialize():
    global factory, servo1, servo2, initialized

    try:
        factory = LGPIOFactory()

        servo1 = AngularServo(
            SERVO1_PIN,
            min_angle=MIN_ANGLE,
            max_angle=MAX_ANGLE,
            min_pulse_width=0.0005,
            max_pulse_width=0.0025,
            pin_factory=factory
        )

        servo2 = AngularServo(
            SERVO2_PIN,
            min_angle=MIN_ANGLE,
            max_angle=MAX_ANGLE,
            min_pulse_width=0.0005,
            max_pulse_width=0.0025,
            pin_factory=factory
        )

        servo1.angle = CENTER_ANGLE
        servo2.angle = CENTER_ANGLE

        sleep(1)
        initialized = True

        print("Servo system initialized.")
        print("Servo 1: GPIO 23")
        print("Servo 2: GPIO 24")

    except Exception as e:
        print(f"Servo initialization error: {e}")
        shutdown()


def move_both(angle):
    if not initialized:
        return

    servo1.angle = angle
    servo2.angle = angle


def sweep():
    global manual_active

    try:
        for cycle in range(SWEEP_CYCLES):
            if manual_active:
                break

            # Move from 0 to 180 degrees
            for angle in range(MIN_ANGLE, MAX_ANGLE + 1, STEP):
                if manual_active:
                    return

                move_both(angle)
                sleep(STEP_DELAY)

            # Move from 180 back to 0 degrees
            for angle in range(MAX_ANGLE, MIN_ANGLE - 1, -STEP):
                if manual_active:
                    return

                move_both(angle)
                sleep(STEP_DELAY)

        move_both(CENTER_ANGLE)
        print("Servo sweep completed.")

    finally:
        with movement_lock:
            manual_active = False


def bird_detected():
    global movement_thread

    if not initialized:
        return

    with movement_lock:
        if manual_active:
            return

        movement_thread = Thread(target=sweep, daemon=True)
        movement_thread.start()


def set_manual(state):
    global manual_active

    if not initialized:
        return

    manual_active = bool(state)

    if manual_active:
        move_both(CENTER_ANGLE)
        print("Manual servo mode enabled.")
    else:
        print("Manual servo mode disabled.")


def shutdown():
    global initialized, servo1, servo2, factory

    initialized = False

    try:
        if servo1:
            servo1.close()

        if servo2:
            servo2.close()

        if factory:
            factory.close()

    except Exception as e:
        print(f"Servo shutdown error: {e}")

    servo1 = None
    servo2 = None
    factory = None

    print("Servo system stopped.")

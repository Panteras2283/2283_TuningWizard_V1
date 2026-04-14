# FRC Tuning Wizard

A browser-based, step-by-step wizard for tuning and visualizing FRC motion control systems — PID, Motion Magic, and Smart Motion — with live NetworkTables 4 feedback. No installation, no build step, no internet required at competition.

> Built by Team 2283. Designed as a beginner-friendly alternative to SysID for teams that want guided live tuning rather than automated characterization.

---

## Table of Contents

- [What It Does](#what-it-does)
- [Supported Controllers](#supported-controllers)
- [Quick Start](#quick-start)
- [Offline Setup for Competition](#offline-setup-for-competition)
- [The Wizard — Step by Step](#the-wizard--step-by-step)
  - [Step 0 — Welcome](#step-0--welcome)
  - [Step 1 — Connect](#step-1--connect)
  - [Step 2 — System Setup](#step-2--system-setup)
  - [Step 3 — NT Mapping](#step-3--nt-mapping)
  - [Step 4 — Open Loop Test](#step-4--open-loop-test)
  - [Step 5 — Feed Forward Tuning](#step-5--feed-forward-tuning)
  - [Step 6 — PID Tuning](#step-6--pid-tuning)
  - [Step 7 — Motion Profile](#step-7--motion-profile)
  - [Step 8 — Export](#step-8--export)
- [Robot Code Integration](#robot-code-integration)
  - [Phoenix 6 (TalonFX)](#phoenix-6-talonfx)
  - [Phoenix 5 (TalonSRX / older TalonFX)](#phoenix-5-talonsrx--older-talonfx)
  - [REV SparkMAX / SparkFlex](#rev-sparkmax--sparkflex)
  - [WPILib PIDController](#wpilib-pidcontroller)
- [NetworkTables Topic Structure](#networktables-topic-structure)
- [Understanding the Gains](#understanding-the-gains)
  - [Feed Forward Gains](#feed-forward-gains)
  - [PID Gains](#pid-gains)
  - [Motion Profile Parameters](#motion-profile-parameters)
- [Reading the Charts](#reading-the-charts)
- [Troubleshooting](#troubleshooting)
- [Known Limitations](#known-limitations)
- [File Structure](#file-structure)

---

## What It Does

The FRC Tuning Wizard connects to your robot via **NetworkTables 4** and provides:

- **Real-time charts** — Setpoint, Measurement, Motor Output, and Error plotted on a live rolling window (5 / 10 / 30 second views)
- **Guided tuning workflow** — nine sequential steps walk you from a safety check through feed-forward, PID, and motion profile tuning
- **Live gain sliders** — changes are published to the robot instantly so you can see the effect on the chart without redeploying code
- **Step response tests** — one-click step response with automatic overshoot and steady-state error analysis
- **Code export** — copy-paste ready Java and C++ constants for every supported controller, plus JSON save/load for your configuration

Everything runs as static HTML files — just open `index.html` in any modern browser.

---

## Supported Controllers

| Controller | Position PID | Velocity PID | Motion Profile |
|---|---|---|---|
| CTRE Phoenix 6 (TalonFX — Falcon 500, Kraken X60) | ✅ | ✅ | ✅ Motion Magic (trapezoidal + S-curve jerk) |
| CTRE Phoenix 5 (TalonSRX, older TalonFX) | ✅ | ✅ | ✅ Motion Magic |
| REV SparkMAX / SparkFlex (NEO, NEO 550, Vortex) | ✅ | ✅ | ✅ Smart Motion |
| WPILib PIDController | ✅ | ✅ | ❌ |

**Robot code requirement:** WPILib 2023 or later (NT4 is required). CTRE Phoenix 5/6 and REV libraries must also be 2023+ for NT4 compatibility.

---

## Quick Start

1. **Clone or download** this repository to your laptop.
2. **Open `index.html`** in Chrome, Edge, or Firefox. No web server needed.
3. Add the [required robot code](#robot-code-integration) to your project and deploy it.
4. Connect your laptop to the **robot's radio** (or Ethernet directly to the roboRIO).
5. Follow the wizard from Step 0 through Step 8.

> **Tip:** Bookmark or pin `index.html` in your browser so it's one click away at competition.

---

## Offline Setup for Competition

At competition, your pit laptop is on the robot's network — not the internet. The wizard is fully offline-capable **except for Chart.js**, which is loaded from a CDN by default.

**To make the tool fully offline:**

1. Download Chart.js from: `https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js`
2. Save it as `js/chart.min.js` inside this project folder.
3. Open `index.html` in a text editor and replace this line:
   ```html
   <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
   ```
   with:
   ```html
   <script src="js/chart.min.js"></script>
   ```

The NT4 connection (the critical part) already uses a custom built-in msgpack implementation and requires no internet connection.

---

## The Wizard — Step by Step

The wizard panel is on the **left side** of the screen. The **right side** always shows the live charts regardless of which step you are on, so you can watch the robot respond in real time as you tune.

You can navigate between steps you have already visited using the sidebar. Steps that require a robot connection (Steps 4–7) are locked until you connect in Step 1.

---

### Step 0 — Welcome

A safety checklist that must be fully completed before the wizard allows you to proceed. All five items must be checked:

- Robot is secured on blocks or safely elevated
- Area around the robot is clear
- Driver Station is connected (for emergency disable)
- A team member is ready to press Spacebar to disable at any time
- Robot code is deployed and running with NT4 enabled

> **Do not skip this step.** You will be commanding motors to move during tuning. Someone must always be ready to disable the robot immediately.

---

### Step 1 — Connect

Enter your team number and click **Connect**. The wizard automatically calculates the robot IP address using the FRC formula:

```
Team 2283 → 10.22.83.2
Team 254  → 10.2.54.2
Team 9    → 10.0.9.2
Team 9999 → 10.99.99.2
```

**Options:**

| Option | When to use |
|---|---|
| Team number (default) | Normal use — laptop connected to robot's radio |
| Manual IP override | Robot on a static IP or custom network |
| Simulation mode | Testing with WPILib simulation on `localhost` |

Once connected, the header turns green and displays the robot IP. The connected panel shows all NT4 topics currently being published by the robot — useful to verify your robot code is running.

**Reconnection is automatic.** If the connection drops (e.g., robot reboots), the wizard retries with exponential backoff (500 ms → 1 s → 2 s … up to 30 s).

---

### Step 2 — System Setup

Select your mechanism type and motor controller. This determines which gains are shown in later steps and what code is generated in the export.

**Mechanism types:**

| Type | Notes |
|---|---|
| Flywheel / Shooter | Velocity control only; no gravity compensation needed |
| Arm / Wrist | Position control; gravity compensation (kG) available for Phoenix 6 |
| Elevator / Lift | Position control; gravity compensation (kG, constant) available for Phoenix 6 |
| Drive | Typically velocity control for individual wheels |
| Other | Generic — all gains shown |

**Control mode options depend on your controller:**

| Controller | Available modes |
|---|---|
| Phoenix 6 | Position PID, Velocity PID, Motion Magic |
| Phoenix 5 | Position PID, Velocity PID, Motion Magic |
| SparkMAX | Position PID, Velocity PID, Smart Motion |
| WPILib | Position PID, Velocity PID |

Your selections are saved to `localStorage` and restored when you reopen the tool.

---

### Step 3 — NT Mapping

Configure which NetworkTables topics the wizard will read from (and write to) your robot.

**Default prefix:** `/TuningWizard/`

**Default topic keys** (relative to the prefix):

| Channel | Full topic name | Direction | Description |
|---|---|---|---|
| `measurement` | `/TuningWizard/measurement` | Robot → Wizard | Encoder position or velocity |
| `setpoint` | `/TuningWizard/setpoint` | Both | Current target; wizard can write this |
| `output` | `/TuningWizard/output` | Robot → Wizard | Raw motor output (−1.0 to 1.0) |
| `error` | `/TuningWizard/error` | Robot → Wizard | Setpoint − Measurement (optional) |

You can change any of these to match what your existing robot code already publishes. For example, if your robot already publishes `/SmartDashboard/Arm/position`, you can set the prefix to `/SmartDashboard/Arm/` and the measurement key to `position`.

A green dot (🟢) next to each topic means the robot is publishing it. An empty square (⬛) means it is not yet visible — usually because the robot is not running or the topic name is wrong.

This step also shows **sample robot code** (Java and C++) showing exactly what to add to your robot project to publish the required topics.

When you click **Subscribe & Continue**, the wizard subscribes to your configured prefix at 50 Hz and begins publishing gain topics.

---

### Step 4 — Open Loop Test

> **Robot must be enabled for this step.**

Drive the motor without any closed-loop control to verify:
1. The motor moves in the correct direction at positive output
2. The maximum velocity of your mechanism

**How to use the slider:**
- Start at a low value (10–25%) and slowly increase
- Watch the Measurement chart — the value should increase as output increases
- If Measurement goes *negative* when output is *positive*, the motor is inverted — click "Reversed"
- At ~75% output, record the peak measurement value as your max velocity (or click **Capture from chart**)

**Why this matters:** Max velocity is used in Step 5 to calculate your feed-forward gain automatically. If your motor is inverted, the wizard tells you which line of code to add.

> Always return the slider to 0% and stop before clicking Continue.

---

### Step 5 — Feed Forward Tuning

Feed-forward (FF) pre-compensates for the physics of your mechanism before the PID loop even runs. Tuning FF first makes PID tuning much easier because PID only needs to correct small residual errors instead of doing all the work.

#### kS — Static Friction

The minimum motor output needed to overcome friction and start moving from rest.

**Guided test:**
1. Make sure the robot is enabled
2. Slowly drag the "Test Output" slider up from 0%
3. Watch the mechanism — the moment it *just barely* starts to move, stop and click **Record as kS**
4. The value is automatically scaled (for Phoenix 6, it's converted to volts)

A typical kS value is in the range of 3–15% output (0.36–1.8 V for Phoenix 6).

#### kV — Velocity Feed Forward

The output needed to sustain a constant velocity.

Click **Calculate from max velocity** and the wizard computes the formula automatically:

| Controller | Formula |
|---|---|
| Phoenix 6 | `kV = (12 − kS_volts) / maxVelocity_rps` |
| SparkMAX | `kFF = 1 / maxVelocity_RPM` |
| Phoenix 5 | `kF = 1023 / maxVelocity_sensorUnits_per_100ms` |

You can also enter a value manually if you know your motor's characteristics.

#### kG — Gravity Compensation (Phoenix 6 arms/elevators only)

Appears when you selected Arm or Elevator as your mechanism type.

- **Arm:** kG is the voltage to hold the arm at horizontal. Increase slowly until the arm can hold itself without drifting. Phoenix 6 applies `kG × cos(angle)` automatically.
- **Elevator:** kG is the constant voltage to hold against gravity. Increase until the elevator holds its position without sagging.

---

### Step 6 — PID Tuning

This is the main tuning step. Gain sliders are dynamically generated based on your selected controller.

#### Auto-Apply

When **Auto-apply** is checked (default), every slider change immediately publishes the new gain value to the robot via NT4. You see the effect on the chart in real time without touching your robot code.

#### Step Response Test

1. Set a **zero position** (the starting position — usually 0)
2. Set a **target setpoint** (a reasonable target — for a flywheel, try 50% of max velocity)
3. Click **▶ Run Step Response**

The wizard:
- Clears the chart
- Commands the robot to the zero position and waits 500 ms
- Jumps the setpoint to the target
- Waits 3 seconds and analyzes the response
- Reports peak value, overshoot %, and steady-state error

#### Tuning Guide (built into Step 6)

| Symptom | Likely Cause | Fix |
|---|---|---|
| Slow to reach target, never gets there | kP too low | Increase kP by 2× |
| Oscillates back and forth around target | kP too high, no kD | Decrease kP, or add kD |
| Overshoots then settles slowly | kP high, no kD | Add kD (start at 10× kP) |
| Constant small offset from target | FF not tuned, or kI needed | Re-tune FF; then add tiny kI |
| High-frequency vibration / buzzing | kD too high | Decrease kD by half |
| Slow windup, then sudden overshoot | kI too high | Reduce kI drastically |

**Recommended tuning order:**
1. Set all PID gains to 0
2. Tune kS, then kV (Step 5)
3. Increase kP until oscillation, then reduce by ~40%
4. Add kD to dampen oscillation
5. Only add kI if there is a persistent steady-state error that FF+P cannot correct

---

### Step 7 — Motion Profile

> Only shown when control mode is Motion Magic or Smart Motion.

Motion profiles plan the trajectory automatically — instead of commanding the mechanism to jump instantly to a target, the profile ramps velocity up and down smoothly.

#### Phoenix 6 Motion Magic

| Parameter | Description | Starting value |
|---|---|---|
| Cruise Velocity (rps) | Maximum velocity during the profile | ~50–80% of observed max |
| Acceleration (rps/s) | How fast to reach cruise velocity | 2–3× cruise velocity |
| Jerk Limit (rps/s²) | S-curve smoothing. 0 = trapezoidal | 0 to start; try 10× acceleration for S-curve |

#### Phoenix 5 Motion Magic

| Parameter | Description | Notes |
|---|---|---|
| Cruise Velocity (su/100ms) | Sensor units per 100ms | For 2048 CPR encoder at 50 rps: 50 × 2048 / 10 = 10240 |
| Acceleration (su/100ms/s) | Rate to reach cruise velocity | Start with 2× cruise velocity |

#### Smart Motion (SparkMAX)

| Parameter | Description | Starting value |
|---|---|---|
| Max Velocity (RPM) | Maximum profile velocity | ~50% of free speed |
| Max Acceleration (RPM/s) | Rate to reach max velocity | 2× max velocity |
| Min Output Velocity (RPM) | Velocity below which motor stays still | 0 — increase if motor stalls |
| Allowed Error | Deadband around target | 0 — increase if motor hunts |

#### Profile Test

Click **▶ Run Profile Test** to command the mechanism to a target, watch the profile execute on the chart, then return to the start position.

Good motion profile response shows:
- A smooth ramp-up in velocity
- Constant-velocity cruise phase
- Smooth deceleration to the target
- No overshoot

---

### Step 8 — Export

Displays all your tuned parameters in a summary table, then generates ready-to-paste code.

**Export tabs:**
- **Java** — complete Java code snippet with all gains and motion parameters
- **C++** — equivalent C++ code
- **JSON** — raw configuration data (use for Save / Load)

Click **Copy** to copy the code to your clipboard, then paste it directly into your robot project.

**Save / Load configuration:**
- **Download config.json** — saves all gains, motion params, and wizard settings to a JSON file you can keep in your robot project folder
- **Load config.json** — restores a previously saved configuration (useful across sessions or to share between team members)

---

## Robot Code Integration

Your robot code needs to publish telemetry topics and subscribe to gain topics. The wizard reads measurement/setpoint/output data to draw the charts, and writes gain values that your robot code applies in real time.

> The sample code below uses the default prefix `/TuningWizard/`. Adjust if you configured a different prefix in Step 3.

---

### Phoenix 6 (TalonFX)

```java
import com.ctre.phoenix6.hardware.TalonFX;
import com.ctre.phoenix6.configs.*;
import com.ctre.phoenix6.controls.*;
import edu.wpi.first.networktables.*;

public class ShooterSubsystem extends SubsystemBase {
    private final TalonFX motor = new TalonFX(1);
    private final MotionMagicVoltage mmRequest = new MotionMagicVoltage(0).withSlot(0);

    // NT4 tables for live tuning
    private final NetworkTable tuningTable =
        NetworkTableInstance.getDefault().getTable("TuningWizard");

    // Gain subscribers (wizard writes these)
    private final DoubleSubscriber kS_sub = tuningTable.getDoubleTopic("gains/kS").subscribe(0);
    private final DoubleSubscriber kV_sub = tuningTable.getDoubleTopic("gains/kV").subscribe(0);
    private final DoubleSubscriber kA_sub = tuningTable.getDoubleTopic("gains/kA").subscribe(0);
    private final DoubleSubscriber kG_sub = tuningTable.getDoubleTopic("gains/kG").subscribe(0);
    private final DoubleSubscriber kP_sub = tuningTable.getDoubleTopic("gains/kP").subscribe(0);
    private final DoubleSubscriber kI_sub = tuningTable.getDoubleTopic("gains/kI").subscribe(0);
    private final DoubleSubscriber kD_sub = tuningTable.getDoubleTopic("gains/kD").subscribe(0);
    private final DoubleSubscriber cruiseVel_sub =
        tuningTable.getDoubleTopic("motion/cruiseVelocity").subscribe(50);
    private final DoubleSubscriber accel_sub =
        tuningTable.getDoubleTopic("motion/acceleration").subscribe(100);
    private final DoubleSubscriber jerk_sub =
        tuningTable.getDoubleTopic("motion/jerk").subscribe(0);

    // Open-loop override from wizard
    private final DoubleSubscriber openLoop_sub =
        tuningTable.getDoubleTopic("openLoopOutput").subscribe(0);

    // Telemetry publishers (wizard reads these)
    private final DoublePublisher measurement_pub =
        tuningTable.getDoubleTopic("measurement").publish();
    private final DoublePublisher setpoint_pub =
        tuningTable.getDoubleTopic("setpoint").publish();
    private final DoublePublisher output_pub =
        tuningTable.getDoubleTopic("output").publish();

    private double currentSetpoint = 0;

    @Override
    public void periodic() {
        // Apply live gains from wizard
        var config = new TalonFXConfiguration();
        config.Slot0.kS = kS_sub.get();
        config.Slot0.kV = kV_sub.get();
        config.Slot0.kA = kA_sub.get();
        config.Slot0.kG = kG_sub.get();
        config.Slot0.kP = kP_sub.get();
        config.Slot0.kI = kI_sub.get();
        config.Slot0.kD = kD_sub.get();
        config.MotionMagic.MotionMagicCruiseVelocity = cruiseVel_sub.get();
        config.MotionMagic.MotionMagicAcceleration   = accel_sub.get();
        config.MotionMagic.MotionMagicJerk           = jerk_sub.get();
        motor.getConfigurator().apply(config);

        // Open-loop mode from Step 4
        double ol = openLoop_sub.get();
        if (ol != 0) {
            motor.set(ol);
        } else {
            motor.setControl(mmRequest.withPosition(currentSetpoint));
        }

        // Publish telemetry for the wizard charts
        measurement_pub.set(motor.getPosition().getValueAsDouble());
        setpoint_pub.set(currentSetpoint);
        output_pub.set(motor.getDutyCycle().getValueAsDouble());
    }

    public void setTarget(double rotations) {
        currentSetpoint = rotations;
    }
}
```

> **Performance note:** Calling `motor.getConfigurator().apply(config)` every loop cycle has overhead. For competition code, only apply config when a subscriber value changes. During tuning, the simplicity is worth it.

---

### Phoenix 5 (TalonSRX / older TalonFX)

```java
import com.ctre.phoenix.motorcontrol.can.TalonSRX; // or WPI_TalonSRX
import com.ctre.phoenix.motorcontrol.ControlMode;
import edu.wpi.first.networktables.*;

public class ArmSubsystem extends SubsystemBase {
    private final TalonSRX motor = new TalonSRX(1);

    private final NetworkTable tuningTable =
        NetworkTableInstance.getDefault().getTable("TuningWizard");

    private final DoubleSubscriber kP_sub  = tuningTable.getDoubleTopic("gains/kP").subscribe(0);
    private final DoubleSubscriber kI_sub  = tuningTable.getDoubleTopic("gains/kI").subscribe(0);
    private final DoubleSubscriber kD_sub  = tuningTable.getDoubleTopic("gains/kD").subscribe(0);
    private final DoubleSubscriber kF_sub  = tuningTable.getDoubleTopic("gains/kF").subscribe(0);
    private final DoubleSubscriber cruise_sub =
        tuningTable.getDoubleTopic("motion/cruiseVelocity").subscribe(5000);
    private final DoubleSubscriber accel_sub =
        tuningTable.getDoubleTopic("motion/acceleration").subscribe(10000);
    private final DoubleSubscriber openLoop_sub =
        tuningTable.getDoubleTopic("openLoopOutput").subscribe(0);

    private final DoublePublisher measurement_pub =
        tuningTable.getDoubleTopic("measurement").publish();
    private final DoublePublisher setpoint_pub =
        tuningTable.getDoubleTopic("setpoint").publish();
    private final DoublePublisher output_pub =
        tuningTable.getDoubleTopic("output").publish();

    private double currentSetpoint = 0;

    @Override
    public void periodic() {
        // Apply live gains (slot 0)
        motor.config_kP(0, kP_sub.get());
        motor.config_kI(0, kI_sub.get());
        motor.config_kD(0, kD_sub.get());
        motor.config_kF(0, kF_sub.get());
        motor.configMotionCruiseVelocity((int) cruise_sub.get());
        motor.configMotionAcceleration((int) accel_sub.get());

        double ol = openLoop_sub.get();
        if (ol != 0) {
            motor.set(ControlMode.PercentOutput, ol);
        } else {
            motor.set(ControlMode.MotionMagic, currentSetpoint);
        }

        // Publish telemetry
        // Note: Phoenix 5 sensor position is in raw sensor units (ticks)
        measurement_pub.set(motor.getSelectedSensorPosition());
        setpoint_pub.set(currentSetpoint);
        output_pub.set(motor.getMotorOutputPercent());
    }

    public void setTarget(double sensorUnits) {
        currentSetpoint = sensorUnits;
    }
}
```

> **Phoenix 5 unit warning:** Encoder positions are in **raw sensor ticks** (2048 per revolution for a CTRE encoder). Make sure your setpoint in Step 6 uses the same units. For a target of 1 rotation: setpoint = 2048.

---

### REV SparkMAX / SparkFlex

```java
import com.revrobotics.CANSparkMax;
import com.revrobotics.CANSparkMax.ControlType;
import com.revrobotics.SparkMaxPIDController;
import com.revrobotics.RelativeEncoder;
import edu.wpi.first.networktables.*;

public class ElevatorSubsystem extends SubsystemBase {
    private final CANSparkMax motor = new CANSparkMax(1, CANSparkMax.MotorType.kBrushless);
    private final SparkMaxPIDController pid = motor.getPIDController();
    private final RelativeEncoder encoder = motor.getEncoder();

    private final NetworkTable tuningTable =
        NetworkTableInstance.getDefault().getTable("TuningWizard");

    private final DoubleSubscriber kP_sub   = tuningTable.getDoubleTopic("gains/kP").subscribe(0);
    private final DoubleSubscriber kI_sub   = tuningTable.getDoubleTopic("gains/kI").subscribe(0);
    private final DoubleSubscriber kD_sub   = tuningTable.getDoubleTopic("gains/kD").subscribe(0);
    private final DoubleSubscriber kFF_sub  = tuningTable.getDoubleTopic("gains/kFF").subscribe(0);
    private final DoubleSubscriber kIz_sub  = tuningTable.getDoubleTopic("gains/kIz").subscribe(0);
    private final DoubleSubscriber maxVel_sub =
        tuningTable.getDoubleTopic("motion/maxVelocity").subscribe(1000);
    private final DoubleSubscriber maxAccel_sub =
        tuningTable.getDoubleTopic("motion/maxAcceleration").subscribe(2000);
    private final DoubleSubscriber minVel_sub =
        tuningTable.getDoubleTopic("motion/minOutputVel").subscribe(0);
    private final DoubleSubscriber allowedErr_sub =
        tuningTable.getDoubleTopic("motion/allowedErr").subscribe(0);
    private final DoubleSubscriber openLoop_sub =
        tuningTable.getDoubleTopic("openLoopOutput").subscribe(0);

    private final DoublePublisher measurement_pub =
        tuningTable.getDoubleTopic("measurement").publish();
    private final DoublePublisher setpoint_pub =
        tuningTable.getDoubleTopic("setpoint").publish();
    private final DoublePublisher output_pub =
        tuningTable.getDoubleTopic("output").publish();

    private double currentSetpoint = 0;

    @Override
    public void periodic() {
        // Apply live gains to slot 0
        pid.setP(kP_sub.get());
        pid.setI(kI_sub.get());
        pid.setD(kD_sub.get());
        pid.setFF(kFF_sub.get());
        pid.setIZone(kIz_sub.get());
        pid.setSmartMotionMaxVelocity(maxVel_sub.get(), 0);
        pid.setSmartMotionMaxAccel(maxAccel_sub.get(), 0);
        pid.setSmartMotionMinOutputVelocity(minVel_sub.get(), 0);
        pid.setSmartMotionAllowedClosedLoopError(allowedErr_sub.get(), 0);

        double ol = openLoop_sub.get();
        if (ol != 0) {
            motor.set(ol);
        } else {
            pid.setReference(currentSetpoint, ControlType.kSmartMotion);
        }

        // Publish telemetry
        // Encoder position is in motor rotations by default (gear ratio not applied)
        measurement_pub.set(encoder.getPosition());
        setpoint_pub.set(currentSetpoint);
        output_pub.set(motor.getAppliedOutput());
    }

    public void setTarget(double rotations) {
        currentSetpoint = rotations;
    }
}
```

> **SparkMAX encoder units:** By default, `encoder.getPosition()` returns **motor rotations**, not mechanism rotations. If your mechanism has a 10:1 gearbox, one output rotation = 10 motor rotations. Either apply the conversion factor with `encoder.setPositionConversionFactor(1.0 / gearRatio)`, or account for it in your setpoints.

---

### WPILib PIDController

```java
import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.networktables.*;

public class TurretSubsystem extends SubsystemBase {
    // Replace with your actual motor/encoder
    private final PWMSparkMax motor = new PWMSparkMax(0);
    private final Encoder encoder   = new Encoder(0, 1);

    private final PIDController pid = new PIDController(0, 0, 0);

    private final NetworkTable tuningTable =
        NetworkTableInstance.getDefault().getTable("TuningWizard");

    private final DoubleSubscriber kP_sub = tuningTable.getDoubleTopic("gains/kP").subscribe(0);
    private final DoubleSubscriber kI_sub = tuningTable.getDoubleTopic("gains/kI").subscribe(0);
    private final DoubleSubscriber kD_sub = tuningTable.getDoubleTopic("gains/kD").subscribe(0);
    private final DoubleSubscriber openLoop_sub =
        tuningTable.getDoubleTopic("openLoopOutput").subscribe(0);

    private final DoublePublisher measurement_pub =
        tuningTable.getDoubleTopic("measurement").publish();
    private final DoublePublisher setpoint_pub =
        tuningTable.getDoubleTopic("setpoint").publish();
    private final DoublePublisher output_pub =
        tuningTable.getDoubleTopic("output").publish();

    private double currentSetpoint = 0;

    @Override
    public void periodic() {
        pid.setPID(kP_sub.get(), kI_sub.get(), kD_sub.get());

        double measurement = encoder.getDistance();
        double ol = openLoop_sub.get();
        double output;

        if (ol != 0) {
            output = ol;
        } else {
            output = pid.calculate(measurement, currentSetpoint);
            output = MathUtil.clamp(output, -1.0, 1.0);
        }

        motor.set(output);

        measurement_pub.set(measurement);
        setpoint_pub.set(currentSetpoint);
        output_pub.set(output);
    }

    public void setTarget(double position) {
        currentSetpoint = position;
        pid.reset();
    }
}
```

---

## NetworkTables Topic Structure

The wizard publishes and subscribes to topics under your configured prefix. With the default prefix `/TuningWizard/`:

```
/TuningWizard/
├── measurement          ← Robot publishes here (wizard reads)
├── setpoint             ← Robot publishes here; wizard can also write
├── output               ← Robot publishes here (wizard reads)
├── error                ← Robot publishes here (optional; wizard computes if missing)
├── openLoopOutput       ← Wizard publishes here (robot reads in Step 4 / Step 5)
├── gains/
│   ├── kP               ← Wizard publishes here (robot reads and applies)
│   ├── kI               ← Wizard publishes here
│   ├── kD               ← Wizard publishes here
│   ├── kS               ← Wizard publishes here (Phoenix 6)
│   ├── kV               ← Wizard publishes here (Phoenix 6)
│   ├── kA               ← Wizard publishes here (Phoenix 6)
│   ├── kG               ← Wizard publishes here (Phoenix 6 arms/elevators)
│   ├── kF               ← Wizard publishes here (Phoenix 5)
│   ├── kFF              ← Wizard publishes here (SparkMAX)
│   └── kIz              ← Wizard publishes here (SparkMAX)
└── motion/
    ├── cruiseVelocity   ← Wizard publishes here
    ├── acceleration     ← Wizard publishes here
    ├── jerk             ← Wizard publishes here (Phoenix 6 only)
    ├── maxVelocity      ← Wizard publishes here (SparkMAX)
    ├── maxAcceleration  ← Wizard publishes here (SparkMAX)
    ├── minOutputVel     ← Wizard publishes here (SparkMAX)
    └── allowedErr       ← Wizard publishes here (SparkMAX)
```

All gain and motion topics are `double` type. The wizard only publishes topics relevant to your selected controller.

---

## Understanding the Gains

### Feed Forward Gains

Feed forward is a **prediction** — it tells the motor how much output is needed to reach the setpoint without relying on error. Always tune FF before PID.

| Gain | Controller | Effect | Formula/Approach |
|---|---|---|---|
| **kS** | Phoenix 5/6 | Overcomes static friction | Minimum output to start moving from rest |
| **kV** | Phoenix 6 | Sustains velocity | `(12 − kS) / maxVelocity_rps` |
| **kF** | Phoenix 5 | Velocity feed forward | `1023 / maxVelocity_sensorUnits_per_100ms` |
| **kFF** | SparkMAX | Velocity feed forward | `1 / maxVelocity_RPM` |
| **kA** | Phoenix 6 | Overcomes inertia | Small value; tune last |
| **kG** | Phoenix 6 | Gravity compensation | Hold position against gravity |

### PID Gains

PID is **error correction** — it responds to the difference between setpoint and measurement.

| Gain | Effect | Too low | Too high |
|---|---|---|---|
| **kP** | Primary correction force | Slow, never reaches target | Oscillates around target |
| **kI** | Corrects steady-state offset | Persistent small error | Windup, overshoot |
| **kD** | Resists rapid changes in error | Oscillation from kP | Vibration / buzzing |

**Tuning order:** kS → kV/kF/kFF → kP → kD → kI (use kI last and sparingly)

### Motion Profile Parameters

Motion profiles smooth out the trajectory — instead of an instantaneous setpoint jump, the mechanism accelerates, cruises, then decelerates.

| Parameter | Too low | Too high |
|---|---|---|
| Cruise velocity | Slow mechanism | Motor slips, mechanism can't keep up |
| Acceleration | Sluggish, slow start | Wheel spin, mechanism vibration |
| Jerk (Phoenix 6) | Fast but jerky | Very slow |

---

## Reading the Charts

The **top chart** shows Position/Velocity:
- 🟢 **Green** — Setpoint (where you want to be)
- 🔵 **Blue** — Measurement (where the robot actually is)

The **bottom chart** shows:
- 🟡 **Orange** — Motor output (−1.0 to 1.0, left Y axis)
- 🔴 **Red dashed** — Error (Setpoint − Measurement, right Y axis)

**What to look for:**

| Pattern | Interpretation |
|---|---|
| Blue closely follows green | Good tuning |
| Blue oscillates around green | kP too high, add kD |
| Blue approaches green slowly | kP too low, or good damped response |
| Blue overshoots then settles | Slight kP overshoot — normal or reduce kP slightly |
| Orange saturates at ±1.0 | Motor is commanding full power — mechanism may be stalling |
| Red stays at a constant non-zero value | Steady-state error — check FF tune or add small kI |

Use the **window buttons** (5s / 10s / 30s) in the top-right of the chart area to zoom in on fast transients or zoom out to see longer trends.

---

## Troubleshooting

### Connection Issues

**"Not Connected" — connection never establishes**

1. Verify your laptop is connected to the **robot's radio** or Ethernet directly to the roboRIO — not to any other Wi-Fi network.
2. Open a command prompt and ping the robot: `ping 10.TE.AM.2` (e.g., `ping 10.22.83.2`). If it times out, the network connection is the problem.
3. Verify the robot is on and the roboRIO has booted (green power light on the roboRIO).
4. Verify your robot code uses WPILib 2023 or later — NT3 is not supported.
5. Check that no firewall software is blocking port 5810 on your laptop.
6. Try the **Manual IP Override** in Step 1 and enter the IP directly.
7. Try **Simulation mode** with `localhost` to verify the wizard itself works.

**Connected, but no topics appear**

1. Verify your robot code is deployed and running (not just connected to Driver Station).
2. Open Shuffleboard or Glass and check if any NT topics are visible — if none appear there either, the issue is in your robot code.
3. Verify you are publishing to `NetworkTableInstance.getDefault()`, not a custom instance.
4. Check the robot console for Java exceptions that might be preventing `periodic()` from running.

**Connection drops frequently**

- Wireless interference is common in FRC venues. If possible, use a direct Ethernet connection between your laptop and the roboRIO for tuning.
- The wizard auto-reconnects — just wait a few seconds.

---

### Chart Issues

**Charts are blank / not moving**

1. Confirm the robot is connected (header shows green).
2. Confirm your robot code is publishing to the correct NT topics (check Step 3 for green indicators next to each topic).
3. Verify the NT prefix matches — the wizard checks for `/TuningWizard/measurement` by default. If your code uses `/SmartDashboard/myMechanism/position`, update the prefix and key in Step 3.
4. If Chart.js is not loaded (no internet connection and you haven't set up offline mode), you will see a warning message instead of charts. Follow the [Offline Setup](#offline-setup-for-competition) instructions.

**Charts freeze / stop updating**

- The chart updates stop if there is no new data. Check that the robot is enabled and your `periodic()` loop is running.
- A robot brownout or code crash will stop all NT publishing. Check the Driver Station for faults.

**Measurement values look wrong (e.g., giant numbers for position)**

- Phoenix 5: positions are in raw sensor ticks (2048 per rotation). A position of 2048 = 1 revolution.
- SparkMAX: positions are in motor rotations by default. Apply `setPositionConversionFactor` if you want output-shaft rotations.
- Verify the chart Y-axis scale — if measurement is in the thousands and setpoint is in single digits, your units are mismatched.

---

### Gain Sliders Not Affecting the Robot

1. Verify the robot is **enabled** — gain changes are published but only applied in `periodic()`, which does not run when disabled.
2. Verify your robot code is **subscribing** to the correct NT topics (see the [robot code examples](#robot-code-integration)).
3. For Phoenix 6: `motor.getConfigurator().apply(config)` must be called in periodic for live tuning to work.
4. Check that the NT prefix in your robot code matches the prefix configured in Step 3.

---

### Open Loop Test — Motor Doesn't Move

1. The robot must be **enabled** before the motor will respond.
2. Some mechanisms have hard stops or physical limits — verify the mechanism can move freely.
3. Check the Driver Station for any faults (brownout, CAN errors).
4. Verify your motor device ID matches what's in your robot code.
5. Use Phoenix Tuner X or REV Hardware Client to verify the motor is working independently.

---

### Step Response Test — "No measurement data yet"

- The wizard needs at least a few data points in the chart before it can analyze the response.
- Confirm the robot is connected and the measurement topic is publishing (green dot in Step 3).
- Confirm the robot was enabled long enough to collect 3+ seconds of data.

---

### Export Code Doesn't Match My Setup

The exported code is a **starting template** that you adapt to your actual subsystem. You will need to:
- Replace generic variable names (`motor`, `encoder`, `pid`) with your actual variable names
- Apply the correct gear ratio conversion if your encoder reads motor-side
- Add the code to your existing subsystem's `periodic()` or constructor as appropriate
- Remove the NT subscriber boilerplate once you have finalized your gains (for competition code)

---

### localStorage / Saved Values

The wizard automatically saves your team number, controller selection, NT prefix, and tuned gains to your browser's `localStorage`. These persist across browser sessions on the same computer.

If you need to reset all saved values, open the browser developer console (F12) and run:
```javascript
localStorage.clear(); location.reload();
```

---

## Known Limitations

- **NT4 only.** WPILib 2023 or later is required. If your robot runs an older version, upgrade first.
- **No automatic characterization.** Unlike WPILib SysID, this tool does not automatically calculate kS/kV/kA from a characterization routine. Feed-forward values are estimated with guided tests and formulas. For high-precision feed-forward, use SysID and import the values.
- **Gain application latency.** When you move a slider, the value is published to NT4, then your robot code reads and applies it. There is a small round-trip delay (typically 20–50 ms on a local network). The chart reflects the actual robot response, not the commanded value.
- **Single mechanism at a time.** The wizard tunes one mechanism per session. To tune multiple mechanisms, use a different NT prefix for each (e.g., `/TuningWizard/Shooter/` and `/TuningWizard/Arm/`).
- **Phoenix 5 units.** Phoenix 5 operates in native sensor units (ticks). Conversions to rotations or degrees must be done in your robot code.
- **SparkMAX kP range.** SparkMAX kP is in units of (output) / (error in encoder units). The slider max of 1.0 may be too low for velocity control with large RPM error. You can type a value directly into the number box above each slider.
- **No robot-side safety limits.** The wizard can command any setpoint or duty cycle. Your robot code should still implement software and hardware limits (e.g., `motor.setForwardSoftLimit()`) to prevent damage.

---

## File Structure

```
2283_TuningWizard_V1/
├── index.html           Main page; load-order script tags
├── css/
│   └── style.css        Dark FRC theme; all layout and component styles
└── js/
    ├── msgpack.js       Custom msgpack encoder/decoder — no internet needed
    ├── nt4.js           NT4Client WebSocket class + teamNumberToIP() helper
    ├── state.js         AppState — shared state + micro event-bus
    ├── controllers.js   Gain schemas and Java/C++ export for all four controllers
    ├── charts.js        Chart.js wrapper — real-time rolling window charts
    ├── wizard.js        9-step wizard UI — all step render functions
    └── app.js           Main entry — wires NT4, state, charts, and wizard together
```

All JavaScript is vanilla ES2020+ with no build step, no dependencies except Chart.js (CDN or local file). The msgpack codec is hand-rolled to eliminate any external dependency on the critical NT4 communication path.

---

*Made with ❤️ by Team 2283. Contributions and feedback welcome — open an issue or pull request.*

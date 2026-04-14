/**
 * Motor controller definitions, gain schemas, and code export templates.
 * Each controller exports: GAIN_SCHEMA, MOTION_SCHEMA, controlModes,
 *                          exportJava(), exportCpp()
 */

// ── Phoenix 6 (TalonFX — Falcon 500, Kraken X60) ────────────────────────────
const Phoenix6 = {
  label: 'CTRE Phoenix 6 (TalonFX)',
  controlModes: [
    { value: 'position',    label: 'Position PID (PositionVoltage)' },
    { value: 'velocity',    label: 'Velocity PID (VelocityVoltage)' },
    { value: 'motionmagic', label: 'Motion Magic (MotionMagicVoltage)' },
  ],
  GAIN_SCHEMA: [
    // Feed-forward slot
    { key: 'kS', label: 'kS — Static Friction (V)',          min: 0,    max: 2,    step: 0.01,   default: 0,    group: 'feedforward',
      help: 'Voltage to overcome static friction. Increases with kS until motor barely starts moving.' },
    { key: 'kV', label: 'kV — Velocity FF (V/rps)',          min: 0,    max: 1,    step: 0.001,  default: 0,    group: 'feedforward',
      help: 'Voltage per unit velocity. Set to: (12V − kS) / max_velocity_rps.' },
    { key: 'kA', label: 'kA — Acceleration FF (V/rps²)',     min: 0,    max: 0.5,  step: 0.001,  default: 0,    group: 'feedforward',
      help: 'Voltage per unit acceleration. Usually small; tune after kS and kV.' },
    { key: 'kG', label: 'kG — Gravity FF (V)',               min: -2,   max: 2,    step: 0.01,   default: 0,    group: 'feedforward',
      help: 'For arms/elevators only. Voltage to hold against gravity at horizontal (arm) or any position (elevator).' },
    // PID slot
    { key: 'kP', label: 'kP — Proportional',                 min: 0,    max: 500,  step: 0.1,    default: 0,    group: 'pid',
      help: 'Primary error correction. Increase until system starts to oscillate, then cut in half.' },
    { key: 'kI', label: 'kI — Integral',                     min: 0,    max: 10,   step: 0.001,  default: 0,    group: 'pid',
      help: 'Corrects persistent steady-state error. Use sparingly — usually not needed with good FF.' },
    { key: 'kD', label: 'kD — Derivative',                   min: 0,    max: 50,   step: 0.01,   default: 0,    group: 'pid',
      help: 'Dampens oscillation from kP. Increase to reduce overshoot/ringing.' },
  ],
  MOTION_SCHEMA: [
    { key: 'cruiseVelocity', label: 'Cruise Velocity (rps)',     min: 0, max: 200, step: 1,  default: 50,
      help: 'Maximum velocity during the motion profile. ~50–80% of mechanism max is a good start.' },
    { key: 'acceleration',   label: 'Acceleration (rps/s)',      min: 0, max: 500, step: 5,  default: 100,
      help: 'How fast to ramp to cruise velocity. Lower = smoother, slower. Higher = snappier, but may slip.' },
    { key: 'jerk',           label: 'Jerk Limit (rps/s²)',       min: 0, max: 5000, step: 50, default: 0,
      help: 'S-curve jerk limit. 0 = trapezoidal profile. Adds smoothness at cost of slower response.' },
  ],

  exportJava(gains, motion, mechanism) {
    const g = gains; const m = motion;
    const gravType = mechanism === 'arm' ? 'GravityType.Arm_Cosine' : 'GravityType.Elevator_Static';
    return `// ── Phoenix 6 Gains (copy into your robot code) ──────────────
import com.ctre.phoenix6.configs.*;
import com.ctre.phoenix6.signals.GravityTypeValue;

TalonFXConfiguration config = new TalonFXConfiguration();

Slot0Configs slot0 = config.Slot0;
slot0.kS = ${(g.kS||0).toFixed(4)};   // Static friction (V)
slot0.kV = ${(g.kV||0).toFixed(4)};   // Velocity FF (V/rps)
slot0.kA = ${(g.kA||0).toFixed(4)};   // Acceleration FF (V/rps²)
slot0.kG = ${(g.kG||0).toFixed(4)};   // Gravity FF (V)${(g.kG||0) !== 0 ? `\nslot0.GravityType = ${gravType};` : ''}
slot0.kP = ${(g.kP||0).toFixed(4)};   // Proportional
slot0.kI = ${(g.kI||0).toFixed(4)};   // Integral
slot0.kD = ${(g.kD||0).toFixed(4)};   // Derivative

MotionMagicConfigs mm = config.MotionMagic;
mm.MotionMagicCruiseVelocity = ${(m.cruiseVelocity||50).toFixed(1)};  // rps
mm.MotionMagicAcceleration   = ${(m.acceleration||100).toFixed(1)};  // rps/s
mm.MotionMagicJerk           = ${(m.jerk||0).toFixed(1)};  // rps/s² (0 = trapezoidal)

motor.getConfigurator().apply(config);

// ── Example control requests ───────────────────────────────
// Position control (PID):
var posRequest = new PositionVoltage(0).withSlot(0);
motor.setControl(posRequest.withPosition(targetRotations));

// Velocity control (PID):
var velRequest = new VelocityVoltage(0).withSlot(0);
motor.setControl(velRequest.withVelocity(targetRPS));

// Motion Magic:
var mmRequest = new MotionMagicVoltage(0).withSlot(0);
motor.setControl(mmRequest.withPosition(targetRotations));`;
  },

  exportCpp(gains, motion, mechanism) {
    const g = gains; const m = motion;
    return `// ── Phoenix 6 Gains (C++) ──────────────────────────────────
#include "ctre/phoenix6/TalonFX.hpp"
using namespace ctre::phoenix6;

configs::TalonFXConfiguration config{};
auto& slot0 = config.Slot0;
slot0.kS = ${(g.kS||0).toFixed(4)}_V;
slot0.kV = ${(g.kV||0).toFixed(4)}_V / 1_tps;
slot0.kA = ${(g.kA||0).toFixed(4)}_V / 1_tr_per_s_sq;
slot0.kG = ${(g.kG||0).toFixed(4)}_V;
slot0.kP = ${(g.kP||0).toFixed(4)}_V / 1_tr;
slot0.kI = ${(g.kI||0).toFixed(4)}_V / (1_tr * 1_s);
slot0.kD = ${(g.kD||0).toFixed(4)}_V * 1_s / 1_tr;

auto& mm = config.MotionMagic;
mm.MotionMagicCruiseVelocity = ${(m.cruiseVelocity||50).toFixed(1)}_tps;
mm.MotionMagicAcceleration   = ${(m.acceleration||100).toFixed(1)}_tps / 1_s;
mm.MotionMagicJerk           = ${(m.jerk||0).toFixed(1)}_tps / 1_s / 1_s;

motor.GetConfigurator().Apply(config);`;
  },
};

// ── Phoenix 5 (TalonSRX / older TalonFX) ─────────────────────────────────────
const Phoenix5 = {
  label: 'CTRE Phoenix 5 (TalonSRX / TalonFX)',
  controlModes: [
    { value: 'position',    label: 'Position PID' },
    { value: 'velocity',    label: 'Velocity PID' },
    { value: 'motionmagic', label: 'Motion Magic' },
  ],
  GAIN_SCHEMA: [
    { key: 'kP', label: 'kP — Proportional',                  min: 0, max: 2,    step: 0.0001, default: 0, group: 'pid',
      help: 'Scale: 1023 output per (error in sensor units). Start at 0.1 and double until oscillation.' },
    { key: 'kI', label: 'kI — Integral',                      min: 0, max: 0.01, step: 0.00001, default: 0, group: 'pid',
      help: 'Keep very small. Accumulates when there is steady-state error.' },
    { key: 'kD', label: 'kD — Derivative',                    min: 0, max: 20,   step: 0.001,  default: 0, group: 'pid',
      help: 'Roughly 10× kP is a good starting point for D.' },
    { key: 'kF', label: 'kF — Feed Forward',                  min: 0, max: 2,    step: 0.0001, default: 0, group: 'feedforward',
      help: 'Formula: 1023 / maxSensorVelocity (sensor units per 100ms). Use for velocity mode.' },
  ],
  MOTION_SCHEMA: [
    { key: 'cruiseVelocity', label: 'Cruise Velocity (su/100ms)', min: 0, max: 20000, step: 100, default: 5000,
      help: 'Sensor units per 100ms. For CTRE encoder (2048 cnt/rev): 50 rps × 2048 / 10 = 10240.' },
    { key: 'acceleration',   label: 'Acceleration (su/100ms/s)', min: 0, max: 40000, step: 200, default: 10000,
      help: 'How fast to reach cruise velocity. Start with 2× cruise velocity.' },
  ],

  exportJava(gains, motion) {
    const g = gains; const m = motion;
    return `// ── Phoenix 5 Gains (copy into your robot code) ──────────────
import com.ctre.phoenix.motorcontrol.can.TalonSRX; // or TalonFX
import com.ctre.phoenix.motorcontrol.ControlMode;

// Set gains (slot 0)
motor.config_kP(0, ${(g.kP||0).toFixed(6)});
motor.config_kI(0, ${(g.kI||0).toFixed(6)});
motor.config_kD(0, ${(g.kD||0).toFixed(6)});
motor.config_kF(0, ${(g.kF||0).toFixed(6)});

// Motion Magic
motor.configMotionCruiseVelocity(${Math.round(m.cruiseVelocity||5000)}); // sensor units/100ms
motor.configMotionAcceleration(${Math.round(m.acceleration||10000)});    // sensor units/100ms/s

// ── Example control ────────────────────────────────────────
motor.set(ControlMode.MotionMagic, targetSensorUnits);
motor.set(ControlMode.Position,    targetSensorUnits);
motor.set(ControlMode.Velocity,    targetSensorUnitsPer100ms);`;
  },

  exportCpp(gains, motion) {
    const g = gains; const m = motion;
    return `// ── Phoenix 5 Gains (C++) ──────────────────────────────────
#include "ctre/Phoenix.h"

motor.Config_kP(0, ${(g.kP||0).toFixed(6)});
motor.Config_kI(0, ${(g.kI||0).toFixed(6)});
motor.Config_kD(0, ${(g.kD||0).toFixed(6)});
motor.Config_kF(0, ${(g.kF||0).toFixed(6)});

motor.ConfigMotionCruiseVelocity(${Math.round(m.cruiseVelocity||5000)});
motor.ConfigMotionAcceleration(${Math.round(m.acceleration||10000)});

motor.Set(ControlMode::MotionMagic, targetSensorUnits);`;
  },
};

// ── REV SparkMAX / SparkFlex ──────────────────────────────────────────────────
const SparkMAX = {
  label: 'REV SparkMAX / SparkFlex',
  controlModes: [
    { value: 'position',    label: 'Position PID' },
    { value: 'velocity',    label: 'Velocity PID' },
    { value: 'smartmotion', label: 'Smart Motion' },
  ],
  GAIN_SCHEMA: [
    { key: 'kP',  label: 'kP — Proportional',   min: 0, max: 1,    step: 0.0001, default: 0, group: 'pid',
      help: 'Output is kP × error. For position: error in rotations. For velocity: error in RPM.' },
    { key: 'kI',  label: 'kI — Integral',        min: 0, max: 0.01, step: 0.00001, default: 0, group: 'pid',
      help: 'Keep very small. Useful only for eliminating persistent steady-state error.' },
    { key: 'kD',  label: 'kD — Derivative',      min: 0, max: 1,    step: 0.0001, default: 0, group: 'pid',
      help: 'Dampens oscillation. Typically 10–100× kP.' },
    { key: 'kFF', label: 'kFF — Feed Forward',   min: 0, max: 0.01, step: 0.00001, default: 0, group: 'feedforward',
      help: 'For velocity: kFF ≈ 1 / maxRPM. For position: usually 0.' },
    { key: 'kIz', label: 'kIz — I Zone (RPM or rot)', min: 0, max: 100, step: 0.1, default: 0, group: 'pid',
      help: 'Integral only active within this error range. 0 = always active.' },
  ],
  MOTION_SCHEMA: [
    { key: 'maxVelocity',    label: 'Max Velocity (RPM)',          min: 0, max: 6000, step: 50,  default: 1000,
      help: 'Maximum motor velocity during Smart Motion profile. Typically 50–80% of free speed.' },
    { key: 'maxAcceleration',label: 'Max Acceleration (RPM/s)',    min: 0, max: 20000, step: 100, default: 2000,
      help: 'How fast to ramp to max velocity.' },
    { key: 'minOutputVel',   label: 'Min Output Velocity (RPM)',   min: 0, max: 500,  step: 10,  default: 0,
      help: 'Minimum velocity once the motor starts moving. Helps overcome static friction.' },
    { key: 'allowedErr',     label: 'Allowed Closed-Loop Error',   min: 0, max: 10,   step: 0.01, default: 0,
      help: 'Deadband around target. Motor stops correcting within this range.' },
  ],

  exportJava(gains, motion) {
    const g = gains; const m = motion;
    return `// ── REV SparkMAX Gains (copy into your robot code) ───────────
import com.revrobotics.CANSparkMax;
import com.revrobotics.SparkMaxPIDController;
import com.revrobotics.CANSparkMax.ControlType;

SparkMaxPIDController pidController = motor.getPIDController();

// PID gains (slot 0)
pidController.setP(${(g.kP||0).toFixed(6)});
pidController.setI(${(g.kI||0).toFixed(6)});
pidController.setD(${(g.kD||0).toFixed(6)});
pidController.setFF(${(g.kFF||0).toFixed(6)});
pidController.setIZone(${(g.kIz||0).toFixed(4)});
pidController.setOutputRange(-1, 1);

// Smart Motion parameters
pidController.setSmartMotionMaxVelocity(${Math.round(m.maxVelocity||1000)}, 0);        // RPM
pidController.setSmartMotionMaxAccel(${Math.round(m.maxAcceleration||2000)}, 0);       // RPM/s
pidController.setSmartMotionMinOutputVelocity(${Math.round(m.minOutputVel||0)}, 0);   // RPM
pidController.setSmartMotionAllowedClosedLoopError(${(m.allowedErr||0).toFixed(4)}, 0);

// ── Example control ────────────────────────────────────────
pidController.setReference(targetRotations, ControlType.kSmartMotion);
pidController.setReference(targetRPM,       ControlType.kVelocity);
pidController.setReference(targetRotations, ControlType.kPosition);`;
  },

  exportCpp(gains, motion) {
    const g = gains; const m = motion;
    return `// ── REV SparkMAX Gains (C++) ──────────────────────────────
#include "rev/CANSparkMax.h"

auto& pid = motor.GetPIDController();

pid.SetP(${(g.kP||0).toFixed(6)});
pid.SetI(${(g.kI||0).toFixed(6)});
pid.SetD(${(g.kD||0).toFixed(6)});
pid.SetFF(${(g.kFF||0).toFixed(6)});
pid.SetIZone(${(g.kIz||0).toFixed(4)});
pid.SetOutputRange(-1, 1);

pid.SetSmartMotionMaxVelocity(${Math.round(m.maxVelocity||1000)}, 0);
pid.SetSmartMotionMaxAccel(${Math.round(m.maxAcceleration||2000)}, 0);
pid.SetSmartMotionMinOutputVelocity(${Math.round(m.minOutputVel||0)}, 0);
pid.SetSmartMotionAllowedClosedLoopError(${(m.allowedErr||0).toFixed(4)}, 0);

pid.SetReference(targetRotations, rev::CANSparkMax::ControlType::kSmartMotion);`;
  },
};

// ── WPILib PIDController ──────────────────────────────────────────────────────
const WPILib = {
  label: 'WPILib PIDController',
  controlModes: [
    { value: 'position', label: 'Position PID' },
    { value: 'velocity', label: 'Velocity PID' },
  ],
  GAIN_SCHEMA: [
    { key: 'kP', label: 'kP — Proportional',  min: 0, max: 200, step: 0.001, default: 0, group: 'pid',
      help: 'Primary correction term. Units: (motor output -1..1) / (error in measurement units).' },
    { key: 'kI', label: 'kI — Integral',      min: 0, max: 10,  step: 0.0001, default: 0, group: 'pid',
      help: 'Set setpoint tolerance first. Then increase only if steady-state error persists.' },
    { key: 'kD', label: 'kD — Derivative',    min: 0, max: 50,  step: 0.001, default: 0, group: 'pid',
      help: 'Resists rapid changes in error. Add to reduce oscillation from kP.' },
  ],
  MOTION_SCHEMA: [],  // WPILib PID has no built-in motion profiling

  exportJava(gains) {
    const g = gains;
    return `// ── WPILib PIDController Gains ────────────────────────────────
import edu.wpi.first.math.controller.PIDController;
// Or for position with feedforward:
import edu.wpi.first.math.controller.ProfiledPIDController;

PIDController pidController = new PIDController(
    ${(g.kP||0).toFixed(6)},   // kP
    ${(g.kI||0).toFixed(6)},   // kI
    ${(g.kD||0).toFixed(6)}    // kD
);

// Set a position tolerance (optional)
pidController.setTolerance(0.05); // within 0.05 units

// ── Usage in periodic ─────────────────────────────────────
double output = pidController.calculate(measurement, setpoint);
motor.set(output); // clamp if needed: MathUtil.clamp(output, -1, 1)`;
  },

  exportCpp(gains) {
    const g = gains;
    return `// ── WPILib PIDController Gains (C++) ─────────────────────
#include "frc/controller/PIDController.h"

frc::PIDController pidController{
    ${(g.kP||0).toFixed(6)},   // kP
    ${(g.kI||0).toFixed(6)},   // kI
    ${(g.kD||0).toFixed(6)}    // kD
};

pidController.SetTolerance(0.05);

// In periodic:
double output = pidController.Calculate(measurement, setpoint);
motor.Set(output);`;
  },
};

// ── Registry ──────────────────────────────────────────────────────────────────
const Controllers = { phoenix6: Phoenix6, phoenix5: Phoenix5, sparkmax: SparkMAX, wpilib: WPILib };

function getController() {
  return Controllers[AppState.controllerType] || null;
}

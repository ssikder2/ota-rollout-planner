// The per-device update state machine.
//
//   queued -> downloading -> installing -> rebooting -> healthy
//                  \______________|______________/
//                         a step fails
//                   retries left? -> back to downloading
//                   no retries?   -> failed
//
// Offline devices start as "held" (waiting to come online) or "skipped".
// An operator can move a failed device to "rolledBack" (previous version).

const UPDATE_STEPS = ["downloading", "installing", "rebooting"];
const FINAL_STATES = ["healthy", "failed", "rolledBack", "skipped"];
const BASE_TICKS = { downloading: 3, installing: 2, rebooting: 2 };

function isFinished(device) {
  return FINAL_STATES.includes(device.state);
}

function isUpdating(device) {
  return UPDATE_STEPS.includes(device.state);
}

// Begin a fresh attempt. We decide up front whether this attempt will fail,
// and if so at which step, then let the device walk through the steps.
function startAttempt(device, failChance) {
  device.attempt += 1;
  if (Math.random() < failChance) {
    const stepIndex = Math.floor(Math.random() * UPDATE_STEPS.length);
    device.failAtStep = UPDATE_STEPS[stepIndex];
  } else {
    device.failAtStep = null;
  }
  enterStep(device, "downloading");
}

function enterStep(device, step) {
  device.state = step;
  // A little extra random time so devices don't move in perfect lockstep.
  device.ticksLeft = BASE_TICKS[step] + Math.floor(Math.random() * 3);
}

// Move one device forward by one tick.
// Returns an event for the log ({ type, text }) or null if nothing notable happened.
function advanceDevice(device, maxRetries, failChance) {
  if (!isUpdating(device)) return null;
  device.ticksLeft -= 1;
  if (device.ticksLeft > 0) return null;

  const step = device.state;
  if (device.failAtStep === step) {
    const retriesUsed = device.attempt - 1;
    if (retriesUsed < maxRetries) {
      startAttempt(device, failChance);
      return { type: "retry", text: `${device.id} failed while ${step}; retry ${retriesUsed + 1} of ${maxRetries}` };
    }
    device.state = "failed";
    return { type: "fail", text: `${device.id} (${device.model}) failed while ${step} after ${device.attempt} attempt(s)` };
  }

  if (step === "rebooting") {
    device.state = "healthy";
    device.version = NEW_VERSION;
    return null; // success is the normal case; the log is for surprises
  }
  enterStep(device, UPDATE_STEPS[UPDATE_STEPS.indexOf(step) + 1]);
  return null;
}

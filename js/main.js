// Wires the page controls to the simulation and runs the timer.

const byId = (id) => document.getElementById(id);

const controls = {
  waves: byId("waves-input"),
  wavesError: byId("waves-error"),
  offlinePolicy: byId("offline-policy"),
  threshold: byId("threshold"),
  thresholdValue: byId("threshold-value"),
  retries: byId("retries"),
  intercomBug: byId("intercom-bug"),
  speed: byId("speed"),
  start: byId("start-btn"),
  step: byId("step-btn"),
  reset: byId("reset-btn"),
  haltBox: byId("halt-box"),
  rollback: byId("rollback-btn"),
  resume: byId("resume-btn"),
};
const planInputs = [controls.waves, controls.offlinePolicy, controls.threshold, controls.retries, controls.intercomBug];

let rollout = null;
let cells = null;
let timer = null;

// Read the form. Returns null (and shows a message) if the wave plan is invalid.
function readSettings() {
  const parsed = parsePercentages(controls.waves.value);
  controls.wavesError.textContent = parsed.error || "";
  if (parsed.error) return null;
  const retries = Math.floor(Number(controls.retries.value)) || 0;
  return {
    percentages: parsed.percentages,
    offlinePolicy: controls.offlinePolicy.value,
    threshold: Number(controls.threshold.value),
    maxRetries: Math.min(5, Math.max(0, retries)),
    intercomBug: controls.intercomBug.checked,
  };
}

// Start over with a fresh fleet and the current settings.
function rebuild() {
  stopTimer();
  controls.thresholdValue.textContent = `${controls.threshold.value}%`;
  const settings = readSettings();
  if (!settings) {
    controls.start.disabled = true;
    controls.step.disabled = true;
    return;
  }
  const devices = createFleet();
  rollout = createRollout(devices, settings);
  cells = buildGrid(byId("grid"), devices);
  byId("device-detail").textContent = "Tap or hover a square to see that device.";
  render();
}

function render() {
  updateGrid(cells, rollout);
  renderStats(byId("stats"), rollout.devices);
  renderWaves(byId("wave-rows"), rollout);
  renderLog(byId("log"), rollout.log);
  renderStatus(byId("status-line"), rollout);

  const isReady = rollout.status === "ready";
  const isOver = rollout.status === "halted" || rollout.status === "done";
  planInputs.forEach((input) => (input.disabled = !isReady));
  controls.start.disabled = isOver;
  controls.start.textContent = timer ? "Pause" : isReady ? "Start rollout" : "Continue";
  controls.step.disabled = isOver || timer !== null;
  controls.haltBox.hidden = rollout.status !== "halted";
  controls.rollback.disabled = !rollout.devices.some((device) => device.state === "failed");
}

function onTick() {
  tickRollout(rollout);
  if (rollout.status !== "running") stopTimer();
  render();
}

function startTimer() {
  stopTimer();
  timer = setInterval(onTick, Number(controls.speed.value));
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
}

controls.start.addEventListener("click", () => {
  if (timer) {
    stopTimer();
  } else {
    startRollout(rollout);
    startTimer();
  }
  render();
});

controls.step.addEventListener("click", () => {
  startRollout(rollout);
  onTick();
});

controls.reset.addEventListener("click", rebuild);

controls.rollback.addEventListener("click", () => {
  rollBackFailed(rollout);
  render();
});

controls.resume.addEventListener("click", () => {
  resumeRollout(rollout);
  if (rollout.status === "running") startTimer();
  render();
});

controls.speed.addEventListener("change", () => {
  if (timer) startTimer(); // restart with the new interval
});

// Any change to the plan rebuilds the fleet so the wave table previews it.
planInputs.forEach((input) => input.addEventListener("input", rebuild));

// Show details for a clicked device (hover tooltips don't exist on phones).
byId("grid").addEventListener("click", (event) => {
  const id = event.target.dataset.id;
  const device = id && rollout.devices.find((d) => d.id === id);
  if (device) byId("device-detail").textContent = describeDevice(device);
});

rebuild();

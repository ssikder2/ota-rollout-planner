// The rollout controller: runs waves one at a time, checks each finished
// wave's failure rate, and halts the rollout when it is over the threshold.
//
//   ready -> running -> (wave passes) -> next wave ... -> done
//                 \-> (wave over threshold) -> halted -> resume -> running
//                                                \-> roll back failed devices

const MAX_STARTS_PER_TICK = 6;  // devices that can begin downloading per tick
const COME_ONLINE_CHANCE = 0.15; // chance per tick that a held device reconnects
const MAX_LOG_ENTRIES = 250;

// settings: { percentages, offlinePolicy, threshold, maxRetries, intercomBug }
function createRollout(devices, settings) {
  const waves = planWaves(devices, settings.percentages, settings.offlinePolicy);
  return { devices, waves, settings, status: "ready", currentWave: 0, tick: 0, log: [] };
}

function failChanceFor(device, settings) {
  return settings.intercomBug ? device.bugFailChance : device.baseFailChance;
}

function addLog(rollout, type, text) {
  rollout.log.push({ tick: rollout.tick, type, text });
  if (rollout.log.length > MAX_LOG_ENTRIES) rollout.log.shift();
}

function startRollout(rollout) {
  if (rollout.status !== "ready") return;
  rollout.status = "running";
  addLog(rollout, "info", `Rollout of ${NEW_VERSION} started in ${rollout.waves.length} waves`);
}

// Advance the whole simulation by one tick.
function tickRollout(rollout) {
  if (rollout.status !== "running") return;
  rollout.tick += 1;
  const wave = rollout.waves[rollout.currentWave];

  if (wave.status === "waiting") {
    wave.status = "active";
    addLog(rollout, "wave", `Wave ${wave.number} (${wave.label}) started with ${wave.devices.length} devices`);
  }

  // Held (offline) devices sometimes come back online and join the queue.
  for (const device of wave.devices) {
    if (device.state === "held" && Math.random() < COME_ONLINE_CHANCE) {
      device.state = "queued";
      device.online = true;
      addLog(rollout, "info", `${device.id} came back online`);
    }
  }

  // Start a limited number of queued devices, like a real update server would.
  let started = 0;
  for (const device of wave.devices) {
    if (device.state === "queued" && started < MAX_STARTS_PER_TICK) {
      startAttempt(device, failChanceFor(device, rollout.settings));
      started += 1;
    }
  }

  for (const device of wave.devices) {
    const event = advanceDevice(device, rollout.settings.maxRetries, failChanceFor(device, rollout.settings));
    if (event) addLog(rollout, event.type, event.text);
  }

  if (wave.devices.every(isFinished)) finishWave(rollout, wave);
}

// Counts for one wave. Rolled-back devices still count as failures:
// they did fail the update, an operator just restored them afterwards.
function summarizeWave(wave) {
  let healthy = 0;
  let failed = 0;
  for (const device of wave.devices) {
    if (device.state === "healthy") healthy += 1;
    if (device.state === "failed" || device.state === "rolledBack") failed += 1;
  }
  const total = wave.devices.length;
  const failureRate = total === 0 ? 0 : Math.round((failed / total) * 1000) / 10;
  return { total, healthy, failed, failureRate };
}

function finishWave(rollout, wave) {
  const summary = summarizeWave(wave);
  wave.failureRate = summary.failureRate;
  const threshold = rollout.settings.threshold;

  if (summary.failureRate > threshold) {
    wave.status = "halted";
    rollout.status = "halted";
    addLog(rollout, "halt", `HALTED: wave ${wave.number} failure rate ${summary.failureRate}% is over the ${threshold}% limit`);
    return;
  }
  wave.status = "passed";
  addLog(rollout, "wave", `Wave ${wave.number} passed (${summary.healthy} healthy, ${summary.failed} failed, ${summary.failureRate}%)`);
  moveToNextWave(rollout);
}

function moveToNextWave(rollout) {
  rollout.currentWave += 1;
  if (rollout.currentWave >= rollout.waves.length) {
    rollout.currentWave = rollout.waves.length - 1;
    rollout.status = "done";
    const updated = rollout.devices.filter((device) => device.version === NEW_VERSION).length;
    addLog(rollout, "info", `Rollout finished: ${updated} of ${rollout.devices.length} devices on ${NEW_VERSION}`);
  }
}

// Operator choice after a halt: continue to the next wave anyway.
function resumeRollout(rollout) {
  if (rollout.status !== "halted") return;
  const wave = rollout.waves[rollout.currentWave];
  wave.status = "overridden";
  rollout.status = "running";
  addLog(rollout, "info", `Operator resumed the rollout after wave ${wave.number}`);
  moveToNextWave(rollout);
}

// Operator choice after a halt: put failed devices back on their previous
// firmware. Their version never changed (the update did not complete),
// so we only mark them as restored and back in service.
function rollBackFailed(rollout) {
  const failed = rollout.devices.filter((device) => device.state === "failed");
  failed.forEach((device) => (device.state = "rolledBack"));
  addLog(rollout, "info", `Rolled back ${failed.length} failed device(s) to their previous firmware`);
}

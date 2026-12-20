// Drawing functions. They read the rollout and update the page; they never
// change the simulation itself.

const STATE_LABELS = {
  queued: "Queued",
  downloading: "Downloading",
  installing: "Installing",
  rebooting: "Rebooting",
  healthy: "Healthy",
  failed: "Failed",
  rolledBack: "Rolled back",
  held: "Held (offline)",
  skipped: "Skipped (offline)",
};

const WAVE_STATUS_LABELS = {
  waiting: "Waiting",
  active: "In progress",
  passed: "Passed",
  halted: "Halted",
  overridden: "Resumed by operator",
};

// Build one row of cells per site. Returns a Map of device id -> cell element.
function buildGrid(container, devices) {
  container.innerHTML = "";
  const cells = new Map();
  for (const site of SITES) {
    const section = document.createElement("div");
    section.className = "site";
    const title = document.createElement("h3");
    title.textContent = site.name;
    const row = document.createElement("div");
    row.className = "cells";
    for (const device of devices.filter((d) => d.site === site.name)) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.dataset.id = device.id;
      row.appendChild(cell);
      cells.set(device.id, cell);
    }
    section.append(title, row);
    container.appendChild(section);
  }
  return cells;
}

function describeDevice(device) {
  const wave = device.waveNumber ? `wave ${device.waveNumber}` : "no wave";
  return `${device.id} · ${device.model} · ${device.site} · firmware ${device.version} · ${STATE_LABELS[device.state]} · ${wave}`;
}

function updateGrid(cells, rollout) {
  const activeWave = rollout.waves[rollout.currentWave];
  const highlight = rollout.status === "running" || rollout.status === "halted";
  for (const device of rollout.devices) {
    const cell = cells.get(device.id);
    const inWave = highlight && device.waveNumber === activeWave.number;
    cell.className = `cell state-${device.state}${inWave ? " in-wave" : ""}`;
    cell.title = describeDevice(device);
    cell.setAttribute("aria-label", cell.title);
  }
}

// Counts of devices in each state, shown as a legend with numbers.
function renderStats(container, devices) {
  container.innerHTML = "";
  for (const [state, label] of Object.entries(STATE_LABELS)) {
    const count = devices.filter((device) => device.state === state).length;
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.innerHTML = `<span class="swatch state-${state}"></span>${label} <strong>${count}</strong>`;
    container.appendChild(chip);
  }
}

function renderWaves(tableBody, rollout) {
  tableBody.innerHTML = "";
  for (const wave of rollout.waves) {
    const summary = summarizeWave(wave);
    const row = document.createElement("tr");
    row.className = `wave-${wave.status}`;
    const values = [wave.number, wave.label, summary.total, summary.healthy, summary.failed,
      `${summary.failureRate}%`, WAVE_STATUS_LABELS[wave.status]];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    tableBody.appendChild(row);
  }
}

function renderLog(list, log) {
  list.innerHTML = "";
  // Newest first.
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    const item = document.createElement("li");
    item.className = `log-${entry.type}`;
    item.textContent = `[t${entry.tick}] ${entry.text}`;
    list.appendChild(item);
  }
}

function renderStatus(element, rollout) {
  const wave = rollout.waves[rollout.currentWave];
  const total = rollout.waves.length;
  let text = "";
  if (rollout.status === "ready") {
    text = `Ready: ${total} waves planned. Press Start to begin.`;
  } else if (rollout.status === "running") {
    text = `Wave ${wave.number} of ${total} (${wave.label}) · tick ${rollout.tick}`;
  } else if (rollout.status === "halted") {
    text = `Halted at wave ${wave.number}: ${wave.failureRate}% failed, over the ${rollout.settings.threshold}% limit.`;
  } else {
    const updated = rollout.devices.filter((device) => device.version === NEW_VERSION).length;
    text = `Done: ${updated} of ${rollout.devices.length} devices now run ${NEW_VERSION}.`;
  }
  element.textContent = text;
  element.dataset.status = rollout.status;
}

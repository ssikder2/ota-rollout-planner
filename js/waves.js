// Wave planning: turn "2, 10, 50, 100" into groups of devices.
// Each number is the cumulative percent of online devices updated by the end
// of that wave, so "2, 10" means wave 1 = first 2%, wave 2 = the next 8%.

function parsePercentages(text) {
  // Accept commas, spaces, arrows (-> or →) and % signs between numbers.
  const parts = text.split(/[\s,>%→-]+/).filter((part) => part !== "");
  if (parts.length === 0) return { error: "Enter at least one percentage." };

  const percentages = [];
  for (const part of parts) {
    const value = Number(part);
    if (!Number.isFinite(value) || value <= 0 || value > 100) {
      return { error: `"${part}" is not a percentage between 1 and 100.` };
    }
    if (percentages.length > 0 && value <= percentages[percentages.length - 1]) {
      return { error: "Each wave must reach a higher percentage than the one before." };
    }
    percentages.push(value);
  }
  // Always finish the job: the last wave covers the whole fleet.
  if (percentages[percentages.length - 1] !== 100) percentages.push(100);
  return { percentages };
}

// offlinePolicy is "hold" (offline devices wait for a final catch-up wave)
// or "skip" (offline devices are left out of this rollout).
function planWaves(devices, percentages, offlinePolicy) {
  const ordered = [...devices].sort((a, b) => a.rolloutOrder - b.rolloutOrder);
  const online = ordered.filter((device) => device.online);
  const offline = ordered.filter((device) => !device.online);

  const waves = [];
  let start = 0;
  for (const percent of percentages) {
    const end = Math.ceil((online.length * percent) / 100);
    const waveDevices = online.slice(start, end);
    if (waveDevices.length > 0) {
      waves.push(makeWave(waves.length + 1, `${percent}%`, waveDevices));
    }
    start = end;
  }

  if (offlinePolicy === "hold") {
    offline.forEach((device) => (device.state = "held"));
    if (offline.length > 0) waves.push(makeWave(waves.length + 1, "catch-up", offline));
  } else {
    offline.forEach((device) => (device.state = "skipped"));
  }
  return waves;
}

function makeWave(number, label, devices) {
  devices.forEach((device) => (device.waveNumber = number));
  return { number, label, devices, status: "waiting", failureRate: 0 };
}

// Made-up sample fleet: 240 security devices spread across 8 fictional sites.
// Everything is built from simple patterns (no randomness), so the same fleet
// appears on every page load.
//
// Note: the JS files are plain scripts (not ES modules) loaded in order by
// index.html, so the page also works when opened straight from disk.

const OLD_VERSION = "4.1.2";
const NEW_VERSION = "4.2.0";
const OLDER_VERSION = "4.0.9";

const SITES = [
  { code: "HSW", name: "Harbor Street Warehouse" },
  { code: "MRH", name: "Maple Ridge High School" },
  { code: "CPC", name: "Cedar Point Clinic" },
  { code: "NOP", name: "Northgate Office Park" },
  { code: "RVA", name: "Riverside Apartments" },
  { code: "LVL", name: "Lakeview Library" },
  { code: "SDC", name: "Summit Distribution Center" },
  { code: "OMP", name: "Old Mill Retail Plaza" },
];

// failChance is the preset chance that one update attempt fails.
// The intercom has a known bug in the new build: when the bug is switched on,
// almost every attempt fails, so the first demo run halts in the canary wave.
const MODELS = [
  { name: "Dome Camera DC-40", code: "CAM", failChance: 0.03 },
  { name: "Door Controller DR-2", code: "DOOR", failChance: 0.02 },
  { name: "Air Sensor AQ-7", code: "AIR", failChance: 0.02 },
  { name: "Intercom IC-3", code: "ICM", failChance: 0.04, bugFailChance: 0.95 },
];

const DEVICES_PER_SITE = 30;

function createFleet() {
  const devices = [];
  SITES.forEach((site, siteIndex) => {
    for (let slot = 0; slot < DEVICES_PER_SITE; slot++) {
      // Rotate through the models so every site gets a mix of device types.
      const model = MODELS[(slot + siteIndex + 3) % MODELS.length];
      // Rollout order goes round-robin across sites: slot 1 at every site,
      // then slot 2 at every site, and so on. Early waves touch many sites.
      const rolloutOrder = slot * SITES.length + siteIndex;
      devices.push({
        id: `${site.code}-${model.code}-${String(slot + 1).padStart(2, "0")}`,
        site: site.name,
        model: model.name,
        baseFailChance: model.failChance,
        bugFailChance: model.bugFailChance ?? model.failChance,
        version: slot % 10 === 7 ? OLDER_VERSION : OLD_VERSION,
        online: rolloutOrder % 17 !== 16, // about 1 in 17 devices is offline
        rolloutOrder,
        state: "queued",
        attempt: 0,
        ticksLeft: 0,
        failAtStep: null,
        waveNumber: null,
      });
    }
  });
  return devices;
}

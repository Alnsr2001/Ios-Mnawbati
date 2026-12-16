import {
  BUNDLED_DECEMBER_SCHEDULE_CSV,
  BUNDLED_NICKNAMES_CSV,
  BUNDLED_SHIFTS_CSV
} from "./bundledData.js";
import {
  collectSortedArabicNames,
  gvizTableToCsv,
  parseNicknamesCsv,
  parseScheduleCsv,
  parseShiftsCsv
} from "./parser.js";

export const SPREADSHEET_ID = "1tLP--HWY9EwRK1Xl5jJa-VHenCLQrqPy66PGff4BVLc";
const NICKNAMES_TAB_NAME = "nicknames";
const SHIFTS_TAB_NAME = "shifts";
const SEED_MONTH_KEY = "2026-12";

const STORAGE_KEYS = {
  SHIFTS: "mnawbati_cache_shifts_csv",
  NICKNAMES: "mnawbati_cache_nicknames_csv",
  MONTH_PREFIX: "mnawbati_cache_month_",
  PREFS: "mnawbati_user_prefs_v1"
};

export const MonthSyncStatus = {
  LOADED: "LOADED",
  LOADING: "LOADING",
  NOT_PUBLISHED: "NOT_PUBLISHED",
  OFFLINE_UNAVAILABLE: "OFFLINE_UNAVAILABLE"
};

export function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PREFS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        hasCompletedOnboarding: Boolean(parsed.hasCompletedOnboarding),
        selectedUserName: parsed.selectedUserName || null,
        selectedUserNickname: parsed.selectedUserNickname || null,
        themeId: Number.isInteger(parsed.themeId) ? parsed.themeId : 0,
        highlightColorId: Number.isInteger(parsed.highlightColorId) ? parsed.highlightColorId : 0,
        lastSyncTimeMillis: Number(parsed.lastSyncTimeMillis) || 0,
        dismissedInstallTip: Boolean(parsed.dismissedInstallTip)
      };
    }
  } catch {
    // Ignore malformed storage
  }
  return {
    hasCompletedOnboarding: false,
    selectedUserName: null,
    selectedUserNickname: null,
    themeId: 0,
    highlightColorId: 0,
    lastSyncTimeMillis: 0,
    dismissedInstallTip: false
  };
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalAndBundled() {
  let cachedShifts = null;
  let cachedNicknames = null;
  try {
    const sRaw = localStorage.getItem(STORAGE_KEYS.SHIFTS);
    if (sRaw) cachedShifts = parseShiftsCsv(sRaw);
    const nRaw = localStorage.getItem(STORAGE_KEYS.NICKNAMES);
    if (nRaw) cachedNicknames = parseNicknamesCsv(nRaw);
  } catch {
    // Fallback to bundled
  }

  const shiftDefinitions = cachedShifts || parseShiftsCsv(BUNDLED_SHIFTS_CSV) || [];
  const nicknameMap = cachedNicknames || parseNicknamesCsv(BUNDLED_NICKNAMES_CSV) || {};

  const schedulesByMonth = {};
  const monthStatuses = {};

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEYS.MONTH_PREFIX)) {
        const mKey = k.slice(STORAGE_KEYS.MONTH_PREFIX.length);
        const csv = localStorage.getItem(k);
        if (csv) {
          const parsed = parseScheduleCsv(csv, nicknameMap, shiftDefinitions);
          if (parsed) {
            schedulesByMonth[mKey] = parsed;
            monthStatuses[mKey] = MonthSyncStatus.LOADED;
          }
        }
      }
    }
  } catch {
    // Ignore storage read error
  }

  if (!schedulesByMonth[SEED_MONTH_KEY]) {
    schedulesByMonth[SEED_MONTH_KEY] =
      parseScheduleCsv(BUNDLED_DECEMBER_SCHEDULE_CSV, nicknameMap, shiftDefinitions) || {};
    monthStatuses[SEED_MONTH_KEY] = MonthSyncStatus.LOADED;
  }

  return {
    schedulesByMonth,
    nicknameToArabic: nicknameMap,
    shiftDefinitions,
    staffNames: collectSortedArabicNames(nicknameMap),
    monthStatuses,
    syncSucceeded: false,
    syncTimestampMillis: null
  };
}

function fetchViaJsonp(sheetName, timeoutMs = 10000) {
  return new Promise((resolve) => {
    const cbName = `__mnawbati_cb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const script = document.createElement("script");
    let finished = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      try {
        delete window[cbName];
      } catch {
        window[cbName] = undefined;
      }
    };

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    window[cbName] = (payload) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      const csv = gvizTableToCsv(payload);
      resolve(csv);
    };

    script.onerror = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      resolve(null);
    };

    const encodedSheet = encodeURIComponent(sheetName);
    script.src = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?sheet=${encodedSheet}&tqx=responseHandler:${cbName}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

async function fetchSheetCsv(sheetName) {
  // 1. Try direct fetch on gviz CSV endpoint
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&_=${Date.now()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(url, { cache: "no-store", signal: controller.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const text = await resp.text();
      const trimmed = text.trimStart().toLowerCase();
      if (text && !trimmed.startsWith("<!doctype html") && !trimmed.startsWith("<html")) {
        return text;
      }
    }
  } catch {
    // CORS or offline fallback -> try JSONP below
  }

  // 2. Fallback to Google Sheets JSONP (works cross-origin on Safari iOS)
  return await fetchViaJsonp(sheetName);
}

export async function syncMonths(targetMonthKeys) {
  const localSnapshot = loadLocalAndBundled();
  const schedules = { ...localSnapshot.schedulesByMonth };
  const statuses = { ...localSnapshot.monthStatuses };
  let nicknameMap = localSnapshot.nicknameToArabic;
  let shiftDefinitions = localSnapshot.shiftDefinitions;
  let anyNetworkSuccess = false;
  let metadataUpdated = false;

  // Probe a nonexistent tab to detect Google Sheets gviz silent fallback to first tab
  const probePromise = fetchSheetCsv("__mnawbati_probe_nonexistent__");

  // 1. Sync shifts tab
  const shiftsCsv = await fetchSheetCsv(SHIFTS_TAB_NAME);
  if (shiftsCsv) {
    const parsedShifts = parseShiftsCsv(shiftsCsv);
    if (parsedShifts) {
      try {
        localStorage.setItem(STORAGE_KEYS.SHIFTS, shiftsCsv);
      } catch {}
      shiftDefinitions = parsedShifts;
      anyNetworkSuccess = true;
      metadataUpdated = true;
    }
  }

  // 2. Sync nicknames tab
  const nicknamesCsv = await fetchSheetCsv(NICKNAMES_TAB_NAME);
  if (nicknamesCsv) {
    const parsedNicknames = parseNicknamesCsv(nicknamesCsv);
    if (parsedNicknames) {
      try {
        localStorage.setItem(STORAGE_KEYS.NICKNAMES, nicknamesCsv);
      } catch {}
      nicknameMap = parsedNicknames;
      anyNetworkSuccess = true;
      metadataUpdated = true;
    }
  }

  // Re-parse cached months if metadata updated
  if (metadataUpdated) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_KEYS.MONTH_PREFIX)) {
          const mKey = k.slice(STORAGE_KEYS.MONTH_PREFIX.length);
          const csv = localStorage.getItem(k);
          if (csv) {
            const reparsed = parseScheduleCsv(csv, nicknameMap, shiftDefinitions);
            if (reparsed) {
              schedules[mKey] = reparsed;
              statuses[mKey] = MonthSyncStatus.LOADED;
            }
          }
        }
      }
    } catch {}
  }

  const probeCsv = await probePromise;
  const normalizedProbe = probeCsv ? probeCsv.trim() : null;

  const uniqueKeys = Array.from(new Set(targetMonthKeys));
  await Promise.all(
    uniqueKeys.map(async (mKey) => {
      const csv = await fetchSheetCsv(mKey);
      if (csv) {
        const isFallbackToDefault =
          normalizedProbe &&
          csv.trim() === normalizedProbe &&
          mKey !== SEED_MONTH_KEY;

        if (isFallbackToDefault) {
          if (!schedules[mKey]) {
            statuses[mKey] = MonthSyncStatus.NOT_PUBLISHED;
          }
          anyNetworkSuccess = true;
          return;
        }

        const parsed = parseScheduleCsv(csv, nicknameMap, shiftDefinitions);
        if (parsed) {
          try {
            localStorage.setItem(`${STORAGE_KEYS.MONTH_PREFIX}${mKey}`, csv);
          } catch {}
          schedules[mKey] = parsed;
          statuses[mKey] = MonthSyncStatus.LOADED;
          anyNetworkSuccess = true;
        } else if (!schedules[mKey]) {
          statuses[mKey] = MonthSyncStatus.NOT_PUBLISHED;
          anyNetworkSuccess = true;
        }
      } else if (!schedules[mKey]) {
        statuses[mKey] = MonthSyncStatus.OFFLINE_UNAVAILABLE;
      }
    })
  );

  if (!schedules[SEED_MONTH_KEY]) {
    schedules[SEED_MONTH_KEY] =
      parseScheduleCsv(BUNDLED_DECEMBER_SCHEDULE_CSV, nicknameMap, shiftDefinitions) || {};
    statuses[SEED_MONTH_KEY] = MonthSyncStatus.LOADED;
  }

  return {
    schedulesByMonth: schedules,
    nicknameToArabic: nicknameMap,
    shiftDefinitions,
    staffNames: collectSortedArabicNames(nicknameMap),
    monthStatuses: statuses,
    syncSucceeded: anyNetworkSuccess,
    syncTimestampMillis: anyNetworkSuccess ? Date.now() : null
  };
}

const DEFAULT_COLUMN_ORDER = ["SuErWa", "SuIcNe", "Er1", "Er2", "Ic", "Ne", "Wa"];

export function parseCsvRows(csvText) {
  const clean = (csvText || "").replace(/^\uFEFF/, "");
  if (!clean.trim()) return [];

  const rows = [];
  let currentRow = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < clean.length && clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(field);
        field = "";
      } else if (ch === "\r") {
        if (i + 1 < clean.length && clean[i + 1] === "\n") i++;
        currentRow.push(field);
        field = "";
        if (currentRow.some((cell) => cell.trim().length > 0)) rows.push(currentRow);
        currentRow = [];
      } else if (ch === "\n") {
        currentRow.push(field);
        field = "";
        if (currentRow.some((cell) => cell.trim().length > 0)) rows.push(currentRow);
        currentRow = [];
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    if (currentRow.some((cell) => cell.trim().length > 0)) rows.push(currentRow);
  }
  return rows;
}

export function parseShiftsCsv(csvText) {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return null;

  const header = rows[0].map((c) => c.trim().toLowerCase());
  const codeIdx = header.findIndex((h) => h === "shift_code" || h === "shift code");
  const nameIdx = header.findIndex((h) => h === "shift_name" || h === "shift name");
  if (codeIdx === -1 || nameIdx === -1) return null;

  const list = [];
  const seen = new Set();
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const code = (row[codeIdx] || "").trim();
    const name = (row[nameIdx] || "").trim();
    if (code) {
      const norm = code.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        list.push({ code, displayName: name || code });
      }
    }
  }
  return list.length > 0 ? list : null;
}

export function parseNicknamesCsv(csvText) {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return null;

  const header = rows[0].map((c) => c.trim().toLowerCase());
  const nickIdx = header.findIndex((h) => h === "nickname");
  const shownIdx = header.findIndex(
    (h) => h === "shown name" || h === "shownname" || h === "arabic name"
  );
  if (nickIdx === -1 || shownIdx === -1) return null;

  const map = {};
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const nick = (row[nickIdx] || "").trim();
    const shown = (row[shownIdx] || "").trim();
    if (nick && shown) {
      map[nick.toLowerCase()] = shown;
    }
  }
  return Object.keys(map).length > 0 ? map : null;
}

function parseCellNames(cellRaw, nicknameMap) {
  if (!cellRaw || !cellRaw.trim()) return [];
  return cellRaw
    .split("-")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((token) => nicknameMap[token.toLowerCase()] || token);
}

export function parseScheduleCsv(csvText, nicknameMap, shiftDefinitions = []) {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return null;

  const header = rows[0].map((c) => c.trim().toLowerCase());
  const dayIdx = header.findIndex((h) => h === "day");
  if (dayIdx === -1) return null;

  if (header.includes("nickname") || header.includes("shift_code")) return null;

  const codeColumns = new Map();
  header.forEach((colName, idx) => {
    if (idx !== dayIdx && colName) {
      if (!codeColumns.has(colName)) codeColumns.set(colName, []);
      codeColumns.get(colName).push(idx);
    }
  });
  if (codeColumns.size === 0) return null;

  if (shiftDefinitions.length > 0) {
    const hasKnownShiftCol = shiftDefinitions.some((s) =>
      codeColumns.has(s.code.trim().toLowerCase())
    );
    if (!hasKnownShiftCol) return null;
  }

  const scheduleMap = {};
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const dayStr = (row[dayIdx] || "").trim();
    const dayNum = /^\d+$/.test(dayStr) ? parseInt(dayStr, 10) : NaN;
    if (Number.isNaN(dayNum) || dayNum < 1 || dayNum > 31) continue;

    const assignments = {};
    for (const [normalizedCode, colIndices] of codeColumns.entries()) {
      const combined = [];
      for (const colIdx of colIndices) {
        const cellRaw = (row[colIdx] || "").trim();
        combined.push(...parseCellNames(cellRaw, nicknameMap));
      }
      assignments[normalizedCode] = combined;
    }
    scheduleMap[dayNum] = { dayOfMonth: dayNum, assignmentsByCode: assignments };
  }

  return Object.keys(scheduleMap).length > 0 ? scheduleMap : null;
}

export function collectSortedArabicNames(nicknameMap) {
  const collator = new Intl.Collator("ar");
  const unique = Array.from(
    new Set(
      Object.values(nicknameMap)
        .map((n) => n.trim())
        .filter((n) => n.length > 0)
    )
  );
  return unique.sort((a, b) => collator.compare(a, b));
}

export function namesForShift(daySchedule, shiftCode) {
  if (!daySchedule || !daySchedule.assignmentsByCode) return [];
  return daySchedule.assignmentsByCode[(shiftCode || "").trim().toLowerCase()] || [];
}

export function shiftsForPerson(daySchedule, personName, activeShifts) {
  if (!daySchedule || !personName || !personName.trim()) return [];
  const norm = personName.trim().toLowerCase();
  return activeShifts.filter((shift) =>
    namesForShift(daySchedule, shift.code).some((n) => n.toLowerCase() === norm)
  );
}

export function dayHasPerson(daySchedule, personName, activeShifts) {
  return shiftsForPerson(daySchedule, personName, activeShifts).length > 0;
}

export function gvizTableToCsv(gvizJson) {
  if (!gvizJson || !gvizJson.table || !Array.isArray(gvizJson.table.cols)) return null;
  const cols = gvizJson.table.cols;
  const rows = gvizJson.table.rows || [];

  const escapeCsv = (val) => {
    const s = val == null ? "" : String(val);
    if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  let headerLabels = cols.map((c) => (c.label || "").trim());
  let dataStartIdx = 0;

  // Google Sheets gviz sometimes puts header row inside rows[0] if col.label is empty
  const hasAnyLabel = headerLabels.some((l) => l.length > 0);
  if (!hasAnyLabel && rows.length > 0 && Array.isArray(rows[0].c)) {
    headerLabels = rows[0].c.map((cell) => (cell && cell.v != null ? String(cell.v).trim() : ""));
    dataStartIdx = 1;
  }

  const lines = [headerLabels.map(escapeCsv).join(",")];
  for (let i = dataStartIdx; i < rows.length; i++) {
    const rowCells = rows[i] && Array.isArray(rows[i].c) ? rows[i].c : [];
    const values = headerLabels.map((_, idx) => {
      const cell = rowCells[idx];
      if (!cell) return "";
      if (cell.f != null && cell.v == null) return String(cell.f);
      if (cell.v == null) return "";
      return String(cell.v);
    });
    if (values.some((v) => v.trim().length > 0)) {
      lines.push(values.map(escapeCsv).join(","));
    }
  }
  return lines.join("\n");
}

export { DEFAULT_COLUMN_ORDER };

function svg(pathD, size = 22, filled = false) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="${filled ? "none" : "currentColor"}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pathD}</svg>`;
}

export const Icons = {
  today: (filled = false, size = 22) =>
    filled
      ? svg('<path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/>', size, true)
      : svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18M7 13h4v4H7z"/>', size),

  calendar: (filled = false, size = 22) =>
    filled
      ? svg('<path d="M19 3h-1V1h-2v2H8V1H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 16H5V8h14v11zM7 10h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zm-8 4h2v2H7zm4 0h2v2h-2z"/>', size, true)
      : svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"/>', size),

  refresh: (size = 22) =>
    svg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>', size),

  palette: (size = 22) =>
    svg('<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/>', size),

  badge: (size = 30) =>
    svg('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="12" cy="10" r="2.2"/><path d="M8.5 16.5c.8-1.8 6.2-1.8 7 0"/>', size),

  search: (size = 20) =>
    svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', size),

  clear: (size = 18) =>
    svg('<path d="M18 6 6 18M6 6l12 12"/>', size),

  checkCircle: (size = 18) =>
    svg('<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z"/>', size, true),

  check: (size = 18) =>
    svg('<path d="M20 6 9 17l-5-5"/>', size),

  person: (size = 20) =>
    svg('<circle cx="12" cy="8" r="4"/><path d="M5 20c1.2-3.6 12.8-3.6 14 0"/>', size),

  personAdd: (size = 22) =>
    svg('<circle cx="10" cy="8" r="3.5"/><path d="M4 19c1-3.2 11-3.2 12 0M19 8v6M16 11h6"/>', size),

  eventAvailable: (size = 22) =>
    svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18M9 15l2 2 4-4"/>', size),

  nightlight: (size = 22) =>
    svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', size),

  schedule: (size = 20) =>
    svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', size),

  star: (size = 13) =>
    svg('<path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/>', size, true),

  chevronRight: (size = 22) =>
    svg('<path d="m9 18 6-6-6-6"/>', size),

  chevronLeft: (size = 22) =>
    svg('<path d="m15 18-6-6 6-6"/>', size),

  cloudDone: (size = 20) =>
    svg('<path d="M17.5 19H9a5 5 0 0 1-.8-9.9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 19z"/><path d="m9.5 13.5 2 2 4-4"/>', size),

  cloudOff: (size = 34) =>
    svg('<path d="M2 2l20 20M18 19H7a5 5 0 0 1-.5-9.97M10.7 6.2A6 6 0 0 1 19.6 11a3.8 3.8 0 0 1 1.4 7.2"/>', size),

  eventBusy: (size = 34) =>
    svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18M9.5 13.5l5 5M14.5 13.5l-5 5"/>', size),

  colorLens: (size = 20) =>
    svg('<circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="14.5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="12" cy="14.5" r="1.2" fill="currentColor"/>', size),

  iosShare: (size = 17) =>
    svg('<path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>', size)
};

export function iconForShiftCode(code, size = 19) {
  const c = (code || "").trim().toLowerCase();
  if (c === "suerwa" || c.startsWith("suer")) {
    return svg('<circle cx="9" cy="8" r="3"/><path d="M3 19c1-3 11-3 12 0"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14.5c2.2.3 4 1.5 5 3.5"/>', size);
  }
  if (c === "suicne" || c.startsWith("su")) {
    return svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M12 11v5M9.5 13.5h5"/>', size);
  }
  if (c.startsWith("er")) {
    return svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v6M9 11h6M9 21v-3h6v3"/>', size);
  }
  if (c.startsWith("ic")) {
    return svg('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M6 12h3l2-4 2.5 7 2-3H18M8 21h8"/>', size);
  }
  if (c.startsWith("ne")) {
    return svg('<circle cx="12" cy="12" r="8"/><path d="M12 4c1.2 1.2 1.2 2.5 0 3.2M9.5 11.5h.01M14.5 11.5h.01M9.5 15c1.5 1.2 3.5 1.2 5 0"/>', size);
  }
  if (c.startsWith("wa")) {
    return svg('<path d="M3 7v11M21 18v-5a3 3 0 0 0-3-3H7a4 4 0 0 0-4 4v4M3 14h18M7 10V8a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2"/>', size);
  }
  return svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', size);
}

import { shiftsForPerson } from "./parser.js";

const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر"
];

// Saturday -> Friday for the Arabic calendar grid
export const ARABIC_WEEKDAYS_SHORT = [
  "سبت",
  "أحد",
  "اثنين",
  "ثلاثاء",
  "أربعاء",
  "خميس",
  "جمعة"
];

function weekdayFullName(jsDay) {
  switch (jsDay) {
    case 6: return "السبت";
    case 0: return "الأحد";
    case 1: return "الاثنين";
    case 2: return "الثلاثاء";
    case 3: return "الأربعاء";
    case 4: return "الخميس";
    case 5: return "الجمعة";
    default: return "";
  }
}

export function getTodayDate() {
  const d = new Date();
  return {
    year: d.getFullYear(),
    month: d.getMonth(), // 0-11
    dayOfMonth: d.getDate()
  };
}

export function monthKey(year, month) {
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}`;
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

// 0 = Saturday, 1 = Sunday, ..., 6 = Friday
export function firstDayOffsetSaturdayStart(year, month) {
  const jsDay = new Date(year, month, 1).getDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7;
}

export function monthYearTitle(year, month) {
  return `${ARABIC_MONTHS[month] || ""} ${year}`;
}

export function fullArabicDate(date) {
  const d = new Date(date.year, date.month, date.dayOfMonth);
  const weekday = weekdayFullName(d.getDay());
  const monthName = ARABIC_MONTHS[date.month] || "";
  return `${weekday}، ${date.dayOfMonth} ${monthName} ${date.year}`;
}

export function sameCalendarDate(a, b) {
  return Boolean(a && b && a.year === b.year && a.month === b.month && a.dayOfMonth === b.dayOfMonth);
}

export function findNextShiftAcrossMonths(
  fromDate,
  schedulesByMonth,
  activeShifts,
  userName,
  maxDaysAhead = 62
) {
  if (!userName || !userName.trim() || !activeShifts || activeShifts.length === 0) return null;

  const cursor = new Date(fromDate.year, fromDate.month, fromDate.dayOfMonth);
  for (let offset = 1; offset <= maxDaysAhead; offset++) {
    cursor.setDate(cursor.getDate() + 1);
    const cYear = cursor.getFullYear();
    const cMonth = cursor.getMonth();
    const cDay = cursor.getDate();
    const monthSched = schedulesByMonth[monthKey(cYear, cMonth)];
    if (!monthSched) continue;
    const shifts = shiftsForPerson(monthSched[cDay], userName, activeShifts);
    if (shifts.length > 0) {
      return {
        daysUntil: offset,
        date: { year: cYear, month: cMonth, dayOfMonth: cDay },
        shifts
      };
    }
  }
  return null;
}

export function formatDaysUntilArabic(daysUntil) {
  if (daysUntil <= 1) return "بعد يوم واحد (غداً)";
  if (daysUntil === 2) return "بعد يومين";
  if (daysUntil <= 10) return `بعد ${daysUntil} أيام`;
  return `بعد ${daysUntil} يوماً`;
}

export function formatSyncTimestampArabic(timestampMillis) {
  if (!timestampMillis || timestampMillis <= 0) return "غير متزامن بعد";
  const now = new Date();
  const syncDate = new Date(timestampMillis);
  const hour24 = syncDate.getHours();
  const minute = String(syncDate.getMinutes()).padStart(2, "0");
  const period = hour24 < 12 ? "ص" : "م";
  const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
  const timeText = `${hour12}:${minute} ${period}`;

  const isSameDay =
    now.getFullYear() === syncDate.getFullYear() &&
    now.getMonth() === syncDate.getMonth() &&
    now.getDate() === syncDate.getDate();

  if (isSameDay) {
    return `اليوم ${timeText}`;
  }
  const monthName = ARABIC_MONTHS[syncDate.getMonth()] || "";
  return `${syncDate.getDate()} ${monthName} ${timeText}`;
}

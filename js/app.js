import {
  ARABIC_WEEKDAYS_SHORT,
  daysInMonth,
  findNextShiftAcrossMonths,
  firstDayOffsetSaturdayStart,
  formatDaysUntilArabic,
  formatSyncTimestampArabic,
  fullArabicDate,
  getTodayDate,
  monthKey,
  monthYearTitle,
  sameCalendarDate
} from "./dateUtils.js";
import { Icons, iconForShiftCode } from "./icons.js";
import { dayHasPerson, namesForShift, shiftsForPerson } from "./parser.js";
import {
  MonthSyncStatus,
  loadLocalAndBundled,
  loadPreferences,
  savePreferences,
  syncMonths
} from "./sheetsSync.js";
import { APP_THEMES, HIGHLIGHT_COLORS, applyThemeAndHighlight } from "./themes.js";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isIosSafariNotStandalone() {
  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  return isIos && !isStandalone;
}

const initialToday = getTodayDate();
const initialPrefs = loadPreferences();
const initialData = loadLocalAndBundled();

const state = {
  prefs: initialPrefs,
  isSyncing: false,
  lastSyncFailed: false,
  shiftDefinitions: initialData.shiftDefinitions,
  schedulesByMonth: initialData.schedulesByMonth,
  monthStatuses: initialData.monthStatuses,
  allStaffNames: initialData.staffNames,
  nicknameToArabic: initialData.nicknameToArabic,
  todayDate: initialToday,
  displayedYear: initialToday.year,
  displayedMonth: initialToday.month,
  selectedDate: { ...initialToday },
  currentTab: "TODAY", // TODAY | CALENDAR
  showSettings: false,
  showNamePicker: false,
  onboardingSelection: null,
  onboardingQuery: "",
  pickerQuery: ""
};

function findNicknameForShownName(shownName, nicknameMap) {
  if (!shownName) return null;
  const trimmed = shownName.trim().toLowerCase();
  for (const [nick, shown] of Object.entries(nicknameMap)) {
    if (shown.trim().toLowerCase() === trimmed || nick.trim().toLowerCase() === trimmed) {
      return nick;
    }
  }
  return null;
}

function resolveDisplayedUserName() {
  const nick = (state.prefs.selectedUserNickname || "").trim().toLowerCase();
  if (nick && state.nicknameToArabic[nick]) {
    return state.nicknameToArabic[nick];
  }
  const saved = (state.prefs.selectedUserName || "").trim();
  if (!saved) return null;
  return state.nicknameToArabic[saved.toLowerCase()] || saved;
}

function canGoToPreviousMonth() {
  return (
    state.displayedYear > state.todayDate.year ||
    (state.displayedYear === state.todayDate.year && state.displayedMonth > state.todayDate.month)
  );
}

async function runSync() {
  if (state.isSyncing) return;
  state.isSyncing = true;
  state.lastSyncFailed = false;
  render();

  const tKey = monthKey(state.todayDate.year, state.todayDate.month);
  const dKey = monthKey(state.displayedYear, state.displayedMonth);
  const nextMonthDate = new Date(state.todayDate.year, state.todayDate.month + 1, 1);
  const nKey = monthKey(nextMonthDate.getFullYear(), nextMonthDate.getMonth());

  const previousMap = state.nicknameToArabic;
  const outcome = await syncMonths([tKey, dKey, nKey]);

  if (outcome.syncTimestampMillis) {
    state.prefs.lastSyncTimeMillis = outcome.syncTimestampMillis;
  }

  const existingNick =
    state.prefs.selectedUserNickname ||
    findNicknameForShownName(state.prefs.selectedUserName, previousMap) ||
    findNicknameForShownName(state.prefs.selectedUserName, outcome.nicknameToArabic);

  if (existingNick) {
    const latestShown = outcome.nicknameToArabic[existingNick.toLowerCase()];
    if (latestShown && (latestShown !== state.prefs.selectedUserName || existingNick !== state.prefs.selectedUserNickname)) {
      state.prefs.selectedUserName = latestShown;
      state.prefs.selectedUserNickname = existingNick;
    }
  }
  savePreferences(state.prefs);

  state.isSyncing = false;
  state.lastSyncFailed = !outcome.syncSucceeded;
  state.shiftDefinitions = outcome.shiftDefinitions;
  state.schedulesByMonth = outcome.schedulesByMonth;
  state.monthStatuses = outcome.monthStatuses;
  state.allStaffNames = outcome.staffNames;
  state.nicknameToArabic = outcome.nicknameToArabic;
  render();
}

function ensureDisplayedMonthSyncedIfMissing() {
  const key = monthKey(state.displayedYear, state.displayedMonth);
  const status = state.monthStatuses[key];
  if (!status || status === MonthSyncStatus.OFFLINE_UNAVAILABLE) {
    runSync();
  }
}

function refreshTodayIfChanged() {
  const actual = getTodayDate();
  if (!sameCalendarDate(actual, state.todayDate)) {
    state.todayDate = actual;
    state.displayedYear = actual.year;
    state.displayedMonth = actual.month;
    state.selectedDate = { ...actual };
    render();
    runSync();
  }
}

function renderPersonalBanner(daySchedule, selectedUserName, isToday, nextShift) {
  if (!selectedUserName) {
    return `
      <button type="button" class="summary-banner pick-prompt" data-action="open-name-picker">
        <div class="summary-row">
          <div class="circle-badge">${Icons.personAdd(22)}</div>
          <div>
            <p class="summary-title">اختر اسمك من الإعدادات لتمييز مناوباتك</p>
            <p class="summary-sub" style="color: var(--primary); font-weight: 700;">تغيير الاسم</p>
          </div>
        </div>
      </button>
    `;
  }

  const userShifts = shiftsForPerson(daySchedule, selectedUserName, state.shiftDefinitions);
  const hasShift = userShifts.length > 0;
  const title = hasShift
    ? (isToday ? "مناوبتك اليوم" : "مناوبتك في هذا اليوم")
    : "يوم راحة لك";
  const subtitle = hasShift
    ? escapeHtml(selectedUserName)
    : (isToday ? "لا توجد لديك مناوبة مسجلة في جدول اليوم" : "لا توجد لديك مناوبة مسجلة في هذا اليوم");

  let extraHtml = "";
  if (hasShift) {
    extraHtml = `
      <div class="dept-chips-row">
        ${userShifts
          .map(
            (s) => `
          <span class="dept-chip">
            ${iconForShiftCode(s.code, 16)}
            <span>${escapeHtml(s.displayName)}</span>
          </span>
        `
          )
          .join("")}
      </div>
    `;
  } else if (isToday && nextShift) {
    const deptNames = nextShift.shifts.map((s) => escapeHtml(s.displayName)).join(" و ");
    const daysPhrase = formatDaysUntilArabic(nextShift.daysUntil);
    extraHtml = `
      <div class="next-shift-box">
        ${Icons.schedule(20)}
        <span>مناوبتك القادمة في قسم ${deptNames} ${escapeHtml(daysPhrase)}</span>
      </div>
    `;
  }

  return `
    <div class="summary-banner ${hasShift ? "has-shift" : ""}">
      <div class="summary-row">
        <div class="circle-badge">${hasShift ? Icons.eventAvailable(22) : Icons.nightlight(22)}</div>
        <div>
          <p class="summary-title">${title}</p>
          <p class="summary-sub">${subtitle}</p>
        </div>
      </div>
      ${extraHtml}
    </div>
  `;
}

function renderRoleCard(shift, daySchedule, selectedUserName) {
  const names = namesForShift(daySchedule, shift.code);
  const normSelected = selectedUserName ? selectedUserName.trim().toLowerCase() : "";
  const containsSelected = Boolean(normSelected) && names.some((n) => n.trim().toLowerCase() === normSelected);

  const namesHtml =
    names.length === 0
      ? `<p class="unassigned-text">لا يوجد مناوب</p>`
      : `<div class="names-flow">
          ${names
            .map((person) => {
              const isMe = Boolean(normSelected) && person.trim().toLowerCase() === normSelected;
              return `
                <span class="person-chip ${isMe ? "me" : ""}">
                  ${isMe ? Icons.star(13) : ""}
                  <span>${escapeHtml(person)}</span>
                </span>
              `;
            })
            .join("")}
        </div>`;

  return `
    <div class="role-card ${containsSelected ? "highlighted" : ""}">
      <div class="role-icon-box">${iconForShiftCode(shift.code, 20)}</div>
      <div style="flex:1; min-width:0;">
        <p class="role-title">${escapeHtml(shift.displayName)}</p>
        ${namesHtml}
      </div>
    </div>
  `;
}

function renderMonthUnavailable(mKey, status) {
  if (status === MonthSyncStatus.LOADING || (state.isSyncing && status !== MonthSyncStatus.NOT_PUBLISHED)) {
    return `
      <div class="unavailable-card">
        <div class="spinner lg"></div>
        <h3 class="unavailable-title">جارٍ تحميل جدول ${escapeHtml(mKey)}…</h3>
      </div>
    `;
  }
  const isOffline = status === MonthSyncStatus.OFFLINE_UNAVAILABLE;
  return `
    <div class="unavailable-card">
      ${isOffline ? Icons.cloudOff(36) : Icons.eventBusy(36)}
      <h3 class="unavailable-title">${isOffline ? "تعذر تحميل جدول هذا الشهر" : "لم يتم نشر جدول هذا الشهر بعد"}</h3>
      <p class="unavailable-sub">
        ${
          isOffline
            ? "تحقق من اتصالك بالإنترنت ثم أعد المحاولة."
            : `عند إضافة تبويب ${escapeHtml(mKey)} في جدول المناوبات سيظهر هنا تلقائياً.`
        }
      </p>
      <button type="button" class="tonal-btn" data-action="sync-now">
        ${Icons.refresh(18)}
        <span>تحديث الآن</span>
      </button>
    </div>
  `;
}

function renderOnboarding() {
  const q = state.onboardingQuery.trim().toLowerCase();
  const filtered = q
    ? state.allStaffNames.filter((n) => n.toLowerCase().includes(q))
    : state.allStaffNames;

  const chipsHtml =
    filtered.length === 0
      ? `<p style="text-align:center; color:var(--on-surface-variant); padding:24px;">لا توجد أسماء مطابقة للبحث</p>`
      : `<div class="chips-flow">
          ${filtered
            .map((name) => {
              const selected = state.onboardingSelection === name;
              return `
                <button type="button" class="staff-chip ${selected ? "selected" : ""}" data-action="onboarding-pick" data-name="${escapeHtml(name)}">
                  ${selected ? Icons.checkCircle(18) : ""}
                  <span>${escapeHtml(name)}</span>
                </button>
              `;
            })
            .join("")}
        </div>`;

  return `
    <div class="onboarding-page">
      <div class="onboarding-container">
        <div class="onboarding-badge">${Icons.badge(32)}</div>
        <h1 class="onboarding-title">مرحباً بك في مناوباتي</h1>
        <p class="onboarding-sub">اختر اسمك من الجدول لتمييز مناوباتك وأيام عملك في الشاشة الرئيسية والتقويم الشهري.</p>

        <div class="search-box">
          <span class="search-icon">${Icons.search(20)}</span>
          <input
            id="onboarding-search-input"
            class="search-input"
            type="search"
            placeholder="ابحث عن اسمك..."
            value="${escapeHtml(state.onboardingQuery)}"
            autocomplete="off"
          />
          ${
            state.onboardingQuery
              ? `<button type="button" class="search-clear" data-action="clear-onboarding-search" aria-label="مسح">${Icons.clear(18)}</button>`
              : ""
          }
        </div>

        <div id="onboarding-chips-container" class="onboarding-chips-scroll">
          ${chipsHtml}
        </div>

        <button
          id="onboarding-confirm-btn"
          type="button"
          class="primary-cta"
          data-action="onboarding-confirm"
          ${state.onboardingSelection ? "" : "disabled"}
        >
          ${state.onboardingSelection ? `حفظ والمتابعة (${escapeHtml(state.onboardingSelection)})` : "حفظ والمتابعة"}
        </button>

        <button type="button" class="text-cta" data-action="onboarding-skip">
          المتابعة بدون تحديد اسم
        </button>
      </div>
    </div>
  `;
}

function renderTodayScreen(selectedUserName) {
  const tKey = monthKey(state.todayDate.year, state.todayDate.month);
  const monthSchedule = state.schedulesByMonth[tKey] || {};
  const todaySchedule = monthSchedule[state.todayDate.dayOfMonth] || null;
  const todayStatus =
    state.monthStatuses[tKey] ||
    (state.isSyncing ? MonthSyncStatus.LOADING : MonthSyncStatus.NOT_PUBLISHED);

  const nextShift = selectedUserName
    ? findNextShiftAcrossMonths(state.todayDate, state.schedulesByMonth, state.shiftDefinitions, selectedUserName)
    : null;

  const installTip =
    isIosSafariNotStandalone() && !state.prefs.dismissedInstallTip
      ? `
        <div class="ios-install-banner">
          <div class="ios-install-icon">
            <img src="./assets/icons/apple-touch-icon.png" alt="مناوباتي" />
          </div>
          <div class="ios-install-text">
            <strong>أضف مناوباتي للشاشة الرئيسية</strong>
            <span>اضغط زر المشاركة ${Icons.iosShare(14)} في سفاري ثم اختر «إضافة إلى الصفحة الرئيسية».</span>
          </div>
          <button type="button" class="icon-btn" data-action="dismiss-install-tip" aria-label="إغلاق">
            ${Icons.clear(18)}
          </button>
        </div>
      `
      : "";

  const bodyHtml =
    !todaySchedule && todayStatus !== MonthSyncStatus.LOADED
      ? renderMonthUnavailable(tKey, todayStatus)
      : `
        ${renderPersonalBanner(todaySchedule, selectedUserName, true, nextShift)}
        <h2 class="section-header">كافة مناوبات اليوم</h2>
        <div class="shifts-grid two-col">
          ${state.shiftDefinitions
            .map((shift) => renderRoleCard(shift, todaySchedule, selectedUserName))
            .join("")}
        </div>
      `;

  return `
    <div class="main-scroll">
      ${installTip}
      <section class="hero-card">
        <div class="hero-content">
          <div class="hero-badges">
            <span class="badge-primary">
              ${Icons.today(false, 15)}
              <span>اليوم</span>
            </span>
            <span class="badge-muted">اليوم ${state.todayDate.dayOfMonth} من الشهر</span>
          </div>
          <h2 class="hero-date">${escapeHtml(fullArabicDate(state.todayDate))}</h2>
        </div>
      </section>
      ${bodyHtml}
    </div>
  `;
}

function renderCalendarScreen(selectedUserName) {
  const mKey = monthKey(state.displayedYear, state.displayedMonth);
  const scheduleByDay = state.schedulesByMonth[mKey] || {};
  const hasMonthData = Object.keys(scheduleByDay).length > 0;
  const status =
    state.monthStatuses[mKey] ||
    (state.isSyncing ? MonthSyncStatus.LOADING : MonthSyncStatus.NOT_PUBLISHED);

  const daysCount = daysInMonth(state.displayedYear, state.displayedMonth);
  const startOffset = firstDayOffsetSaturdayStart(state.displayedYear, state.displayedMonth);

  let userShiftDaysCount = 0;
  if (selectedUserName && hasMonthData) {
    for (let d = 1; d <= daysCount; d++) {
      if (dayHasPerson(scheduleByDay[d], selectedUserName, state.shiftDefinitions)) {
        userShiftDaysCount++;
      }
    }
  }

  const cellsHtml = [];
  for (let i = 0; i < startOffset; i++) {
    cellsHtml.push(`<div style="height:48px;"></div>`);
  }
  for (let d = 1; d <= daysCount; d++) {
    const cellDate = { year: state.displayedYear, month: state.displayedMonth, dayOfMonth: d };
    const isToday = sameCalendarDate(cellDate, state.todayDate);
    const isSelected = sameCalendarDate(cellDate, state.selectedDate);
    const hasShift = Boolean(selectedUserName) && dayHasPerson(scheduleByDay[d], selectedUserName, state.shiftDefinitions);

    const classes = [
      "cal-day-cell",
      hasShift ? "has-shift" : "",
      isSelected ? "is-selected" : "",
      isToday ? "is-today" : ""
    ]
      .filter(Boolean)
      .join(" ");

    cellsHtml.push(`
      <button type="button" class="${classes}" data-action="select-day" data-day="${d}">
        <span>${d}</span>
        ${isToday ? '<span class="today-dot"></span>' : ""}
      </button>
    `);
  }

  const selectedSchedule = scheduleByDay[state.selectedDate.dayOfMonth] || null;
  const detailHtml = !hasMonthData
    ? renderMonthUnavailable(mKey, status)
    : `
      <h2 class="section-header" style="margin-top:0;">مناوبات يوم ${escapeHtml(fullArabicDate(state.selectedDate))}</h2>
      ${renderPersonalBanner(
        selectedSchedule,
        selectedUserName,
        sameCalendarDate(state.selectedDate, state.todayDate),
        null
      )}
      <div class="shifts-grid">
        ${state.shiftDefinitions
          .map((shift) => renderRoleCard(shift, selectedSchedule, selectedUserName))
          .join("")}
      </div>
    `;

  return `
    <div class="main-scroll calendar-scroll calendar-expanded-grid">
      <section class="calendar-card">
        <div class="cal-header-row">
          <div class="cal-month-nav">
            <button
              type="button"
              class="icon-btn"
              data-action="prev-month"
              ${canGoToPreviousMonth() ? "" : "disabled"}
              aria-label="الشهر السابق"
            >
              ${Icons.chevronRight(24)}
            </button>
            <h2 class="cal-month-title">${escapeHtml(monthYearTitle(state.displayedYear, state.displayedMonth))}</h2>
            <button
              type="button"
              class="icon-btn"
              data-action="next-month"
              aria-label="الشهر التالي"
            >
              ${Icons.chevronLeft(24)}
            </button>
          </div>
          <button type="button" class="tonal-btn" data-action="jump-today">
            ${Icons.today(false, 16)}
            <span>اليوم</span>
          </button>
        </div>

        ${
          selectedUserName && hasMonthData
            ? `
              <div class="cal-user-stats">
                <span class="cal-user-stats-name">${escapeHtml(selectedUserName)}</span>
                <span class="cal-user-stats-count">عدد مناوباتك هذا الشهر: ${userShiftDaysCount}</span>
              </div>
            `
            : ""
        }

        <div class="weekdays-row">
          ${ARABIC_WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join("")}
        </div>

        <div class="cal-days-grid">
          ${cellsHtml.join("")}
        </div>

        <div class="cal-legend">
          ${
            selectedUserName
              ? `<span class="legend-item"><span class="legend-dot" style="background:var(--hl-accent);"></span><span>يوم مناوبتك</span></span>`
              : ""
          }
          <span class="legend-item"><span class="legend-dot" style="background:var(--primary-container); border:1.5px solid var(--primary);"></span><span>اليوم المحدد</span></span>
          <span class="legend-item"><span class="legend-dot" style="border:1.5px solid var(--tertiary);"></span><span>تاريخ اليوم</span></span>
        </div>
      </section>

      <div class="calendar-detail-pane">
        ${detailHtml}
      </div>
    </div>
  `;
}

function renderSettingsSheet(selectedUserName) {
  const syncStatusText = state.isSyncing
    ? "جارٍ تحديث الجداول…"
    : state.lastSyncFailed
      ? "تعذر الاتصال — يتم عرض النسخة المحفوظة"
      : `آخر تحديث: ${formatSyncTimestampArabic(state.prefs.lastSyncTimeMillis)}`;

  return `
    <div class="backdrop" data-action="close-settings-backdrop">
      <div class="ios-sheet" role="dialog" aria-modal="true" aria-label="التخصيص والإعدادات">
        <div class="sheet-handle"></div>
        <div class="sheet-header">
          <h2 class="sheet-title">التخصيص والإعدادات</h2>
          <button type="button" class="text-action-btn" data-action="close-settings">إغلاق</button>
        </div>

        <div class="settings-section">
          <div class="settings-section-title">${Icons.person(20)}<span>الاسم المميز في الجدول</span></div>
          <div class="settings-box">
            <span style="font-weight:700; color:${selectedUserName ? "var(--hl-accent)" : "var(--on-surface-variant)"};">
              ${selectedUserName ? escapeHtml(selectedUserName) : "لم يتم تحديد اسم"}
            </span>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${
                selectedUserName
                  ? `<button type="button" class="text-action-btn" data-action="clear-user-name">إلغاء تحديد الاسم</button>`
                  : ""
              }
              <button type="button" class="outlined-btn" data-action="open-name-picker">تغيير الاسم</button>
            </div>
          </div>
        </div>

        <div class="divider"></div>

        <div class="settings-section">
          <div class="settings-section-title">${Icons.palette(20)}<span>سمات التطبيق (٨ سمات)</span></div>
          <div class="themes-grid">
            ${APP_THEMES.map((t) => {
              const selected = t.id === state.prefs.themeId;
              return `
                <button type="button" class="theme-card ${selected ? "selected" : ""}" data-action="select-theme" data-theme-id="${t.id}">
                  <span class="theme-card-left">
                    <span class="theme-swatch-outer" style="background:${t.previewBackground};">
                      <span class="theme-swatch-inner" style="background:${t.previewPrimary};"></span>
                    </span>
                    <span class="theme-name">${escapeHtml(t.arabicName)}</span>
                  </span>
                  ${selected ? `<span style="color:var(--primary); display:flex;">${Icons.check(18)}</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <div class="divider"></div>

        <div class="settings-section">
          <div class="settings-section-title" style="color:var(--hl-accent);">${Icons.colorLens(20)}<span style="color:var(--on-surface);">لون تمييز اسمك وأيام مناوباتك</span></div>
          <div class="highlights-flow">
            ${HIGHLIGHT_COLORS.map((hl) => {
              const selected = hl.id === state.prefs.highlightColorId;
              return `
                <button
                  type="button"
                  class="highlight-pill"
                  data-action="select-highlight"
                  data-highlight-id="${hl.id}"
                  style="${selected ? `background:${hl.accent}; border-color:${hl.accent}; color:${hl.onAccent};` : ""}"
                >
                  <span class="highlight-dot" style="background:${selected ? hl.onAccent : hl.accent}; color:${hl.accent};">
                    ${selected ? Icons.check(12) : ""}
                  </span>
                  <span>${escapeHtml(hl.arabicName)}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <div class="divider"></div>

        <div class="settings-section">
          <div class="settings-section-title">${Icons.cloudDone(20)}<span>مزامنة الجدول</span></div>
          <div class="settings-box">
            <span style="font-size:0.84rem; color:var(--on-surface-variant); flex:1;">${escapeHtml(syncStatusText)}</span>
            <button type="button" class="outlined-btn" data-action="sync-now" ${state.isSyncing ? "disabled" : ""}>
              ${state.isSyncing ? '<span class="spinner" style="width:16px;height:16px;"></span>' : Icons.refresh(18)}
              <span>تحديث الآن</span>
            </button>
          </div>
        </div>

        <div class="divider"></div>

        <div class="settings-section">
          <div class="settings-section-title">${Icons.iosShare(20)}<span>التثبيت كتطبيق على iPhone / iPad</span></div>
          <div class="settings-box" style="font-size:0.84rem; line-height:1.6; color:var(--on-surface-variant);">
            افتح الموقع في متصفح <strong>Safari</strong>، اضغط على أيقونة <strong>المشاركة</strong> أسفل الشاشة ثم اختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong> ليظهر بأيقونة مناوباتي ويعمل بدون إنترنت.
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderNamePickerModal(selectedUserName) {
  const q = state.pickerQuery.trim().toLowerCase();
  const filtered = q
    ? state.allStaffNames.filter((n) => n.toLowerCase().includes(q))
    : state.allStaffNames;

  return `
    <div class="backdrop center-modal" data-action="close-picker-backdrop">
      <div class="picker-dialog" role="dialog" aria-modal="true" aria-label="اختر اسمك">
        <h2 class="sheet-title">اختر اسمك</h2>
        <div class="search-box">
          <span class="search-icon">${Icons.search(20)}</span>
          <input
            id="picker-search-input"
            class="search-input"
            type="search"
            placeholder="ابحث عن اسمك..."
            value="${escapeHtml(state.pickerQuery)}"
            autocomplete="off"
          />
          ${
            state.pickerQuery
              ? `<button type="button" class="search-clear" data-action="clear-picker-search" aria-label="مسح">${Icons.clear(18)}</button>`
              : ""
          }
        </div>
        <div id="picker-list-container" class="picker-list">
          ${
            filtered.length === 0
              ? `<p style="padding:12px; color:var(--on-surface-variant);">لا توجد أسماء مطابقة للبحث</p>`
              : filtered
                  .map((name) => {
                    const isSel = selectedUserName && name.toLowerCase() === selectedUserName.toLowerCase();
                    return `
                      <button type="button" class="picker-item ${isSel ? "selected" : ""}" data-action="pick-user-name" data-name="${escapeHtml(name)}">
                        <span>${escapeHtml(name)}</span>
                        ${isSel ? Icons.check(18) : ""}
                      </button>
                    `;
                  })
                  .join("")
          }
        </div>
        <div style="display:flex; justify-content:flex-end;">
          <button type="button" class="text-action-btn" data-action="close-name-picker">إغلاق</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  applyThemeAndHighlight(state.prefs.themeId, state.prefs.highlightColorId);
  const root = document.getElementById("app");
  if (!root) return;

  if (!state.prefs.hasCompletedOnboarding) {
    root.innerHTML = renderOnboarding();
    return;
  }

  const selectedUserName = resolveDisplayedUserName();

  root.innerHTML = `
    <div class="app-shell">
      <header class="ios-topbar">
        <div class="ios-topbar-inner">
          <div class="topbar-start">
            ${
              selectedUserName
                ? `<button type="button" class="user-pill-btn" data-action="open-name-picker">${escapeHtml(selectedUserName)}</button>`
                : ""
            }
          </div>
          <h1 class="topbar-title">مناوباتي</h1>
          <div class="topbar-actions">
            <button type="button" class="icon-btn" data-action="sync-now" ${state.isSyncing ? "disabled" : ""} aria-label="تحديث الجدول">
              ${state.isSyncing ? '<span class="spinner"></span>' : Icons.refresh(22)}
            </button>
            <button type="button" class="icon-btn" data-action="open-settings" aria-label="الإعدادات والمظهر">
              ${Icons.palette(22)}
            </button>
          </div>
        </div>
      </header>

      <main class="main-layout">
        <aside class="nav-rail" aria-label="التنقل">
          <button type="button" class="rail-item ${state.currentTab === "TODAY" ? "active" : ""}" data-action="switch-tab" data-tab="TODAY">
            ${Icons.today(state.currentTab === "TODAY", 22)}
            <span>مناوبات اليوم</span>
          </button>
          <button type="button" class="rail-item ${state.currentTab === "CALENDAR" ? "active" : ""}" data-action="switch-tab" data-tab="CALENDAR">
            ${Icons.calendar(state.currentTab === "CALENDAR", 22)}
            <span>التقويم الشهري</span>
          </button>
        </aside>

        ${state.currentTab === "TODAY" ? renderTodayScreen(selectedUserName) : renderCalendarScreen(selectedUserName)}
      </main>

      <nav class="ios-bottom-bar" aria-label="التنقل السفلي">
        <div class="bottom-bar-inner">
          <button type="button" class="tab-btn ${state.currentTab === "TODAY" ? "active" : ""}" data-action="switch-tab" data-tab="TODAY">
            <span class="tab-pill">${Icons.today(state.currentTab === "TODAY", 21)}</span>
            <span>مناوبات اليوم</span>
          </button>
          <button type="button" class="tab-btn ${state.currentTab === "CALENDAR" ? "active" : ""}" data-action="switch-tab" data-tab="CALENDAR">
            <span class="tab-pill">${Icons.calendar(state.currentTab === "CALENDAR", 21)}</span>
            <span>التقويم الشهري</span>
          </button>
        </div>
      </nav>

      ${state.showSettings ? renderSettingsSheet(selectedUserName) : ""}
      ${state.showNamePicker ? renderNamePickerModal(selectedUserName) : ""}
    </div>
  `;
}

// Event Delegation (keeps search input focus intact while typing)
document.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;

  if (target.id === "onboarding-search-input") {
    state.onboardingQuery = target.value;
    const container = document.getElementById("onboarding-chips-container");
    if (container) {
      const q = state.onboardingQuery.trim().toLowerCase();
      const filtered = q ? state.allStaffNames.filter((n) => n.toLowerCase().includes(q)) : state.allStaffNames;
      container.innerHTML =
        filtered.length === 0
          ? `<p style="text-align:center; color:var(--on-surface-variant); padding:24px;">لا توجد أسماء مطابقة للبحث</p>`
          : `<div class="chips-flow">${filtered
              .map((name) => {
                const selected = state.onboardingSelection === name;
                return `<button type="button" class="staff-chip ${selected ? "selected" : ""}" data-action="onboarding-pick" data-name="${escapeHtml(name)}">${selected ? Icons.checkCircle(18) : ""}<span>${escapeHtml(name)}</span></button>`;
              })
              .join("")}</div>`;
    }
  } else if (target.id === "picker-search-input") {
    state.pickerQuery = target.value;
    const listEl = document.getElementById("picker-list-container");
    const selectedUserName = resolveDisplayedUserName();
    if (listEl) {
      const q = state.pickerQuery.trim().toLowerCase();
      const filtered = q ? state.allStaffNames.filter((n) => n.toLowerCase().includes(q)) : state.allStaffNames;
      listEl.innerHTML =
        filtered.length === 0
          ? `<p style="padding:12px; color:var(--on-surface-variant);">لا توجد أسماء مطابقة للبحث</p>`
          : filtered
              .map((name) => {
                const isSel = selectedUserName && name.toLowerCase() === selectedUserName.toLowerCase();
                return `<button type="button" class="picker-item ${isSel ? "selected" : ""}" data-action="pick-user-name" data-name="${escapeHtml(name)}"><span>${escapeHtml(name)}</span>${isSel ? Icons.check(18) : ""}</button>`;
              })
              .join("");
    }
  }
});

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  // Close sheet/modal if tapping the backdrop directly
  if (target.dataset && target.dataset.action === "close-settings-backdrop") {
    state.showSettings = false;
    render();
    return;
  }
  if (target.dataset && target.dataset.action === "close-picker-backdrop") {
    state.showNamePicker = false;
    state.pickerQuery = "";
    render();
    return;
  }

  const btn = target.closest("[data-action]");
  if (!btn) return;
  const action = btn.getAttribute("data-action");

  switch (action) {
    case "onboarding-pick": {
      const name = btn.getAttribute("data-name");
      state.onboardingSelection = state.onboardingSelection === name ? null : name;
      render();
      break;
    }
    case "clear-onboarding-search": {
      state.onboardingQuery = "";
      render();
      break;
    }
    case "onboarding-confirm": {
      const chosen = state.onboardingSelection;
      state.prefs.hasCompletedOnboarding = true;
      state.prefs.selectedUserName = chosen;
      state.prefs.selectedUserNickname = findNicknameForShownName(chosen, state.nicknameToArabic);
      savePreferences(state.prefs);
      render();
      break;
    }
    case "onboarding-skip": {
      state.prefs.hasCompletedOnboarding = true;
      state.prefs.selectedUserName = null;
      state.prefs.selectedUserNickname = null;
      savePreferences(state.prefs);
      render();
      break;
    }
    case "switch-tab": {
      const tab = btn.getAttribute("data-tab");
      if (tab === "TODAY" || tab === "CALENDAR") {
        state.currentTab = tab;
        render();
      }
      break;
    }
    case "sync-now": {
      runSync();
      break;
    }
    case "open-settings": {
      state.showSettings = true;
      render();
      break;
    }
    case "close-settings": {
      state.showSettings = false;
      render();
      break;
    }
    case "open-name-picker": {
      state.pickerQuery = "";
      state.showNamePicker = true;
      render();
      break;
    }
    case "close-name-picker": {
      state.showNamePicker = false;
      state.pickerQuery = "";
      render();
      break;
    }
    case "clear-picker-search": {
      state.pickerQuery = "";
      render();
      break;
    }
    case "pick-user-name": {
      const name = btn.getAttribute("data-name");
      state.prefs.selectedUserName = name;
      state.prefs.selectedUserNickname = findNicknameForShownName(name, state.nicknameToArabic);
      savePreferences(state.prefs);
      state.showNamePicker = false;
      state.pickerQuery = "";
      render();
      break;
    }
    case "clear-user-name": {
      state.prefs.selectedUserName = null;
      state.prefs.selectedUserNickname = null;
      savePreferences(state.prefs);
      render();
      break;
    }
    case "select-theme": {
      const id = Number(btn.getAttribute("data-theme-id"));
      if (!Number.isNaN(id)) {
        state.prefs.themeId = id;
        savePreferences(state.prefs);
        render();
      }
      break;
    }
    case "select-highlight": {
      const id = Number(btn.getAttribute("data-highlight-id"));
      if (!Number.isNaN(id)) {
        state.prefs.highlightColorId = id;
        savePreferences(state.prefs);
        render();
      }
      break;
    }
    case "select-day": {
      const day = Number(btn.getAttribute("data-day"));
      if (!Number.isNaN(day)) {
        const maxDays = daysInMonth(state.displayedYear, state.displayedMonth);
        state.selectedDate = {
          year: state.displayedYear,
          month: state.displayedMonth,
          dayOfMonth: Math.max(1, Math.min(day, maxDays))
        };
        render();
      }
      break;
    }
    case "prev-month": {
      if (!canGoToPreviousMonth()) break;
      const d = new Date(state.displayedYear, state.displayedMonth - 1, 1);
      state.displayedYear = d.getFullYear();
      state.displayedMonth = d.getMonth();
      const maxD = daysInMonth(state.displayedYear, state.displayedMonth);
      state.selectedDate = {
        year: state.displayedYear,
        month: state.displayedMonth,
        dayOfMonth: Math.min(state.selectedDate.dayOfMonth, maxD)
      };
      render();
      ensureDisplayedMonthSyncedIfMissing();
      break;
    }
    case "next-month": {
      const d = new Date(state.displayedYear, state.displayedMonth + 1, 1);
      state.displayedYear = d.getFullYear();
      state.displayedMonth = d.getMonth();
      const maxD = daysInMonth(state.displayedYear, state.displayedMonth);
      state.selectedDate = {
        year: state.displayedYear,
        month: state.displayedMonth,
        dayOfMonth: Math.min(state.selectedDate.dayOfMonth, maxD)
      };
      render();
      ensureDisplayedMonthSyncedIfMissing();
      break;
    }
    case "jump-today": {
      const t = getTodayDate();
      state.todayDate = t;
      state.displayedYear = t.year;
      state.displayedMonth = t.month;
      state.selectedDate = { ...t };
      render();
      break;
    }
    case "dismiss-install-tip": {
      state.prefs.dismissedInstallTip = true;
      savePreferences(state.prefs);
      render();
      break;
    }
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshTodayIfChanged();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

render();
runSync();

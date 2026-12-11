import { getLang, setLang, applyStaticTranslations, t } from '../lang/i18n.js';
import {
  state,
  saveLocalSettings,
  fmtMoney,
  fmtNum,
  fmtPct,
  fmtDate,
  fmtClientsCount,
  monthsBetween,
  escapeHTML,
  todayISO,
  parseISODate,
  round2,
  utcDayNum
} from './state.js';
import {
  dTotal,
  dPaid,
  isDone,
  daysLate,
  isDueWithinDays,
  getDealPaymentPlan,
  getNextUnpaidDueISO,
  buildDealSchedule
} from './finance.js';

const uiCallbacks = {
  render: null,
  syncSettings: null,
  onLanguageApplied: null,
  onSettingsChanged: null,
  getAutoBackupMeta: null
};

export function setUiCallbacks(callbacks = {}) {
  if (typeof callbacks.render === 'function') uiCallbacks.render = callbacks.render;
  if (typeof callbacks.syncSettings === 'function') uiCallbacks.syncSettings = callbacks.syncSettings;
  if (typeof callbacks.onLanguageApplied === 'function') uiCallbacks.onLanguageApplied = callbacks.onLanguageApplied;
  if (typeof callbacks.onSettingsChanged === 'function') uiCallbacks.onSettingsChanged = callbacks.onSettingsChanged;
  if (typeof callbacks.getAutoBackupMeta === 'function') uiCallbacks.getAutoBackupMeta = callbacks.getAutoBackupMeta;
}

// ========== التنبيهات (Toasts) ==========
export function showToast(msg, type = 'success', duration = 2300, customIcon = null, undoFn = null) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const effectiveDuration = typeof undoFn === 'function' ? Math.max(duration, 4800) : duration;
  const icons = {
    success: 'fa-solid fa-circle-check',
    error:   'fa-solid fa-circle-xmark',
    info:    'fa-solid fa-circle-info',
    warning: 'fa-solid fa-triangle-exclamation',
  };
  const safeType = icons[type] ? type : 'info';
  const rawIcon = typeof customIcon === 'string' ? customIcon.trim() : '';
  const isSafeFaIcon = /^<i\s+class="fa-(?:solid|regular|brands)\s+fa-[a-z0-9-]+(?:\s+fa-[a-z0-9-]+)*"(?:\s+style="color:#[a-f0-9]{3,8}")?><\/i>$/i.test(rawIcon);
  const iconHtml = isSafeFaIcon
    ? rawIcon
    : `<i class="${icons[safeType]}"></i>`;
  const undoBtnHtml = typeof undoFn === 'function'
    ? `<button type="button" class="toast-undo-btn"><i class="fa-solid fa-rotate-left"></i> ${escapeHTML(t('undoLabel'))}</button>`
    : '';
  const el = document.createElement('div');
  el.className = `toast toast-${safeType}`;
  el.innerHTML = `<div class="toast-top-row"><span class="toast-icon">${iconHtml}</span><span class="toast-text"></span>${undoBtnHtml}<button class="toast-close-btn" aria-label="${escapeHTML(t('closeNotifAria'))}"><i class="fa-solid fa-xmark"></i></button></div><div class="toast-progress"></div>`;
  const textSpan = el.querySelector('.toast-text');
  if (textSpan) textSpan.textContent = String(msg ?? '');
  container.appendChild(el);
  const progress = el.querySelector('.toast-progress');
  requestAnimationFrame(() => {
    el.classList.add('show');
    if (progress) {
      progress.style.transition = `transform ${effectiveDuration}ms linear`;
      progress.style.transform = 'scaleX(0)';
    }
  });
  let closed = false;
  const remove = (swipedUp = false) => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    if (swipedUp) {
      el.style.transition = 'transform 0.16s ease-out, opacity 0.16s ease-out';
      el.style.transform = 'translateY(-135%) scale(0.96)';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 170);
    } else {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 220);
    }
  };
  const timer = setTimeout(() => remove(false), effectiveDuration);
  el.querySelector('.toast-close-btn').onclick = () => remove(false);
  if (typeof undoFn === 'function') {
    el.querySelector('.toast-undo-btn').onclick = () => {
      remove(false);
      try { undoFn(); } catch (err) { console.error('Undo failed:', err); }
    };
  }

  let dragActive = false;
  let startY = 0;
  let startTime = 0;
  let lastDy = 0;
  const onStart = y => {
    if (closed) return;
    dragActive = true;
    startY = y;
    startTime = Date.now();
    lastDy = 0;
    el.style.transition = 'none';
  };
  const onMove = y => {
    if (!dragActive || closed) return;
    const rawDy = y - startY;
    lastDy = rawDy < 0 ? rawDy : rawDy * 0.18;
    el.style.transform = `translateY(${lastDy}px)`;
    el.style.opacity = lastDy < 0 ? String(Math.max(0.15, 1 + lastDy / 72)) : '1';
  };
  const onEnd = () => {
    if (!dragActive || closed) return;
    dragActive = false;
    const dt = Date.now() - startTime;
    if (lastDy <= -14 || (lastDy <= -5 && dt < 240)) {
      remove(true);
    } else {
      el.style.transition = '';
      el.style.transform = '';
      el.style.opacity = '';
    }
  };
  el.addEventListener('touchstart', e => {
    if (e.target.closest('button') || !e.touches?.[0]) return;
    onStart(e.touches[0].clientY);
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!dragActive || !e.touches?.[0]) return;
    onMove(e.touches[0].clientY);
  }, { passive: true });
  el.addEventListener('touchend', onEnd, { passive: true });
  el.addEventListener('touchcancel', onEnd, { passive: true });
  el.addEventListener('mousedown', e => {
    if (e.target.closest('button') || e.button !== 0) return;
    onStart(e.clientY);
    const handleMouseMove = ev => onMove(ev.clientY);
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      onEnd();
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  });
}

// ========== النوافذ المنبثقة والتأكيد ==========
export function showConfirm(msg, sub, onConfirm, confirmLabel = null) {
  const effectiveLabel = confirmLabel || t('btnDelete');
  document.getElementById('confirmMsg').textContent = msg;
  document.getElementById('confirmSub').textContent = sub || t('confirmDefaultSub');
  const btn = document.getElementById('confirmBtn');
  btn.innerHTML = (effectiveLabel === t('btnReplace') || effectiveLabel === t('btnRestore'))
    ? `<i class="fa-solid fa-rotate"></i> ${escapeHTML(effectiveLabel)}`
    : `<i class="fa-solid fa-trash"></i> ${escapeHTML(effectiveLabel)}`;
  btn.onclick = () => { closeModal('modalConfirm'); onConfirm(); };
  openModal('modalConfirm');
}

let lastFocusedElement = null;

export function isTouchViewport() {
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 768);
}

function resetSheetTransform(modal) {
  if (!modal) return;
  modal.style.backgroundColor = '';
  const box = modal.querySelector('.modal-box');
  if (box) {
    box.style.transform = '';
    box.style.opacity = '';
    box.style.transition = '';
    box.style.animation = '';
  }
}

function syncModalBodyLock() {
  const anyOpen = Boolean(document.querySelector('.modal-overlay.open'));
  document.body.classList.toggle('modal-open', anyOpen);
}

export function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  lastFocusedElement = document.activeElement;
  resetSheetTransform(modal);
  modal.classList.add('open');
  syncModalBodyLock();
  const box = modal.querySelector('.modal-box');
  if (box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
  setTimeout(() => {
    if (isTouchViewport()) {
      box?.focus({ preventScroll: true });
    } else {
      modal.querySelector('input:not([type="hidden"]),select,textarea,button')?.focus({ preventScroll: true });
    }
  }, 0);
}

export function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('open');
  resetSheetTransform(modal);
  syncModalBodyLock();
  if (!isTouchViewport() && lastFocusedElement?.isConnected) {
    lastFocusedElement.focus({ preventScroll: true });
  }
}

function initBottomSheetSwipeDismiss() {
  const hasScrolledChild = (target, root) => {
    let node = target;
    while (node && node !== root) {
      if (node.scrollHeight > node.clientHeight + 2 && node.scrollTop > 0) return true;
      node = node.parentElement;
    }
    return false;
  };
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    if (overlay.id === 'modalConfirm' || overlay.id === 'modalLogout' || overlay.id === 'modalCalendar') return;
    const box = overlay.querySelector('.modal-box');
    if (!box) return;
    let startY = 0, startX = 0, startTime = 0, currentY = 0, canDrag = false, isDragging = false, inTopZone = false;
    box.addEventListener('touchstart', e => {
      if (!overlay.classList.contains('open') || e.touches.length !== 1) return;
      if (e.target.closest('input, textarea, select, option')) { canDrag = false; return; }
      const t = e.touches[0];
      const rect = box.getBoundingClientRect();
      startY = t.clientY;
      startX = t.clientX;
      startTime = Date.now();
      currentY = 0;
      isDragging = false;
      inTopZone = (t.clientY - rect.top <= 58) || Boolean(e.target.closest('.modal-head'));
      canDrag = inTopZone || (box.scrollTop <= 0 && !hasScrolledChild(e.target, box));
    }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (!canDrag || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      if (!isDragging) {
        if (dy > 8 && Math.abs(dy) > Math.abs(dx)) {
          if (!inTopZone && (box.scrollTop > 0 || hasScrolledChild(e.target, box))) {
            canDrag = false;
            return;
          }
          isDragging = true;
          box.style.animation = 'none';
          box.style.transition = 'none';
        } else if (dy < -6 || Math.abs(dx) > 12) {
          canDrag = false;
          return;
        } else {
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      currentY = Math.max(0, dy);
      box.style.transform = `translateY(${currentY}px)`;
      const fade = Math.min(1, currentY / 320);
      overlay.style.backgroundColor = `rgba(15,23,42,${(0.54 * (1 - fade * 0.65)).toFixed(3)})`;
    }, { passive: false });
    const finishDrag = () => {
      if (!isDragging) { canDrag = false; return; }
      const dt = Math.max(1, Date.now() - startTime);
      const velocity = currentY / dt;
      const shouldClose = currentY > 95 || (currentY > 36 && velocity > 0.42);
      isDragging = false;
      canDrag = false;
      if (shouldClose) {
        box.style.transition = 'transform .2s ease-out, opacity .2s ease-out';
        box.style.transform = 'translateY(100%)';
        box.style.opacity = '0';
        overlay.style.backgroundColor = 'rgba(15,23,42,0)';
        setTimeout(() => {
          if (overlay.classList.contains('open')) closeModal(overlay.id);
          else resetSheetTransform(overlay);
        }, 190);
      } else {
        box.style.transition = 'transform .24s cubic-bezier(0.16, 1, 0.3, 1)';
        box.style.transform = 'translateY(0)';
        overlay.style.backgroundColor = '';
        setTimeout(() => {
          box.style.transition = '';
          if (!isDragging) box.style.transform = '';
        }, 250);
      }
    };
    box.addEventListener('touchend', finishDrag, { passive: true });
    box.addEventListener('touchcancel', finishDrag, { passive: true });
  });
}

// ========== قائمة الهيدر والقائمة الجانبية ==========
export function toggleHeaderMoreMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('headerMoreMenu');
  const btn = document.getElementById('btnHeaderMore');
  if (!menu) return;
  const willOpen = !menu.classList.contains('open');
  menu.classList.toggle('open', willOpen);
  if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
}

export function closeHeaderMoreMenu() {
  const menu = document.getElementById('headerMoreMenu');
  const btn = document.getElementById('btnHeaderMore');
  if (menu) menu.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

let sidebarSwipeTimer = null;

function resetSidebarSwipeStyles() {
  if (sidebarSwipeTimer) {
    clearTimeout(sidebarSwipeTimer);
    sidebarSwipeTimer = null;
  }
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (sidebar) {
    sidebar.style.transform = '';
    sidebar.style.transition = '';
  }
  if (overlay) {
    overlay.style.opacity = '';
    overlay.style.transition = '';
  }
}

export function toggleSidebar() {
  closeHeaderMoreMenu();
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const btn = document.getElementById('btnHamburger');
  if (!sidebar || !overlay) return;
  if (sidebar.classList.contains('open')) {
    closeSidebar();
  } else {
    resetSidebarSwipeStyles();
    sidebar.classList.add('open');
    sidebar.setAttribute('aria-hidden', 'false');
    overlay.classList.add('open');
    document.body.classList.add('sidebar-open');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }
}

export function closeSidebar() {
  resetSidebarSwipeStyles();
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const btn = document.getElementById('btnHamburger');
  if (sidebar) {
    sidebar.classList.remove('open');
    sidebar.setAttribute('aria-hidden', 'true');
  }
  overlay?.classList.remove('open');
  document.body.classList.remove('sidebar-open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function initSidebarSwipeDismiss() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar || !overlay) return;

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let currentDx = 0;
  let gestureDecided = false;
  let isDragging = false;
  let isLTR = false;

  const onTouchStart = e => {
    if (!sidebar.classList.contains('open') || e.touches?.length !== 1) return;
    resetSidebarSwipeStyles();
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    startTime = Date.now();
    currentDx = 0;
    gestureDecided = false;
    isDragging = false;
    isLTR = document.documentElement.getAttribute('dir') === 'ltr';
  };

  const onTouchMove = e => {
    if (!sidebar.classList.contains('open') || e.touches?.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;

    if (!gestureDecided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        gestureDecided = true;
        return;
      }
      const outwardDx = isLTR ? -dx : dx;
      if (outwardDx < -8) {
        gestureDecided = true;
        return;
      }
      if (outwardDx <= 2) return;
      gestureDecided = true;
      isDragging = true;
      sidebar.style.transition = 'none';
      overlay.style.transition = 'none';
    }

    if (!isDragging) return;
    if (e.cancelable) e.preventDefault();
    const width = sidebar.offsetWidth || 312;
    currentDx = isLTR ? Math.min(0, dx) : Math.max(0, dx);
    const progress = Math.min(1, Math.abs(currentDx) / width);
    sidebar.style.transform = `translate3d(${currentDx}px, 0, 0)`;
    overlay.style.opacity = String(Math.max(0, 1 - progress).toFixed(3));
  };

  const onTouchEnd = () => {
    if (!isDragging) return;
    isDragging = false;
    const dt = Math.max(1, Date.now() - startTime);
    const absDx = Math.abs(currentDx);
    const velocity = absDx / dt;
    const width = sidebar.offsetWidth || 312;
    const shouldClose = absDx > width * 0.28 || (absDx > 24 && velocity > 0.35);

    if (shouldClose) {
      sidebar.style.transition = 'transform .22s cubic-bezier(0.16, 1, 0.3, 1)';
      overlay.style.transition = 'opacity .22s ease';
      sidebar.style.transform = `translate3d(${isLTR ? '-100%' : '100%'}, 0, 0)`;
      overlay.style.opacity = '0';
      sidebarSwipeTimer = setTimeout(() => {
        sidebarSwipeTimer = null;
        closeSidebar();
      }, 220);
    } else {
      sidebar.style.transition = 'transform .26s cubic-bezier(0.16, 1, 0.3, 1)';
      overlay.style.transition = 'opacity .22s ease';
      sidebar.style.transform = 'translate3d(0, 0, 0)';
      overlay.style.opacity = '1';
      sidebarSwipeTimer = setTimeout(() => {
        sidebarSwipeTimer = null;
        if (sidebar.classList.contains('open')) resetSidebarSwipeStyles();
      }, 270);
    }
  };

  [sidebar, overlay].forEach(target => {
    target.addEventListener('touchstart', onTouchStart, { passive: true });
    target.addEventListener('touchmove', onTouchMove, { passive: false });
    target.addEventListener('touchend', onTouchEnd, { passive: true });
    target.addEventListener('touchcancel', onTouchEnd, { passive: true });
  });
}

export function toggleSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const isOpen = el.classList.contains('is-open');
  document.querySelectorAll('.sidebar-menu').forEach(menu => {
    menu.classList.remove('is-open');
    menu.style.display = '';
  });
  document.querySelectorAll('.sidebar-group').forEach(group => {
    group.classList.remove('is-open');
  });
  document.querySelectorAll('.sidebar-section-title').forEach(trigger => {
    trigger.setAttribute('aria-expanded', 'false');
  });
  if (!isOpen) {
    el.classList.add('is-open');
    const group = document.getElementById(`grp-${id}`) || el.closest('.sidebar-group');
    group?.classList.add('is-open');
    const trigger = document.getElementById(`btn-${id}`);
    trigger?.setAttribute('aria-expanded', 'true');
  }
}

// ========== الإعدادات والمظهر والخصوصية ==========
export function refreshAutoBackupSettingsUI() {
  const statusEl = document.getElementById('autoBackupStatusText');
  const dlBtn = document.getElementById('btnDownloadAutoBackup');
  const restoreBtn = document.getElementById('btnRestoreAutoBackup');
  const meta = uiCallbacks.getAutoBackupMeta?.() || { count: 0, latest: null };
  const hasLatest = Boolean(meta?.latest);
  if (statusEl) {
    if (hasLatest) {
      const dateStr = fmtDate(String(meta.latest.createdAt || '').slice(0, 10));
      const countStr = fmtClientsCount(meta.latest.clientsCount || 0);
      statusEl.textContent = `${t('autoBackupLatestLbl')} ${dateStr} (${countStr})`;
    } else {
      statusEl.textContent = t('autoBackupNoneYet');
    }
  }
  if (dlBtn) dlBtn.disabled = !hasLatest;
  if (restoreBtn) restoreBtn.disabled = !hasLatest;
}

export function openSettings() {
  document.getElementById('reminderEnabled').checked = state.appSettings.reminderEnabled !== false;
  document.getElementById('reminderDays').value = String(state.appSettings.reminderDays || 3);
  document.getElementById('browserNotifications').checked = state.appSettings.browserNotifications === true;
  const themeSel = document.getElementById('settingsThemeMode');
  if (themeSel) themeSel.value = getThemeMode();
  const darkChk = document.getElementById('settingsDarkMode');
  if (darkChk) darkChk.checked = document.body.classList.contains('dark-mode');
  const privChk = document.getElementById('settingsPrivacyMode');
  if (privChk) privChk.checked = document.body.classList.contains('privacy-mode');
  document.getElementById('arabicNumerals').checked = state.appSettings.arabicNumerals === true;
  const langSel = document.getElementById('settingsLanguage');
  if (langSel) langSel.value = getLang();
  const timeoutSel = document.getElementById('settingsSessionTimeout');
  if (timeoutSel) timeoutSel.value = String([0, 15, 30, 60].includes(Number(state.appSettings.sessionTimeoutMinutes)) ? Number(state.appSettings.sessionTimeoutMinutes) : 30);
  const autoBackupChk = document.getElementById('settingsAutoBackup');
  if (autoBackupChk) autoBackupChk.checked = state.appSettings.autoBackupEnabled !== false;
  const delRow = document.getElementById('deleteAccountSettingRow');
  if (delRow) delRow.style.display = state.currentUser ? 'flex' : 'none';
  refreshAutoBackupSettingsUI();
  refreshInstallUI();
  openModal('modalSettings');
}

export function saveSettings() {
  const timeoutEl = document.getElementById('settingsSessionTimeout');
  const rawTimeout = timeoutEl ? Number(timeoutEl.value) : Number(state.appSettings.sessionTimeoutMinutes);
  const sessionTimeoutMinutes = [0, 15, 30, 60].includes(rawTimeout) ? rawTimeout : 30;
  const autoBackupEl = document.getElementById('settingsAutoBackup');
  const autoBackupEnabled = autoBackupEl ? autoBackupEl.checked : state.appSettings.autoBackupEnabled !== false;
  state.appSettings = {
    ...state.appSettings,
    reminderEnabled: document.getElementById('reminderEnabled').checked,
    reminderDays: Number(document.getElementById('reminderDays').value) || 3,
    arabicNumerals: document.getElementById('arabicNumerals').checked,
    sessionTimeoutMinutes,
    autoBackupEnabled
  };
  try {
    saveLocalSettings(state.appSettings);
  } catch (error) {
    console.error('Failed to save preferences:', error);
    showToast(t('toastSettingsSaveError'), 'error');
    return;
  }
  uiCallbacks.onSettingsChanged?.();
  uiCallbacks.render?.();
  uiCallbacks.syncSettings?.(state.appSettings);
  checkDueReminders();
}

export function getSystemPrefersDark() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

export function getThemeMode(settings = state.appSettings) {
  const mode = settings?.themeMode;
  return mode === 'light' || mode === 'dark' || mode === 'auto' ? mode : 'auto';
}

export function resolveEffectiveDarkMode(settings = state.appSettings) {
  const mode = getThemeMode(settings);
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return getSystemPrefersDark();
}

export function syncThemeControls(enabled, mode = getThemeMode()) {
  const isAuto = mode === 'auto';
  const labelText = isAuto ? t('menuThemeAuto') : (enabled ? t('headerLightMode') : t('headerDarkMode'));
  const iconHtml = enabled ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
  const label = document.getElementById('darkModeLabel');
  if (label) label.textContent = labelText;
  const icon = document.querySelector('#btnDarkMode .item-icon');
  if (icon) icon.innerHTML = isAuto ? '<i class="fa-solid fa-circle-half-stroke"></i>' : iconHtml;
  const quick = document.getElementById('quickDark');
  if (quick) {
    quick.innerHTML = isAuto ? '<i class="fa-solid fa-circle-half-stroke"></i>' : iconHtml;
    quick.setAttribute('title', labelText);
    quick.setAttribute('aria-label', labelText);
  }
  const hdrThemeIcon = document.querySelector('#btnHeaderTheme i');
  if (hdrThemeIcon) hdrThemeIcon.className = isAuto ? 'fa-solid fa-circle-half-stroke' : (enabled ? 'fa-solid fa-sun' : 'fa-solid fa-moon');
  const hdrThemeLabel = document.getElementById('headerThemeLabel');
  if (hdrThemeLabel) hdrThemeLabel.textContent = labelText;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', enabled ? '#09090b' : '#ffffff');
  const appleStatusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleStatusMeta) appleStatusMeta.setAttribute('content', enabled ? 'black-translucent' : 'default');
  const themeSel = document.getElementById('settingsThemeMode');
  if (themeSel) themeSel.value = mode;
  const setting = document.getElementById('settingsDarkMode');
  if (setting) setting.checked = enabled;
}

export function setThemeMode(mode, { skipSync = false, skipSave = false } = {}) {
  const normalized = mode === 'light' || mode === 'dark' || mode === 'auto' ? mode : 'auto';
  state.appSettings.themeMode = normalized;
  const enabled = resolveEffectiveDarkMode(state.appSettings);
  state.appSettings.darkMode = enabled;
  document.body.classList.toggle('dark-mode', enabled);
  syncThemeControls(enabled, normalized);
  if (!skipSave) {
    try {
      saveLocalSettings(state.appSettings);
    } catch (error) {
      console.error('Failed to save theme preference:', error);
      showToast(t('toastThemeSaveError'), 'error');
    }
  }
  if (!skipSync) uiCallbacks.syncSettings?.(state.appSettings);
}

export function setDarkMode(enabled) {
  setThemeMode(enabled ? 'dark' : 'light');
}

export function toggleDarkMode() {
  const mode = getThemeMode();
  const sysDark = getSystemPrefersDark();
  const currentlyDark = document.body.classList.contains('dark-mode');
  if (mode === 'auto') {
    setThemeMode(currentlyDark ? 'light' : 'dark');
  } else if (mode === 'dark') {
    setThemeMode(sysDark ? 'light' : 'auto');
  } else {
    setThemeMode(!sysDark ? 'dark' : 'auto');
  }
}

export function syncPrivacyMasks(root = document) {
  if (!root || !root.querySelectorAll) return;
  const masked = document.body.classList.contains('privacy-mode');
  root.querySelectorAll('.money-mask').forEach(el => {
    if (masked) {
      if (!el.hasAttribute('data-real-val')) {
        el.setAttribute('data-real-val', el.textContent);
      }
      el.textContent = '*.**';
    } else if (el.hasAttribute('data-real-val')) {
      el.textContent = el.getAttribute('data-real-val');
      el.removeAttribute('data-real-val');
    }
  });
}

export function applyPrivacyUI(enabled) {
  document.body.classList.toggle('privacy-mode', Boolean(enabled));
  const btn = document.getElementById('btnPrivacyToggle');
  if (btn) {
    btn.classList.toggle('is-active', Boolean(enabled));
    btn.setAttribute('aria-pressed', String(Boolean(enabled)));
    btn.innerHTML = enabled ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
  }
  const setting = document.getElementById('settingsPrivacyMode');
  if (setting) setting.checked = Boolean(enabled);
  syncPrivacyMasks();
}

export function setPrivacyMode(enabled) {
  state.appSettings.privacyMode = Boolean(enabled);
  applyPrivacyUI(Boolean(enabled));
  try {
    saveLocalSettings(state.appSettings);
  } catch (error) {
    console.error('تعذر حفظ وضع الخصوصية:', error);
  }
  uiCallbacks.syncSettings?.(state.appSettings);
}

export function togglePrivacyMode() {
  const next = !document.body.classList.contains('privacy-mode');
  setPrivacyMode(next);
  showToast(t(next ? 'toastPrivacyOn' : 'toastPrivacyOff'), 'info', 2200);
}

let systemThemeListenerBound = false;
export function initSystemThemeListener() {
  if (systemThemeListenerBound || typeof window === 'undefined' || !window.matchMedia) return;
  systemThemeListenerBound = true;
  try {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (getThemeMode() === 'auto') {
        setThemeMode('auto', { skipSync: true, skipSave: true });
      }
    };
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', handleChange);
    else if (typeof mql.addListener === 'function') mql.addListener(handleChange);
  } catch {
    // ignore media query errors in non-standard environments
  }
}

export function applyRemoteSettings(settings) {
  const remoteThemeMode = settings?.themeMode === 'light' || settings?.themeMode === 'dark' || settings?.themeMode === 'auto'
    ? settings.themeMode
    : getThemeMode();
  const rawRemoteTimeout = Number(settings?.sessionTimeoutMinutes);
  const sessionTimeoutMinutes = [0, 15, 30, 60].includes(rawRemoteTimeout)
    ? rawRemoteTimeout
    : ([0, 15, 30, 60].includes(Number(state.appSettings?.sessionTimeoutMinutes)) ? Number(state.appSettings.sessionTimeoutMinutes) : 30);
  const autoBackupEnabled = settings?.autoBackupEnabled === undefined
    ? state.appSettings?.autoBackupEnabled !== false
    : settings.autoBackupEnabled !== false;
  state.appSettings = { ...state.appSettings, ...settings, themeMode: remoteThemeMode, sessionTimeoutMinutes, autoBackupEnabled };
  if (settings?.lang === 'ar' || settings?.lang === 'en') {
    const nextLang = setLang(settings.lang);
    state.appSettings.lang = nextLang;
    applyStaticTranslations(nextLang);
    uiCallbacks.onLanguageApplied?.(nextLang);
  }
  setThemeMode(remoteThemeMode, { skipSync: true, skipSave: true });
  try {
    saveLocalSettings(state.appSettings);
  } catch (error) {
    console.error('Failed to save synced settings:', error);
  }
  applyPrivacyUI(state.appSettings.privacyMode === true);
  refreshAutoBackupSettingsUI();
  uiCallbacks.onSettingsChanged?.();
  uiCallbacks.render?.();
}

export function applyInitialThemeAndPrivacy() {
  initSystemThemeListener();
  setThemeMode(getThemeMode(), { skipSync: true, skipSave: true });
  applyPrivacyUI(state.appSettings.privacyMode === true);
}

export function scrollToTopHome() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export async function toggleBrowserNotifications(enabled) {
  if (!enabled) {
    state.appSettings.browserNotifications = false;
    saveSettings();
    return;
  }
  if (!('Notification' in window)) {
    document.getElementById('browserNotifications').checked = false;
    showToast(t('toastNotifUnsupported'), 'error');
    return;
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch (error) {
      console.error('Failed to request notification permission:', error);
      document.getElementById('browserNotifications').checked = false;
      showToast(t('toastNotifReqError'), 'error');
      return;
    }
  }
  if (permission !== 'granted') {
    document.getElementById('browserNotifications').checked = false;
    showToast(t('toastNotifDenied'), 'error');
    return;
  }
  state.appSettings.browserNotifications = true;
  saveSettings();
}

// ========== تنبيه الأقساط ==========
let alertTimer = null;

export function showAlert(title, body) {
  const overlay = document.getElementById('alertOverlay');
  const bar = document.getElementById('alertBar');
  const line = document.getElementById('alertLine');
  const titleEl = document.getElementById('alertTitle');
  const bodyEl = document.getElementById('alertBody');
  if (!overlay || !bar) return;
  titleEl.textContent = title || t('alertTitleDefault');
  bodyEl.innerHTML = body || '';
  line.style.transition = 'none';
  line.style.width = '0%';
  setTimeout(() => {
    line.style.transition = 'width 5s linear';
    line.style.width = '100%';
  }, 50);
  overlay.classList.add('show');
  bar.classList.add('show');
  clearTimeout(alertTimer);
  alertTimer = setTimeout(closeAlert, 5000);
}

export function closeAlert() {
  clearTimeout(alertTimer);
  const bar = document.getElementById('alertBar');
  const overlay = document.getElementById('alertOverlay');
  if (bar) bar.classList.remove('show');
  if (overlay) overlay.classList.remove('show');
}

export function checkDueReminders() {
  if (state.appSettings.reminderEnabled === false || !state.persons.length) return;
  const reminders = [];
  state.persons.forEach(person => (person.deals || []).forEach(deal => {
    if (deal.archived || isDone(deal)) return;
    const lateDays = daysLate(deal);
    if (lateDays > 0) reminders.push({ person, deal, lateDays });
    else if (isDueWithinDays(deal, Number(state.appSettings.reminderDays) || 3)) {
      const due = parseISODate(getNextUnpaidDueISO(deal));
      const today = parseISODate(todayISO());
      if (due && today) reminders.push({ person, deal, daysLeft: utcDayNum(due) - utcDayNum(today) });
    }
  }));
  if (!reminders.length) return;
  const today = todayISO();
  const reminderKey = `remindersShownOn:${state.currentUser?.uid || 'local'}`;
  try {
    if (localStorage.getItem(reminderKey) === today) return;
    localStorage.setItem(reminderKey, today);
  } catch (error) {
    console.error('Failed to store daily reminder state:', error);
  }
  const topReminders = reminders.slice(0, 8);
  const plainLines = topReminders.map(({ person, deal, daysLeft, lateDays }) =>
    `${deal.deviceName || t('dealWord')} · ${person.name} — ${lateDays ? t('statusLateDays', { n: fmtNum(lateDays) }) : t('alertDueInDays', { n: fmtNum(daysLeft) })} · ${fmtMoney(Math.max(0, round2(dTotal(deal) - dPaid(deal))))}`
  );
  if (state.appSettings.browserNotifications && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(t('alertReminderTitle'), { body: plainLines.join(' | '), icon: './icon-192.png' });
    } catch (error) {
      console.error('Failed to show browser notification:', error);
      showToast(t('toastNotifShowError'), 'error');
    }
  } else {
    showAlert(t('alertReminderTitle'), plainLines.map(line => escapeHTML(line)).join('<br>'));
  }
}

export function normalizeWhatsAppDigits(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.replace(/^00+/, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : '';
}

export function openWhatsAppUrl(url, fallbackText = '') {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch (error) {
    console.error('Failed to open WhatsApp link:', error);
    if (fallbackText) copyTextWithFallback(fallbackText);
    return false;
  }
}

export function buildSmartDealWhatsAppMessage(person, deal) {
  const clientName = String(person?.name || '').trim() || t('clientWord');
  const baseDevice = String(deal?.deviceName || '').trim() || t('unnamedDeal');
  const count = Math.max(1, Math.floor(Number(deal?.deviceCount) || 1));
  const deviceLabel = count > 1 ? `${baseDevice} (×${fmtNum(count)})` : baseDevice;

  const total = dTotal(deal);
  const paid = dPaid(deal);
  const rem = Math.max(0, round2(total - paid));
  const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
  const done = isDone(deal);
  const late = daysLate(deal);
  const plan = getDealPaymentPlan(deal);
  const months = Math.max(1, Number(deal?.months) || monthsBetween(deal?.dateFrom, deal?.dateTo));
  const schedule = buildDealSchedule(deal);
  const nextRow = schedule.find(row => row.remainingForMonth > 0.01);
  const overdueRows = schedule.filter(row => row.state === 'late' && row.remainingForMonth > 0.01);
  const paidInstallments = schedule.filter(row => row.state === 'paid').length;
  const nextDueIso = getNextUnpaidDueISO(deal);
  const dueDateObj = parseISODate(nextDueIso);
  const daysUntilDue = dueDateObj ? utcDayNum(dueDateObj) - utcDayNum(new Date()) : null;
  const reminderThreshold = Math.max(Number(state.appSettings?.reminderDays) || 3, 7);

  const payments = Array.isArray(deal?.payments) ? deal.payments : [];
  let lastPayment = null;
  if (payments.length) {
    lastPayment = payments
      .map((p, idx) => ({ p, idx }))
      .sort((a, b) => String(b.p?.date || '').localeCompare(String(a.p?.date || '')) || (b.idx - a.idx))[0]?.p;
  }

  let statusTitleKey = 'waStatusActiveTitle';
  let statusBodyKey = 'waStatusActiveBody';
  let statusParams = { device: deviceLabel };
  let closingKey = 'waClosingActive';

  if (done) {
    statusTitleKey = 'waStatusDoneTitle';
    statusBodyKey = 'waStatusDoneBody';
    closingKey = 'waClosingDone';
  } else if (late > 0) {
    statusTitleKey = 'waStatusLateTitle';
    statusBodyKey = 'waStatusLateBody';
    statusParams = { device: deviceLabel, days: fmtNum(late) };
    closingKey = 'waClosingLate';
  } else if (daysUntilDue === 0) {
    statusTitleKey = 'waStatusDueTodayTitle';
    statusBodyKey = 'waStatusDueTodayBody';
    closingKey = 'waClosingDue';
  } else if (daysUntilDue !== null && daysUntilDue > 0 && daysUntilDue <= reminderThreshold) {
    statusTitleKey = 'waStatusDueSoonTitle';
    statusBodyKey = 'waStatusDueSoonBody';
    statusParams = { device: deviceLabel, days: fmtNum(daysUntilDue) };
    closingKey = 'waClosingDue';
  }

  const detailLines = [t('waLineDeal', { device: deviceLabel })];

  if (!done) {
    if (plan === 'lump_sum') {
      detailLines.push(t('waLinePlanLump'));
      if (nextDueIso) detailLines.push(t('waLineDueDate', { date: fmtDate(nextDueIso) }));
      if (late > 0) {
        detailLines.push(t('waLineOverdueNow', { amt: fmtMoney(rem) }));
      }
    } else {
      if (late > 0) {
        const overdueDueNow = round2(overdueRows.reduce((s, r) => s + r.remainingForMonth, 0)) || (nextRow?.remainingForMonth || rem);
        if (nextRow) {
          detailLines.push(t('waLineInstallmentNow', { n: fmtNum(nextRow.index), total: fmtNum(months) }));
        }
        detailLines.push(t('waLineOverdueNow', { amt: fmtMoney(overdueDueNow) }));
        if (nextDueIso) detailLines.push(t('waLineDueDate', { date: fmtDate(nextDueIso) }));
      } else {
        if (nextRow) {
          detailLines.push(t('waLineInstallmentNext', {
            n: fmtNum(nextRow.index),
            total: fmtNum(months),
            amt: fmtMoney(nextRow.remainingForMonth)
          }));
        }
        if (nextDueIso) detailLines.push(t('waLineDueDate', { date: fmtDate(nextDueIso) }));
      }
      detailLines.push(t('waLinePaidInstallments', { paid: fmtNum(paidInstallments), total: fmtNum(months) }));
    }
  }

  detailLines.push(t('waLineTotal', { amt: fmtMoney(total) }));
  detailLines.push(t('waLinePaid', { amt: fmtMoney(paid), pct: fmtPct(pct) }));
  detailLines.push(t('waLineRemaining', { amt: fmtMoney(rem) }));

  if (lastPayment && Number(lastPayment.amount) > 0) {
    detailLines.push(t('waLineLastPayment', {
      amt: fmtMoney(lastPayment.amount),
      date: fmtDate(lastPayment.date)
    }));
  }
  if (deal?.dateFrom && deal?.dateTo) {
    detailLines.push(t('waLinePeriod', {
      from: fmtDate(deal.dateFrom),
      to: fmtDate(deal.dateTo)
    }));
  }

  return [
    t('waGreeting', { name: clientName }),
    '',
    t(statusTitleKey),
    t(statusBodyKey, statusParams),
    t('waDetailsSep'),
    ...detailLines,
    '',
    t(closingKey)
  ].join('\n');
}

export function shareDealWhatsApp(pid, did) {
  const person = state.persons.find(p => p.id === pid);
  const deal = person?.deals?.find(d => d.id === did);
  if (!person || !deal) return;

  const msg = buildSmartDealWhatsAppMessage(person, deal);
  const rawPhone = String(deal.phone || '').trim();
  const digits = normalizeWhatsAppDigits(rawPhone);

  if (rawPhone && !digits) {
    showToast(t('whatsappInvalidPhoneFallback'), 'info', 3000);
  }

  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  openWhatsAppUrl(url, msg);
}

export function shareWhatsApp(phone, name, device, remaining) {
  const msg = t('whatsappTemplate', { name, device, remaining });
  const rawPhone = String(phone || '').trim();
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (rawPhone && !digits) {
    showToast(t('whatsappInvalidPhoneFallback'), 'info', 3000);
  }
  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  openWhatsAppUrl(url, msg);
}

export function copyTextWithFallback(text, successMsg = null) {
  const okMsg = successMsg || t('toastCopied');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(okMsg, 'success'))
      .catch(() => showToast(t('toastCopyFailed'), 'error'));
  } else {
    showToast(t('toastCopyUnsupported'), 'info');
  }
}

let deferredInstallPrompt = null;

export function isRunningStandalone() {
  try {
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true ||
      document.referrer?.startsWith('android-app://')
    );
  } catch {
    return false;
  }
}

export function refreshInstallUI() {
  const hidden = isRunningStandalone();
  ['btnInstallApp', 'btnSettingsInstallRow'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.display = hidden ? 'none' : '';
  });
}

export async function promptAppInstall() {
  if (deferredInstallPrompt) {
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') {
        showToast(t('toastAppInstalled'), 'success');
      }
      refreshInstallUI();
      return;
    } catch {
      deferredInstallPrompt = null;
    }
  }
  const titleEl = document.getElementById('infoTitle');
  const contentEl = document.getElementById('infoContent');
  if (titleEl) titleEl.textContent = t('installHelpTitle');
  if (contentEl) contentEl.innerHTML = t('installHelpBodyHtml');
  openModal('modalInfo');
}

function initPwaInstallPrompt() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    refreshInstallUI();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    refreshInstallUI();
    showToast(t('toastAppInstalled'), 'success');
  });
  refreshInstallUI();
}

let listenersInitialized = false;
export function initGlobalDocumentListeners() {
  if (listenersInitialized) return;
  listenersInitialized = true;

  document.querySelectorAll('.modal-overlay').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target === el) closeModal(el.id);
    });
  });

  initBottomSheetSwipeDismiss();
  initSidebarSwipeDismiss();
  initPwaInstallPrompt();

  document.addEventListener('click', e => {
    const wrap = document.querySelector('.header-menu-wrap');
    if (wrap && !wrap.contains(e.target)) closeHeaderMoreMenu();
  });

  document.addEventListener('keydown', event => {
    const modal = [...document.querySelectorAll('.modal-overlay.open')].at(-1);
    if (event.key === 'Escape') {
      if (modal) closeModal(modal.id);
      closeSidebar();
      closeHeaderMoreMenu();
    } else if (event.key === 'Tab' && modal) {
      const focusable = [...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        .filter(el => el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

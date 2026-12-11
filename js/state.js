import { SETTINGS_STORAGE_KEY } from './config.js';
import { getLang, getLocale, t } from '../lang/i18n.js';

export const DEFAULT_SETTINGS = {
  reminderEnabled: true,
  reminderDays: 3,
  browserNotifications: false,
  themeMode: 'auto',
  darkMode: false,
  privacyMode: false,
  arabicNumerals: false,
  sessionTimeoutMinutes: 30,
  autoBackupEnabled: true,
  lang: getLang()
};

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}');
    const themeMode = raw?.themeMode === 'light' || raw?.themeMode === 'dark' || raw?.themeMode === 'auto'
      ? raw.themeMode
      : 'auto';
    const rawTimeout = Number(raw?.sessionTimeoutMinutes);
    const sessionTimeoutMinutes = [0, 15, 30, 60].includes(rawTimeout) ? rawTimeout : 30;
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      themeMode,
      sessionTimeoutMinutes,
      autoBackupEnabled: raw?.autoBackupEnabled !== false
    };
  } catch (error) {
    console.error('Failed to load local settings:', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveLocalSettings(settings) {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export const state = {
  persons: [],
  activityLog: [],
  activeTab: 'all',
  searchQ: '',
  activeSort: 'newest',
  ctx: {},
  openPersons: new Set(),
  openDetails: new Set(),
  periodFilter: 'all',
  tagFilter: 'all',
  appSettings: loadSettings(),
  currentUser: null,
  isLocalMode: false,
  dataLoadError: false,
  suppressSync: false
};

export const numberLocale = () => {
  const locale = getLocale();
  return state.appSettings.arabicNumerals
    ? (locale.numberLocaleNative || 'ar-QA')
    : (locale.numberLocaleLatin || 'en-US');
};

export const fmtMoney = n =>
  Number(n || 0).toLocaleString(numberLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' ' + (getLocale().currencySuffix || 'ر.ق');

export const fmtNum = n => Number(n || 0).toLocaleString(numberLocale());

export const fmtYear = n => Number(n || 0).toLocaleString(numberLocale(), { useGrouping: false });

export const fmtPct = n =>
  Number(n || 0).toLocaleString(numberLocale(), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  }) + '%';

export const fmtDealsCount = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return t('dealsZero');
  if (count === 1) return t('dealsOne');
  if (count === 2) return t('dealsTwo');
  if (mod >= 3 && mod <= 10) return t('dealsFew', { n: fmtNum(count) });
  return t('dealsMany', { n: fmtNum(count) });
};

export const fmtDealsDeleteText = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return t('dealsDeleteZero');
  if (count === 1) return t('dealsDeleteOne');
  if (count === 2) return t('dealsDeleteTwo');
  if (mod >= 3 && mod <= 10) return t('dealsDeleteFew', { n: fmtNum(count) });
  return t('dealsDeleteMany', { n: fmtNum(count) });
};

export const fmtClientsCount = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return t('clientsZero', { n: fmtNum(0) });
  if (count === 1) return t('clientsOne');
  if (count === 2) return t('clientsTwo');
  if (mod >= 3 && mod <= 10) return t('clientsFew', { n: fmtNum(count) });
  return t('clientsMany', { n: fmtNum(count) });
};

export const fmtDate = s => {
  if (!s) return '—';
  const d = parseISODate(s) || new Date(s);
  if (Number.isNaN(d.getTime())) return '—';
  const locale = getLocale();
  const monthName = locale.months?.[d.getMonth()] || '';
  const dayStr = fmtNum(d.getDate());
  const yearStr = fmtYear(d.getFullYear());
  if (locale.code === 'en') return `${monthName} ${dayStr}, ${yearStr}`;
  return `${dayStr} ${monthName} ${yearStr}`;
};

export const fmtWeekday = s => {
  if (!s) return '';
  const d = parseISODate(s) || new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  const locale = getLocale();
  return locale.weekdaysLong?.[d.getDay()] || '';
};

export const escapeHTML = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

export const jsArg = value =>
  escapeHTML(JSON.stringify(String(value ?? '')).replace(/</g, '\\u003c'));

export const todayISO = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

export const parseISODate = value => {
  if (!value) return null;
  const [year, month, day] = String(value).split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
    ? null
    : date;
};

export const round2 = n => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export const genId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).substr(2, 9) + Date.now().toString(36);

export const utcDayNum = date =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

export function findDealById(id) {
  for (const p of state.persons) {
    const deal = (p.deals || []).find(d => d.id === id);
    if (deal) return deal;
  }
  return null;
}

export function monthsBetween(from, to) {
  if (!from || !to) return 1;
  const a = parseISODate(from) || new Date(from);
  const b = parseISODate(to) || new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  if (b <= a) return 1;
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  const lastDayOfEndMonth = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  if (a.getDate() === 1 && b.getDate() === lastDayOfEndMonth) {
    months += 1;
  }
  return Math.max(1, months);
}

export function addMonthsToISO(isoStr, monthOffset) {
  const base = parseISODate(isoStr);
  if (!base) return '';
  const target = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(base.getDate(), maxDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}

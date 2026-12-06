import { arLocale } from './ar.js';
import { enLocale } from './en.js';

export const LOCALES = {
  ar: arLocale,
  en: enLocale
};

export const DEFAULT_LANG = 'ar';
export const LANG_STORAGE_KEY = 'installmentLang';

let activeLang = DEFAULT_LANG;
try {
  const saved = localStorage.getItem(LANG_STORAGE_KEY);
  if (saved && LOCALES[saved]) {
    activeLang = saved;
  } else {
    const settingsRaw = localStorage.getItem('installmentSettings');
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw);
      if (parsed?.lang && LOCALES[parsed.lang]) activeLang = parsed.lang;
    }
  }
} catch {
  activeLang = DEFAULT_LANG;
}

export function getLang() {
  return LOCALES[activeLang] ? activeLang : DEFAULT_LANG;
}

export function getLocale(lang = getLang()) {
  return LOCALES[lang] || LOCALES[DEFAULT_LANG];
}

export function setLang(lang) {
  const next = LOCALES[lang] ? lang : DEFAULT_LANG;
  activeLang = next;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  applyDocumentLocale(next);
  return next;
}

export function applyDocumentLocale(lang = getLang()) {
  const locale = getLocale(lang);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale.code;
    document.documentElement.dir = locale.dir;
  }
}

export function t(key, params = null, lang = getLang()) {
  const locale = getLocale(lang);
  let text = locale.strings?.[key] ?? LOCALES[DEFAULT_LANG].strings?.[key] ?? key;
  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([paramKey, value]) => {
      text = text.replaceAll(`{${paramKey}}`, String(value ?? ''));
    });
  }
  return text;
}

export function applyStaticTranslations(lang = getLang()) {
  if (typeof document === 'undefined') return;
  applyDocumentLocale(lang);

  document.title = t('pageTitle', null, lang);
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', t('pageDescription', null, lang));
  const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.setAttribute('content', t('appleTitle', null, lang));

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, null, lang);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key, null, lang));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key, null, lang));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key, null, lang));
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => {
    const key = el.getAttribute('data-i18n-alt');
    if (key) el.setAttribute('alt', t(key, null, lang));
  });
}

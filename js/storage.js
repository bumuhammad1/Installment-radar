import { getLocale, t } from '../lang/i18n.js';
import {
  firebaseConfig,
  LOCAL_SESSION_KEY,
  LOCAL_MODE_FLAG,
  CLOUD_DOC_BYTE_LIMIT,
  localDataKey
} from './config.js';
import {
  state,
  fmtNum,
  fmtClientsCount,
  escapeHTML,
  todayISO,
  parseISODate,
  genId
} from './state.js';
import { normalizePartners, ALLOCATION_CATEGORIES, normalizeAllocations } from './finance.js';
import {
  showToast,
  showConfirm,
  openModal,
  closeModal,
  applyRemoteSettings,
  checkDueReminders
} from './ui-helpers.js';

function setSyncStatus(key, dataState = '') {
  const status = document.getElementById('syncStatus');
  if (!status) return;
  status.dataset.statusKey = key;
  status.textContent = t(key);
  status.dataset.state = dataState;
}

export function refreshSyncStatusText() {
  const status = document.getElementById('syncStatus');
  if (!status) return;
  const key = status.dataset.statusKey || 'syncOffline';
  status.textContent = t(key);
}

let renderCallback = null;
let saveTimer = null;
let savePromise = null;
let saveRevision = 0;
let savedRevision = 0;
let authMode = 'login';
let lastAppliedSerialized = '';
let authResolved = false;
let unsubscribeUserDoc = null;
let hasConsumedRedirect = false;
let firebaseReadyPromise = null;
let fbCtx = null;

// ========== التوافق مع المتغيرات العامة ==========
export function setDataLoadError(val) {
  state.dataLoadError = Boolean(val);
  window._dataLoadError = state.dataLoadError;
}

export function setSuppressSync(val) {
  state.suppressSync = Boolean(val);
  window._suppressSync = state.suppressSync;
}

function resolveUserProfile(user) {
  if (!user) {
    return {
      displayName: t('userDefaultName'),
      email: '',
      photoURL: '',
      accountType: 'guest'
    };
  }
  const providers = Array.isArray(user.providerData) ? user.providerData : [];
  const googleProvider = providers.find(p => p?.providerId === 'google.com');
  const firstProvider = googleProvider || providers.find(p => p?.displayName || p?.photoURL) || null;
  const email = String(user.email || firstProvider?.email || '').trim();
  const rawName = String(user.displayName || firstProvider?.displayName || '').trim();
  const displayName = rawName || (email ? email.split('@')[0] : '') || t('userDefaultName');
  const photoURL = String(user.photoURL || firstProvider?.photoURL || '').trim();
  const accountType = state.isLocalMode ? 'local' : (googleProvider ? 'google' : 'email');
  return { displayName, email, photoURL, accountType };
}

function getUserInitial(displayName, email) {
  const source = String(displayName || email || '?').trim();
  if (!source) return '?';
  const ch = Array.from(source)[0] || '?';
  return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
}

function bindAvatarImage(imgEl, fallbackEl, photoURL, initial, displayName) {
  if (!fallbackEl) return;
  fallbackEl.textContent = initial;
  if (!imgEl || !photoURL) {
    if (imgEl) {
      imgEl.onload = null;
      imgEl.onerror = null;
      imgEl.removeAttribute('src');
      imgEl.style.display = 'none';
    }
    fallbackEl.style.display = 'flex';
    return;
  }
  imgEl.referrerPolicy = 'no-referrer';
  imgEl.alt = displayName || t('userAvatarAlt');
  imgEl.onload = () => {
    imgEl.style.display = 'block';
    fallbackEl.style.display = 'none';
  };
  imgEl.onerror = () => {
    imgEl.style.display = 'none';
    fallbackEl.style.display = 'flex';
  };
  if (imgEl.getAttribute('src') !== photoURL) {
    imgEl.src = photoURL;
  }
  if (imgEl.complete && imgEl.naturalWidth === 0) {
    imgEl.style.display = 'none';
    fallbackEl.style.display = 'flex';
  } else {
    imgEl.style.display = 'block';
    fallbackEl.style.display = 'none';
  }
}

export function updateUserUI(user) {
  const { displayName, email, photoURL, accountType } = resolveUserProfile(user);
  const initial = user ? getUserInitial(displayName, email) : '?';

  const avatar = document.getElementById('userAvatar');
  const fallback = document.getElementById('userAvatarFallback');
  bindAvatarImage(avatar, fallback, photoURL, initial, displayName);

  const card = document.getElementById('sidebarUserCard');
  if (card) card.setAttribute('data-account-type', accountType);

  const emailEl = document.getElementById('userEmail');
  const nameEl = document.getElementById('userName');
  const badgeEl = document.getElementById('userAccountBadge');
  if (emailEl) {
    emailEl.textContent = email;
    emailEl.style.display = email ? '' : 'none';
  }
  if (nameEl) nameEl.textContent = displayName;
  if (badgeEl) {
    if (accountType === 'google') {
      badgeEl.innerHTML = `<i class="fa-brands fa-google"></i> <span>${escapeHTML(t('userGoogleBadge'))}</span>`;
    } else if (accountType === 'local') {
      badgeEl.innerHTML = `<i class="fa-solid fa-mobile-screen"></i> <span>${escapeHTML(t('userLocalBadge'))}</span>`;
    } else if (accountType === 'email') {
      badgeEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> <span>${escapeHTML(t('userActiveBadge'))}</span>`;
    } else {
      badgeEl.innerHTML = `<span>${escapeHTML(t('userSignedOutBadge'))}</span>`;
    }
  }
}

function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.style.display = 'none';
}

export function setAuthMode(mode) {
  authMode = mode === 'signup' ? 'signup' : 'login';
  const isSignup = authMode === 'signup';
  document.getElementById('authTabLogin')?.classList.toggle('active', !isSignup);
  document.getElementById('authTabSignup')?.classList.toggle('active', isSignup);
  document.getElementById('authTabLogin')?.setAttribute('aria-selected', String(!isSignup));
  document.getElementById('authTabSignup')?.setAttribute('aria-selected', String(isSignup));
  const title = document.getElementById('authTitle');
  if (title) title.textContent = t(isSignup ? 'authSignupHeading' : 'authLoginHeading');
  const btn = document.getElementById('authSubmitBtn');
  if (btn) {
    btn.innerHTML = isSignup
      ? `<i class="fa-solid fa-user-plus"></i> ${escapeHTML(t('authSubmitSignup'))}`
      : `<i class="fa-solid fa-right-to-bracket"></i> ${escapeHTML(t('authSubmitLogin'))}`;
  }
  const passInput = document.getElementById('passInput');
  if (passInput) passInput.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  const resetRow = document.getElementById('authResetRow');
  if (resetRow) resetRow.style.display = isSignup ? 'none' : 'block';
}

export function refreshAuthModeUI() {
  setAuthMode(authMode);
}

export function submitAuth() {
  return authMode === 'signup' ? signup() : login();
}

function mapAuthError(error) {
  const code = error?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return t('errInvalidCredential');
  if (code === 'auth/invalid-email') return t('errInvalidEmail');
  if (code === 'auth/email-already-in-use') return t('errEmailInUse');
  if (code === 'auth/weak-password') return t('errWeakPassword');
  if (code === 'auth/too-many-requests') return t('errTooManyRequests');
  if (code === 'auth/unauthorized-domain') return t('errUnauthorizedDomain');
  if (code === 'auth/popup-blocked') return t('errPopupBlocked');
  if (code === 'auth/operation-not-supported-in-this-environment') return t('errUnsupportedEnv');
  if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') return t('errPopupCancelled');
  if (code === 'auth/network-request-failed') return t('errNetworkFailed');
  if (code === 'auth/user-disabled') return t('errUserDisabled');
  if (code === 'auth/account-exists-with-different-credential') return t('errDifferentCredential');
  return t('errAuthGeneric');
}

function formatAuthErrorMessage(error) {
  return mapAuthError(error);
}

// ========== سجل النشاطات ==========
export function applyActivityLog(log) {
  state.activityLog = Array.isArray(log) ? log.slice(0, 50) : [];
  const userId = state.currentUser?.uid || 'local';
  try {
    localStorage.setItem(`installmentActivity:${userId}`, JSON.stringify(state.activityLog));
  } catch (error) {
    console.error('Failed to store synced activity log:', error);
  }
}

export function recordActivity(action, details = '') {
  state.activityLog.unshift({
    id: genId(),
    at: new Date().toISOString(),
    action,
    details: String(details).slice(0, 160)
  });
  state.activityLog = state.activityLog.slice(0, 50);
  const userId = state.currentUser?.uid || 'local';
  try {
    localStorage.setItem(`installmentActivity:${userId}`, JSON.stringify(state.activityLog));
  } catch (error) {
    console.error('Failed to store activity log:', error);
  }
  syncActivity(state.activityLog);
}

// ========== الوضع المحلي اليدوي ==========
function readLocalStore(uid) {
  try {
    const raw = localStorage.getItem(localDataKey(uid));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalStore(uid, patch) {
  try {
    const prev = readLocalStore(uid);
    localStorage.setItem(localDataKey(uid), JSON.stringify({ ...prev, ...patch }));
    return true;
  } catch (error) {
    console.error('Local store write error:', error);
    return false;
  }
}

function loadLocalAccount(user) {
  state.isLocalMode = true;
  state.currentUser = user;
  updateUserUI(user);
  const data = readLocalStore(user.uid);
  state.persons = Array.isArray(data.my_list) ? normalizeLoadedPersons(data.my_list) : [];
  setSuppressSync(true);
  try {
    if (data.settings && typeof data.settings === 'object') applyRemoteSettings(data.settings);
    applyActivityLog(data.activity_log || []);
    setDataLoadError(false);
    document.getElementById('dataErrorBanner').style.display = 'none';
    renderCallback?.();
  } finally {
    setSuppressSync(false);
  }
  hideLoading();
  document.getElementById('authOverlay').style.display = 'none';
  document.getElementById('btnLogout').style.display = 'flex';
  setSyncStatus('syncLocalMode', 'saved');
  checkDueReminders();
}

export function enterLocalMode() {
  const user = {
    uid: 'local-default',
    email: 'local@installment-radar.app',
    displayName: t('userLocalName')
  };
  try {
    localStorage.setItem(LOCAL_MODE_FLAG, 'true');
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } catch {}
  loadLocalAccount(user);
  showToast(t('toastLocalModeEntered'), 'info', 4000);
}

// ========== المزامنة السحابية / المحلية ==========
export function syncData() {
  if (!state.currentUser || state.dataLoadError) return;
  if (state.isLocalMode) {
    const cleanData = JSON.parse(JSON.stringify(state.persons));
    const ok = writeLocalStore(state.currentUser.uid, { my_list: cleanData });
    setSyncStatus(ok ? 'syncLocalSaved' : 'syncLocalSaveError', ok ? 'saved' : 'error');
    return;
  }
  saveRevision++;
  clearTimeout(saveTimer);
  setSyncStatus('syncSaving', 'pending');
  saveTimer = setTimeout(() => persistLatestData(), 400);
}

async function persistLatestData() {
  if (state.isLocalMode) return true;
  if (savePromise) return savePromise;
  if (!state.currentUser || state.dataLoadError || !fbCtx) return false;
  savePromise = (async () => {
    try {
      while (savedRevision < saveRevision) {
        const revision = saveRevision;
        const cleanData = JSON.parse(JSON.stringify(state.persons));
        const serialized = JSON.stringify(cleanData);
        const dataSize = new Blob([serialized]).size;
        if (dataSize > CLOUD_DOC_BYTE_LIMIT) {
          const sizeErr = new Error(t('toastCloudSizeLimit'));
          sizeErr.isUserFriendly = true;
          throw sizeErr;
        }
        await fbCtx.setDoc(
          fbCtx.doc(fbCtx.db, 'users_data', state.currentUser.uid),
          { my_list: cleanData },
          { merge: true }
        );
        lastAppliedSerialized = serialized;
        savedRevision = revision;
      }
      setSyncStatus('syncSaved', 'saved');
      return true;
    } catch (error) {
      console.error('Firestore save error:', error);
      setSyncStatus('syncSaveError', 'error');
      const friendlyMsg = error?.isUserFriendly
        ? error.message
        : t('toastCloudSaveError');
      showToast(friendlyMsg, 'error', 5000);
      return false;
    } finally {
      savePromise = null;
    }
  })();
  return savePromise;
}

export async function flushData() {
  if (!state.currentUser || state.dataLoadError) return false;
  syncData();
  if (state.isLocalMode) return true;
  clearTimeout(saveTimer);
  return persistLatestData();
}

export async function syncSettings(settings) {
  if (!state.currentUser || state.dataLoadError) return;
  if (state.isLocalMode) {
    writeLocalStore(state.currentUser.uid, { settings });
    return;
  }
  if (!fbCtx) return;
  try {
    await fbCtx.setDoc(
      fbCtx.doc(fbCtx.db, 'users_data', state.currentUser.uid),
      { settings },
      { merge: true }
    );
  } catch (error) {
    console.error('Settings sync error:', error);
    showToast(t('toastSyncSettingsError'), 'error');
  }
}

export async function syncActivity(log) {
  if (!state.currentUser || state.dataLoadError) return;
  if (state.isLocalMode) {
    writeLocalStore(state.currentUser.uid, { activity_log: log.slice(0, 50) });
    return;
  }
  if (!fbCtx) return;
  try {
    await fbCtx.setDoc(
      fbCtx.doc(fbCtx.db, 'users_data', state.currentUser.uid),
      { activity_log: log.slice(0, 50) },
      { merge: true }
    );
  } catch (error) {
    console.error('Activity sync error:', error);
    showToast(t('toastSyncActivityError'), 'error');
  }
}

function applyRemoteAccountSnapshot(data, isInitialLoad) {
  if (data.my_list !== undefined && !Array.isArray(data.my_list)) {
    throw new Error('Invalid account data structure');
  }
  const normalized = Array.isArray(data.my_list) ? normalizeLoadedPersons(data.my_list) : [];
  const nextSerialized = JSON.stringify(normalized);
  const hasChanges = isInitialLoad || nextSerialized !== lastAppliedSerialized;
  if (hasChanges) {
    state.persons = normalized;
    lastAppliedSerialized = nextSerialized;
  }
  setSuppressSync(true);
  try {
    if (data.settings && typeof data.settings === 'object') applyRemoteSettings(data.settings);
    applyActivityLog(data.activity_log || []);
    setDataLoadError(false);
    document.getElementById('dataErrorBanner').style.display = 'none';
    if (hasChanges) renderCallback?.();
  } finally {
    setSuppressSync(false);
  }
}

async function loadAccountData(user) {
  if (unsubscribeUserDoc) {
    unsubscribeUserDoc();
    unsubscribeUserDoc = null;
  }
  state.isLocalMode = false;
  try { localStorage.removeItem(LOCAL_MODE_FLAG); } catch {}
  state.currentUser = user;
  updateUserUI(user);
  setDataLoadError(true);
  state.persons = [];
  lastAppliedSerialized = '';
  setSuppressSync(true);
  try { renderCallback?.(); } finally { setSuppressSync(false); }
  document.getElementById('dataErrorBanner').style.display = 'none';
  document.getElementById('loadingOverlay').style.display = 'flex';

  let initialDone = false;
  const docRef = fbCtx.doc(fbCtx.db, 'users_data', user.uid);
  unsubscribeUserDoc = fbCtx.onSnapshot(docRef, snapshot => {
    try {
      if (initialDone && (snapshot.metadata.hasPendingWrites || savePromise || savedRevision < saveRevision)) return;
      const data = snapshot.exists() ? snapshot.data() : {};
      applyRemoteAccountSnapshot(data, !initialDone);
      if (!initialDone) {
        initialDone = true;
        hideLoading();
        document.getElementById('authOverlay').style.display = 'none';
        document.getElementById('btnLogout').style.display = 'flex';
        setSyncStatus(navigator.onLine === false ? 'syncOfflineSaved' : 'syncConnected', 'saved');
        checkDueReminders();
      } else {
        setSyncStatus('syncAutoUpdated', 'saved');
      }
    } catch (error) {
      console.error('Failed to read account data:', error);
      setDataLoadError(true);
      hideLoading();
      document.getElementById('authOverlay').style.display = 'none';
      document.getElementById('btnLogout').style.display = 'flex';
      document.getElementById('dataErrorBanner').style.display = 'flex';
      setSyncStatus('syncLoadFailed', 'error');
    }
  }, async error => {
    console.warn('Realtime subscription failed, trying direct read:', error);
    if (initialDone) return;
    try {
      const snapshot = await fbCtx.getDoc(docRef);
      const data = snapshot.exists() ? snapshot.data() : {};
      applyRemoteAccountSnapshot(data, true);
      initialDone = true;
      hideLoading();
      document.getElementById('authOverlay').style.display = 'none';
      document.getElementById('btnLogout').style.display = 'flex';
      setSyncStatus('syncConnected', 'saved');
      checkDueReminders();
    } catch (fallbackError) {
      console.error('Failed to load account data:', fallbackError);
      setDataLoadError(true);
      hideLoading();
      document.getElementById('authOverlay').style.display = 'none';
      document.getElementById('btnLogout').style.display = 'flex';
      document.getElementById('dataErrorBanner').style.display = 'flex';
      setSyncStatus('syncLoadFailed', 'error');
      showToast(t('toastCloudLoadError'), 'error', 6000);
    }
  });
}

export function retryLoadData() {
  if (!state.currentUser) return;
  if (state.isLocalMode) loadLocalAccount(state.currentUser);
  else if (fbCtx) loadAccountData(state.currentUser);
}

// ========== المصادقة ==========
async function ensureFirebaseReady() {
  if (fbCtx) return fbCtx;
  if (firebaseReadyPromise) return firebaseReadyPromise;
  return null;
}

export async function loginWithGoogle() {
  const ctxFb = await ensureFirebaseReady();
  if (!ctxFb) {
    showToast(t('errAuthServiceInit'), 'error');
    return;
  }
  try {
    const result = await ctxFb.signInWithPopup(ctxFb.auth, ctxFb.googleProvider);
    if (result?.user && (!result.user.photoURL || !result.user.displayName)) {
      try { await result.user.reload?.(); } catch {}
    }
    state.isLocalMode = false;
    try { localStorage.removeItem(LOCAL_MODE_FLAG); } catch {}
    state.currentUser = ctxFb.auth.currentUser || result.user;
    updateUserUI(state.currentUser);
    showToast(t('toastGoogleSuccess'));
  } catch (error) {
    console.error('Google Sign-In Popup Error:', error);
    const code = error?.code || '';
    const isMobileBrowser = /Android|iPhone|iPad|iPod|SamsungBrowser|Mobile/i.test(navigator.userAgent || '');
    const nonRedirectErrors = [
      'auth/unauthorized-domain',
      'auth/network-request-failed',
      'auth/user-disabled',
      'auth/account-exists-with-different-credential',
      'auth/invalid-api-key'
    ];
    const shouldFallbackToRedirect =
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/cancelled-popup-request' ||
      (isMobileBrowser && !nonRedirectErrors.includes(code));

    if (shouldFallbackToRedirect) {
      try {
        showToast(t('toastGoogleRedirecting'), 'info', 2500);
        await ctxFb.signInWithRedirect(ctxFb.auth, ctxFb.googleProvider);
        return;
      } catch (redirectError) {
        console.error('Google Redirect Fallback Error:', redirectError);
        showToast(formatAuthErrorMessage(redirectError), 'error', 8000);
        return;
      }
    }
    showToast(formatAuthErrorMessage(error), 'error', 8000);
  }
}

export async function login() {
  const email = document.getElementById('emailInput').value.trim();
  const pass = document.getElementById('passInput').value;
  if (!email || !pass) { showToast(t('toastEnterEmailPass'), 'error'); return; }
  const ctxFb = await ensureFirebaseReady();
  if (!ctxFb) { showToast(t('errAuthServiceInit'), 'error'); return; }
  try {
    await ctxFb.signInWithEmailAndPassword(ctxFb.auth, email, pass);
  } catch (error) {
    console.error('Login Error:', error);
    showToast(formatAuthErrorMessage(error), 'error', 7000);
  }
}

export async function signup() {
  const email = document.getElementById('emailInput').value.trim();
  const pass = document.getElementById('passInput').value;
  if (!email || !pass) { showToast(t('toastEnterEmailPassSignup'), 'error'); return; }
  if (pass.length < 6) { showToast(t('toastPasswordMinLength'), 'error'); return; }
  const ctxFb = await ensureFirebaseReady();
  if (!ctxFb) { showToast(t('errAuthServiceInit'), 'error'); return; }
  try {
    await ctxFb.createUserWithEmailAndPassword(ctxFb.auth, email, pass);
    showToast(t('toastSignupSuccess'), 'success');
  } catch (error) {
    console.error('Signup Error:', error);
    showToast(formatAuthErrorMessage(error), 'error', 7000);
  }
}

export async function resetPassword() {
  const email = document.getElementById('emailInput').value.trim();
  if (!email) {
    showToast(t('toastEnterEmailForReset'), 'error');
    document.getElementById('emailInput').focus();
    return;
  }
  const ctxFb = await ensureFirebaseReady();
  if (!ctxFb) { showToast(t('errAuthServiceInit'), 'error'); return; }
  try {
    await ctxFb.sendPasswordResetEmail(ctxFb.auth, email);
    showToast(t('toastResetSent'), 'success', 5000);
  } catch (error) {
    console.error('Password Reset Error:', error);
    showToast(formatAuthErrorMessage(error), 'error', 7000);
  }
}

export async function logout() {
  document.getElementById('logoutConfirmBtn').onclick = async () => {
    closeModal('modalLogout');
    if (state.isLocalMode) {
      await flushData();
      try {
        localStorage.removeItem(LOCAL_MODE_FLAG);
        localStorage.removeItem(LOCAL_SESSION_KEY);
      } catch {}
      state.isLocalMode = false;
      state.currentUser = null;
      state.persons = [];
      state.activityLog = [];
      updateUserUI(null);
      document.getElementById('authOverlay').style.display = 'flex';
      document.getElementById('btnLogout').style.display = 'none';
      setSyncStatus('syncSignInHint', '');
      renderCallback?.();
      showToast(t('toastLocalModeLogout'), 'info');
      return;
    }
    const saved = state.dataLoadError || await flushData();
    if (!saved && state.currentUser) {
      showToast(t('toastSaveBeforeLogoutError'), 'error', 5000);
      return;
    }
    const ctxFb = await ensureFirebaseReady();
    if (ctxFb) await ctxFb.signOut(ctxFb.auth);
    showToast(t('toastLoggedOut'), 'info');
  };
  openModal('modalLogout');
}

export function initStorage({ render } = {}) {
  if (typeof render === 'function') renderCallback = render;

  window._getUser = () => state.currentUser;
  window._dataLoadError = state.dataLoadError;
  window._suppressSync = state.suppressSync;
  window._syncData = syncData;
  window._flushData = flushData;
  window._syncSettings = syncSettings;
  window._syncActivity = syncActivity;
  window._applyActivityLog = applyActivityLog;
  window._retryLoadData = retryLoadData;
  window.normalizeLoadedPersons = normalizeLoadedPersons;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state.currentUser && !state.isLocalMode && savedRevision < saveRevision) {
      flushData();
    }
  });
  window.addEventListener('pagehide', () => {
    if (state.currentUser && !state.isLocalMode && savedRevision < saveRevision) flushData();
  });
  window.addEventListener('online', () => {
    if (state.currentUser && !state.isLocalMode) {
      setSyncStatus(savedRevision < saveRevision ? 'syncSaving' : 'syncConnected', savedRevision < saveRevision ? 'pending' : 'saved');
      if (savedRevision < saveRevision) flushData();
    }
  });
  window.addEventListener('offline', () => {
    if (state.currentUser && !state.isLocalMode) {
      setSyncStatus('syncOfflineLocal', 'pending');
    }
  });

  setTimeout(() => {
    if (!authResolved && document.getElementById('loadingOverlay')?.style.display !== 'none') {
      hideLoading();
      document.getElementById('authOverlay').style.display = 'flex';
      showToast(t('toastAuthTimeout'), 'error', 6000);
    }
  }, 10000);

  if (!firebaseConfig?.apiKey) {
    hideLoading();
    document.getElementById('authOverlay').style.display = 'flex';
    showToast(t('errAuthInit'), 'error', 7000);
    return Promise.resolve(null);
  }

  firebaseReadyPromise = (async () => {
    try {
      const [
        { initializeApp },
        {
          getAuth,
          setPersistence,
          browserLocalPersistence,
          signInWithEmailAndPassword,
          createUserWithEmailAndPassword,
          sendPasswordResetEmail,
          signOut,
          onAuthStateChanged,
          GoogleAuthProvider,
          signInWithPopup,
          signInWithRedirect,
          getRedirectResult
        },
        {
          getFirestore,
          initializeFirestore,
          persistentLocalCache,
          persistentMultipleTabManager,
          doc,
          setDoc,
          getDoc,
          onSnapshot
        }
      ] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js')
      ]);

      const app = initializeApp(firebaseConfig);
      const auth = getAuth(app);
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch (persistError) {
        console.warn('تعذر تفعيل browserLocalPersistence:', persistError);
      }

      let db;
      try {
        db = initializeFirestore(app, {
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        });
      } catch {
        db = getFirestore(app);
      }

      const googleProvider = new GoogleAuthProvider();
      googleProvider.addScope('profile');
      googleProvider.addScope('email');
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      if (firebaseConfig.measurementId) {
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-analytics.js')
          .then(async ({ getAnalytics, isSupported }) => {
            if (await isSupported()) getAnalytics(app);
          })
          .catch(() => {});
      }

      fbCtx = {
        app,
        auth,
        db,
        googleProvider,
        doc,
        setDoc,
        getDoc,
        onSnapshot,
        signInWithEmailAndPassword,
        createUserWithEmailAndPassword,
        sendPasswordResetEmail,
        signOut,
        signInWithPopup,
        signInWithRedirect
      };

      const redirectPromise = getRedirectResult(auth).then(async result => {
        if (result && result.user) {
          if (!result.user.photoURL || !result.user.displayName) {
            try { await result.user.reload?.(); } catch {}
          }
          state.isLocalMode = false;
          try { localStorage.removeItem(LOCAL_MODE_FLAG); } catch {}
          state.currentUser = auth.currentUser || result.user;
          updateUserUI(state.currentUser);
          showToast(t('toastGoogleSuccess'));
          return state.currentUser;
        }
        return null;
      }).catch(error => {
        if (error?.code && error.code !== 'auth/no-auth-event') {
          console.error('Google Redirect Result Error:', error);
          showToast(formatAuthErrorMessage(error), 'error', 8000);
        }
        return null;
      });

      onAuthStateChanged(auth, async user => {
        const redirectUser = !hasConsumedRedirect
          ? (hasConsumedRedirect = true, await redirectPromise)
          : null;
        const activeUser = user || redirectUser;
        authResolved = true;
        if (activeUser) {
          if (state.isLocalMode || !state.currentUser || state.currentUser.uid !== activeUser.uid || !unsubscribeUserDoc) {
            await loadAccountData(activeUser);
          }
        } else {
          if (unsubscribeUserDoc) {
            unsubscribeUserDoc();
            unsubscribeUserDoc = null;
          }
          let manualLocal = false;
          try { manualLocal = localStorage.getItem(LOCAL_MODE_FLAG) === 'true'; } catch {}
          if (manualLocal) {
            try {
              const savedLocal = localStorage.getItem(LOCAL_SESSION_KEY);
              if (savedLocal) {
                loadLocalAccount(JSON.parse(savedLocal));
                return;
              }
            } catch {}
          }
          state.isLocalMode = false;
          state.currentUser = null;
          state.persons = [];
          state.activityLog = [];
          lastAppliedSerialized = '';
          updateUserUI(null);
          setDataLoadError(false);
          setSuppressSync(true);
          try { renderCallback?.(); } finally { setSuppressSync(false); }
          hideLoading();
          document.getElementById('authOverlay').style.display = 'flex';
          document.getElementById('btnLogout').style.display = 'none';
          document.getElementById('dataErrorBanner').style.display = 'none';
          setSyncStatus('syncSignInHint', '');
        }
      });

      return fbCtx;
    } catch (error) {
      console.error('Firebase load error:', error);
      authResolved = true;
      let manualLocal = false;
      try { manualLocal = localStorage.getItem(LOCAL_MODE_FLAG) === 'true'; } catch {}
      if (manualLocal) {
        try {
          const savedLocal = localStorage.getItem(LOCAL_SESSION_KEY);
          if (savedLocal) {
            loadLocalAccount(JSON.parse(savedLocal));
            return null;
          }
        } catch {}
      }
      hideLoading();
      document.getElementById('authOverlay').style.display = 'flex';
      showToast(t('toastAuthConnectError'), 'error', 6000);
      return null;
    }
  })();

  return firebaseReadyPromise;
}

// ========== التصدير والاستيراد والنسخ الاحتياطي ==========
export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsv(filename, rows) {
  const csv = rows.map(row => row.map(cell => {
    const value = String(cell ?? '');
    const safe = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
  downloadFile(filename, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

export function exportData() {
  downloadFile('installment-data.json', JSON.stringify(state.persons, null, 2), 'application/json');
  showToast(t('toastExportJson'), 'success');
}

export function exportCsv() {
  const sep = getLocale().dir === 'ltr' ? ', ' : '، ';
  const rows = [['record_type', 'person_id', 'person_name', 'person_favorite', 'deal_id', 'device_name', 'phone', 'device_price', 'profit', 'device_count', 'months', 'date_from', 'date_to', 'status', 'payment_plan', 'deal_archived', 'deal_favorite', 'check_amount', 'notes', 'tags', 'has_partner', 'partner_name', 'partner_type', 'partner_value', 'partner_paid', 'partners_json', 'sadaqa_payments_json', 'allocations_json', 'payment_id', 'payment_date', 'payment_amount', 'payment_note']];
  state.persons.forEach(person => {
    rows.push(['person', person.id, person.name, Boolean(person.favorite)]);
    (person.deals || []).forEach(deal => {
      const partners = normalizePartners(deal);
      const legacyPartner = partners[0] || {};
      const plan = deal.paymentPlan || (deal.status === 'pending' ? 'lump_sum' : 'monthly');
      const allocations = normalizeAllocations(deal);
      rows.push(['deal', person.id, person.name, Boolean(person.favorite), deal.id, deal.deviceName, deal.phone, deal.devicePrice, deal.profit, deal.deviceCount, deal.months, deal.dateFrom, deal.dateTo, deal.status, plan, Boolean(deal.archived), Boolean(deal.favorite), deal.checkAmount ?? '', deal.notes, (deal.tags || []).join(sep), deal.hasPartner || partners.length > 0, legacyPartner.name || '', legacyPartner.type || '', legacyPartner.value || 0, legacyPartner.paid || 0, JSON.stringify(partners), JSON.stringify(deal.sadaqaPayments || []), JSON.stringify(allocations)]);
      (deal.payments || []).forEach(payment => rows.push(['payment', person.id, person.name, Boolean(person.favorite), deal.id, deal.deviceName, deal.phone, deal.devicePrice, deal.profit, deal.deviceCount, deal.months, deal.dateFrom, deal.dateTo, deal.status, plan, Boolean(deal.archived), Boolean(deal.favorite), deal.checkAmount ?? '', deal.notes, (deal.tags || []).join(sep), deal.hasPartner || partners.length > 0, legacyPartner.name || '', legacyPartner.type || '', legacyPartner.value || 0, legacyPartner.paid || 0, JSON.stringify(partners), JSON.stringify(deal.sadaqaPayments || []), JSON.stringify(allocations), payment.id, payment.date, payment.amount, payment.note]));
    });
  });
  downloadCsv('installment-data.csv', rows);
  showToast(t('toastExportCsv'), 'success');
}

export function validateImportedPersons(data) {
  if (!Array.isArray(data)) throw new Error(t('errImportNotArray'));
  const seenPeople = new Set(), seenDeals = new Set();
  return data.map(rawPerson => {
    if (!rawPerson || typeof rawPerson !== 'object' || typeof rawPerson.name !== 'string' || !rawPerson.name.trim() || !Array.isArray(rawPerson.deals)) {
      throw new Error(t('errImportInvalidPerson'));
    }
    let personId = typeof rawPerson.id === 'string' && /^[\w-]{1,100}$/.test(rawPerson.id) ? rawPerson.id : genId();
    if (seenPeople.has(personId)) personId = genId();
    seenPeople.add(personId);
    const deals = rawPerson.deals.map(rawDeal => {
      if (!rawDeal || typeof rawDeal !== 'object') throw new Error(t('errImportInvalidDeal'));
      const devicePrice = Number(rawDeal.devicePrice ?? 0), profit = Number(rawDeal.profit ?? 0);
      const deviceCount = Number(rawDeal.deviceCount ?? 1), months = Number(rawDeal.months ?? 1);
      if (![devicePrice, profit, deviceCount, months].every(Number.isFinite) || devicePrice < 0 || profit < 0 || !Number.isInteger(deviceCount) || deviceCount < 1 || !Number.isInteger(months) || months < 1) {
        throw new Error(t('errImportInvalidDealNums'));
      }
      for (const date of [rawDeal.dateFrom, rawDeal.dateTo]) {
        if (date && !parseISODate(date)) throw new Error(t('errImportInvalidDealDate'));
      }
      if (rawDeal.partners !== undefined && !Array.isArray(rawDeal.partners)) {
        throw new Error(t('errImportInvalidPartners'));
      }
      const partners = Array.isArray(rawDeal.partners) ? rawDeal.partners.map(partner => {
        if (!partner || typeof partner !== 'object' || Array.isArray(partner) || (partner.name !== undefined && typeof partner.name !== 'string')) {
          throw new Error(t('errImportInvalidPartnerItem'));
        }
        const type = partner.type || 'percent', value = Number(partner.value ?? 0), paid = Number(partner.paid ?? 0);
        if (!['capital', 'percent', 'amount', 'half'].includes(type) || ![value, paid].every(Number.isFinite) || value < 0 || paid < 0) {
          throw new Error(t('errImportInvalidPartnerItem'));
        }
        return { ...partner, name: (partner.name || '').trim(), type, value, paid };
      }) : undefined;
      let dealId = typeof rawDeal.id === 'string' && /^[\w-]{1,100}$/.test(rawDeal.id) ? rawDeal.id : genId();
      if (seenDeals.has(dealId)) dealId = genId();
      seenDeals.add(dealId);
      const payments = (Array.isArray(rawDeal.payments) ? rawDeal.payments : []).map(payment => {
        const amount = Number(payment?.amount);
        if (!Number.isFinite(amount) || amount <= 0 || !parseISODate(payment.date)) {
          throw new Error(t('errImportInvalidPayment'));
        }
        return { ...payment, id: typeof payment.id === 'string' && /^[\w-]{1,100}$/.test(payment.id) ? payment.id : genId(), amount };
      });
      if (rawDeal.paymentPlan !== undefined && !['monthly', 'lump_sum'].includes(rawDeal.paymentPlan)) {
        throw new Error(t('errImportInvalidPlan'));
      }
      if (rawDeal.allocations !== undefined && !Array.isArray(rawDeal.allocations)) {
        throw new Error(t('errImportInvalidAllocations'));
      }
      const allocations = Array.isArray(rawDeal.allocations) ? rawDeal.allocations.map(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new Error(t('errImportInvalidAllocationItem'));
        }
        const amount = Number(item.amount);
        const category = ALLOCATION_CATEGORIES.includes(item.category) ? item.category : 'other';
        if (!Number.isFinite(amount) || amount <= 0 || (item.date && !parseISODate(item.date))) {
          throw new Error(t('errImportInvalidAllocationItem'));
        }
        return {
          id: typeof item.id === 'string' && /^[\w-]{1,100}$/.test(item.id) ? item.id : genId(),
          category,
          amount,
          date: item.date || '',
          note: String(item.note || '').trim().slice(0, 160)
        };
      }) : undefined;
      const tags = [...new Set((Array.isArray(rawDeal.tags) ? rawDeal.tags : []).map(tag => String(tag).trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
      const paymentPlan = rawDeal.paymentPlan === 'lump_sum' || rawDeal.paymentPlan === 'monthly'
        ? rawDeal.paymentPlan
        : (rawDeal.status === 'pending' ? 'lump_sum' : 'monthly');
      return { ...rawDeal, id: dealId, deviceName: String(rawDeal.deviceName || ''), devicePrice, profit, deviceCount, months, paymentPlan, tags, payments, ...(partners ? { partners } : {}), ...(allocations ? { allocations } : {}) };
    });
    return { ...rawPerson, id: personId, name: rawPerson.name.trim(), deals };
  });
}

export function normalizeLoadedPersons(data) {
  if (!Array.isArray(data)) throw new Error('Invalid persons array');
  const personIds = new Set(), dealIds = new Set(), paymentIds = new Set();
  return data.map(raw => {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.deals)) {
      throw new Error('Invalid person structure');
    }
    let id = typeof raw.id === 'string' && /^[\w-]{1,100}$/.test(raw.id) ? raw.id : genId();
    if (personIds.has(id)) id = genId();
    personIds.add(id);
    const deals = raw.deals.map(item => {
      if (!item || typeof item !== 'object') throw new Error('Invalid deal structure');
      let dealId = typeof item.id === 'string' && /^[\w-]{1,100}$/.test(item.id) ? item.id : genId();
      if (dealIds.has(dealId)) dealId = genId();
      dealIds.add(dealId);
      const devicePrice = Math.max(0, Number(item.devicePrice) || 0);
      const profit = Math.max(0, Number(item.profit) || 0);
      const deviceCount = Math.max(1, Math.round(Number(item.deviceCount) || 1));
      const months = Math.max(1, Math.round(Number(item.months) || 1));
      const payments = (Array.isArray(item.payments) ? item.payments : []).map(payment => {
        let paymentId = typeof payment?.id === 'string' && /^[\w-]{1,100}$/.test(payment.id) ? payment.id : genId();
        if (paymentIds.has(paymentId)) paymentId = genId();
        paymentIds.add(paymentId);
        return { ...payment, id: paymentId, amount: Math.max(0, Number(payment?.amount) || 0) };
      });
      const sadaqaPayments = (Array.isArray(item.sadaqaPayments) ? item.sadaqaPayments : []).map(payment => {
        let paymentId = typeof payment?.id === 'string' && /^[\w-]{1,100}$/.test(payment.id) ? payment.id : genId();
        if (paymentIds.has(paymentId)) paymentId = genId();
        paymentIds.add(paymentId);
        return { ...payment, id: paymentId, amount: Math.max(0, Number(payment?.amount) || 0) };
      });
      const allocations = (Array.isArray(item.allocations) ? item.allocations : []).map(alloc => {
        let allocId = typeof alloc?.id === 'string' && /^[\w-]{1,100}$/.test(alloc.id) ? alloc.id : genId();
        if (paymentIds.has(allocId)) allocId = genId();
        paymentIds.add(allocId);
        return {
          id: allocId,
          category: ALLOCATION_CATEGORIES.includes(alloc?.category) ? alloc.category : 'other',
          amount: Math.max(0, Number(alloc?.amount) || 0),
          date: typeof alloc?.date === 'string' && parseISODate(alloc.date) ? alloc.date : '',
          note: String(alloc?.note || '').trim().slice(0, 160)
        };
      }).filter(alloc => alloc.amount > 0);
      const tags = Array.isArray(item.tags) ? item.tags.map(tag => String(tag).slice(0, 40)).slice(0, 12) : [];
      const paymentPlan = item.paymentPlan === 'lump_sum' || item.paymentPlan === 'monthly'
        ? item.paymentPlan
        : (item.status === 'pending' ? 'lump_sum' : undefined);
      return { ...item, id: dealId, deviceName: String(item.deviceName || ''), devicePrice, profit, deviceCount, months, ...(paymentPlan ? { paymentPlan } : {}), tags, payments, sadaqaPayments, allocations, image: typeof item.image === 'string' && item.image.startsWith('data:image/') ? item.image : null };
    });
    return { ...raw, id, name: String(raw.name || t('unnamedDeal')), deals };
  });
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') { quoted = !quoted; }
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); if (row.some(value => value !== '')) rows.push(row);
      row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error(t('errCsvUnclosedQuote'));
  if (cell !== '' || row.length) { row.push(cell); if (row.some(value => value !== '')) rows.push(row); }
  if (rows.length < 2) throw new Error(t('errCsvEmpty'));
  const headers = rows.shift().map(header => header.replace(/^\uFEFF/, '').trim());
  const index = Object.fromEntries(headers.map((header, i) => [header, i]));
  for (const field of ['record_type', 'person_id', 'person_name', 'deal_id']) {
    if (index[field] === undefined) throw new Error(t('errCsvMissingCol', { col: field }));
  }
  return rows.map(values => Object.fromEntries(headers.map((header, i) => {
    const value = values[i] ?? '';
    return [header, /^'(?=[\t\r ]*[=+\-@])/.test(value) ? value.slice(1) : value];
  })));
}

export function csvToPersons(text) {
  const rows = parseCsv(text), people = new Map(), deals = new Map(), payments = [];
  const getPerson = row => {
    const id = row.person_id || genId();
    if (!people.has(id)) people.set(id, { id, name: row.person_name, favorite: row.person_favorite === 'true', deals: [] });
    else if (row.person_favorite === 'true') people.get(id).favorite = true;
    return people.get(id);
  };
  rows.forEach(row => {
    if (row.record_type === 'person') { getPerson(row); return; }
    if (row.record_type !== 'deal' && row.record_type !== 'payment') throw new Error(t('errCsvUnknownType'));
    const person = getPerson(row);
    const dealKey = JSON.stringify([person.id, row.deal_id]);
    if (!deals.has(dealKey)) {
      let partners = [];
      if (row.partners_json) {
        try {
          partners = JSON.parse(row.partners_json);
          if (!Array.isArray(partners)) throw new Error(t('errImportInvalidPartners'));
        } catch {
          throw new Error(t('errCsvBadPartnersJson'));
        }
      }
      if (partners.length === 0 && row.has_partner === 'true') {
        partners = [{ name: row.partner_name || '', type: row.partner_type || 'amount', value: Number(row.partner_value || 0), paid: Number(row.partner_paid || 0) }];
      }
      let sadaqaPayments = [];
      if (row.sadaqa_payments_json) {
        try {
          const parsedSadaqaPayments = JSON.parse(row.sadaqa_payments_json);
          if (Array.isArray(parsedSadaqaPayments)) sadaqaPayments = parsedSadaqaPayments;
        } catch {
          throw new Error(t('errCsvBadSadaqaJson'));
        }
      }
      let allocations = [];
      if (row.allocations_json) {
        try {
          const parsedAllocations = JSON.parse(row.allocations_json);
          if (Array.isArray(parsedAllocations)) allocations = parsedAllocations;
        } catch {
          throw new Error(t('errCsvBadAllocationsJson'));
        }
      }
      const deal = {
        id: row.deal_id || genId(),
        deviceName: row.device_name || '',
        phone: row.phone || '',
        devicePrice: row.device_price || 0,
        profit: row.profit || 0,
        deviceCount: row.device_count || 1,
        months: row.months || 1,
        dateFrom: row.date_from || '',
        dateTo: row.date_to || '',
        status: row.status || 'active',
        ...(row.payment_plan === 'lump_sum' || row.payment_plan === 'monthly' ? { paymentPlan: row.payment_plan } : {}),
        archived: row.deal_archived === 'true',
        favorite: row.deal_favorite === 'true',
        ...(row.check_amount !== undefined && row.check_amount !== '' ? { checkAmount: Number(row.check_amount) } : {}),
        notes: row.notes || '',
        tags: (row.tags || '').split(/[،,]/).map(tag => tag.trim()).filter(Boolean),
        hasPartner: row.has_partner === 'true' || partners.length > 0,
        partners,
        payments: [],
        sadaqaPayments,
        allocations
      };
      deals.set(dealKey, deal);
      person.deals.push(deal);
    }
    if (row.record_type === 'payment') payments.push({ dealKey, row });
  });
  payments.forEach(({ dealKey, row }) =>
    deals.get(dealKey).payments.push({
      id: row.payment_id || genId(),
      date: row.payment_date,
      amount: Number(row.payment_amount),
      note: row.payment_note || ''
    })
  );
  return [...people.values()];
}

export function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.csv,application/json,text/csv';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => showToast(t('toastImportReadErr'), 'error');
    reader.onload = () => {
      try {
        const raw = file.name.toLowerCase().endsWith('.csv')
          ? csvToPersons(String(reader.result || ''))
          : (() => {
              const parsed = JSON.parse(String(reader.result || ''));
              return Array.isArray(parsed) ? parsed : parsed?.data;
            })();
        const imported = validateImportedPersons(raw);
        showConfirm(
          t('confirmImportTitle'),
          t('confirmImportSub', { n: fmtNum(imported.length) }),
          () => {
            state.persons = imported;
            recordActivity(t('actImportData'), fmtClientsCount(imported.length));
            renderCallback?.();
            syncData();
            showToast(t('toastImportSuccess'), 'success');
          },
          t('btnReplace')
        );
      } catch (error) {
        console.error('Import failed:', error);
        showToast(t('toastImportError', { err: escapeHTML(error.message || t('errImportInvalidDeal')) }), 'error', 5000);
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

export function createBackup() {
  const backup = {
    date: new Date().toISOString(),
    data: JSON.parse(JSON.stringify(state.persons)),
    activityLog: JSON.parse(JSON.stringify(state.activityLog))
  };
  downloadFile(`backup-${todayISO()}.json`, JSON.stringify(backup, null, 2), 'application/json');
  showToast(t('toastBackupCreated'), 'success');
}

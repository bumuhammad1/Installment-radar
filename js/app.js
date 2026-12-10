import { applyStaticTranslations, getLang, setLang, t } from '../lang/i18n.js';
import { firebaseConfig } from './config.js';
import { state, saveLocalSettings } from './state.js';
import {
  setUiCallbacks,
  initGlobalDocumentListeners,
  applyInitialThemeAndPrivacy,
  syncThemeControls,
  applyPrivacyUI,
  showToast,
  closeAlert,
  openModal,
  closeModal,
  toggleHeaderMoreMenu,
  closeHeaderMoreMenu,
  toggleSidebar,
  closeSidebar,
  toggleSection,
  openSettings,
  saveSettings,
  setThemeMode,
  setDarkMode,
  toggleDarkMode,
  setPrivacyMode,
  togglePrivacyMode,
  scrollToTopHome,
  toggleBrowserNotifications,
  shareWhatsApp
} from './ui-helpers.js';
import {
  initStorage,
  updateUserUI,
  syncSettings,
  refreshSyncStatusText,
  refreshAuthModeUI,
  setAuthMode,
  submitAuth,
  login,
  signup,
  resetPassword,
  loginWithGoogle,
  enterLocalMode,
  logout,
  exportData,
  exportCsv,
  importData,
  createBackup
} from './storage.js';
import {
  initDateSelects,
  initSortBarListeners,
  setSort,
  setTab,
  onSearch,
  clearSearch,
  setPeriodFilter,
  setTagFilter,
  openAddPerson,
  openEditPerson,
  savePersonModal,
  deletePerson,
  togglePerson,
  onDealMonthsInput,
  setDealDurationPreset,
  setDealStartToday,
  setPaymentDateToday,
  setAllocDateToday,
  openDealAllocationModal,
  selectAllocationCategory,
  selectAllocationDraftCategory,
  updateAllocationDraftAmount,
  updateAllocationDraftNote,
  addAllocationDraftRow,
  removeAllocationDraftRow,
  applyAllocationSplitPreset,
  fillAllocationAmount,
  saveAllocation,
  deleteAllocation,
  openAppCalendar,
  closeAppCalendar,
  shiftCalendarMonth,
  onCalendarMonthYearChange,
  selectCalendarDate,
  selectCalendarToday,
  fillRemainingPartnerCapital,
  addPartnerRow,
  removePartnerRow,
  togglePartnerRowValue,
  togglePartnerFields,
  openAddDeal,
  openEditDeal,
  onDealStatusChange,
  onDealPaymentPlanChange,
  autoSetEndDate,
  previewDeal,
  handleImageUpload,
  viewDealImage,
  viewDealImageById,
  deleteDealImage,
  saveDeal,
  deleteDeal,
  archiveDeal,
  unarchiveDeal,
  openAddPayment,
  openPayInstallment,
  onPaymentAmountInput,
  savePayment,
  printPaymentReceipt,
  deletePayment,
  toggleDeal,
  togglePartnerCard,
  toggleDealFavorite,
  togglePersonFavorite,
  showFavorites,
  showFavoritesFilter,
  render
} from './render-deals.js';
import {
  openProfitCalculator,
  addProfitPartnerRow,
  removeProfitPartnerRow,
  toggleProfitRemainder,
  updateProfitCalculator,
  openArchive,
  unarchiveDealFromModal,
  openDashboard,
  renderDashboard,
  focusDeal,
  exportReportCsv,
  printDashboard,
  openSadaqaDetails,
  onSadaqaAmountInput,
  paySadaqa,
  markSadaqaPaid,
  editSadaqaPayment,
  saveEditedSadaqaPayment,
  deleteSadaqaPayment,
  openActivityLog,
  changeLanguage,
  openHelp,
  openPrivacy,
  openAbout,
  openPartnersHub,
  copyPartnerStatement,
  sharePartnerWhatsApp,
  openAlertsHub,
  openDealStatement,
  copyDealStatement,
  shareDealStatement
} from './render-hubs.js';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.error('Service worker registration failed:', error);
  });
}

export function setAppLanguage(lang) {
  const next = setLang(lang);
  state.appSettings = { ...state.appSettings, lang: next };
  try {
    saveLocalSettings(state.appSettings);
  } catch (error) {
    console.error('Failed to save language preference:', error);
  }
  syncSettings(state.appSettings);
  applyStaticTranslations(next);
  initDateSelects(true);
  syncThemeControls(document.body.classList.contains('dark-mode'));
  applyPrivacyUI(document.body.classList.contains('privacy-mode'));
  const langSel = document.getElementById('settingsLanguage');
  if (langSel) langSel.value = next;
  refreshAuthModeUI();
  refreshSyncStatusText();
  updateUserUI(state.currentUser);
  render();
  showToast(t(next === 'en' ? 'langSwitchedEn' : 'langSwitchedAr'), 'info', 2200);
  return next;
}

window.firebaseConfig = firebaseConfig;

Object.assign(window, {
  setAppLanguage,
  closeAlert,
  openModal,
  closeModal,
  toggleHeaderMoreMenu,
  closeHeaderMoreMenu,
  toggleSidebar,
  closeSidebar,
  toggleSection,
  openSettings,
  saveSettings,
  setThemeMode,
  setDarkMode,
  toggleDarkMode,
  setPrivacyMode,
  togglePrivacyMode,
  scrollToTopHome,
  toggleBrowserNotifications,
  shareWhatsApp,
  setAuthMode,
  submitAuth,
  login,
  signup,
  resetPassword,
  loginWithGoogle,
  enterLocalMode,
  logout,
  exportData,
  exportCsv,
  importData,
  createBackup,
  setSort,
  setTab,
  onSearch,
  clearSearch,
  setPeriodFilter,
  setTagFilter,
  openAddPerson,
  openEditPerson,
  savePersonModal,
  deletePerson,
  togglePerson,
  onDealMonthsInput,
  setDealDurationPreset,
  setDealStartToday,
  setPaymentDateToday,
  setAllocDateToday,
  openDealAllocationModal,
  selectAllocationCategory,
  selectAllocationDraftCategory,
  updateAllocationDraftAmount,
  updateAllocationDraftNote,
  addAllocationDraftRow,
  removeAllocationDraftRow,
  applyAllocationSplitPreset,
  fillAllocationAmount,
  saveAllocation,
  deleteAllocation,
  openAppCalendar,
  closeAppCalendar,
  shiftCalendarMonth,
  onCalendarMonthYearChange,
  selectCalendarDate,
  selectCalendarToday,
  fillRemainingPartnerCapital,
  addPartnerRow,
  removePartnerRow,
  togglePartnerRowValue,
  togglePartnerFields,
  openAddDeal,
  openEditDeal,
  onDealStatusChange,
  onDealPaymentPlanChange,
  autoSetEndDate,
  previewDeal,
  handleImageUpload,
  viewDealImage,
  viewDealImageById,
  deleteDealImage,
  saveDeal,
  deleteDeal,
  archiveDeal,
  unarchiveDeal,
  openAddPayment,
  openPayInstallment,
  onPaymentAmountInput,
  savePayment,
  printPaymentReceipt,
  deletePayment,
  toggleDeal,
  togglePartnerCard,
  toggleDealFavorite,
  togglePersonFavorite,
  showFavorites,
  showFavoritesFilter,
  render,
  openProfitCalculator,
  addProfitPartnerRow,
  removeProfitPartnerRow,
  toggleProfitRemainder,
  updateProfitCalculator,
  openArchive,
  unarchiveDealFromModal,
  openDashboard,
  renderDashboard,
  focusDeal,
  exportReportCsv,
  printDashboard,
  openSadaqaDetails,
  onSadaqaAmountInput,
  paySadaqa,
  markSadaqaPaid,
  editSadaqaPayment,
  saveEditedSadaqaPayment,
  deleteSadaqaPayment,
  openActivityLog,
  changeLanguage,
  openHelp,
  openPrivacy,
  openAbout,
  openPartnersHub,
  copyPartnerStatement,
  sharePartnerWhatsApp,
  openAlertsHub,
  openDealStatement,
  copyDealStatement,
  shareDealStatement
});

applyStaticTranslations(getLang());
setUiCallbacks({
  render,
  syncSettings,
  onSettingsChanged: () => initDateSelects(true),
  onLanguageApplied: () => {
    initDateSelects(true);
    refreshSyncStatusText();
    refreshAuthModeUI();
    updateUserUI(state.currentUser);
    const langSel = document.getElementById('settingsLanguage');
    if (langSel) langSel.value = getLang();
  }
});
initDateSelects();
initGlobalDocumentListeners();
initSortBarListeners();
applyInitialThemeAndPrivacy();
render();
initStorage({ render });

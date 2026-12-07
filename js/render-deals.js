import { getLocale, t } from '../lang/i18n.js';
import { PALETTE } from './config.js';
import {
  state,
  fmtMoney,
  fmtNum,
  fmtPct,
  fmtDealsCount,
  fmtDealsDeleteText,
  fmtClientsCount,
  fmtDate,
  escapeHTML,
  jsArg,
  todayISO,
  parseISODate,
  round2,
  genId,
  findDealById,
  monthsBetween
} from './state.js';
import {
  dTotal,
  dPaid,
  isDone,
  isFullyDone,
  daysLate,
  isDueWithinDays,
  getDealPaymentPlan,
  getNextUnpaidDueISO,
  normalizePartners,
  calcPartnerProfitShares,
  allocatePartnerProfitShares,
  calcPartnerShare,
  calcYourCapital,
  calcYourExpectedReceivable,
  calcSadaqaPaid,
  calcSadaqaRemaining,
  buildDealSchedule
} from './finance.js';
import {
  showToast,
  showConfirm,
  isTouchViewport,
  openModal,
  closeModal,
  syncPrivacyMasks
} from './ui-helpers.js';
import { syncData, recordActivity } from './storage.js';

// ========== شريط الترتيب والتبويب والبحث ==========
export function syncSortBarScrollState() {
  const bar = document.getElementById('sortBar');
  if (!bar) return;
  const maxScroll = Math.max(0, bar.scrollWidth - bar.clientWidth);
  const noOverflow = maxScroll <= 2;
  let atEnd = noOverflow;
  if (!noOverflow) {
    if (bar.scrollLeft < 0) atEnd = (maxScroll + bar.scrollLeft) <= 4;
    else atEnd = bar.scrollLeft >= maxScroll - 4;
  }
  bar.classList.toggle('no-overflow', noOverflow);
  bar.classList.toggle('at-end', atEnd);
}

let sortListenersAttached = false;
export function initSortBarListeners() {
  if (sortListenersAttached) return;
  sortListenersAttached = true;
  document.getElementById('sortBar')?.addEventListener('scroll', syncSortBarScrollState, { passive: true });
  window.addEventListener('resize', syncSortBarScrollState, { passive: true });
}

export function setSort(s) {
  state.activeSort = s;
  document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === s));
  document.querySelector(`.sort-btn[data-sort="${s}"]`)?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  render();
}

export function sortDeals(deals) {
  const arr = [...deals];
  const dateMs = s => parseISODate(s)?.getTime() || 0;
  if (state.activeSort === 'newest') return arr.sort((a, b) => dateMs(b.dateFrom) - dateMs(a.dateFrom));
  if (state.activeSort === 'oldest') return arr.sort((a, b) => dateMs(a.dateFrom) - dateMs(b.dateFrom));
  if (state.activeSort === 'late') return arr.sort((a, b) => daysLate(b) - daysLate(a));
  if (state.activeSort === 'remaining') return arr.sort((a, b) => Math.max(0, dTotal(b) - dPaid(b)) - Math.max(0, dTotal(a) - dPaid(a)));
  if (state.activeSort === 'progress') {
    return arr.sort((a, b) => {
      const pa = dTotal(a) > 0 ? dPaid(a) / dTotal(a) : 0;
      const pb = dTotal(b) > 0 ? dPaid(b) / dTotal(b) : 0;
      return pb - pa;
    });
  }
  return arr;
}

export function setTab(t) {
  state.activeTab = t;
  document.querySelectorAll('.tab').forEach(el => el.classList.toggle('active', el.dataset.t === t));
  render();
}

export function onSearch(v) {
  state.searchQ = v;
  const clearBtn = document.getElementById('searchClear');
  if (clearBtn) clearBtn.style.display = v ? 'flex' : 'none';
  render();
}

export function clearSearch() {
  state.searchQ = '';
  const input = document.getElementById('searchInput');
  const clearBtn = document.getElementById('searchClear');
  if (input) input.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  render();
}

export function setPeriodFilter(value) {
  state.periodFilter = value;
  render();
}

export function setTagFilter(value) {
  state.tagFilter = value;
  render();
}

export function refreshTagFilter() {
  const select = document.getElementById('tagFilter');
  if (!select) return;
  const langCode = getLocale().code;
  const tags = [...new Set(state.persons.flatMap(person =>
    (person.deals || []).filter(deal => !deal.archived).flatMap(deal => Array.isArray(deal.tags) ? deal.tags : [])
  ))].sort((a, b) => a.localeCompare(b, langCode));
  if (state.tagFilter !== 'all' && !tags.includes(state.tagFilter)) state.tagFilter = 'all';
  select.innerHTML = `<option value="all">${escapeHTML(t('noTagsOption'))}</option>` +
    tags.map(tag => `<option value="${escapeHTML(tag)}" ${tag === state.tagFilter ? 'selected' : ''}>${escapeHTML(tag)}</option>`).join('');
  select.value = state.tagFilter;
}

export function getFiltered() {
  const langCode = getLocale().code;
  const q = state.searchQ.trim().toLocaleLowerCase(langCode);
  const hasDealFilters = state.activeTab !== 'all' || state.periodFilter !== 'all' || state.tagFilter !== 'all';
  return state.persons.map(p => {
    let deals = sortDeals((p.deals || []).filter(d => !d.archived));
    if (state.activeTab === 'late') deals = deals.filter(d => daysLate(d) > 0);
    else if (state.activeTab === 'active') deals = deals.filter(d => !isDone(d) && daysLate(d) === 0);
    else if (state.activeTab === 'done') deals = deals.filter(d => isDone(d));
    else if (state.activeTab === 'upcoming') deals = deals.filter(d => isDueWithinDays(d, 30));

    if (state.periodFilter === 'upcoming30') deals = deals.filter(d => isDueWithinDays(d, 30));
    else if (state.periodFilter === 'overdue') deals = deals.filter(d => daysLate(d) > 0);
    else if (state.periodFilter === 'month') {
      const now = new Date();
      deals = deals.filter(d => {
        const due = parseISODate(getNextUnpaidDueISO(d) || d.dateTo);
        return due && due.getFullYear() === now.getFullYear() && due.getMonth() === now.getMonth();
      });
    }
    if (state.tagFilter !== 'all') deals = deals.filter(deal => (deal.tags || []).includes(state.tagFilter));
    const nameMatch = p.name.toLocaleLowerCase(langCode).includes(q);
    const dealMatch = deals.filter(d =>
      [d.deviceName, d.phone, d.notes, ...normalizePartners(d).map(partner => partner.name), ...(d.tags || [])]
        .some(value => String(value || '').toLocaleLowerCase(langCode).includes(q))
    );
    if (q) {
      if (nameMatch) {
        if (hasDealFilters && deals.length === 0) return null;
        return { ...p, deals };
      } else {
        if (dealMatch.length === 0) return null;
        return { ...p, deals: dealMatch };
      }
    }
    if (hasDealFilters && deals.length === 0) return null;
    return { ...p, deals };
  }).filter(Boolean);
}

export function countTab(t) {
  let n = 0;
  state.persons.forEach(p => (p.deals || []).forEach(d => {
    if (d.archived) return;
    if (t === 'all') n++;
    else if (t === 'late' && daysLate(d) > 0) n++;
    else if (t === 'active' && !isDone(d) && daysLate(d) === 0) n++;
    else if (t === 'done' && isDone(d)) n++;
    else if (t === 'upcoming' && isDueWithinDays(d, 30)) n++;
  }));
  return n;
}

// ========== إدارة الأشخاص ==========
export function openAddPerson() {
  state.ctx = { personMode: 'add' };
  document.getElementById('personModalTitle').innerHTML = `<i class="fa-solid fa-user-plus"></i> ${escapeHTML(t('modalPersonAddTitle'))}`;
  document.getElementById('newPersonName').value = '';
  openModal('modalPerson');
  if (!isTouchViewport()) setTimeout(() => document.getElementById('newPersonName').focus(), 80);
}

export function openEditPerson(pid) {
  const p = state.persons.find(x => x.id === pid);
  if (!p) return;
  state.ctx = { personMode: 'edit', pid };
  document.getElementById('personModalTitle').innerHTML = `<i class="fa-solid fa-user-pen"></i> ${escapeHTML(t('modalPersonEditTitle'))}`;
  document.getElementById('newPersonName').value = p.name;
  openModal('modalPerson');
  if (!isTouchViewport()) setTimeout(() => document.getElementById('newPersonName').focus(), 80);
}

export function savePersonModal() {
  const name = document.getElementById('newPersonName').value.trim();
  if (!name) {
    showToast(t('toastInvalidName'), 'error');
    document.getElementById('newPersonName').focus();
    return;
  }
  if (state.ctx.personMode === 'edit') {
    const targetPerson = state.persons.find(x => x.id === state.ctx.pid);
    if (!targetPerson) { closeModal('modalPerson'); return; }
    targetPerson.name = name;
    showToast(t('toastPersonEdited'), 'success', 3000, '<i class="fa-solid fa-user-pen"></i>');
  } else {
    state.persons.push({ id: genId(), name, deals: [] });
    showToast(t('toastPersonAdded'), 'success', 3000, '<i class="fa-solid fa-user-plus"></i>');
  }
  recordActivity(t(state.ctx.personMode === 'edit' ? 'actEditPerson' : 'actAddPerson'), name);
  closeModal('modalPerson');
  render();
}

export function deletePerson(pid) {
  const personIdx = state.persons.findIndex(x => x.id === pid);
  const p = personIdx >= 0 ? state.persons[personIdx] : null;
  if (!p) return;
  const backupPerson = JSON.parse(JSON.stringify(p));
  const wasPersonOpen = state.openPersons.has(pid);
  const backupOpenDetails = (p.deals || []).map(d => d.id).filter(id => state.openDetails.has(id));
  showConfirm(t('confirmDeletePersonTitle', { name: p.name }), fmtDealsDeleteText((p.deals || []).length), () => {
    recordActivity(t('actDeletePerson'), p.name);
    state.persons = state.persons.filter(x => x.id !== pid);
    state.openPersons.delete(pid);
    backupOpenDetails.forEach(id => state.openDetails.delete(id));
    showToast(t('toastPersonDeleted'), 'error', 5000, '<i class="fa-solid fa-user-slash"></i>', () => {
      if (!state.persons.some(x => x.id === backupPerson.id)) {
        state.persons.splice(Math.min(personIdx, state.persons.length), 0, JSON.parse(JSON.stringify(backupPerson)));
      }
      if (wasPersonOpen) state.openPersons.add(pid);
      backupOpenDetails.forEach(id => state.openDetails.add(id));
      recordActivity(t('actUndoDeletePerson'), backupPerson.name);
      render();
      showToast(t('toastPersonRestored'), 'info');
    });
    render();
  });
}

export function deleteDeal(pid, did) {
  const p = state.persons.find(x => x.id === pid);
  const dealIdx = p?.deals ? p.deals.findIndex(x => x.id === did) : -1;
  const deal = dealIdx >= 0 ? p.deals[dealIdx] : null;
  if (!p || !deal) return;
  const name = deal.deviceName || t('unnamedDeal');
  const backupDeal = JSON.parse(JSON.stringify(deal));
  const wasPersonOpen = state.openPersons.has(pid);
  const wasDealOpen = state.openDetails.has(did);
  showConfirm(t('confirmDeleteDealTitle', { name }), t('confirmDeleteDealSub'), () => {
    recordActivity(t('actDeleteDeal'), `${p.name} · ${name}`);
    p.deals = p.deals.filter(x => x.id !== did);
    state.openDetails.delete(did);
    showToast(t('toastDealDeleted'), 'error', 5000, '<i class="fa-solid fa-file-circle-xmark"></i>', () => {
      const targetPerson = state.persons.find(x => x.id === pid);
      if (!targetPerson) {
        showToast(t('toastDealRestoreNoClient'), 'error');
        return;
      }
      targetPerson.deals = targetPerson.deals || [];
      if (!targetPerson.deals.some(x => x.id === backupDeal.id)) {
        targetPerson.deals.splice(Math.min(dealIdx, targetPerson.deals.length), 0, JSON.parse(JSON.stringify(backupDeal)));
      }
      if (wasPersonOpen) state.openPersons.add(pid);
      if (wasDealOpen) state.openDetails.add(did);
      recordActivity(t('actUndoDeleteDeal'), `${targetPerson.name} · ${name}`);
      render();
      showToast(t('toastDealRestored'), 'info');
    });
    render();
  });
}

export function archiveDeal(pid, did) {
  const p = state.persons.find(x => x.id === pid);
  const deal = p?.deals?.find(x => x.id === did);
  if (!deal) return;
  deal.archived = true;
  recordActivity(t('actArchiveDeal'), `${p.name} · ${deal.deviceName || t('unnamedDeal')}`);
  showToast(t('toastDealArchived'), 'success', 5000, '<i class="fa-solid fa-box-archive"></i>', () => {
    deal.archived = false;
    recordActivity(t('actUndoArchiveDeal'), `${p.name} · ${deal.deviceName || t('unnamedDeal')}`);
    render();
    showToast(t('toastDealRestored'), 'info');
  });
  render();
}

export function unarchiveDeal(pid, did) {
  const p = state.persons.find(x => x.id === pid);
  const deal = p?.deals?.find(x => x.id === did);
  if (!deal) return;
  deal.archived = false;
  recordActivity(t('actUnarchiveDeal'), `${p.name} · ${deal.deviceName || t('unnamedDeal')}`);
  showToast(t('toastDealUnarchived'), 'success', 5000, '<i class="fa-solid fa-box-open"></i>', () => {
    deal.archived = true;
    recordActivity(t('actUndoUnarchiveDeal'), `${p.name} · ${deal.deviceName || t('unnamedDeal')}`);
    render();
    showToast(t('toastDealReArchived'), 'info');
  });
  render();
}

export function togglePerson(pid) {
  const el = document.getElementById(`content_${pid}`);
  const head = el?.previousElementSibling;
  if (!el) return;
  const prevTop = head ? head.getBoundingClientRect().top : null;
  const isCurrentlyOpen = el.style.display !== 'none';
  state.openPersons.clear();
  document.querySelectorAll('[id^="content_"]').forEach(div => { div.style.display = 'none'; });
  document.querySelectorAll('.person-head-clean[role="button"], .person-head[role="button"]').forEach(item => item.setAttribute('aria-expanded', 'false'));
  if (!isCurrentlyOpen) {
    state.openPersons.add(pid);
    el.style.display = 'block';
    if (head && prevTop !== null) {
      const delta = head.getBoundingClientRect().top - prevTop;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'auto' });
    }
  }
  if (head) head.setAttribute('aria-expanded', String(!isCurrentlyOpen));
}

// ========== إدارة الصفقات والشركاء ==========
function refreshPartnerNameSuggestions() {
  const list = document.getElementById('partnerNameSuggestions');
  if (!list) return;
  const langCode = getLocale().code;
  const names = [...new Set(state.persons.flatMap(person =>
    (person.deals || []).flatMap(deal => normalizePartners(deal).map(partner => partner.name).filter(Boolean))
  ))].sort((a, b) => a.localeCompare(b, langCode));
  list.innerHTML = names.map(name => `<option value="${escapeHTML(name)}"></option>`).join('');
}

function syncDurationPresetUI() {
  const months = Number(document.getElementById('d_months')?.value || 0);
  document.querySelectorAll('#modalDeal .preset-chip').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.months) === months);
  });
}

export function setDealDurationPreset(months) {
  const el = document.getElementById('d_months');
  if (!el) return;
  el.value = String(months);
  autoSetEndDate();
  syncDurationPresetUI();
  previewDeal();
}

export function setDealStartToday() {
  setDateSelects('d_from', new Date());
  autoSetEndDate();
  previewDeal();
}

export function fillRemainingPartnerCapital(button) {
  const row = button.closest('[data-partner-row]');
  if (!row) return;
  const paidInput = row.querySelector('.partner-paid');
  if (!paidInput) return;
  const cnt = Math.max(1, Number(document.getElementById('d_count')?.value || 1));
  const priceAll = Number(document.getElementById('d_price')?.value || 0) * cnt;
  const otherPaid = [...document.querySelectorAll('#partnerRows [data-partner-row]')]
    .filter(item => item !== row)
    .reduce((sum, item) => sum + Number(item.querySelector('.partner-paid')?.value || 0), 0);
  const remaining = Math.max(0, round2(priceAll - otherPaid));
  paidInput.value = remaining > 0 ? remaining.toFixed(2) : '0';
  previewDeal();
}

function partnerRowTemplate(partner = {}, index = 0) {
  const type = partner.type || 'capital';
  const value = partner.value !== undefined && partner.value !== null && partner.value !== '' && Number(partner.value) > 0 ? Number(partner.value) : '';
  const paid = partner.paid !== undefined && partner.paid !== null && partner.paid !== '' && Number(partner.paid) > 0 ? Number(partner.paid) : '';
  return `
    <div class="partner-form-card" data-partner-row>
      <div class="partner-form-card-head">
        <span class="partner-num-badge"><i class="fa-solid fa-user-tie"></i><span class="partner-row-title">${escapeHTML(t('partnerNumLabel', { n: index + 1 }))}</span></span>
        <button type="button" class="partner-del-btn" onclick="removePartnerRow(this)">
          <i class="fa-solid fa-trash"></i> ${escapeHTML(t('btnDelete'))}
        </button>
      </div>
      <div class="field">
        <div class="field-lbl-row"><span class="field-lbl"><i class="fa-solid fa-user"></i>${escapeHTML(t('partnerNameLbl'))}</span></div>
        <input class="inp partner-name" list="partnerNameSuggestions" placeholder="${escapeHTML(t('partnerNamePh'))}" value="${escapeHTML(partner.name || '')}"/>
      </div>
      <div class="field-row">
        <div class="field">
          <div class="field-lbl-row"><span class="field-lbl"><i class="fa-solid fa-sliders"></i>${escapeHTML(t('partnerShareTypeLbl'))}</span></div>
          <select class="inp partner-type" onchange="togglePartnerRowValue(this); previewDeal()" style="appearance:menulist">
            <option value="capital" ${type === 'capital' ? 'selected' : ''}>${escapeHTML(t('partnerTypeCapital'))}</option>
            <option value="percent" ${type === 'percent' ? 'selected' : ''}>${escapeHTML(t('partnerTypePercent'))}</option>
            <option value="amount" ${type === 'amount' ? 'selected' : ''}>${escapeHTML(t('partnerTypeAmount'))}</option>
            <option value="half" ${type === 'half' ? 'selected' : ''}>${escapeHTML(t('partnerTypeHalf'))}</option>
          </select>
        </div>
        <div class="field partner-value-field" ${type === 'half' || type === 'capital' ? 'style="display:none"' : ''}>
          <div class="field-lbl-row"><span class="field-lbl partner-value-label">${escapeHTML(t(type === 'percent' ? 'partnerPctLbl' : 'partnerAmtLbl'))}</span></div>
          <input class="inp partner-value" type="number" min="0" step="0.01" placeholder="0.00" value="${value}" oninput="previewDeal()"/>
        </div>
      </div>
      <div class="field">
        <div class="field-lbl-row">
          <span class="field-lbl"><i class="fa-solid fa-money-bill-wave"></i>${escapeHTML(t('partnerCapContribLbl'))}</span>
          <button type="button" class="partner-fill-btn" onclick="fillRemainingPartnerCapital(this)">${escapeHTML(t('btnFillRemaining'))}</button>
        </div>
        <input class="inp partner-paid" type="number" min="0" step="0.01" placeholder="0.00" value="${paid}" oninput="previewDeal()"/>
      </div>
      <div class="partner-capital-preview"></div>
    </div>`;
}

function getPartnerRowsData() {
  return [...document.querySelectorAll('#partnerRows [data-partner-row]')].map(row => ({
    name: row.querySelector('.partner-name').value.trim(),
    type: row.querySelector('.partner-type').value,
    value: Number(row.querySelector('.partner-value')?.value || 0),
    paid: Number(row.querySelector('.partner-paid')?.value || 0)
  }));
}

export function addPartnerRow(partner) {
  const container = document.getElementById('partnerRows');
  container.insertAdjacentHTML('beforeend', partnerRowTemplate(partner || {}, container.querySelectorAll('[data-partner-row]').length));
  const row = container.lastElementChild;
  row.querySelector('.partner-name').addEventListener('input', previewDeal);
  previewDeal();
}

export function removePartnerRow(button) {
  button.closest('[data-partner-row]').remove();
  [...document.querySelectorAll('#partnerRows [data-partner-row]')].forEach((row, index) => {
    const title = row.querySelector('.partner-row-title');
    if (title) title.textContent = t('partnerNumLabel', { n: index + 1 });
  });
  previewDeal();
}

export function togglePartnerRowValue(select) {
  const row = select.closest('[data-partner-row]');
  const field = row.querySelector('.partner-value-field');
  const label = row.querySelector('.partner-value-label');
  if (select.value === 'half' || select.value === 'capital') {
    field.style.display = 'none';
  } else {
    field.style.display = 'block';
    label.textContent = t(select.value === 'percent' ? 'partnerPctLbl' : 'partnerAmtLbl');
  }
}

export function togglePartnerFields() {
  const checked = document.getElementById('d_hasPartner').checked;
  document.getElementById('partnerFields').style.display = checked ? 'block' : 'none';
  if (checked && document.querySelectorAll('#partnerRows [data-partner-row]').length === 0) addPartnerRow();
  previewDeal();
}

export function initDateSelects(preserveSelected = false) {
  const now = new Date();
  const months = getLocale().months || [];
  ['d_from_d', 'd_to_d'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = preserveSelected ? el.value : '';
    if (el.options.length === 0) el.add(new Option(t('dateDay'), ''));
    else el.options[0].textContent = t('dateDay');
    for (let i = 1; i <= 31; i++) {
      if (el.options.length <= i) el.add(new Option(String(i), String(i)));
    }
    if (preserveSelected && prev) el.value = prev;
  });
  ['d_from_m', 'd_to_m'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = preserveSelected ? el.value : '';
    el.innerHTML = '';
    el.add(new Option(t('dateMonth'), ''));
    months.forEach((m, i) => el.add(new Option(m, String(i + 1))));
    if (preserveSelected && prev) el.value = prev;
  });
  ['d_from_y', 'd_to_y'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = preserveSelected ? el.value : '';
    if (el.options.length === 0) el.add(new Option(t('dateYear'), ''));
    else el.options[0].textContent = t('dateYear');
    for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 5; y++) {
      if (![...el.options].some(o => Number(o.value) === y)) el.add(new Option(String(y), String(y)));
    }
    if (preserveSelected && prev) el.value = prev;
  });
  if (preserveSelected) {
    const fromIso = getDateFromSelects('d_from');
    const toIso = getDateFromSelects('d_to');
    const fromPrev = document.getElementById('d_from_preview');
    const toPrev = document.getElementById('d_to_preview');
    if (fromPrev) fromPrev.textContent = fromIso ? fmtDate(fromIso) : '';
    if (toPrev) toPrev.textContent = toIso ? fmtDate(toIso) : '';
  }
}

export function setDateSelects(prefix, date) {
  const yr = date.getFullYear();
  const yrEl = document.getElementById(prefix + '_y');
  if (yrEl && yrEl.options && ![...yrEl.options].some(o => Number(o.value) === yr)) {
    yrEl.add(new Option(yr, yr));
  }
  document.getElementById(prefix + '_d').value = date.getDate();
  document.getElementById(prefix + '_m').value = date.getMonth() + 1;
  if (yrEl) yrEl.value = yr;
  const preview = document.getElementById(prefix + '_preview');
  if (preview) preview.textContent = fmtDate(`${yr}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
}

export function getDateFromSelects(prefix) {
  const d = document.getElementById(prefix + '_d').value;
  const m = document.getElementById(prefix + '_m').value;
  const y = document.getElementById(prefix + '_y').value;
  if (!d || !m || !y) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function autoSetEndDate() {
  const from = getDateFromSelects('d_from');
  const months = parseInt(document.getElementById('d_months').value, 10);
  const start = parseISODate(from);
  if (start && Number.isInteger(months) && months > 0) {
    const day = start.getDate();
    const end = new Date(start.getFullYear(), start.getMonth() + months, 1);
    end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
    setDateSelects('d_to', end);
    previewDeal();
  }
}

export function onDealStatusChange() {
  const statusEl = document.getElementById('d_status');
  const planEl = document.getElementById('d_payment_plan');
  if (!statusEl || !planEl) return;
  if (!state.ctx.planManuallyChosen) {
    planEl.value = statusEl.value === 'pending' ? 'lump_sum' : 'monthly';
  }
  previewDeal();
}

export function onDealPaymentPlanChange() {
  state.ctx.planManuallyChosen = true;
  previewDeal();
}

export function openAddDeal(pid) {
  state.ctx = { mode: 'add', pid, planManuallyChosen: false };
  document.getElementById('dealModalTitle').textContent = t('dealAddTitle');
  const icon = document.getElementById('dealModalIcon');
  if (icon) icon.className = 'fa-solid fa-file-signature';
  refreshPartnerNameSuggestions();
  ['d_name', 'd_phone', 'd_notes', 'd_tags'].forEach(id => document.getElementById(id).value = '');
  ['d_price', 'd_profit', 'd_count', 'd_months'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('d_check_amount').value = '';
  document.getElementById('d_price_all').value = '';
  document.getElementById('d_profit_all').value = '';
  document.getElementById('d_status').value = 'active';
  const planEl = document.getElementById('d_payment_plan');
  if (planEl) planEl.value = 'monthly';
  document.getElementById('d_image').value = '';
  document.getElementById('d_img_preview').style.display = 'none';
  document.getElementById('d_img_section').style.display = 'none';
  document.getElementById('d_img_size_warn').style.display = 'none';
  document.getElementById('d_hasPartner').checked = false;
  document.getElementById('partnerFields').style.display = 'none';
  document.getElementById('partnerRows').innerHTML = '';
  document.getElementById('partnerSharePreview').innerHTML = '';
  const allocBar = document.getElementById('partnerAllocBar');
  if (allocBar) { allocBar.style.display = 'none'; allocBar.innerHTML = ''; }
  const collapse = document.getElementById('dealAttachmentsCollapse');
  if (collapse) collapse.open = false;
  state.ctx.currentImage = null;
  const today = new Date();
  setDateSelects('d_from', today);
  const end = new Date(today);
  end.setMonth(end.getMonth() + 1);
  setDateSelects('d_to', end);
  previewDeal();
  openModal('modalDeal');
}

export function openEditDeal(pid, did) {
  const p = state.persons.find(x => x.id === pid);
  const d = p?.deals?.find(x => x.id === did);
  if (!p || !d) return;
  state.ctx = { mode: 'edit', pid, did, planManuallyChosen: Boolean(d.paymentPlan) };
  document.getElementById('dealModalTitle').textContent = t('dealEditTitle');
  const icon = document.getElementById('dealModalIcon');
  if (icon) icon.className = 'fa-solid fa-pen-to-square';
  refreshPartnerNameSuggestions();
  document.getElementById('d_name').value = d.deviceName || '';
  document.getElementById('d_count').value = d.deviceCount || 1;
  document.getElementById('d_price').value = d.devicePrice || '';
  document.getElementById('d_profit').value = d.profit || '';
  document.getElementById('d_months').value = d.months || monthsBetween(d.dateFrom, d.dateTo) || 1;
  document.getElementById('d_check_amount').value = d.checkAmount || '';
  document.getElementById('d_status').value = d.status || 'active';
  const planEl = document.getElementById('d_payment_plan');
  if (planEl) planEl.value = getDealPaymentPlan(d);
  document.getElementById('d_notes').value = d.notes || '';
  state.ctx.currentImage = d.image || null;
  document.getElementById('d_img_section').style.display = d.image ? 'block' : 'none';
  document.getElementById('d_img_preview').style.display = 'none';
  document.getElementById('d_phone').value = d.phone || '';
  document.getElementById('d_tags').value = (d.tags || []).join(getLocale().dir === 'ltr' ? ', ' : '، ');
  document.getElementById('d_img_size_warn').style.display = 'none';
  document.getElementById('d_image').value = '';
  const collapse = document.getElementById('dealAttachmentsCollapse');
  if (collapse) collapse.open = Boolean(d.notes || (d.tags && d.tags.length) || d.image);
  const savedPartners = normalizePartners(d);
  const hasSavedPartners = d.hasPartner || savedPartners.length > 0;
  document.getElementById('d_hasPartner').checked = hasSavedPartners;
  document.getElementById('partnerFields').style.display = hasSavedPartners ? 'block' : 'none';
  document.getElementById('partnerRows').innerHTML = '';
  savedPartners.forEach(partner => addPartnerRow(partner));
  if (d.hasPartner && savedPartners.length === 0) addPartnerRow();
  const parsedFrom = d.dateFrom ? parseISODate(d.dateFrom) : null;
  const parsedTo = d.dateTo ? parseISODate(d.dateTo) : null;
  if (parsedFrom) setDateSelects('d_from', parsedFrom);
  if (parsedTo) setDateSelects('d_to', parsedTo);
  previewDeal();
  openModal('modalDeal');
}

function updatePreviewElement(id, content, color = null, type = 'text') {
  const el = document.getElementById(id);
  if (!el) return;
  el.removeAttribute('data-real-val');
  if (type === 'html') el.innerHTML = content;
  else el.textContent = content;
  if (color) el.style.color = color;
}

export function previewDeal() {
  const cnt = Math.max(1, Number(document.getElementById('d_count').value || 1));
  const price = Number(document.getElementById('d_price').value || 0);
  const profit = Number(document.getElementById('d_profit').value || 0);
  const months = Math.max(1, parseFloat(document.getElementById('d_months').value) || 1);
  const from = getDateFromSelects('d_from');
  const to = getDateFromSelects('d_to');
  const priceAll = price * cnt;
  const profitAll = profit * cnt;
  const total = priceAll + profitAll;
  const installment = total / months;
  const monthlyProfit = profitAll / months;
  const roi = priceAll > 0 ? (profitAll / priceAll) * 100 : 0;
  const hasPartner = document.getElementById('d_hasPartner').checked;
  const partnerRows = hasPartner ? getPartnerRowsData() : [];
  const partnerShares = allocatePartnerProfitShares(partnerRows, profitAll, priceAll);
  const partnerShare = Math.min(partnerShares.reduce((sum, item) => sum + item.share, 0), profitAll);
  const requestedPartnerShare = calcPartnerProfitShares(partnerRows, profitAll, priceAll).reduce((sum, item) => sum + item.share, 0);
  const partnersPaid = partnerRows.reduce((sum, partner) => sum + partner.paid, 0);
  const partnersEntitled = partnersPaid + partnerShare;
  const ownerCapital = calcYourCapital({ devicePrice: price, deviceCount: cnt, hasPartner, partners: partnerRows });
  const netYourProfit = profitAll - partnerShare;
  const sadaqa = netYourProfit * 0.01;
  const editingDeal = state.ctx.mode === 'edit' ? findDealById(state.ctx.did) : null;
  const paidSadaqa = editingDeal ? calcSadaqaPaid(editingDeal) : 0;
  const remainingSadaqa = Math.max(0, sadaqa - paidSadaqa);
  const sadaqaStatus = sadaqa <= 0 ? t('sadaqaStatusNotDue') : remainingSadaqa <= 0 ? t('sadaqaStatusPaid') : paidSadaqa > 0 ? t('sadaqaStatusPartial') : t('sadaqaStatusUnpaid');
  partnerShares.forEach(({ partner, share }, index) => {
    const row = document.querySelectorAll('#partnerRows [data-partner-row]')[index];
    if (!row) return;
    const capitalShare = priceAll > 0 ? partner.paid / priceAll * 100 : 0;
    const rate = partner.type === 'capital' ? capitalShare : partner.type === 'percent' ? partner.value : null;
    const preview = row.querySelector('.partner-capital-preview');
    if (preview) {
      const ratePart = rate === null ? '' : t('partnerPreviewRatePart', { rate: fmtPct(rate) });
      preview.innerHTML = partner.type === 'capital'
        ? escapeHTML(t('partnerPreviewCap', { pct: fmtPct(capitalShare), share: '__SHARE__' })).replace('__SHARE__', `<span class="money-mask">${escapeHTML(fmtMoney(share))}</span>`)
        : escapeHTML(t('partnerPreviewManual', { paid: '__PAID__', rate: ratePart, share: '__SHARE__' }))
            .replace('__PAID__', `<span class="money-mask">${escapeHTML(fmtMoney(partner.paid))}</span>`)
            .replace('__SHARE__', `<span class="money-mask">${escapeHTML(fmtMoney(share))}</span>`);
    }
  });
  syncDurationPresetUI();
  const dPriceAll = document.getElementById('d_price_all');
  const dProfitAll = document.getElementById('d_profit_all');
  const dCheckAmt = document.getElementById('d_check_amount');
  if (dPriceAll) dPriceAll.value = priceAll.toFixed(2);
  if (dProfitAll) dProfitAll.value = profitAll.toFixed(2);
  if (dCheckAmt) dCheckAmt.value = total.toFixed(2);
  const pvMonthlyLbl = document.getElementById('pv_monthly_lbl');
  const isLumpSum = document.getElementById('d_payment_plan')?.value === 'lump_sum';
  if (pvMonthlyLbl) pvMonthlyLbl.textContent = t(isLumpSum ? 'pvDueAtEndLbl' : 'pvMonthlyLbl');
  updatePreviewElement('pv_cost', fmtMoney(priceAll), 'var(--text)');
  updatePreviewElement('pv_total', fmtMoney(total), 'var(--text)');
  updatePreviewElement('pv_profit', fmtMoney(netYourProfit), 'var(--green)');
  updatePreviewElement('pv_monthly', `<span class="money-mask">${fmtMoney(isLumpSum ? total : installment)}</span> <small style="font-size:10px;color:var(--muted);font-family:'Tajawal',sans-serif">${escapeHTML(t(isLumpSum ? 'atEndDateSuffix' : 'perMonthSuffix'))}</small>`, null, 'html');
  updatePreviewElement('pv_roi', fmtPct(roi), 'var(--text)');
  updatePreviewElement('pv_pct', fmtMoney(monthlyProfit), 'var(--text)');
  updatePreviewElement('pv_expire', to ? fmtDate(to) : '—', 'var(--text)');
  updatePreviewElement('pv_sadaqa', fmtMoney(sadaqa), 'var(--green)');
  updatePreviewElement('pv_sadaqa_status', sadaqaStatus);
  const pvPartner = document.getElementById('pv_partner');
  const pvPartnerVal = document.getElementById('pv_partner_val');
  if (pvPartner && pvPartnerVal) {
    if (hasPartner && (partnerShare > 0 || partnersPaid > 0)) {
      pvPartner.style.display = 'flex';
      pvPartnerVal.removeAttribute('data-real-val');
      pvPartnerVal.textContent = fmtMoney(partnersEntitled);
    } else {
      pvPartner.style.display = 'none';
    }
  }
  const allocBar = document.getElementById('partnerAllocBar');
  if (allocBar) {
    if (hasPartner && partnerRows.length && priceAll > 0) {
      const segColors = ['#174ea6', '#3b82f6', '#6366f1', '#0284c7', '#0ea5e9'];
      const partnerSegs = partnerRows.map((partner, idx) => {
        const pct = Math.max(0, Math.min(100, partner.paid / priceAll * 100));
        return { name: partner.name || t('partnerNumLabel', { n: idx + 1 }), pct, color: segColors[idx % segColors.length] };
      });
      const ownerPct = Math.max(0, ownerCapital / priceAll * 100);
      allocBar.style.display = 'block';
      allocBar.innerHTML = `
        <div class="partner-alloc-head">
          <span><i class="fa-solid fa-chart-bar" style="margin-inline-end:4px;color:var(--blue)"></i>${escapeHTML(t('partnerAllocTitle'))} (<span class="money-mask">${fmtMoney(priceAll)}</span>)</span>
          <span>${escapeHTML(t('partnerRemainingToYou', { pct: fmtPct(ownerPct) }))}</span>
        </div>
        <div class="partner-alloc-bar">
          ${partnerSegs.map(seg => `<div class="partner-alloc-seg" style="width:${seg.pct.toFixed(2)}%;background:${seg.color}"></div>`).join('')}
          ${ownerPct > 0 ? `<div class="partner-alloc-seg" style="width:${ownerPct.toFixed(2)}%;background:var(--green)"></div>` : ''}
        </div>
        <div class="partner-alloc-legend">
          ${partnerSegs.map(seg => `<span class="partner-legend-item"><span class="partner-legend-dot" style="background:${seg.color}"></span>${escapeHTML(seg.name)} (${fmtPct(seg.pct)})</span>`).join('')}
          <span class="partner-legend-item" style="color:var(--green)"><span class="partner-legend-dot" style="background:var(--green)"></span>${escapeHTML(t('myCapitalLabel'))} (${fmtPct(ownerPct)})</span>
        </div>`;
    } else {
      allocBar.style.display = 'none';
      allocBar.innerHTML = '';
    }
  }
  const partnerPreview = document.getElementById('partnerSharePreview');
  if (partnerPreview) {
    if (hasPartner && partnerRows.length) {
      const warnings = [];
      if (partnerRows.some(partner => partner.type === 'capital') && partnersPaid > priceAll + 0.01) warnings.push(t('warnPartnerCapExceeded'));
      if (requestedPartnerShare > profitAll + 0.01) warnings.push(t('warnPartnerProfitExceeded'));
      const ownerPct = priceAll > 0 ? (ownerCapital / priceAll) * 100 : 0;
      partnerPreview.innerHTML = `
        <div class="partner-summary-cards">
          <div class="partner-summary-box">
            <div class="partner-summary-box-title"><i class="fa-solid fa-users"></i>${escapeHTML(t('partnerSummaryPartners', { n: fmtNum(partnerRows.length) }))}</div>
            <div class="partner-summary-box-line">${escapeHTML(t('partnerSummaryCapital'))} <strong class="money-mask">${fmtMoney(partnersPaid)}</strong></div>
            <div class="partner-summary-box-line">${escapeHTML(t('partnerSummaryProfits'))} <strong class="money-mask">${fmtMoney(partnerShare)}</strong></div>
          </div>
          <div class="partner-summary-box is-owner">
            <div class="partner-summary-box-title"><i class="fa-solid fa-wallet"></i>${escapeHTML(t('myCapitalLabel'))} (${fmtPct(ownerPct)})</div>
            <div class="partner-summary-box-line">${escapeHTML(t('partnerSummaryMyCap'))} <strong class="money-mask">${fmtMoney(ownerCapital)}</strong></div>
            <div class="partner-summary-box-line">${escapeHTML(t('partnerSummaryMyProfit'))} <strong class="money-mask">${fmtMoney(netYourProfit)}</strong> · ${escapeHTML(t('partnerSummaryTotal'))} <strong class="money-mask">${fmtMoney(ownerCapital + netYourProfit)}</strong></div>
          </div>
        </div>
        ${warnings.length ? `<div class="partner-summary-warn"><i class="fa-solid fa-triangle-exclamation"></i><span>${escapeHTML(warnings.join(' · '))}</span></div>` : ''}`;
    } else {
      partnerPreview.innerHTML = '';
    }
  }
  const fromPrev = document.getElementById('d_from_preview');
  const toPrev = document.getElementById('d_to_preview');
  if (fromPrev) fromPrev.textContent = from ? fmtDate(from) : '';
  if (toPrev) toPrev.textContent = to ? fmtDate(to) : '';
  syncPrivacyMasks(document.getElementById('modalDeal') || document);
}

export function handleImageUpload() {
  const file = document.getElementById('d_image').files[0];
  const preview = document.getElementById('d_img_preview');
  const warn = document.getElementById('d_img_size_warn');
  if (!file) {
    preview.style.display = 'none';
    warn.style.display = 'none';
    return;
  }
  warn.style.display = file.size > (5 * 1024 * 1024) ? 'block' : 'none';
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX = 500;
      let w = img.width, h = img.height;
      if (w > MAX) { h = h * MAX / w; w = MAX; }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.6);
      if (compressed.length > 250000) warn.style.display = 'block';
      preview.src = compressed;
      preview.style.display = 'block';
      state.ctx.currentImage = compressed;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

export function viewDealImage() {
  if (state.ctx.currentImage) {
    document.getElementById('fullDealImage').src = state.ctx.currentImage;
    openModal('modalImageView');
  }
}

export function viewDealImageById(id) {
  const deal = findDealById(id);
  if (deal && deal.image) {
    document.getElementById('fullDealImage').src = deal.image;
    openModal('modalImageView');
  }
}

export function deleteDealImage() {
  showConfirm(t('confirmDeleteCheckImg'), t('confirmDeleteCheckImgSub'), () => {
    state.ctx.currentImage = null;
    document.getElementById('d_img_section').style.display = 'none';
    document.getElementById('d_image').value = '';
    document.getElementById('d_img_preview').style.display = 'none';
    document.getElementById('d_img_size_warn').style.display = 'none';
  });
}

export function saveDeal() {
  const name = document.getElementById('d_name').value.trim();
  const rawCount = document.getElementById('d_count').value.trim();
  const count = rawCount === '' ? 1 : Number(rawCount);
  const price = Number(document.getElementById('d_price').value || 0);
  const profit = Number(document.getElementById('d_profit').value || 0);
  const dateFrom = getDateFromSelects('d_from');
  const dateTo = getDateFromSelects('d_to');
  const rawMonths = document.getElementById('d_months').value.trim();
  const months = rawMonths === '' ? Math.max(1, monthsBetween(dateFrom, dateTo) || 1) : Number(rawMonths);
  const checkAmount = parseFloat(document.getElementById('d_check_amount').value) || ((price + profit) * count);
  const status = document.getElementById('d_status').value;
  const paymentPlan = document.getElementById('d_payment_plan')?.value === 'lump_sum' ? 'lump_sum' : 'monthly';
  const notes = document.getElementById('d_notes').value.trim();
  const image = state.ctx.currentImage || null;
  const phone = document.getElementById('d_phone')?.value?.trim() || '';
  const hasPartner = document.getElementById('d_hasPartner').checked;
  const partners = hasPartner ? getPartnerRowsData() : [];
  const tags = [...new Set(document.getElementById('d_tags').value.split(/[،,]/).map(tag => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  const phoneDigits = phone.replace(/[\s()+-]/g, '');

  if (!name) { showToast(t('toastEnterDealName'), 'error'); document.getElementById('d_name').focus(); return; }
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(profit) || profit < 0) { showToast(t('toastNonNegPrices'), 'error'); return; }
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(months) || months < 1) { showToast(t('toastIntCountMonths'), 'error'); return; }
  if (!parseISODate(dateFrom) || !parseISODate(dateTo) || parseISODate(dateTo) < parseISODate(dateFrom)) { showToast(t('toastCheckDates'), 'error'); return; }
  if (phone && (!/^\+?[\d\s()-]{7,20}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)) { showToast(t('toastCheckPhone'), 'error'); document.getElementById('d_phone').focus(); return; }

  if (hasPartner) {
    if (partners.length === 0) { showToast(t('toastAddOnePartner'), 'error'); return; }
    for (const partner of partners) {
      if (!partner.name) { showToast(t('toastEnterAllPartnerNames'), 'error'); return; }
      if (!Number.isFinite(partner.value) || partner.value < 0 || !Number.isFinite(partner.paid) || partner.paid < 0) { showToast(t('toastCheckPartnerAmounts'), 'error'); return; }
      if (partner.type === 'capital' && partner.paid <= 0) { showToast(t('toastEnterCapPartnerPaid'), 'error'); return; }
      if (partner.type === 'percent' && partner.value > 100) { showToast(t('toastPartnerPctMax'), 'error'); return; }
    }
    const totalCapitalContributions = partners.reduce((sum, partner) => sum + partner.paid, 0);
    if (partners.some(partner => partner.type === 'capital') && totalCapitalContributions > price * count + 0.01) {
      showToast(t('toastPartnerCapSumMax'), 'error');
      return;
    }
    const totalPartnerProfit = calcPartnerProfitShares(partners, profit * count, price * count).reduce((sum, item) => sum + item.share, 0);
    if (totalPartnerProfit > profit * count + 0.01) {
      showToast(t('toastPartnerProfitSumMax'), 'error');
      return;
    }
  }

  const p = state.persons.find(x => x.id === state.ctx.pid);
  if (!p) return;
  const existingDeal = state.ctx.mode === 'edit' ? p.deals.find(x => x.id === state.ctx.did) : null;
  const deal = {
    ...(existingDeal || {}),
    id: state.ctx.mode === 'edit' ? state.ctx.did : genId(),
    deviceName: name,
    deviceCount: count,
    devicePrice: price,
    profit,
    dateFrom,
    dateTo,
    months,
    checkAmount,
    status,
    paymentPlan,
    notes,
    image,
    phone,
    tags,
    hasPartner,
    partners,
    payments: existingDeal?.payments || [],
    sadaqaPayments: existingDeal?.sadaqaPayments || []
  };

  if (state.ctx.mode === 'add') {
    p.deals.push(deal);
    showToast(t('toastDealAdded'), 'success', 3000, '<i class="fa-solid fa-file-circle-plus"></i>');
  } else {
    const idx = p.deals.findIndex(x => x.id === state.ctx.did);
    if (idx >= 0) p.deals[idx] = deal;
    else p.deals.push(deal);
    showToast(t('toastDealUpdated'), 'success', 3000, '<i class="fa-solid fa-file-pen"></i>');
  }
  state.openPersons.add(state.ctx.pid);
  state.openDetails.add(deal.id);
  recordActivity(t(state.ctx.mode === 'add' ? 'actAddDeal' : 'actEditDeal'), `${p.name} · ${name}`);
  closeModal('modalDeal');
  render();
}

// ========== إدارة الدفعات ==========
export function openAddPayment(pid, did, prefillAmount = null, prefillNote = '') {
  const d = state.persons.find(x => x.id === pid)?.deals?.find(x => x.id === did);
  if (!d) { showToast(t('toastDealNotFound'), 'error'); return; }
  const total = dTotal(d);
  const rem = Math.max(0, round2(total - dPaid(d)));
  if (rem <= 0) {
    showToast(t('toastDealCompletedNoPay'), 'error', 3000, '<i class="fa-solid fa-circle-check"></i>');
    return;
  }
  state.ctx = { pid, did, maxPay: rem };
  document.getElementById('p_date').value = todayISO();
  const amt = prefillAmount !== null && Number.isFinite(Number(prefillAmount)) && Number(prefillAmount) > 0
    ? Math.min(rem, round2(Number(prefillAmount))).toFixed(2)
    : '';
  document.getElementById('p_amount').value = amt;
  document.getElementById('p_amount').max = rem.toFixed(2);
  document.getElementById('p_note').value = prefillNote || '';
  document.getElementById('p_hint').textContent = `${t('remainingColon')} ${fmtMoney(rem)}`;
  openModal('modalPayment');
  if (!isTouchViewport()) setTimeout(() => document.getElementById('p_amount').focus(), 80);
}

export function openPayInstallment(pid, did, monthIndex, amount) {
  openAddPayment(pid, did, amount, t('installmentNotePrefix', { n: monthIndex }));
}

export function savePayment() {
  const amount = Number(document.getElementById('p_amount').value);
  const date = document.getElementById('p_date').value;
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast(t('toastAmountGtZero'), 'error');
    document.getElementById('p_amount').focus();
    return;
  }
  if (!parseISODate(date)) {
    showToast(t('toastValidPayDate'), 'error');
    document.getElementById('p_date').focus();
    return;
  }
  if (state.ctx.maxPay !== undefined && amount > state.ctx.maxPay + 0.01) {
    showToast(t('toastAmountExceedsRem', { rem: fmtMoney(state.ctx.maxPay) }), 'error', 3000, '<i class="fa-solid fa-circle-exclamation"></i>');
    return;
  }
  const pmt = { id: genId(), date, amount, note: document.getElementById('p_note').value.trim() };
  const deal = state.persons.find(x => x.id === state.ctx.pid)?.deals?.find(x => x.id === state.ctx.did);
  if (!deal) { showToast(t('toastDealNotFound'), 'error'); return; }
  deal.payments = deal.payments || [];
  deal.payments.push(pmt);
  state.openPersons.add(state.ctx.pid);
  state.openDetails.add(state.ctx.did);
  recordActivity(t('actRecordPayment'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(amount)}`);
  closeModal('modalPayment');
  showToast(t('toastPaymentRecorded', { amt: fmtMoney(amount) }), 'success', 3000, '<i class="fa-solid fa-money-bill-wave"></i>');
  render();
}

export function printPaymentReceipt(pid, did, paymentId) {
  const person = state.persons.find(item => item.id === pid);
  const deal = person?.deals?.find(item => item.id === did);
  const payment = deal?.payments?.find(item => item.id === paymentId);
  if (!person || !deal || !payment) {
    showToast(t('toastReceiptNotFound'), 'error');
    return;
  }
  document.querySelector('.receipt-print')?.remove();
  const receipt = document.createElement('section');
  receipt.className = 'receipt-print';
  receipt.setAttribute('dir', getLocale().dir);
  receipt.innerHTML = `<h1>${escapeHTML(t('receiptTitle'))}</h1><hr>
    <p><strong>${escapeHTML(t('receiptId'))}</strong> ${escapeHTML(payment.id)}</p>
    <p><strong>${escapeHTML(t('receiptClient'))}</strong> ${escapeHTML(person.name)}</p>
    <p><strong>${escapeHTML(t('receiptDeal'))}</strong> ${escapeHTML(deal.deviceName || t('unnamedDeal'))}</p>
    <p><strong>${escapeHTML(t('receiptAmount'))}</strong> ${escapeHTML(fmtMoney(payment.amount))}</p>
    <p><strong>${escapeHTML(t('receiptDate'))}</strong> ${escapeHTML(fmtDate(payment.date))}</p>
    ${payment.note ? `<p><strong>${escapeHTML(t('receiptNote'))}</strong> ${escapeHTML(payment.note)}</p>` : ''}
    <p><strong>${escapeHTML(t('receiptTotal'))}</strong> ${escapeHTML(fmtMoney(dTotal(deal)))}</p>
    <p><strong>${escapeHTML(t('receiptRemaining'))}</strong> ${escapeHTML(fmtMoney(Math.max(0, dTotal(deal) - dPaid(deal))))}</p>
    <hr><p>${escapeHTML(t('receiptThanks'))}</p>`;
  document.body.appendChild(receipt);
  const cleanUp = () => receipt.remove();
  window.addEventListener('afterprint', cleanUp, { once: true });
  window.print();
  setTimeout(cleanUp, 60000);
}

export function deletePayment(pid, did, pmid) {
  const deal = findDealById(did);
  const paymentIdx = deal ? (deal.payments || []).findIndex(p => p.id === pmid) : -1;
  const payment = paymentIdx >= 0 ? deal.payments[paymentIdx] : null;
  if (!deal || !payment) return;
  const backupPayment = { ...payment };
  const amount = payment.amount;
  showConfirm(t('confirmDeletePaymentTitle', { amt: fmtMoney(amount) }), t('confirmDeletePaymentSub'), () => {
    recordActivity(t('actDeletePayment'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(amount)}`);
    deal.payments = deal.payments.filter(x => x.id !== pmid);
    state.openPersons.add(pid);
    state.openDetails.add(did);
    showToast(t('toastPaymentDeleted'), 'error', 5000, '<i class="fa-solid fa-money-bill-slash"></i>', () => {
      deal.payments = deal.payments || [];
      deal.payments.splice(Math.min(paymentIdx, deal.payments.length), 0, backupPayment);
      recordActivity(t('actUndoDeletePayment'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(amount)}`);
      state.openPersons.add(pid);
      state.openDetails.add(did);
      render();
      showToast(t('toastPaymentRestored'), 'info');
    });
    render();
  });
}

// ========== تبديل عرض التفاصيل ==========
export function toggleDeal(uid) {
  const targetDetail = document.getElementById('det_' + uid);
  const targetRow = targetDetail?.previousElementSibling;
  const prevTop = targetRow ? targetRow.getBoundingClientRect().top : null;
  if (state.openDetails.has(uid)) state.openDetails.delete(uid);
  else {
    state.openDetails.clear();
    state.openDetails.add(uid);
  }
  document.querySelectorAll('.deal-detail').forEach(el => {
    const id = el.id.replace('det_', '');
    const isOpen = state.openDetails.has(id);
    el.classList.toggle('open', isOpen);
    const row = el.previousElementSibling;
    if (row) row.setAttribute('aria-expanded', String(isOpen));
  });
  document.querySelectorAll('.deal-chev').forEach(el => el.classList.toggle('open', state.openDetails.has(el.id.replace('chev_', ''))));
  if (state.openDetails.size > 0) {
    const openId = [...state.openDetails][0];
    for (const person of state.persons) {
      if ((person.deals || []).some(deal => deal.id === openId)) {
        state.openPersons.add(person.id);
        const el = document.getElementById('content_' + person.id);
        if (el) {
          el.style.display = 'block';
          const head = el.previousElementSibling;
          if (head) head.setAttribute('aria-expanded', 'true');
        }
        break;
      }
    }
  }
  if (targetRow && prevTop !== null) {
    const delta = targetRow.getBoundingClientRect().top - prevTop;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'auto' });
  }
}

export function togglePartnerCard(uid) {
  const card = document.getElementById('partnerCard_' + uid);
  const btnText = document.getElementById('partnerBtnText_' + uid);
  const chev = document.getElementById('partnerChev_' + uid);
  const deal = findDealById(uid);
  const count = normalizePartners(deal || {}).length;
  if (card.style.display === 'none' || card.style.display === '') {
    card.style.display = 'block';
    if (btnText) btnText.textContent = t('hidePartnersCount', { n: fmtNum(count) });
    if (chev) chev.style.transform = 'rotate(180deg)';
  } else {
    card.style.display = 'none';
    if (btnText) btnText.textContent = t('showPartnersCount', { n: fmtNum(count) });
    if (chev) chev.style.transform = 'rotate(0deg)';
  }
}

// ========== عرض البطاقات والعملاء ==========
export function renderDealCard(deal, ci, personName, pid, pci) {
  void PALETTE[(pci + ci + 1) % PALETTE.length];
  const cnt = Math.max(1, Number(deal.deviceCount || 1));
  const price1 = Number(deal.devicePrice || 0);
  const profit1 = Number(deal.profit || 0);
  const priceAll = price1 * cnt;
  const profitAll = profit1 * cnt;
  const total = priceAll + profitAll;
  const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const monthly = total / months;
  const roi = priceAll > 0 ? (profitAll / priceAll) * 100 : 0;
  const profitMonthly = profitAll / months;
  const paid = dPaid(deal);
  const done = isDone(deal);
  const rem = done ? 0 : Math.max(0, round2(total - paid));
  const pct = done ? 100 : (total > 0 ? Math.min(100, (paid / total) * 100) : 0);
  const late = daysLate(deal);
  const isLate = late > 0 && !done;
  const uid = deal.id;
  const pgColor = isLate ? 'var(--red)' : done ? 'var(--green)' : 'var(--primary)';
  const isOpen = state.openDetails.has(uid);

  const partnerShare = calcPartnerShare(deal);
  const netProfit = profitAll - partnerShare;
  const yourExpectedReceivable = calcYourExpectedReceivable(deal);
  const sadaqa = netProfit * 0.01;
  const partners = normalizePartners(deal);
  const hasPartners = deal.hasPartner || partners.length > 0;
  const partnerShareDetails = allocatePartnerProfitShares(partners, profitAll, priceAll);
  const ownerCapital = calcYourCapital(deal);
  const sadaqaPaid = calcSadaqaPaid(deal);
  const sadaqaRemaining = calcSadaqaRemaining(deal);
  const sadaqaStatus = sadaqaRemaining <= 0 ? t('sadaqaStatusPaid') : sadaqaPaid > 0 ? t('sadaqaStatusPartial') : t('sadaqaStatusUnpaid');
  const sadaqaStatusColor = sadaqaRemaining <= 0 ? 'var(--green)' : sadaqaPaid > 0 ? 'var(--amber)' : 'var(--red)';
  const sadaqaBadge = sadaqa > 0 ? `<span class="status-badge" style="background:var(--panel);color:${sadaqaStatusColor};border:1px solid var(--border)"><i class="fa-solid fa-hand-holding-heart"></i> ${escapeHTML(sadaqaStatus)}</span>` : '';
  const charityHtml = sadaqa > 0 ? `
    <div class="sadaqa-inline-box">
      <div>
        <strong style="font-size:12px;color:var(--text)"><i class="fa-solid fa-hand-holding-heart" style="margin-inline-end:5px;color:var(--green)"></i>${escapeHTML(t('sadaqaInlineTitle', { status: sadaqaStatus }))}</strong>
        <div style="font-size:11.5px;color:var(--muted);margin-top:3px">${escapeHTML(t('sadaqaDueLbl'))} <span class="money-mask">${fmtMoney(sadaqa)}</span> · ${escapeHTML(t('sadaqaPaidLbl'))} <span class="money-mask">${fmtMoney(sadaqaPaid)}</span> · ${escapeHTML(t('sadaqaRemLbl'))} <span class="money-mask">${fmtMoney(sadaqaRemaining)}</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${sadaqaRemaining > 0 ? `<button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); markSadaqaPaid('${escapeHTML(uid)}')" style="color:var(--green);border-color:var(--green-b)!important">${escapeHTML(t('btnPayRemainingSadaqa'))}</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); openSadaqaDetails()">${escapeHTML(t('btnSadaqaLog'))}</button>
      </div>
    </div>` : '';

  const plan = getDealPaymentPlan(deal);
  const isLumpSum = plan === 'lump_sum';
  const pendingBadge = !done && deal.status === 'pending'
    ? `<span class="status-badge sb-pending"><i class="fa-solid fa-money-check-dollar"></i> ${escapeHTML(t('statusPendingCheck'))}</span>`
    : !done && isLumpSum
    ? `<span class="status-badge sb-pending"><i class="fa-solid fa-money-check-dollar"></i> ${escapeHTML(t('badgeLumpSum'))}</span>`
    : '';
  const statusBadge = done
    ? `<span class="status-badge sb-done"><i class="fa-solid fa-circle-check"></i> ${escapeHTML(t('statusDone'))}</span>`
    : isLate
    ? `<span class="status-badge sb-late"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHTML(t('statusLateDays', { n: fmtNum(late) }))}</span>${pendingBadge}`
    : deal.status === 'pending'
    ? pendingBadge
    : deal.status === 'closed'
    ? `<span class="status-badge sb-done"><i class="fa-solid fa-check-double"></i> ${escapeHTML(t('statusClosed'))}</span>`
    : `<span class="status-badge sb-active"><i class="fa-solid fa-circle-check"></i> ${escapeHTML(t('statusActive'))}</span>${pendingBadge}`;

  const pmtsHtml = (deal.payments || []).length === 0
    ? `<div class="no-pmts">${escapeHTML(t('noPaymentsYet'))}</div>`
    : [...(deal.payments || [])].reverse().map(pm => `
      <div class="pmt-item">
        <div class="pmt-left">
          <span class="pmt-amt money-mask" style="color:var(--green)">${fmtMoney(pm.amount)}</span>
          ${pm.note ? `<span class="pmt-note">· ${escapeHTML(pm.note)}</span>` : ''}
        </div>
        <div class="pmt-right">
          <span class="pmt-date">${fmtDate(pm.date)}</span>
          <button type="button" class="pmt-print" onclick="printPaymentReceipt(${jsArg(pid)},${jsArg(uid)},${jsArg(pm.id)})" aria-label="${escapeHTML(t('printReceiptAria'))}"><i class="fa-solid fa-print"></i></button>
          <button type="button" class="pmt-del" onclick="deletePayment(${jsArg(pid)},${jsArg(uid)},${jsArg(pm.id)})" aria-label="${escapeHTML(t('deletePaymentAria'))}"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`).join('');

  const statsHtml = [
    [t('tileDevicePrice'), fmtMoney(price1), true],
    [t('tileTotalPrices'), fmtMoney(priceAll), true],
    [t('tileDeviceProfit'), fmtMoney(profit1), true],
    [t('tileTotalProfits'), fmtMoney(profitAll), true],
    [t('tileTotal'), fmtMoney(total), true],
    [isLumpSum ? t('tileMaturityAmount') : t('tileMonthlyInstallment'), fmtMoney(isLumpSum ? total : monthly), true],
    [t('tileRoi'), fmtPct(roi), false],
    [t('tileProfitPerMonth'), fmtMoney(profitMonthly), true],
    [t('tileDuration'), t('monthSuffix', { n: fmtNum(months) }), false],
    [t('tileCount'), fmtNum(cnt), false],
  ].map(([l, v, isMoney]) => `<div class="stat-tile"><div class="stat-lbl">${escapeHTML(l)}</div><div class="stat-val ${isMoney ? 'money-mask' : ''}">${escapeHTML(v)}</div></div>`).join('');

  const capRecovered = round2(Math.min(paid, priceAll));
  const realizedCashProfit = round2(Math.max(0, paid - priceAll));
  const capLeft = round2(Math.max(0, priceAll - paid));
  const capFillPct = total > 0 ? Math.min(100, (capRecovered / total) * 100) : 0;
  const profFillPct = total > 0 ? Math.min(100 - capFillPct, (realizedCashProfit / total) * 100) : 0;
  const capitalRecoveryHtml = priceAll > 0 ? `
    <div class="cap-recovery-card">
      <div class="cap-recovery-head">
        <span><i class="fa-solid fa-shield-halved" style="margin-inline-end:5px;color:var(--blue)"></i>${escapeHTML(t('capRecoveryTitle'))}</span>
        <span style="color:${capLeft <= 0 ? 'var(--green)' : 'var(--blue)'}">${capLeft <= 0 ? escapeHTML(t('capRecoveredFull')) : `${escapeHTML(t('capLeftForCapital'))} <span class="money-mask">${fmtMoney(capLeft)}</span>`}</span>
      </div>
      <div class="cap-recovery-track">
        <div class="cap-recovery-cap" style="width:${capFillPct.toFixed(1)}%"></div>
        <div class="cap-recovery-prof" style="width:${profFillPct.toFixed(1)}%"></div>
      </div>
      <div class="cap-recovery-meta">
        <span>${escapeHTML(t('capRecoveredLabel'))} <strong class="money-mask">${fmtMoney(capRecovered)}</strong> / <span class="money-mask">${fmtMoney(priceAll)}</span></span>
        <span>${escapeHTML(t('realizedProfitLabel'))} <strong class="money-mask" style="color:var(--green)">${fmtMoney(realizedCashProfit)}</strong></span>
      </div>
    </div>` : '';

  const scheduleRows = buildDealSchedule(deal);
  const paidScheduleCount = scheduleRows.filter(r => r.state === 'paid').length;
  const nextUnpaidIdx = scheduleRows.findIndex(r => r.remainingForMonth > 0.01);
  const stateMeta = {
    paid:     { cls: 'is-paid',     icon: 'fa-solid fa-circle-check',         label: t('schedPaid') },
    partial:  { cls: 'is-partial',  icon: 'fa-solid fa-circle-half-stroke',   label: t('schedPartial') },
    late:     { cls: 'is-late',     icon: 'fa-solid fa-triangle-exclamation', label: t('schedLate') },
    due:      { cls: 'is-due',      icon: 'fa-solid fa-clock',                label: t('schedDue') },
    upcoming: { cls: 'is-upcoming', icon: 'fa-regular fa-calendar',           label: t('schedUpcoming') }
  };
  const scheduleHtml = `
    <details class="schedule-box">
      <summary>
        <span><i class="fa-solid fa-calendar-check" style="margin-inline-end:6px;color:var(--blue)"></i>${escapeHTML(t('scheduleHeader', { paid: fmtNum(paidScheduleCount), total: fmtNum(scheduleRows.length) }))}</span>
        <span class="schedule-summary-meta"><span>${escapeHTML(isLumpSum ? t('pvDueAtEndLbl') + ':' : t('installmentColon'))} <span class="money-mask">${fmtMoney(isLumpSum ? total : monthly)}</span></span><i class="fa-solid fa-chevron-down"></i></span>
      </summary>
      <div class="schedule-list">
        ${scheduleRows.map((row, idx) => {
          const meta = stateMeta[row.state];
          const showQuickPay = !done && idx === nextUnpaidIdx;
          const rowLabel = isLumpSum ? t('singleDueRowLabel') : t('installmentNum', { n: fmtNum(row.index) });
          return `
            <div class="schedule-row">
              <div class="schedule-row-left">
                <strong>${escapeHTML(rowLabel)}${row.dueIso ? ` · ${fmtDate(row.dueIso)}` : ''}</strong>
                <small>${escapeHTML(t('dueColon'))} <span class="money-mask">${fmtMoney(row.dueAmount)}</span>${row.covered > 0 && row.remainingForMonth > 0 ? `${escapeHTML(t('remainingDot'))} <span class="money-mask">${fmtMoney(row.remainingForMonth)}</span>` : ''}</small>
              </div>
              <div class="schedule-row-right">
                <span class="schedule-state ${meta.cls}"><i class="${meta.icon}"></i> ${escapeHTML(meta.label)}</span>
                ${showQuickPay ? `<button type="button" class="schedule-pay-btn" onclick="openPayInstallment(${jsArg(pid)},${jsArg(uid)},${row.index},${row.remainingForMonth})">${escapeHTML(t('payInstallmentBtn'))}</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>
    </details>`;

  const partnerRowsHtml = partnerShareDetails.map(({ partner, share: partnerShareForPartner }) => {
    const partnerEntitlement = partner.paid + partnerShareForPartner;
    const capitalPercent = priceAll > 0 ? partner.paid / priceAll * 100 : 0;
    const profitPercent = profitAll > 0 ? partnerShareForPartner / profitAll * 100 : 0;
    const barPercent = Math.max(0, Math.min(100, partner.type === 'capital' ? capitalPercent : profitPercent));
    const partnerInitial = escapeHTML((partner.name || t('partnerDefaultName')).trim().charAt(0) || t('partnerDefaultName').charAt(0));
    const partnerDescription = partner.type === 'half'
      ? t('partnerHalfProfit')
      : partner.type === 'amount'
      ? t('partnerFixedProfit', { amt: fmtMoney(partner.value) })
      : partner.type === 'capital'
      ? t('partnerByCapital', { pct: fmtPct(capitalPercent) })
      : t('partnerProfitRate', { pct: fmtPct(partner.value) });
    return `
      <div class="partner-detail-card">
        <div class="partner-detail-top">
          <div class="partner-detail-identity">
            <span class="partner-mini-avatar">${partnerInitial}</span>
            <strong class="partner-detail-name">${escapeHTML(partner.name || t('partnerDefaultName'))}</strong>
          </div>
          <span class="partner-rule-pill">${escapeHTML(partnerDescription)}</span>
        </div>
        <div class="partner-share-track"><div class="partner-share-fill" style="width:${barPercent.toFixed(1)}%"></div></div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnerContributionLbl'))}</span><strong class="money-mask">${fmtMoney(partner.paid)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnerProfitShareLbl'))}</span><strong class="money-mask">${fmtMoney(partnerShareForPartner)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnerTotalShareLbl'))}</span><strong class="money-mask">${fmtMoney(partnerEntitlement)}</strong></div>
        </div>
      </div>`;
  }).join('');

  const ownerCapitalPercent = priceAll > 0 ? (ownerCapital / priceAll) * 100 : 0;
  const ownerBarPercent = Math.max(0, Math.min(100, ownerCapitalPercent));
  const ownerCardHtml = `
      <div class="partner-detail-card is-owner">
        <div class="partner-detail-top">
          <div class="partner-detail-identity">
            <span class="partner-mini-avatar"><i class="fa-solid fa-wallet"></i></span>
            <strong class="partner-detail-name">${escapeHTML(t('myCapitalLabel'))}</strong>
          </div>
          <span class="partner-rule-pill" style="color:var(--green);border-color:var(--green-b)">${escapeHTML(t('ownerRemainingAfterPartners', { pct: fmtPct(ownerCapitalPercent) }))}</span>
        </div>
        <div class="partner-share-track"><div class="partner-share-fill" style="width:${ownerBarPercent.toFixed(1)}%"></div></div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>${escapeHTML(t('myContributionLbl'))}</span><strong class="money-mask">${fmtMoney(ownerCapital)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('myProfitShareLbl'))}</span><strong class="money-mask">${fmtMoney(netProfit)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnerTotalShareLbl'))}</span><strong class="money-mask">${fmtMoney(yourExpectedReceivable)}</strong></div>
        </div>
      </div>`;

  const partnerHtml = hasPartners && partners.length ? `
<div style="margin-bottom:10px">
  <button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); togglePartnerCard(${jsArg(uid)})" style="width:100%;justify-content:center;gap:6px">
    <i class="fa-solid fa-handshake"></i> <span id="partnerBtnText_${escapeHTML(uid)}">${escapeHTML(t('showPartnersCount', { n: fmtNum(partners.length) }))}</span>
    <i class="fa-solid fa-chevron-down" id="partnerChev_${escapeHTML(uid)}" style="font-size:10px;transition:transform 0.2s"></i>
  </button>
  <div id="partnerCard_${escapeHTML(uid)}" class="partner-detail-drawer">
    ${partnerRowsHtml}
    ${ownerCardHtml}
  </div>
</div>` : '';

  const dateFromBadge = deal.dateFrom ? `<span class="date-badge"><i class="fa-regular fa-calendar"></i> ${fmtDate(deal.dateFrom)}</span>` : '';
  const dateToBadge = deal.dateTo ? `<span class="date-badge">${fmtDate(deal.dateTo)}</span>` : '';
  const dateSep = getLocale().dir === 'ltr' ? '→' : '←';
  const whatsappBtn = deal.phone ? `<button type="button" class="btn btn-whatsapp btn-sm" onclick="shareWhatsApp(${jsArg(deal.phone)},${jsArg(personName)},${jsArg(deal.deviceName)},${jsArg(fmtMoney(rem))})" title="${escapeHTML(t('whatsappTitle'))}" aria-label="${escapeHTML(t('whatsappAria'))}" style="width:38px;height:38px;padding:0;justify-content:center;flex:0;min-width:38px"><i class="fa-brands fa-whatsapp" style="font-size:15px"></i></button>` : '';
  const payBtn = done
    ? `<button type="button" class="btn btn-sm" style="flex:1;justify-content:center;background:var(--green-l);border:1px solid var(--green-b)!important;color:var(--green);cursor:default" disabled><i class="fa-solid fa-circle-check"></i> ${escapeHTML(t('btnPaidComplete'))}</button>`
    : `<button type="button" class="btn btn-pay btn-sm" onclick="openAddPayment(${jsArg(pid)},${jsArg(uid)})"><i class="fa-solid fa-plus"></i> ${escapeHTML(t('btnNewPayment'))}</button>`;

  const archiveBtn = isFullyDone(deal) && !deal.archived
    ? `<button type="button" class="btn btn-ghost btn-sm" style="width:100%;justify-content:center;color:var(--green);border-color:var(--green-b)!important" onclick="archiveDeal(${jsArg(pid)},${jsArg(uid)})"><i class="fa-solid fa-box-archive"></i> ${escapeHTML(t('btnMoveToArchive'))}</button>`
    : deal.archived
    ? `<button type="button" class="btn btn-ghost btn-sm" style="width:100%;justify-content:center;color:var(--muted)" onclick="unarchiveDeal(${jsArg(pid)},${jsArg(uid)})"><i class="fa-solid fa-box-open"></i> ${escapeHTML(t('btnRestoreFromArchive'))}</button>`
    : '';

  return `
<div class="deal-card${isLate ? ' is-late' : done ? ' is-done' : ''}">
  ${isLate ? `<div class="deal-late-bar"><i class="fa-solid fa-clock"></i>${escapeHTML(t('lateSince'))} <span class="num">${fmtNum(late)}</span> ${escapeHTML(t('dayUnit'))} ${escapeHTML(t('remainingWithDash'))} <span class="num money-mask">${fmtMoney(rem)}</span></div>` : ''}
  <div class="deal-row" role="button" tabindex="0" aria-expanded="${isOpen}" onclick="toggleDeal('${escapeHTML(uid)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleDeal('${escapeHTML(uid)}')}">
    <div class="deal-info">
      <div class="deal-name">${escapeHTML(deal.deviceName || t('unnamedDevice'))}</div>
      ${(deal.tags || []).length ? `<div class="deal-tags">${deal.tags.map(tag => `<span class="deal-tag">${escapeHTML(tag)}</span>`).join('')}</div>` : ''}
      <div class="deal-dates-row">${dateFromBadge}<span class="date-sep">${dateSep}</span>${dateToBadge}</div>
      <div class="deal-prog-wrap">
        <div class="deal-prog-track"><div class="deal-prog-fill" style="width:${pct.toFixed(1)}%;background:${pgColor}"></div></div>
        <div class="deal-prog-labels">
          <span>${escapeHTML(t('paidWithColon'))} <b class="money-mask" style="color:${pgColor};font-family:'IBM Plex Mono','Tajawal',monospace">${fmtMoney(paid)}</b> (<span class="num">${fmtPct(pct)}</span>)</span>
          <span>${escapeHTML(t('totalWithColon'))} <span class="num money-mask">${fmtMoney(total)}</span></span>
        </div>
      </div>
    </div>
    <div class="deal-right">
      <button type="button" onclick="event.stopPropagation(); toggleDealFavorite('${escapeHTML(uid)}')" style="background:none;border:none;cursor:pointer;font-size:15px;padding:0;line-height:1" title="${escapeHTML(t('favoriteTitle'))}" aria-label="${escapeHTML(t('toggleFavAria'))}">${deal.favorite ? '<i class="fa-solid fa-star" style="color:#f59e0b"></i>' : '<i class="fa-regular fa-star" style="color:var(--muted)"></i>'}</button>
      ${statusBadge}
      ${!done ? `<div class="deal-rem money-mask" style="color:${isLate ? 'var(--red)' : 'var(--amber)'}">${fmtMoney(rem)}</div>` : ''}
      ${sadaqaBadge}
      <div class="deal-chev${isOpen ? ' open' : ''}" id="chev_${uid}"><i class="fa-solid fa-chevron-down"></i></div>
    </div>
  </div>
  <div class="deal-detail${isOpen ? ' open' : ''}" id="det_${uid}">
    <div class="stat-grid">${statsHtml}</div>
    ${capitalRecoveryHtml}
    ${scheduleHtml}
    ${charityHtml}
    ${partnerHtml}
    ${deal.notes ? `<div class="deal-notes-box"><span><i class="fa-solid fa-note-sticky"></i></span><span>${escapeHTML(deal.notes)}</span></div>` : ''}
    ${deal.image ? `<div style="margin:8px 0"><button class="btn btn-ghost btn-sm" onclick="viewDealImageById(${jsArg(uid)})"><i class="fa-solid fa-image"></i> ${escapeHTML(t('btnViewCheckImg'))}</button></div>` : ''}
    <div class="pmts-section">
      <div class="pmts-head">
        <span class="pmts-title"><i class="fa-solid fa-receipt" style="margin-inline-end:4px"></i>${escapeHTML(t('paymentsLogTitle'))} (<span class="num">${fmtNum((deal.payments || []).length)}</span>)</span>
        ${!done ? `<span class="pmts-rem" style="color:${isLate ? 'var(--red)' : 'var(--amber)'}"><i class="fa-solid fa-coins" style="margin-inline-end:4px"></i>${escapeHTML(t('remainingOnClient'))} <span class="money-mask">${fmtMoney(rem)}</span></span>` : `<span class="pmts-rem" style="color:var(--green)"><i class="fa-solid fa-circle-check" style="margin-inline-end:4px"></i>${escapeHTML(t('fullyCompleted'))}</span>`}
      </div>
      ${pmtsHtml}
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;">
      <div class="deal-acts">
        <div class="deal-acts-primary">
          ${payBtn}
          ${whatsappBtn}
        </div>
        <div class="deal-acts-tools">
          <button class="btn btn-ghost btn-sm" onclick="openDealStatement(${jsArg(pid)},${jsArg(uid)})" title="${escapeHTML(t('btnStatementTitle'))}"><i class="fa-solid fa-file-invoice"></i> ${escapeHTML(t('btnStatement'))}</button>
          <button class="btn btn-ghost btn-sm" onclick="openEditDeal(${jsArg(pid)},${jsArg(uid)})"><i class="fa-regular fa-pen-to-square"></i> ${escapeHTML(t('btnEdit'))}</button>
          <button class="btn btn-danger btn-sm deal-del-icon-btn" onclick="deleteDeal(${jsArg(pid)},${jsArg(uid)})" title="${escapeHTML(t('deleteDealTitle'))}" aria-label="${escapeHTML(t('deleteDealTitle'))}">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>
      ${archiveBtn}
    </div>
  </div>
</div>`;
}

export function renderPersonBlock(p, ci) {
  const deals = p.deals || [];
  const activeDeals = deals.filter(d => !d.archived);
  const pTotal = activeDeals.reduce((sum, d) => sum + dTotal(d), 0);
  const pPaid = activeDeals.reduce((sum, d) => sum + dPaid(d), 0);
  const pRem = Math.max(0, round2(pTotal - pPaid));
  const pPct = pTotal > 0 ? Math.min(100, (pPaid / pTotal) * 100) : 0;
  const lateCount = activeDeals.filter(d => daysLate(d) > 0 && !isDone(d)).length;
  const allDone = activeDeals.length > 0 && pRem <= 0.01;
  const barColor = lateCount > 0 ? 'var(--red)' : allDone ? 'var(--green)' : 'var(--primary)';
  const avatarStateClass = lateCount > 0 ? ' is-late' : allDone ? ' is-done' : '';
  const isPersonOpen = state.openPersons.has(p.id);
  const dealsHtml = deals.length === 0
    ? `<div class="person-empty-deals"><i class="fa-solid fa-file-circle-question"></i>${escapeHTML(t('noDeals'))}</div>`
    : deals.map((d, i) => renderDealCard(d, i, p.name, p.id, ci)).join('');

  return `
<div class="person-block">
  <div class="person-head-clean" role="button" tabindex="0" aria-expanded="${isPersonOpen}" aria-controls="content_${escapeHTML(p.id)}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();togglePerson('${escapeHTML(p.id)}')}" onclick="togglePerson('${escapeHTML(p.id)}')">
    <div class="person-head-main">
      <div class="person-avatar-badge${avatarStateClass}">
        ${escapeHTML((p.name || '?').charAt(0))}
      </div>
      <div class="person-info-col">
        <div class="person-title-row">
          <span class="person-name-text">${escapeHTML(p.name)}</span>
          ${lateCount > 0 ? `<span class="person-late-tag"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHTML(t('statLateCount', { n: fmtNum(lateCount) }))}</span>` : ''}
        </div>
        <div class="person-meta-line">
          ${activeDeals.length > 0 ? `
            <span class="person-meta-group">${escapeHTML(t('remainingColon'))} ${allDone ? `<strong class="is-rem-done">${escapeHTML(t('completedWord'))}</strong>` : `<strong class="money-mask ${lateCount > 0 ? 'is-rem-late' : ''}">${fmtMoney(pRem)}</strong>`}</span>
            <span class="person-meta-group">${fmtDealsCount(activeDeals.length)} · ${fmtPct(pPct)}</span>
          ` : `<span class="person-meta-group">${escapeHTML(t('noDeals'))}</span>`}
        </div>
        ${activeDeals.length > 0 ? `<div class="person-mini-track"><div class="person-mini-fill" style="width:${pPct.toFixed(1)}%;background:${barColor}"></div></div>` : ''}
      </div>
    </div>
    <div class="person-actions-bar">
      <button type="button" class="person-act-btn" onclick="event.stopPropagation(); togglePersonFavorite('${escapeHTML(p.id)}')" title="${escapeHTML(t('favoriteTitle'))}" aria-label="${escapeHTML(t('personFavAria'))}">${p.favorite ? '<i class="fa-solid fa-star" style="color:#f59e0b"></i>' : '<i class="fa-regular fa-star"></i>'}</button>
      <button type="button" class="person-act-btn" onclick="event.stopPropagation(); openEditPerson('${escapeHTML(p.id)}')" title="${escapeHTML(t('editTitle'))}" aria-label="${escapeHTML(t('editClientAria'))}"><i class="fa-regular fa-pen-to-square"></i></button>
      <button type="button" class="person-act-btn is-danger" onclick="event.stopPropagation(); deletePerson('${escapeHTML(p.id)}')" title="${escapeHTML(t('deleteTitle'))}" aria-label="${escapeHTML(t('deleteClientAria'))}"><i class="fa-solid fa-trash-can"></i></button>
    </div>
  </div>
  <div class="person-deals-wrap" id="content_${escapeHTML(p.id)}" style="display:${isPersonOpen ? 'block' : 'none'}">
    <div class="deals-container">${dealsHtml}</div>
    <button type="button" class="btn btn-ghost btn-sm person-add-deal-btn" onclick="openAddDeal('${escapeHTML(p.id)}')">
      <i class="fa-solid fa-plus"></i> ${escapeHTML(t('addNewDealBtn'))}
    </button>
  </div>
</div>`;
}

export function updateAlertsBellBadge() {
  const badge = document.getElementById('notifBellCount');
  const menuBadge = document.getElementById('menuAlertsCount');
  const reminderDays = Number(state.appSettings.reminderDays) || 3;
  let count = 0;
  state.persons.forEach(p => (p.deals || []).forEach(d => {
    if (d.archived || isDone(d)) return;
    if (daysLate(d) > 0 || isDueWithinDays(d, reminderDays)) count++;
  }));
  const txt = count > 99 ? '99+' : fmtNum(count);
  [badge, menuBadge].forEach(el => {
    if (!el) return;
    if (count > 0) {
      el.textContent = txt;
      el.style.display = 'inline-flex';
    } else {
      el.style.display = 'none';
    }
  });
}

// ========== المفضلة ==========
export function updateFavCount() {
  let cnt = 0;
  state.persons.forEach(p => {
    if (p.favorite) cnt++;
    (p.deals || []).forEach(d => { if (!d.archived && d.favorite) cnt++; });
  });
  const el = document.getElementById('cnt-fav');
  if (el) el.textContent = fmtNum(cnt);
}

export function toggleDealFavorite(did) {
  const deal = findDealById(did);
  if (deal) {
    deal.favorite = !deal.favorite;
    recordActivity(t(deal.favorite ? 'actAddFavDeal' : 'actRemFavDeal'), deal.deviceName || t('dealWord'));
    render();
    showToast(deal.favorite ? `<i class="fa-solid fa-star" style="color:#FFD700"></i> ${escapeHTML(t('toastFavAdded'))}` : `<i class="fa-regular fa-star"></i> ${escapeHTML(t('toastFavRemoved'))}`, 'info');
  }
}

export function togglePersonFavorite(pid) {
  const p = state.persons.find(x => x.id === pid);
  if (p) {
    p.favorite = !p.favorite;
    recordActivity(t(p.favorite ? 'actAddFavPerson' : 'actRemFavPerson'), p.name);
    render();
    showToast(p.favorite ? `<i class="fa-solid fa-star" style="color:#FFD700"></i> ${escapeHTML(t('toastFavPersonAdded'))}` : `<i class="fa-regular fa-star"></i> ${escapeHTML(t('toastFavPersonRemoved'))}`, 'info');
  }
}

function getFavoritesList(type = 'all') {
  const filtered = [];
  state.persons.forEach(p => {
    const activeDeals = (p.deals || []).filter(d => !d.archived);
    if (type === 'persons') {
      if (p.favorite && activeDeals.length > 0) filtered.push({ ...p, deals: activeDeals });
    } else if (type === 'deals') {
      const favDeals = activeDeals.filter(d => d.favorite);
      if (favDeals.length > 0) filtered.push({ ...p, deals: favDeals });
    } else {
      if (p.favorite && activeDeals.length > 0) filtered.push({ ...p, deals: activeDeals });
      else {
        const favDeals = activeDeals.filter(d => d.favorite);
        if (favDeals.length > 0) filtered.push({ ...p, deals: favDeals });
      }
    }
  });
  return filtered;
}

export function showFavorites() {
  const filtered = getFavoritesList('all');
  if (filtered.length === 0) { showToast(t('toastNoFavItems'), 'info'); return; }
  filtered.forEach(p => state.openPersons.add(p.id));
  const listEl = document.getElementById('personsList');
  listEl.innerHTML =
    '<div style="text-align:center;margin-bottom:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
    `<button class="btn btn-ghost btn-sm" onclick="render()"><i class="fa-solid fa-house" style="margin-inline-end:4px"></i>${escapeHTML(t('navHome'))}</button>` +
    `<button class="btn btn-ghost btn-sm active" onclick="showFavoritesFilter('all')"><i class="fa-solid fa-layer-group" style="margin-inline-end:4px"></i>${escapeHTML(t('favAll'))}</button>` +
    `<button class="btn btn-ghost btn-sm" onclick="showFavoritesFilter('persons')"><i class="fa-solid fa-user" style="margin-inline-end:4px"></i>${escapeHTML(t('favPersons'))}</button>` +
    `<button class="btn btn-ghost btn-sm" onclick="showFavoritesFilter('deals')"><i class="fa-solid fa-file-contract" style="margin-inline-end:4px"></i>${escapeHTML(t('favDeals'))}</button>` +
    '</div>' +
    filtered.map(p => renderPersonBlock(p, state.persons.findIndex(x => x.id === p.id))).join('');
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('noResults').style.display = 'none';
  syncPrivacyMasks(listEl);
}

export function showFavoritesFilter(type) {
  const filtered = getFavoritesList(type);
  if (filtered.length === 0) { showToast(t('toastNoItems'), 'info'); return; }
  filtered.forEach(p => state.openPersons.add(p.id));
  const listEl = document.getElementById('personsList');
  listEl.innerHTML =
    '<div style="text-align:center;margin-bottom:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
    `<button class="btn btn-ghost btn-sm" onclick="render()"><i class="fa-solid fa-house" style="margin-inline-end:4px"></i>${escapeHTML(t('navHome'))}</button>` +
    `<button class="btn btn-ghost btn-sm${type === 'all' ? ' active' : ''}" onclick="showFavoritesFilter('all')"><i class="fa-solid fa-layer-group" style="margin-inline-end:4px"></i>${escapeHTML(t('favAll'))}</button>` +
    `<button class="btn btn-ghost btn-sm${type === 'persons' ? ' active' : ''}" onclick="showFavoritesFilter('persons')"><i class="fa-solid fa-user" style="margin-inline-end:4px"></i>${escapeHTML(t('favPersons'))}</button>` +
    `<button class="btn btn-ghost btn-sm${type === 'deals' ? ' active' : ''}" onclick="showFavoritesFilter('deals')"><i class="fa-solid fa-file-contract" style="margin-inline-end:4px"></i>${escapeHTML(t('favDeals'))}</button>` +
    '</div>' +
    filtered.map(p => renderPersonBlock(p, state.persons.findIndex(x => x.id === p.id))).join('');
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('noResults').style.display = 'none';
  syncPrivacyMasks(listEl);
}

// ========== الرسم الرئيسي ==========
export function render() {
  refreshTagFilter();
  const filtered = getFiltered();
  if (!state.suppressSync) syncData();
  ['all', 'late', 'active', 'done', 'upcoming'].forEach(tKey => {
    const cntEl = document.getElementById('cnt-' + tKey);
    if (cntEl) cntEl.textContent = fmtNum(countTab(tKey));
  });
  const statsBar = document.getElementById('statsBar');
  const tabsBar = document.getElementById('tabsBar');
  const sortBar = document.getElementById('sortBar');
  const statsContainer = document.getElementById('statsContainer');
  updateFavCount();
  updateAlertsBellBadge();
  document.body.classList.toggle('has-thumb-bar', Boolean(state.currentUser) || state.persons.length > 0);

  if (state.persons.length > 0) {
    tabsBar.style.display = 'block';
    statsBar.style.display = 'block';
    sortBar.style.display = 'flex';
    const activeDealsForPerson = p => (p.deals || []).filter(d => !d.archived);
    const tot = state.persons.reduce((s, p) => s + activeDealsForPerson(p).reduce((ds, d) => ds + dTotal(d), 0), 0);
    const pd = state.persons.reduce((s, p) => s + activeDealsForPerson(p).reduce((ds, d) => ds + dPaid(d), 0), 0);
    const rem = Math.max(0, round2(tot - pd));
    const lt = state.persons.reduce((s, p) => s + activeDealsForPerson(p).filter(d => daysLate(d) > 0).length, 0);
    const dt = state.persons.reduce((s, p) => s + activeDealsForPerson(p).length, 0);
    const totalPartner = state.persons.reduce((s, p) => s + activeDealsForPerson(p).reduce((ds, d) => ds + calcPartnerShare(d), 0), 0);
    const pct = tot > 0 ? Math.min(100, Math.round((pd / tot) * 100)) : 0;

    statsContainer.innerHTML = `
<div class="stats-bento">
  <div class="stats-bento-cols">
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-wallet" aria-hidden="true"></i><span>${escapeHTML(t('statTotal'))}</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--text)">${fmtMoney(tot)}</div>
    </div>
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>${escapeHTML(t('statCollected'))}</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--green)">${fmtMoney(pd)}</div>
    </div>
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>${escapeHTML(t('statRemaining'))}</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--amber)">${fmtMoney(rem)}</div>
    </div>
  </div>
  <div class="stats-bento-prog" aria-hidden="true">
    <div class="stats-bento-prog-fill" style="width:${pct}%"></div>
  </div>
  <div class="stats-bento-foot">
    <div class="stats-bento-meta">
      <span class="stats-bento-chip">${fmtClientsCount(state.persons.length)}</span>
      <span>·</span>
      <span class="stats-bento-chip">${fmtDealsCount(dt)}</span>
      ${lt > 0 ? `<span>·</span><button type="button" class="stats-bento-link is-danger" onclick="setTab('late')"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHTML(t('statLateCount', { n: fmtNum(lt) }))}</button>` : ''}
      ${totalPartner > 0 ? `<span>·</span><button type="button" class="stats-bento-link is-info" onclick="openPartnersHub()"><i class="fa-solid fa-handshake"></i> ${escapeHTML(t('statPartnersLabel'))} <span class="money-mask">${fmtMoney(totalPartner)}</span></button>` : ''}
    </div>
    <span class="stats-bento-pct">${escapeHTML(t('statCollectionPct', { pct: fmtPct(pct) }))}</span>
  </div>
</div>`;
  } else {
    tabsBar.style.display = 'none';
    statsBar.style.display = 'none';
    sortBar.style.display = 'none';
  }

  const list = document.getElementById('personsList');
  const emptyState = document.getElementById('emptyState');
  const noResults = document.getElementById('noResults');
  if (state.persons.length === 0) {
    emptyState.style.display = 'block';
    noResults.style.display = 'none';
    list.innerHTML = '';
  } else if (filtered.length === 0) {
    emptyState.style.display = 'none';
    noResults.style.display = 'block';
    list.innerHTML = '';
  } else {
    emptyState.style.display = 'none';
    noResults.style.display = 'none';
    list.innerHTML = filtered.map(p => renderPersonBlock(p, state.persons.findIndex(x => x.id === p.id))).join('');
  }
  syncPrivacyMasks();
  requestAnimationFrame(syncSortBarScrollState);
}

import { getLang, getLocale, t } from '../lang/i18n.js';
import {
  state,
  fmtMoney,
  fmtNum,
  fmtPct,
  fmtDealsCount,
  fmtDate,
  escapeHTML,
  jsArg,
  todayISO,
  parseISODate,
  round2,
  genId,
  utcDayNum,
  findDealById,
  monthsBetween
} from './state.js';
import {
  dTotal,
  dPaid,
  isDone,
  daysLate,
  isDueWithinDays,
  getDealPaymentPlan,
  getNextUnpaidDueISO,
  normalizePartners,
  allocatePartnerProfitShares,
  calcPartnerShare,
  calcYourNetProfit,
  calcYourCapital,
  calcSadaqaAmount,
  calcSadaqaPaid,
  calcSadaqaRemaining,
  moneyInputToCents,
  allocateProRataProfitCents,
  ALLOCATION_CATEGORIES,
  ALLOCATION_CATEGORY_META,
  normalizeAllocations,
  calcDealUnallocated
} from './finance.js';
import {
  showToast,
  showConfirm,
  openModal,
  closeModal,
  syncPrivacyMasks,
  shareWhatsApp,
  copyTextWithFallback
} from './ui-helpers.js';
import { recordActivity, downloadCsv } from './storage.js';
import { render, unarchiveDeal } from './render-deals.js';

// ========== حاسبة توزيع الأرباح ==========
let profitPartnerRowId = 0;

function profitCalculatorPartnerTemplate(index) {
  return `
    <div class="profit-partner-row" data-profit-partner>
      <div class="field">
        <div class="field-lbl-row"><label class="field-lbl" for="profitPartnerName${index}">${escapeHTML(t('partnerNameLbl'))}</label></div>
        <input class="inp profit-partner-name" id="profitPartnerName${index}" placeholder="${escapeHTML(t('partnerNamePh'))}" oninput="updateProfitCalculator()"/>
      </div>
      <div class="field">
        <div class="field-lbl-row"><label class="field-lbl" for="profitPartnerAmount${index}">${escapeHTML(t('profitContribLbl'))}</label></div>
        <input class="inp profit-partner-amount" id="profitPartnerAmount${index}" type="number" min="0" step="0.01" placeholder="0.00" oninput="updateProfitCalculator()"/>
      </div>
      <label class="profit-remainder-option"><input class="profit-partner-remainder" type="checkbox" onchange="toggleProfitRemainder(this)"/> ${escapeHTML(t('profitCalcRemainderChk'))}</label>
      <button type="button" class="profit-remove-partner" onclick="removeProfitPartnerRow(this)" aria-label="${escapeHTML(t('profitRemovePartnerAria'))}"><i class="fa-solid fa-trash"></i></button>
    </div>`;
}

export function addProfitPartnerRow() {
  const container = document.getElementById('profitCalcPartners');
  container.insertAdjacentHTML('beforeend', profitCalculatorPartnerTemplate(++profitPartnerRowId));
  updateProfitCalculator();
}

export function removeProfitPartnerRow(button) {
  button.closest('[data-profit-partner]').remove();
  updateProfitCalculator();
}

export function toggleProfitRemainder(checkbox) {
  document.querySelectorAll('.profit-partner-remainder').forEach(item => {
    if (item !== checkbox && checkbox.checked && item.checked) {
      item.checked = false;
      const previousAmount = item.closest('[data-profit-partner]').querySelector('.profit-partner-amount');
      previousAmount.readOnly = false;
      previousAmount.value = '';
      previousAmount.classList.remove('inp-ro');
    }
  });
  const row = checkbox.closest('[data-profit-partner]');
  const amount = row.querySelector('.profit-partner-amount');
  amount.readOnly = checkbox.checked;
  amount.classList.toggle('inp-ro', checkbox.checked);
  updateProfitCalculator();
}

export function openProfitCalculator() {
  document.getElementById('profitCalcCost').value = '';
  document.getElementById('profitCalcProfit').value = '';
  document.getElementById('profitCalcPartners').innerHTML = '';
  addProfitPartnerRow();
  openModal('modalProfitCalculator');
}

export function updateProfitCalculator() {
  const capitalStatus = document.getElementById('profitCalcCapitalStatus');
  const status = document.getElementById('profitCalcStatus');
  const results = document.getElementById('profitCalcResults');
  const costCents = moneyInputToCents(document.getElementById('profitCalcCost'));
  const profitCents = moneyInputToCents(document.getElementById('profitCalcProfit'));
  const rows = [...document.querySelectorAll('#profitCalcPartners [data-profit-partner]')];
  const autoRow = rows.find(row => row.querySelector('.profit-partner-remainder').checked);
  const partners = [];
  let validationMessage = '';
  let hasInvalidPartnerAmount = false;

  if (Number.isNaN(costCents) || costCents === null || costCents <= 0) validationMessage = t('profitErrCost');
  else if (Number.isNaN(profitCents) || profitCents === null) validationMessage = t('profitErrProfit');

  let fixedTotalCents = 0;
  rows.forEach(row => {
    const name = row.querySelector('.profit-partner-name').value.trim();
    const amountInput = row.querySelector('.profit-partner-amount');
    const isRemainder = row.querySelector('.profit-partner-remainder').checked;
    const enteredCents = isRemainder ? 0 : moneyInputToCents(amountInput);
    if (!name && !amountInput.value.trim() && !isRemainder) return;
    if (!name) validationMessage ||= t('profitErrName');
    if (!isRemainder && (Number.isNaN(enteredCents) || enteredCents === null)) {
      validationMessage ||= t('profitErrAmount');
      hasInvalidPartnerAmount = true;
    }
    if (!isRemainder && Number.isSafeInteger(enteredCents)) {
      fixedTotalCents += enteredCents;
      if (!Number.isSafeInteger(fixedTotalCents)) validationMessage ||= t('profitErrRange');
    }
    partners.push({ name, amountCents: enteredCents, isRemainder });
  });

  if (costCents !== null && Number.isSafeInteger(costCents) && fixedTotalCents > costCents) {
    validationMessage = t('profitErrExceedsCost');
  }

  if (autoRow && costCents !== null && Number.isSafeInteger(costCents)) {
    const remainderCents = costCents - fixedTotalCents;
    const amountInput = autoRow.querySelector('.profit-partner-amount');
    amountInput.value = remainderCents >= 0 ? (remainderCents / 100).toFixed(2) : '0.00';
    const partner = partners.find(item => item.isRemainder);
    if (partner) partner.amountCents = Math.max(0, remainderCents);
  }

  const totalContributionsCents = partners.reduce((sum, partner) => sum + (Number.isSafeInteger(partner.amountCents) ? partner.amountCents : 0), 0);
  if (!Number.isSafeInteger(totalContributionsCents)) validationMessage ||= t('profitErrRange');
  capitalStatus.classList.remove('is-error');
  if (Number.isNaN(costCents) || costCents === null || !Number.isSafeInteger(costCents) || costCents <= 0) {
    capitalStatus.textContent = t('profitCapHintCost');
  } else if (hasInvalidPartnerAmount || !Number.isSafeInteger(totalContributionsCents)) {
    capitalStatus.textContent = t('profitCapHintFix');
  } else if (totalContributionsCents > costCents) {
    const excessCents = totalContributionsCents - costCents;
    capitalStatus.textContent = t('profitCapWarnExcess', {
      excess: fmtMoney(excessCents / 100),
      rem: fmtMoney(-excessCents / 100)
    });
    capitalStatus.classList.add('is-error');
  } else {
    capitalStatus.textContent = t('profitCapRemaining', { rem: fmtMoney((costCents - totalContributionsCents) / 100) });
  }
  if (!validationMessage && partners.length === 0) validationMessage = t('profitErrAddOne');
  if (!validationMessage && partners.some(partner => !partner.name)) validationMessage = t('profitErrName');
  if (!validationMessage && totalContributionsCents > costCents) validationMessage = t('profitErrExceedsCost');

  if (validationMessage) {
    status.textContent = validationMessage;
    status.classList.add('is-error');
    results.innerHTML = '';
    return;
  }

  status.textContent = totalContributionsCents < costCents
    ? t('profitStatusPartial', { contrib: fmtMoney(totalContributionsCents / 100), rem: fmtMoney((costCents - totalContributionsCents) / 100) })
    : t('profitStatusFull', { contrib: fmtMoney(totalContributionsCents / 100) });
  status.classList.remove('is-error');
  const allocations = allocateProRataProfitCents(partners, profitCents, costCents);
  const totalPartnerProfitCents = allocations.reduce((sum, partner) => sum + partner.profitCents, 0);
  results.innerHTML = `
    <div class="profit-result-heading">${escapeHTML(t('profitResultHeading'))}</div>
    ${allocations.map(partner => `
      <div class="profit-result-row">
        <div><strong>${escapeHTML(partner.name)}</strong><small>${escapeHTML(t('profitOfCost', { pct: fmtPct(partner.amountCents / costCents * 100) }))} <span class="money-mask">${fmtMoney(partner.amountCents / 100)}</span></small></div>
        <div class="profit-result-values"><strong>${escapeHTML(t('profitLabelWord'))} <span class="money-mask">${fmtMoney(partner.profitCents / 100)}</span></strong><small>${escapeHTML(t('entitledLabelWord'))} <span class="money-mask">${fmtMoney((partner.amountCents + partner.profitCents) / 100)}</span></small></div>
      </div>`).join('')}
    <div class="profit-result-total"><span>${escapeHTML(t('profitTotalPartnersProfit'))}</span><strong class="money-mask">${fmtMoney(totalPartnerProfitCents / 100)}</strong></div>
    <div class="profit-result-total"><span>${escapeHTML(t('profitTotalPartnersDue'))}</span><strong class="money-mask">${fmtMoney((totalContributionsCents + totalPartnerProfitCents) / 100)}</strong></div>`;
  syncPrivacyMasks(results);
}

// ========== الأرشيف ==========
export function unarchiveDealFromModal(pid, did) {
  unarchiveDeal(pid, did);
  openArchive();
}

export function openArchive() {
  const arrow = getLocale().dir === 'ltr' ? '→' : '←';
  const archived = state.persons.flatMap(p =>
    (p.deals || []).filter(d => d.archived).map(d => ({ ...d, personName: p.name || t('unnamedDeal'), _pid: p.id }))
  );
  const html = archived.length === 0
    ? `<div class="empty-box"><i class="fa-solid fa-box-open empty-icon"></i><div class="empty-title">${escapeHTML(t('archiveEmpty'))}</div></div>`
    : archived.map(d => `<div class="report-row"><div><strong>${escapeHTML(d.deviceName || t('unnamedDeal'))}</strong><div>${escapeHTML(d.personName)} · ${fmtDate(d.dateFrom)} ${arrow} ${fmtDate(d.dateTo)}</div><div class="money-mask">${fmtMoney(dTotal(d))}</div></div><button class="btn btn-ghost btn-sm" onclick="unarchiveDealFromModal(${jsArg(d._pid)},${jsArg(d.id)})"><i class="fa-solid fa-box-open"></i> ${escapeHTML(t('btnRestore'))}</button></div>`).join('');
  const archiveList = document.getElementById('archiveList');
  if (archiveList) {
    archiveList.innerHTML = html;
    syncPrivacyMasks(archiveList);
  }
  openModal('modalArchive');
}

// ========== لوحة التحكم والتقارير ==========
export function openDashboard() {
  const period = todayISO().slice(0, 7);
  renderDashboard(period);
  openModal('modalDashboard');
}

function reportPaymentsForMonth(month) {
  return state.persons.flatMap(person =>
    (person.deals || []).flatMap(deal =>
      (deal.payments || [])
        .filter(payment => month === 'all' || String(payment.date || '').startsWith(month))
        .map(payment => ({ person, deal, payment }))
    )
  );
}

export function renderDashboard(period) {
  const locale = getLocale();
  const dateLoc = locale.code === 'ar' && state.appSettings.arabicNumerals
    ? (locale.numberLocaleNative || 'ar-QA')
    : (locale.dateLocale || 'ar');
  const deals = state.persons.flatMap(person => (person.deals || []).map(deal => ({ person, deal })));
  const activeDeals = deals.filter(item => !item.deal.archived);
  const payments = reportPaymentsForMonth(period);
  const totalAmount = activeDeals.reduce((sum, item) => sum + dTotal(item.deal), 0);
  const totalPaid = activeDeals.reduce((sum, item) => sum + dPaid(item.deal), 0);
  const remaining = Math.max(0, round2(totalAmount - totalPaid));
  const late = activeDeals.filter(item => daysLate(item.deal) > 0);
  const upcoming = activeDeals.filter(item => isDueWithinDays(item.deal, 30)).sort((a, b) => getNextUnpaidDueISO(a.deal).localeCompare(getNextUnpaidDueISO(b.deal)));
  const collected = payments.reduce((sum, item) => sum + Number(item.payment.amount || 0), 0);
  const profit = activeDeals.reduce((sum, item) => sum + calcYourNetProfit(item.deal), 0);
  const ownerCapital = activeDeals.reduce((sum, item) => sum + calcYourCapital(item.deal), 0);
  const ownerReceivable = ownerCapital + profit;
  const sadaqa = activeDeals.reduce((sum, item) => sum + calcSadaqaAmount(item.deal), 0);
  const sadaqaPaid = activeDeals.reduce((sum, item) => sum + calcSadaqaPaid(item.deal), 0);
  const sadaqaRemaining = Math.max(0, round2(sadaqa - sadaqaPaid));
  const partnerSummary = new Map();
  activeDeals.forEach(({ deal }) => {
    const profitAll = Number(deal.profit || 0) * Number(deal.deviceCount || 1);
    const capital = Number(deal.devicePrice || 0) * Number(deal.deviceCount || 1);
    allocatePartnerProfitShares(normalizePartners(deal), profitAll, capital).forEach(({ partner, share }) => {
      const name = partner.name || t('partnerNoName');
      const row = partnerSummary.get(name) || { capital: 0, profit: 0, deals: 0 };
      row.capital += partner.paid;
      row.profit += share;
      row.deals += 1;
      partnerSummary.set(name, row);
    });
  });
  const partnerReportHtml = [...partnerSummary.entries()].map(([name, item]) => `
    <div class="report-row"><div><strong>${escapeHTML(name)}</strong><div>${escapeHTML(fmtDealsCount(item.deals))} · ${escapeHTML(t('partnerSummaryCapital'))} <span class="money-mask">${fmtMoney(item.capital)}</span></div></div><strong style="color:var(--blue)">${escapeHTML(t('dashPartnerDueProfit'))} <span class="money-mask">${fmtMoney(item.profit)}</span></strong></div>
  `).join('');
  const monthOptions = [];
  const now = new Date();
  for (let offset = 0; offset < 12; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthOptions.push(`<option value="${key}" ${period === key ? 'selected' : ''}>${escapeHTML(new Intl.DateTimeFormat(dateLoc, { month: 'long', year: 'numeric' }).format(date))}</option>`);
  }
  monthOptions.push(`<option value="all" ${period === 'all' ? 'selected' : ''}>${escapeHTML(t('dashAllPeriods'))}</option>`);
  const chartMonths = [];
  for (let offset = 5; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const amount = reportPaymentsForMonth(key).reduce((sum, item) => sum + Number(item.payment.amount || 0), 0);
    chartMonths.push({ key, label: new Intl.DateTimeFormat(dateLoc, { month: 'short' }).format(date), amount });
  }
  const maxAmount = Math.max(1, ...chartMonths.map(item => item.amount));
  const chart = chartMonths.map(item => `<div class="report-month"><span class="money-mask">${escapeHTML(fmtMoney(item.amount))}</span><div class="report-bar" style="height:${Math.max(3, item.amount / maxAmount * 85)}%"></div><span>${escapeHTML(item.label)}</span></div>`).join('');
  const schedule = [...late.map(item => ({ ...item, lateDays: daysLate(item.deal) })), ...upcoming.map(item => ({ ...item, lateDays: 0 }))]
    .filter((item, index, array) => array.findIndex(other => other.deal.id === item.deal.id) === index)
    .slice(0, 12);
  const scheduleHtml = schedule.length
    ? schedule.map(item => `<div class="report-row"><div><strong>${escapeHTML(item.deal.deviceName || t('unnamedDeal'))}</strong><div>${escapeHTML(item.person.name)} · ${item.lateDays ? escapeHTML(t('statusLateDays', { n: fmtNum(item.lateDays) })) : escapeHTML(t('dashDueOn', { date: fmtDate(getNextUnpaidDueISO(item.deal) || item.deal.dateTo) }))}</div></div><div><strong class="money-mask">${fmtMoney(Math.max(0, dTotal(item.deal) - dPaid(item.deal)))}</strong><br><button class="btn btn-ghost btn-sm" onclick="focusDeal(${jsArg(item.person.id)},${jsArg(item.deal.id)})">${escapeHTML(t('dashViewDeal'))}</button></div></div>`).join('')
    : `<p class="settings-note">${escapeHTML(t('dashNoUpcomingOrLate'))}</p>`;
  const ownerCapitalRecovered = activeDeals.reduce((sum, item) => {
    const capitalAll = Number(item.deal.devicePrice || 0) * Number(item.deal.deviceCount || 1);
    return sum + Math.min(dPaid(item.deal), capitalAll);
  }, 0);
  const realizedCashProfit = activeDeals.reduce((sum, item) => {
    const capitalAll = Number(item.deal.devicePrice || 0) * Number(item.deal.deviceCount || 1);
    return sum + Math.max(0, round2(dPaid(item.deal) - capitalAll));
  }, 0);
  const collectedLabel = `${t('dashCardCollected')} · ${period === 'all' ? t('dashAllPeriods') : period}`;
  const cards = [
    [t('dashCardDealsCount'), fmtNum(activeDeals.length), false],
    [t('dashCardDealsValue'), fmtMoney(totalAmount), true],
    [collectedLabel, fmtMoney(collected), true],
    [t('dashCardTotalPaid'), fmtMoney(totalPaid), true],
    [t('dashCardRemaining'), fmtMoney(remaining), true],
    [t('dashCardExpectedReceivable'), fmtMoney(ownerReceivable), true, 'owner-total'],
    [t('dashCardMyCapital'), fmtMoney(ownerCapital), true],
    [t('dashCardMyNetProfit'), fmtMoney(profit), true],
    [t('dashCardRecoveredCap'), fmtMoney(ownerCapitalRecovered), true],
    [t('dashCardRealizedProfit'), fmtMoney(realizedCashProfit), true],
    [t('dashCardLate'), fmtNum(late.length), false],
    [t('dashCardSadaqaDue'), fmtMoney(sadaqa), true],
    [t('dashCardSadaqaPaid'), fmtMoney(sadaqaPaid), true],
    [t('dashCardSadaqaRem'), fmtMoney(sadaqaRemaining), true]
  ].map(([label, value, isMoney, variant]) => `<div class="dashboard-card${variant === 'owner-total' ? ' dashboard-card-owner-total' : ''}"><div class="dashboard-card-label">${escapeHTML(label)}</div><div class="dashboard-card-value ${isMoney ? 'money-mask' : ''}">${escapeHTML(value)}</div>${variant === 'owner-total' ? `<div class="dashboard-card-note">${escapeHTML(t('dashCardOwnerNote'))}</div>` : ''}</div>`).join('');
  const allocTotals = new Map(ALLOCATION_CATEGORIES.map(cat => [cat, { amount: 0, count: 0 }]));
  let totalUnallocatedPortfolio = 0;
  activeDeals.forEach(({ deal }) => {
    normalizeAllocations(deal).forEach(entry => {
      const bucket = allocTotals.get(entry.category) || allocTotals.get('other');
      if (bucket) {
        bucket.amount = round2(bucket.amount + entry.amount);
        bucket.count += 1;
      }
    });
    totalUnallocatedPortfolio = round2(totalUnallocatedPortfolio + calcDealUnallocated(deal));
  });
  const allocRowsHtml = totalPaid <= 0.01
    ? `<p class="settings-note">${escapeHTML(t('dashAllocNoCollected'))}</p>`
    : [
        ...ALLOCATION_CATEGORIES
          .map(cat => ({ cat, ...allocTotals.get(cat) }))
          .filter(item => item.amount > 0.01)
          .map(item => {
            const meta = ALLOCATION_CATEGORY_META[item.cat] || ALLOCATION_CATEGORY_META.other;
            const pct = totalPaid > 0 ? round2((item.amount / totalPaid) * 100) : 0;
            return `<div class="report-row"><div><strong><i class="${meta.icon}" style="margin-inline-end:6px;color:var(--blue)"></i>${escapeHTML(t(meta.key))}</strong><div>${escapeHTML(t('dashAllocEntriesCount', { n: fmtNum(item.count) }))} · ${escapeHTML(fmtPct(pct))}</div></div><strong class="money-mask" style="color:var(--green)">${fmtMoney(item.amount)}</strong></div>`;
          }),
        ...(totalUnallocatedPortfolio > 0.01 ? [
          `<div class="report-row"><div><strong><i class="fa-solid fa-hourglass-half" style="margin-inline-end:6px;color:var(--amber)"></i>${escapeHTML(t('dashAllocUnassigned'))}</strong><div>${escapeHTML(fmtPct(totalPaid > 0 ? round2((totalUnallocatedPortfolio / totalPaid) * 100) : 0))}</div></div><strong class="money-mask" style="color:var(--amber)">${fmtMoney(totalUnallocatedPortfolio)}</strong></div>`
        ] : [])
      ].join('');

  const dashEl = document.getElementById('dashboardContent');
  dashEl.innerHTML = `
    <div class="dashboard-filters"><label for="dashboardPeriod">${escapeHTML(t('dashPeriodLabel'))}</label><select id="dashboardPeriod" onchange="renderDashboard(this.value)">${monthOptions.join('')}</select>
      <button class="btn btn-ghost btn-sm" onclick="closeModal('modalDashboard'); openPartnersHub()"><i class="fa-solid fa-handshake"></i> ${escapeHTML(t('menuPartners'))}</button>
      <button class="btn btn-ghost btn-sm" onclick="openSadaqaDetails()"><i class="fa-solid fa-hand-holding-heart"></i> ${escapeHTML(t('dashManageSadaqa'))}</button>
      <button class="btn btn-ghost btn-sm" onclick="exportReportCsv(document.getElementById('dashboardPeriod').value)"><i class="fa-solid fa-file-csv"></i> ${escapeHTML(t('dashExportCsv'))}</button>
      <button class="btn btn-ghost btn-sm" onclick="printDashboard()"><i class="fa-solid fa-print"></i> ${escapeHTML(t('dashPrint'))}</button>
    </div>
    <div class="dashboard-grid">${cards}</div>
    <h3 class="section-heading">${escapeHTML(t('dashSecAllocations'))}</h3><div class="report-list">${allocRowsHtml}</div>
    <h3 class="section-heading">${escapeHTML(t('dashSecPartnersSummary'))}</h3><div class="report-list">${partnerReportHtml || `<p class="settings-note">${escapeHTML(t('dashNoPartnerContrib'))}</p>`}</div>
    <h3 class="section-heading">${escapeHTML(t('dashSecChart6m'))}</h3><div class="report-chart">${chart}</div>
    <h3 class="section-heading">${escapeHTML(t('dashSecSchedule'))}</h3><div class="report-list">${scheduleHtml}</div>`;
  syncPrivacyMasks(dashEl);
}

export function focusDeal(pid, did) {
  closeModal('modalDashboard');
  closeModal('modalPartnersHub');
  closeModal('modalAlertsHub');
  state.activeTab = 'all';
  state.periodFilter = 'all';
  state.tagFilter = 'all';
  document.querySelectorAll('.tab').forEach(el => el.classList.toggle('active', el.dataset.t === 'all'));
  const pf = document.getElementById('periodFilter');
  if (pf) pf.value = 'all';
  const deal = state.persons.find(person => person.id === pid)?.deals?.find(item => item.id === did);
  if (deal) {
    state.openPersons.add(pid);
    state.openDetails.clear();
    state.openDetails.add(did);
  }
  render();
  if (!deal) return;
  const detail = document.getElementById(`det_${did}`);
  setTimeout(() => detail?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
}

export function exportReportCsv(month) {
  const rows = [[
    t('csvHeaderClient'), t('csvHeaderDeal'), t('csvHeaderPhone'),
    t('csvHeaderPayDate'), t('csvHeaderAmount'), t('csvHeaderNote'),
    t('csvHeaderPartnerCap'), t('csvHeaderPartnerProfit'), t('csvHeaderMyProfit'),
    t('csvHeaderSadaqaDue'), t('csvHeaderSadaqaPaid'), t('csvHeaderSadaqaRem')
  ]];
  reportPaymentsForMonth(month).forEach(({ person, deal, payment }) => {
    rows.push([
      person.name, deal.deviceName, deal.phone, payment.date, payment.amount, payment.note,
      normalizePartners(deal).reduce((sum, partner) => sum + partner.paid, 0),
      calcPartnerShare(deal),
      calcYourNetProfit(deal),
      calcSadaqaAmount(deal),
      calcSadaqaPaid(deal),
      calcSadaqaRemaining(deal)
    ]);
  });
  downloadCsv(`installment-report-${month}.csv`, rows);
}

export function printDashboard() {
  document.body.classList.add('print-dashboard');
  const cleanup = () => document.body.classList.remove('print-dashboard');
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  setTimeout(cleanup, 60000);
}

// ========== تفاصيل الصدقة ==========
export function openSadaqaDetails() {
  closeModal('modalDashboard');
  let totalSadaqa = 0;
  let totalPaid = 0;
  let dealsList = '';
  const allPayments = [];
  state.persons.forEach(p => {
    (p.deals || []).forEach(d => {
      if (d.archived) return;
      (d.sadaqaPayments || []).forEach(pmt => {
        allPayments.push({ ...pmt, person: p.name, deal: d.deviceName || t('unnamedDeal'), dealId: d.id });
      });
    });
  });
  totalPaid = allPayments.reduce((s, pmt) => s + Number(pmt.amount || 0), 0);
  state.persons.forEach(p => {
    (p.deals || []).forEach(d => {
      if (d.archived) return;
      const sadaqa = calcSadaqaAmount(d);
      const paidForDeal = calcSadaqaPaid(d);
      const rem = calcSadaqaRemaining(d);
      totalSadaqa += sadaqa;
      const status = sadaqa <= 0 ? t('sadaqaStatusNotDue') : rem <= 0 ? t('sadaqaStatusPaid') : paidForDeal > 0 ? t('sadaqaStatusPartial') : t('sadaqaStatusUnpaid');
      const statusColor = rem <= 0 ? '#059669' : paidForDeal > 0 ? '#D97706' : '#DC2626';
      const remainingLabel = sadaqa > 0 ? escapeHTML(t('sadaqaRemAmtLabel', { amt: fmtMoney(rem) })) : escapeHTML(t('sadaqaNoDueForDeal'));
      dealsList += `<div class="report-row"><div><strong>${escapeHTML(d.deviceName || t('unnamedDeal'))}</strong><div>${escapeHTML(p.name)} · <span style="color:${statusColor}">${escapeHTML(status)}</span></div></div><div style="text-align:end"><strong class="${sadaqa > 0 ? 'money-mask' : ''}" style="color:${sadaqa > 0 ? '#DC2626' : '#64748B'}">${remainingLabel}</strong><div>${escapeHTML(t('sadaqaPaidOf', { paid: fmtMoney(paidForDeal), total: fmtMoney(sadaqa) }))}</div>${rem > 0 ? `<button class="btn btn-ghost btn-sm" onclick="markSadaqaPaid(${jsArg(d.id)})">${escapeHTML(t('btnPayRemainingSadaqa'))}</button>` : ''}</div></div>`;
    });
  });
  const remaining = Math.max(0, round2(totalSadaqa - totalPaid));
  const paymentsHtml = allPayments.length === 0
    ? `<div class="settings-note">${escapeHTML(t('sadaqaNoPayments'))}</div>`
    : allPayments.map(pmt => `<div class="report-row"><span>${fmtDate(pmt.date)} · ${escapeHTML(pmt.deal)} (${escapeHTML(pmt.person)})${pmt.note ? ' · ' + escapeHTML(pmt.note) : ''}</span><div style="text-align:end"><strong class="money-mask" style="color:#059669">${fmtMoney(pmt.amount)}</strong><div style="display:flex;gap:4px;justify-content:flex-end;margin-top:4px"><button class="btn btn-ghost btn-sm" onclick="editSadaqaPayment(${jsArg(pmt.dealId)},${jsArg(pmt.id)})">${escapeHTML(t('btnEdit'))}</button><button class="btn btn-ghost btn-sm" onclick="deleteSadaqaPayment(${jsArg(pmt.dealId)},${jsArg(pmt.id)})" style="color:#DC2626">${escapeHTML(t('btnDelete'))}</button></div></div></div>`).join('');

  const html = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-bottom:16px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-hand-holding-heart" style="margin-inline-end:3px"></i>${escapeHTML(t('sadaqaTotalLbl'))}</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#059669">${fmtMoney(totalSadaqa)}</div>
        <div style="font-size:8px;color:var(--muted);margin-top:2px">${escapeHTML(t('sadaqaPctNote'))}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-check" style="margin-inline-end:3px;color:#059669"></i>${escapeHTML(t('sadaqaPaidBoxLbl'))}</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#059669">${fmtMoney(totalPaid)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-xmark" style="margin-inline-end:3px;color:#DC2626"></i>${escapeHTML(t('sadaqaRemBoxLbl'))}</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#DC2626">${fmtMoney(remaining)}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input class="inp" type="number" id="sadaqaAmount" min="0.01" max="${remaining.toFixed(2)}" step="0.01" data-max="${remaining.toFixed(2)}" oninput="onSadaqaAmountInput(this)" placeholder="${escapeHTML(t('sadaqaAmountPh'))}" style="flex:1 1 100px;padding:8px"/>
      <input class="inp" id="sadaqaNote" placeholder="${escapeHTML(t('sadaqaNotePh'))}" style="flex:2 1 150px;padding:8px"/>
      <button class="btn btn-sm" style="background:rgba(5,150,105,0.1);border:1px solid rgba(5,150,105,0.3);color:#059669;white-space:nowrap" onclick="paySadaqa()"><i class="fa-solid fa-hand-holding-heart" style="margin-inline-end:4px"></i>${escapeHTML(t('sadaqaPayBtn'))}</button>
    </div>
    <details style="margin-bottom:12px" open>
      <summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--sub);padding:8px 0"><i class="fa-solid fa-list-check" style="margin-inline-end:4px"></i>${escapeHTML(t('sadaqaRemPerDealTitle'))}</summary>
      <div style="max-height:200px;overflow-y:auto;margin-top:8px">${dealsList || `<div style="text-align:center;color:var(--muted);padding:10px">${escapeHTML(t('noDeals'))}</div>`}</div>
    </details>
    <details style="margin-bottom:12px">
      <summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--sub);padding:8px 0"><i class="fa-solid fa-receipt" style="margin-inline-end:4px"></i>${escapeHTML(t('sadaqaPaymentsHistoryTitle'))}</summary>
      <div style="max-height:200px;overflow-y:auto;margin-top:8px">${paymentsHtml}</div>
    </details>
  `;
  const sadaqaEl = document.getElementById('sadaqaContent');
  sadaqaEl.innerHTML = html;
  syncPrivacyMasks(sadaqaEl);
  openModal('modalSadaqa');
}

export function onSadaqaAmountInput(inputEl) {
  if (!inputEl) return;
  const maxRem = Number(inputEl.dataset.max ?? inputEl.max);
  const val = Number(inputEl.value);
  if (Number.isFinite(maxRem) && Number.isFinite(val) && val > maxRem + 0.005) {
    inputEl.value = round2(maxRem).toFixed(2);
    showToast(t('sadaqaErrExceedsRem', { rem: fmtMoney(maxRem) }), 'error', 2400);
  }
}

export function paySadaqa() {
  const amount = Number(document.getElementById('sadaqaAmount')?.value);
  if (!Number.isFinite(amount) || amount <= 0) { showToast(t('sadaqaErrValidAmt'), 'error'); return; }
  const allPayments = [];
  state.persons.forEach(p => {
    (p.deals || []).forEach(d => {
      if (d.archived) return;
      (d.sadaqaPayments || []).forEach(pmt => {
        allPayments.push({ ...pmt, person: p.name, deal: d.deviceName || t('unnamedDeal'), dealId: d.id });
      });
    });
  });
  const totalSadaqa = state.persons.reduce((sum, p) => sum + (p.deals || []).filter(d => !d.archived).reduce((dealSum, d) => dealSum + calcSadaqaAmount(d), 0), 0);
  const totalPaid = allPayments.reduce((s, pmt) => s + Number(pmt.amount || 0), 0);
  const remaining = Math.max(0, round2(totalSadaqa - totalPaid));
  if (amount > remaining + 0.01) { showToast(t('sadaqaErrExceedsRem', { rem: fmtMoney(remaining) }), 'error'); return; }
  let remainingAmount = amount;
  const note = document.getElementById('sadaqaNote')?.value?.trim() || '';
  for (const p of state.persons) {
    for (const d of (p.deals || [])) {
      if (d.archived) continue;
      if (remainingAmount <= 0) break;
      const remainingForDeal = calcSadaqaRemaining(d);
      if (remainingForDeal > 0) {
        const payAmount = round2(Math.min(remainingAmount, remainingForDeal));
        d.sadaqaPayments = d.sadaqaPayments || [];
        d.sadaqaPayments.push({ id: genId(), date: todayISO(), amount: payAmount, note });
        remainingAmount = round2(remainingAmount - payAmount);
      }
    }
    if (remainingAmount <= 0) break;
  }
  document.getElementById('sadaqaAmount').value = '';
  document.getElementById('sadaqaNote').value = '';
  recordActivity(t('actRecordSadaqa'), fmtMoney(amount));
  render();
  showToast(`<i class="fa-solid fa-hand-holding-heart"></i> ${escapeHTML(t('sadaqaDistributedToast', { amt: fmtMoney(amount) }))}`, 'success');
  openSadaqaDetails();
}

export function markSadaqaPaid(dealId) {
  const deal = findDealById(dealId);
  if (!deal) { showToast(t('toastDealNotFound'), 'error'); return; }
  const amount = calcSadaqaRemaining(deal);
  if (amount <= 0) { showToast(t('sadaqaAlreadyPaid'), 'info'); return; }
  deal.sadaqaPayments = deal.sadaqaPayments || [];
  deal.sadaqaPayments.push({ id: genId(), date: todayISO(), amount, note: t('btnPayRemainingSadaqa') });
  recordActivity(t('actPaySadaqa'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(amount)}`);
  render();
  if (document.getElementById('modalSadaqa')?.classList.contains('open')) openSadaqaDetails();
  showToast(t('sadaqaRecordedToast', { amt: fmtMoney(amount) }), 'success');
}

export function editSadaqaPayment(dealId, paymentId) {
  const deal = findDealById(dealId);
  const payment = deal?.sadaqaPayments?.find(item => item.id === paymentId);
  if (!payment) { showToast(t('sadaqaPayNotFound'), 'error'); return; }
  const maximum = Math.max(0, round2(calcSadaqaAmount(deal) - (calcSadaqaPaid(deal) - Number(payment.amount || 0))));
  state.ctx = { sadaqaDealId: dealId, sadaqaPaymentId: paymentId, sadaqaMax: maximum };
  const amtEl = document.getElementById('es_amount');
  const noteEl = document.getElementById('es_note');
  const hintEl = document.getElementById('es_hint');
  if (!amtEl) return;
  amtEl.value = String(payment.amount);
  amtEl.max = maximum.toFixed(2);
  if (noteEl) noteEl.value = payment.note || '';
  if (hintEl) hintEl.textContent = t('sadaqaMaxLimit', { max: fmtMoney(maximum) });
  openModal('modalEditSadaqa');
}

export function saveEditedSadaqaPayment() {
  const deal = findDealById(state.ctx.sadaqaDealId);
  const payment = deal?.sadaqaPayments?.find(item => item.id === state.ctx.sadaqaPaymentId);
  if (!deal || !payment) { closeModal('modalEditSadaqa'); showToast(t('sadaqaPayNotFound'), 'error'); return; }
  const amount = Number(document.getElementById('es_amount').value);
  if (!Number.isFinite(amount) || amount <= 0) { showToast(t('toastAmountGtZero'), 'error'); return; }
  const maximum = Math.max(0, round2(calcSadaqaAmount(deal) - (calcSadaqaPaid(deal) - Number(payment.amount || 0))));
  if (amount > maximum + 0.01) { showToast(t('sadaqaExceedsDealDue', { max: fmtMoney(maximum) }), 'error'); return; }
  payment.amount = amount;
  payment.note = document.getElementById('es_note')?.value?.trim() || '';
  recordActivity(t('actEditSadaqa'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(amount)}`);
  closeModal('modalEditSadaqa');
  render();
  openSadaqaDetails();
  showToast(t('sadaqaUpdatedToast'), 'success');
}

export function deleteSadaqaPayment(dealId, paymentId) {
  const deal = findDealById(dealId);
  if (!deal) { showToast(t('toastDealNotFound'), 'error'); return; }
  const idx = (deal.sadaqaPayments || []).findIndex(item => item.id === paymentId);
  const payment = idx >= 0 ? deal.sadaqaPayments[idx] : null;
  if (!payment) { showToast(t('sadaqaPayNotFound'), 'error'); return; }
  const backup = { ...payment };
  showConfirm(t('confirmDeleteSadaqaTitle'), t('confirmDeleteSadaqaSub', { amt: fmtMoney(payment.amount) }), () => {
    deal.sadaqaPayments = deal.sadaqaPayments.filter(item => item.id !== paymentId);
    recordActivity(t('actDeleteSadaqa'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(payment.amount)}`);
    render();
    openSadaqaDetails();
    showToast(t('toastSadaqaDeleted'), 'success', 5000, null, () => {
      deal.sadaqaPayments = deal.sadaqaPayments || [];
      deal.sadaqaPayments.splice(Math.min(idx, deal.sadaqaPayments.length), 0, backup);
      recordActivity(t('actUndoDeleteSadaqa'), `${deal.deviceName || t('dealWord')} · ${fmtMoney(backup.amount)}`);
      render();
      if (document.getElementById('modalSadaqa')?.classList.contains('open')) openSadaqaDetails();
      showToast(t('toastSadaqaRestored'), 'info');
    });
  });
}

// ========== سجل النشاطات ونوافذ المعلومات ==========
export function openActivityLog() {
  const locale = getLocale();
  const dateLoc = locale.code === 'ar' && state.appSettings.arabicNumerals
    ? (locale.numberLocaleNative || 'ar-QA')
    : (locale.dateLocale || 'ar');
  const fmtAt = raw => {
    const d = raw ? new Date(raw) : null;
    return !d || Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat(dateLoc, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
  };
  const rows = state.activityLog.length
    ? state.activityLog.map(item => `<div class="report-row"><div><strong>${escapeHTML(item.action)}</strong><div>${escapeHTML(item.details || '')}</div></div><span>${escapeHTML(fmtAt(item.at))}</span></div>`).join('')
    : `<p class="settings-note">${escapeHTML(t('activityLogEmpty'))}</p>`;
  document.getElementById('infoTitle').textContent = t('activityLogTitle');
  document.getElementById('infoContent').innerHTML = `<p class="settings-note">${escapeHTML(t('activityLogSub'))}</p><div class="report-list">${rows}</div>`;
  openModal('modalInfo');
}

export function changeLanguage() {
  const active = getLang();
  document.getElementById('infoTitle').textContent = t('langModalTitle');
  document.getElementById('infoContent').innerHTML = `
    <p>${escapeHTML(t('langModalDesc'))}</p>
    <div class="lang-choice-grid">
      <button type="button" class="lang-choice-btn ${active === 'ar' ? 'is-active' : ''}" onclick="setAppLanguage('ar'); changeLanguage()">
        <strong>${escapeHTML(t('langOptionAr'))}</strong>
        <small>RTL · العربية</small>
      </button>
      <button type="button" class="lang-choice-btn ${active === 'en' ? 'is-active' : ''}" onclick="setAppLanguage('en'); changeLanguage()">
        <strong>${escapeHTML(t('langOptionEn'))}</strong>
        <small>LTR · English</small>
      </button>
    </div>
    <div style="margin-top:14px">
      <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modalInfo');openSettings()">${escapeHTML(t('openDisplaySettings'))}</button>
    </div>`;
  openModal('modalInfo');
}

export function openHelp() {
  document.getElementById('infoTitle').textContent = t('helpTitle');
  document.getElementById('infoContent').innerHTML = t('helpItemsHtml');
  openModal('modalInfo');
}

export function openPrivacy() {
  document.getElementById('infoTitle').textContent = t('privacyTitle');
  document.getElementById('infoContent').innerHTML = t('privacyBodyHtml');
  openModal('modalInfo');
}

export function openAbout() {
  document.getElementById('infoTitle').textContent = t('aboutTitle');
  document.getElementById('infoContent').innerHTML = t('aboutBodyHtml');
  openModal('modalInfo');
}

// ========== ملف الشركاء ==========
function collectPartnersHubData() {
  const map = new Map();
  state.persons.forEach(person => {
    (person.deals || []).filter(d => !d.archived).forEach(deal => {
      const partners = normalizePartners(deal);
      if (!partners.length) return;
      const profitAll = Number(deal.profit || 0) * Math.max(1, Number(deal.deviceCount || 1));
      const capitalAll = Number(deal.devicePrice || 0) * Math.max(1, Number(deal.deviceCount || 1));
      allocatePartnerProfitShares(partners, profitAll, capitalAll).forEach(({ partner, share }) => {
        const key = (partner.name || t('partnerNoName')).trim() || t('partnerNoName');
        if (!map.has(key)) map.set(key, { name: key, capital: 0, profit: 0, deals: [] });
        const entry = map.get(key);
        entry.capital += Math.max(0, Number(partner.paid || 0));
        entry.profit += share;
        entry.deals.push({
          pid: person.id,
          did: deal.id,
          personName: person.name || t('clientWord'),
          deviceName: deal.deviceName || t('dealWord'),
          capital: Math.max(0, Number(partner.paid || 0)),
          profit: share,
          done: isDone(deal),
          late: daysLate(deal)
        });
      });
    });
  });
  return [...map.values()].sort((a, b) => (b.capital + b.profit) - (a.capital + a.profit));
}

function buildPartnerSummaryText(entry) {
  const lines = [
    t('partnerStatementTitle', { name: entry.name }),
    t('partnerSummaryDeals', { n: fmtNum(entry.deals.length) }),
    t('partnerSummaryCapLine', { amt: fmtMoney(entry.capital) }),
    t('partnerSummaryProfLine', { amt: fmtMoney(entry.profit) }),
    t('partnerSummaryTotLine', { amt: fmtMoney(entry.capital + entry.profit) }),
    t('partnerSummaryDealsSep'),
    ...entry.deals.map((d, i) => t('partnerSummaryDealRow', {
      idx: fmtNum(i + 1),
      device: d.deviceName,
      client: d.personName,
      cap: fmtMoney(d.capital),
      prof: fmtMoney(d.profit)
    }))
  ];
  return lines.join('\n');
}

export function openPartnersHub() {
  const list = collectPartnersHubData();
  window._partnersHubSnapshot = list;
  const totalCap = list.reduce((s, e) => s + e.capital, 0);
  const totalProf = list.reduce((s, e) => s + e.profit, 0);
  const container = document.getElementById('partnersHubContent');
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<div class="empty-box" style="padding:40px 16px"><div class="empty-icon"><i class="fa-solid fa-handshake"></i></div><div class="empty-title">${escapeHTML(t('partnersHubEmptyTitle'))}</div><div class="empty-sub">${escapeHTML(t('partnersHubEmptySub'))}</div></div>`;
    openModal('modalPartnersHub');
    return;
  }
  container.innerHTML = `
    <div class="hub-summary-strip">
      <div class="hub-stat-card"><span>${escapeHTML(t('partnersHubCount'))}</span><strong>${fmtNum(list.length)}</strong></div>
      <div class="hub-stat-card"><span>${escapeHTML(t('partnersHubCapital'))}</span><strong class="money-mask">${fmtMoney(totalCap)}</strong></div>
      <div class="hub-stat-card"><span>${escapeHTML(t('partnersHubProfits'))}</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(totalProf)}</strong></div>
    </div>
    ${list.map((entry, idx) => `
      <div class="hub-partner-card">
        <div class="hub-partner-head">
          <div class="partner-detail-identity">
            <span class="partner-mini-avatar">${escapeHTML(entry.name.charAt(0))}</span>
            <div>
              <strong style="font-size:14px;color:var(--text)">${escapeHTML(entry.name)}</strong>
              <div style="font-size:11px;color:var(--muted)">${escapeHTML(fmtDealsCount(entry.deals.length))} · ${escapeHTML(t('statementTotalCard'))} <span class="money-mask" style="color:var(--blue);font-weight:700">${fmtMoney(entry.capital + entry.profit)}</span></div>
            </div>
          </div>
          <div class="hub-partner-acts">
            <button type="button" class="btn btn-ghost btn-sm" onclick="copyPartnerStatement(${idx})"><i class="fa-regular fa-copy"></i> ${escapeHTML(t('btnCopyStatement'))}</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="sharePartnerWhatsApp(${idx})"><i class="fa-brands fa-whatsapp" style="color:#25D366"></i> ${escapeHTML(t('btnShare'))}</button>
          </div>
        </div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnerContributionLbl'))}</span><strong class="money-mask">${fmtMoney(entry.capital)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnersHubProfitsShort'))}</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(entry.profit)}</strong></div>
          <div class="partner-metric-cell"><span>${escapeHTML(t('partnersHubGrandTotal'))}</span><strong class="money-mask">${fmtMoney(entry.capital + entry.profit)}</strong></div>
        </div>
        <div class="hub-partner-deals">
          ${entry.deals.map(d => `
            <div class="hub-deal-line">
              <div><strong>${escapeHTML(d.deviceName)}</strong> · ${escapeHTML(d.personName)} ${d.late > 0 && !d.done ? `<span style="color:var(--red);font-weight:700">(${escapeHTML(t('statusLateDays', { n: fmtNum(d.late) }))})</span>` : d.done ? `<span style="color:var(--green);font-weight:700">(${escapeHTML(t('statusDone'))})</span>` : ''}</div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                <span class="money-mask" style="font-weight:700;color:var(--blue)">${fmtMoney(d.capital + d.profit)}</span>
                <button type="button" class="btn btn-ghost btn-sm" onclick="focusDeal(${jsArg(d.pid)},${jsArg(d.did)})">${escapeHTML(t('btnOpen'))}</button>
              </div>
            </div>`).join('')}
        </div>
      </div>`).join('')}`;
  syncPrivacyMasks(container);
  openModal('modalPartnersHub');
}

export function copyPartnerStatement(index) {
  const entry = (window._partnersHubSnapshot || [])[index];
  if (!entry) return;
  copyTextWithFallback(buildPartnerSummaryText(entry), t('toastPartnerStmtCopied', { name: escapeHTML(entry.name) }));
}

export function sharePartnerWhatsApp(index) {
  const entry = (window._partnersHubSnapshot || [])[index];
  if (!entry) return;
  const text = buildPartnerSummaryText(entry);
  if (navigator.share) {
    navigator.share({ title: t('partnerStatementTitle', { name: entry.name }), text }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }
}

// ========== مركز التنبيهات ==========
export function openAlertsHub() {
  const reminderDays = Number(state.appSettings.reminderDays) || 3;
  const items = [];
  state.persons.forEach(person => {
    (person.deals || []).filter(d => !d.archived && !isDone(d)).forEach(deal => {
      const late = daysLate(deal);
      const upcoming = isDueWithinDays(deal, Math.max(reminderDays, 7));
      if (late > 0 || upcoming) {
        const due = parseISODate(getNextUnpaidDueISO(deal));
        const daysLeft = due ? utcDayNum(due) - utcDayNum(new Date()) : 999;
        items.push({ person, deal, late, daysLeft, rem: Math.max(0, round2(dTotal(deal) - dPaid(deal))) });
      }
    });
  });
  items.sort((a, b) => (b.late - a.late) || (a.daysLeft - b.daysLeft));
  const container = document.getElementById('alertsHubContent');
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="empty-box" style="padding:40px 16px"><div class="empty-icon" style="color:var(--green)"><i class="fa-solid fa-circle-check"></i></div><div class="empty-title">${escapeHTML(t('alertsHubEmptyTitle'))}</div><div class="empty-sub">${escapeHTML(t('alertsHubEmptySub'))}</div></div>`;
    openModal('modalAlertsHub');
    return;
  }
  container.innerHTML = `<div class="report-list">${items.map(item => `
    <div class="report-row" style="align-items:center">
      <div>
        <strong>${escapeHTML(item.deal.deviceName || t('dealWord'))} · ${escapeHTML(item.person.name)}</strong>
        <div style="font-size:11px;color:${item.late > 0 ? 'var(--red)' : 'var(--amber)'};font-weight:700;margin-top:2px">
          ${item.late > 0 ? escapeHTML(t('statusLateDays', { n: fmtNum(item.late) })) : item.daysLeft === 0 ? escapeHTML(t('alertDueToday')) : escapeHTML(t('alertDueWithin', { n: fmtNum(item.daysLeft) }))}
        </div>
        <div style="font-size:11px;color:var(--muted)">${escapeHTML(t('remainingColon'))} <span class="money-mask">${fmtMoney(item.rem)}</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        ${item.deal.phone ? `<button type="button" class="btn btn-whatsapp btn-sm" onclick="shareWhatsApp(${jsArg(item.deal.phone)},${jsArg(item.person.name)},${jsArg(item.deal.deviceName)},${jsArg(fmtMoney(item.rem))})" title="${escapeHTML(t('whatsappTitle'))}" style="flex:0;padding:6px 10px"><i class="fa-brands fa-whatsapp"></i></button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" onclick="focusDeal(${jsArg(item.person.id)},${jsArg(item.deal.id)})">${escapeHTML(t('btnView'))}</button>
      </div>
    </div>`).join('')}</div>`;
  syncPrivacyMasks(container);
  openModal('modalAlertsHub');
}

// ========== كشف حساب الصفقة ==========
let currentStatementText = '';
let currentStatementPhone = '';

export function openDealStatement(pid, did) {
  const person = state.persons.find(p => p.id === pid);
  const deal = person?.deals?.find(d => d.id === did);
  if (!person || !deal) return;
  const total = dTotal(deal);
  const paid = dPaid(deal);
  const rem = Math.max(0, round2(total - paid));
  const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const monthly = total / months;
  const isLumpSum = getDealPaymentPlan(deal) === 'lump_sum';
  const payments = deal.payments || [];
  const allocations = normalizeAllocations(deal);
  currentStatementPhone = deal.phone || '';
  currentStatementText = [
    t('statementHeader', { name: deal.deviceName || t('unnamedDeal') }),
    `${t('receiptClient')} ${person.name}`,
    t('statementPeriodLine', { from: fmtDate(deal.dateFrom), to: fmtDate(deal.dateTo), months: fmtNum(months) }),
    isLumpSum ? t('statementDueAtEndLine', { amt: fmtMoney(total) }) : t('statementMonthlyLine', { amt: fmtMoney(monthly) }),
    t('statementTotalLine', { amt: fmtMoney(total) }),
    t('statementPaidLine', { amt: fmtMoney(paid) }),
    t('statementRemLine', { amt: fmtMoney(rem) }),
    payments.length ? t('statementPaymentsSep') : t('statementNoPayments'),
    ...payments.map((pm, idx) => `${fmtNum(idx + 1)}. ${fmtDate(pm.date)} — ${fmtMoney(pm.amount)}${pm.note ? ` (${pm.note})` : ''}`),
    ...(allocations.length ? [
      t('statementAllocSep'),
      ...allocations.map((a, idx) => {
        const catKey = (ALLOCATION_CATEGORY_META[a.category] || ALLOCATION_CATEGORY_META.other).key;
        return `${fmtNum(idx + 1)}. ${t(catKey)} — ${fmtMoney(a.amount)}${a.date ? ` · ${fmtDate(a.date)}` : ''}${a.note ? ` (${a.note})` : ''}`;
      })
    ] : [])
  ].join('\n');

  const container = document.getElementById('statementContent');
  if (!container) return;
  container.innerHTML = `
    <div class="statement-box">
      <div class="statement-line"><span>${escapeHTML(t('clientWord'))}</span><strong>${escapeHTML(person.name)}</strong></div>
      <div class="statement-line"><span>${escapeHTML(t('dealWord'))}</span><strong>${escapeHTML(deal.deviceName || t('unnamedDeal'))}</strong></div>
      <div class="statement-line"><span>${escapeHTML(t('statementDurationAndInstallment'))}</span><strong>${fmtNum(months)} ${escapeHTML(t('monthsWord'))} · <span class="money-mask">${escapeHTML(isLumpSum ? t('singleDueRowLabel') : fmtMoney(monthly))}</span></strong></div>
      <div class="statement-line"><span>${escapeHTML(t('statementTotalCard'))}</span><strong class="money-mask">${fmtMoney(total)}</strong></div>
      <div class="statement-line"><span>${escapeHTML(t('statementPaidCard'))}</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(paid)}</strong></div>
      <div class="statement-line"><span>${escapeHTML(t('statementRemCard'))}</span><strong class="money-mask" style="color:${rem > 0 ? 'var(--amber)' : 'var(--green)'}">${fmtMoney(rem)}</strong></div>
    </div>
    <div class="modal-acts" style="justify-content:center;flex-wrap:wrap">
      <button type="button" class="btn btn-ghost btn-sm" onclick="copyDealStatement()"><i class="fa-regular fa-copy"></i> ${escapeHTML(t('btnCopyStatement'))}</button>
      <button type="button" class="btn btn-blue btn-sm" onclick="shareDealStatement()"><i class="fa-solid fa-share-nodes"></i> ${escapeHTML(t('btnShare'))}</button>
    </div>`;
  syncPrivacyMasks(container);
  openModal('modalStatement');
}

export function copyDealStatement() {
  if (!currentStatementText) return;
  copyTextWithFallback(currentStatementText, t('statementCopyToast'));
}

export function shareDealStatement() {
  if (!currentStatementText) return;
  const digits = String(currentStatementPhone || '').replace(/\D/g, '');
  if (navigator.share) {
    navigator.share({ title: t('statementShareTitle'), text: currentStatementText }).catch(() => {});
  } else if (digits.length >= 7 && digits.length <= 15) {
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(currentStatementText)}`, '_blank', 'noopener,noreferrer');
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(currentStatementText)}`, '_blank', 'noopener,noreferrer');
  }
}

'use strict';

// ========== المتغيرات العامة ==========
let persons = [];
let activeTab = 'all';
let searchQ = '';
let activeSort = 'newest';
let ctx = {};
let openDetails = new Set();
let alertsCheckedThisSession = false;

// ========== دوال التعقيم والأمان ==========
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsArg(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// ========== تخزين محلي ومزامنة البيانات ==========
function saveLocalData() {
  try {
    localStorage.setItem('persons_backup', JSON.stringify(persons));
  } catch (e) {}
}

function loadLocalData() {
  try {
    const data = localStorage.getItem('persons_backup');
    const parsed = data ? JSON.parse(data) : null;
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function persistData(showCloudToast = false) {
  saveLocalData();
  if (window._syncData) {
    window._syncData(showCloudToast);
  }
}

// ========== لوحة الألوان للتمييز البصري ==========
const PALETTE = ['#1E3A5F', '#DC2626', '#059669', '#2563EB', '#D97706', '#7C3AED', '#0F766E'];

// ========== أسماء الشهور بالعربية ==========
const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// ========== دوال التاريخ الآمنة حسب التوقيت المحلي ==========
function parseLocalDate(str) {
  if (!str) return null;
  if (str instanceof Date) {
    return isNaN(str.getTime()) ? null : new Date(str.getFullYear(), str.getMonth(), str.getDate());
  }
  const m = String(str).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonthsSafe(baseDate, monthsToAdd) {
  const wholeMonths = Math.round(monthsToAdd);
  const targetYear = baseDate.getFullYear();
  const targetMonth = baseDate.getMonth() + wholeMonths;
  const firstOfTarget = new Date(targetYear, targetMonth, 1);
  const lastDayOfTarget = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(baseDate.getDate(), lastDayOfTarget);
  return new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), clampedDay);
}

// ========== دوال التنسيق ==========
const fmtMoney = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ر.ق';
const fmtNum = n => Number(n || 0).toLocaleString('en-US');
const fmtPct = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
const fmtDate = s => {
  const d = parseLocalDate(s);
  if (!d) return '—';
  return `${d.getDate()} ${MN[d.getMonth()]} ${d.getFullYear()}`;
};

// ========== دوال مساعدة للصفقات ==========
const genId = () => crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
const dTotal = d => (Number(d.devicePrice || 0) + Number(d.profit || 0)) * Number(d.deviceCount || 1);
const dPaid = d => (d.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
const isDone = d => dTotal(d) > 0 ? dPaid(d) >= dTotal(d) - 0.001 : dPaid(d) >= 0;
const isFullyDone = d => {
  const to = parseLocalDate(d.dateTo);
  if (!isDone(d) || !to) return false;
  const today = parseLocalDate(new Date());
  return today >= to;
};

function findDealById(id) {
  for (const p of persons) {
    const deal = (p.deals || []).find(d => d.id === id);
    if (deal) return deal;
  }
  return null;
}

function daysLate(d) {
  if (d.archived || !d.dateTo || isDone(d)) return 0;
  const today = parseLocalDate(new Date());
  const from = parseLocalDate(d.dateFrom);
  if (from && today < from) return 0;
  const to = parseLocalDate(d.dateTo);
  if (!to) return 0;
  const diff = Math.round((today - to) / 86400000);
  return diff > 0 ? diff : 0;
}

function calcPartnerShare(d) {
  if (!d.hasPartner || !d.partnerType) return 0;
  const profit = Number(d.profit || 0) * Number(d.deviceCount || 1);
  if (d.partnerType === 'half') return profit / 2;
  if (d.partnerType === 'amount') return Math.min(Number(d.partnerValue || 0), profit);
  if (d.partnerType === 'percent') return profit * (Number(d.partnerValue || 0) / 100);
  return 0;
}

function calcYourNetProfit(d) {
  const profitAll = Number(d.profit || 0) * Number(d.deviceCount || 1);
  return profitAll - calcPartnerShare(d);
}

function monthsBetween(from, to) {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  if (!a || !b) return 1;
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth());
}

// ========== دوال العرض ==========
function showToast(msg, type = 'success', duration = 3000, customEmoji = null) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const icons = {
    success: { icon: 'fa-solid fa-circle-check', emoji: '<i class="fa-solid fa-circle-check"></i>' },
    error: { icon: 'fa-solid fa-circle-xmark', emoji: '<i class="fa-solid fa-circle-xmark"></i>' },
    info: { icon: 'fa-solid fa-circle-info', emoji: '<i class="fa-solid fa-circle-info"></i>' },
  };
  const { icon, emoji } = icons[type] || icons.info;
  const finalEmoji = customEmoji || emoji;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<div class="toast-top-row"><span class="toast-icon"><i class="${icon}"></i></span><span class="toast-text">${msg}</span><button class="toast-close-btn"><i class="fa-solid fa-xmark"></i></button></div><div class="toast-emoji">${finalEmoji}</div>`;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const remove = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); };
  const timer = setTimeout(remove, duration);
  el.querySelector('.toast-close-btn').onclick = () => { clearTimeout(timer); remove(); };
}

function showConfirm(msg, sub, onConfirm) {
  document.getElementById('confirmMsg').textContent = msg;
  document.getElementById('confirmSub').textContent = sub || 'هذا الإجراء لا يمكن التراجع عنه';
  const btn = document.getElementById('confirmBtn');
  btn.onclick = () => { closeModal('modalConfirm'); onConfirm(); };
  openModal('modalConfirm');
}

const openModal = id => document.getElementById(id)?.classList.add('open');
const closeModal = id => document.getElementById(id)?.classList.remove('open');
document.querySelectorAll('.modal-overlay').forEach(el =>
  el.addEventListener('click', e => { if (e.target === el) el.classList.remove('open'); })
);

// ========== الترتيب والتبويب ==========
function setSort(s) {
  activeSort = s;
  document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === s));
  render();
}

function sortDeals(deals) {
  const arr = [...deals];
  if (activeSort === 'newest') return arr.sort((a, b) => (parseLocalDate(b.dateFrom)?.getTime() || 0) - (parseLocalDate(a.dateFrom)?.getTime() || 0));
  if (activeSort === 'oldest') return arr.sort((a, b) => (parseLocalDate(a.dateFrom)?.getTime() || 0) - (parseLocalDate(b.dateFrom)?.getTime() || 0));
  if (activeSort === 'late') return arr.sort((a, b) => daysLate(b) - daysLate(a));
  if (activeSort === 'remaining') return arr.sort((a, b) => (dTotal(b) - dPaid(b)) - (dTotal(a) - dPaid(a)));
  if (activeSort === 'progress') {
    return arr.sort((a, b) => {
      const pa = dTotal(a) > 0 ? dPaid(a) / dTotal(a) : 0;
      const pb = dTotal(b) > 0 ? dPaid(b) / dTotal(b) : 0;
      return pb - pa;
    });
  }
  return arr;
}

function setTab(t) {
  activeTab = t;
  document.querySelectorAll('.tab').forEach(el => el.classList.toggle('active', el.dataset.t === t));
  render();
}

function onSearch(v) {
  searchQ = v;
  document.getElementById('searchClear').style.display = v ? 'flex' : 'none';
  render();
}

function clearSearch() {
  searchQ = '';
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').style.display = 'none';
  render();
}

function getFiltered() {
  const q = searchQ.trim().toLocaleLowerCase('ar');
  return persons.map(p => {
    let deals = sortDeals((p.deals || []).filter(d => !d.archived));
    if (activeTab === 'late') deals = deals.filter(d => daysLate(d) > 0);
    else if (activeTab === 'active') deals = deals.filter(d => !isDone(d) && daysLate(d) === 0);
    else if (activeTab === 'done') deals = deals.filter(d => isDone(d));

    const nameMatch = (p.name || '').toLocaleLowerCase('ar').includes(q);
    const dealMatch = deals.filter(d => (d.deviceName || '').toLocaleLowerCase('ar').includes(q));
    if (q) {
      if (nameMatch) {
        if (activeTab !== 'all' && deals.length === 0) return null;
        return { ...p, deals };
      }
      if (dealMatch.length === 0) return null;
      return { ...p, deals: dealMatch };
    }
    if (activeTab !== 'all' && deals.length === 0) return null;
    return { ...p, deals };
  }).filter(Boolean);
}

function countTab(t) {
  let n = 0;
  persons.forEach(p => (p.deals || []).forEach(d => {
    if (d.archived) return;
    if (t === 'all') n++;
    else if (t === 'late' && daysLate(d) > 0) n++;
    else if (t === 'active' && !isDone(d) && daysLate(d) === 0) n++;
    else if (t === 'done' && isDone(d)) n++;
  }));
  return n;
}

// ========== إدارة الأشخاص ==========
function openAddPerson() {
  ctx = { personMode: 'add' };
  document.getElementById('personModalTitle').innerHTML = '<i class="fa-solid fa-user-plus"></i> إضافة شخص جديد';
  document.getElementById('newPersonName').value = '';
  openModal('modalPerson');
  setTimeout(() => document.getElementById('newPersonName').focus(), 80);
}

function openEditPerson(pid) {
  const p = persons.find(x => x.id === pid);
  if (!p) return;
  ctx = { personMode: 'edit', pid };
  document.getElementById('personModalTitle').innerHTML = '<i class="fa-solid fa-user-pen"></i> تعديل اسم الشخص';
  document.getElementById('newPersonName').value = p.name || '';
  openModal('modalPerson');
  setTimeout(() => document.getElementById('newPersonName').focus(), 80);
}

function savePersonModal() {
  const name = document.getElementById('newPersonName').value.trim();
  if (!name) return;
  if (ctx.personMode === 'edit') {
    const p = persons.find(x => x.id === ctx.pid);
    if (!p) return;
    p.name = name;
    showToast('تم تعديل الاسم بنجاح', 'success', 3000, '<i class="fa-solid fa-user-pen"></i>');
  } else {
    persons.push({ id: genId(), name, deals: [] });
    showToast('تمت إضافة الشخص بنجاح', 'success', 3000, '<i class="fa-solid fa-user-plus"></i>');
  }
  closeModal('modalPerson');
  render();
  persistData();
}

function deletePerson(pid) {
  const p = persons.find(x => x.id === pid);
  if (!p) return;
  showConfirm(`حذف "${p.name}" وجميع صفقاته؟`, `سيتم حذف ${(p.deals || []).length} صفقة نهائياً`, () => {
    persons = persons.filter(x => x.id !== pid);
    showToast('تم حذف الشخص وصفقاته', 'error', 3000, '<i class="fa-solid fa-user-slash"></i>');
    render();
    persistData();
  });
}

function deleteDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const deal = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!p || !deal) return;
  const name = deal.deviceName || 'بدون اسم';
  showConfirm(`حذف صفقة "${name}"؟`, 'سيتم حذف الصفقة وكل دفعاتها نهائياً', () => {
    p.deals = (p.deals || []).filter(x => x.id !== did);
    openDetails.delete(did);
    showToast('تم حذف الصفقة', 'error', 3000, '<i class="fa-solid fa-file-circle-xmark"></i>');
    render();
    persistData();
  });
}

function archiveDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const deal = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!deal) return;
  deal.archived = true;
  showToast('تمت أرشفة الصفقة 📁', 'success', 3000, '<i class="fa-solid fa-box-archive"></i>');
  render();
  persistData();
}

function unarchiveDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const deal = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!deal) return;
  deal.archived = false;
  showToast('تمت استعادة الصفقة ✅', 'success', 3000, '<i class="fa-solid fa-box-open"></i>');
  render();
  persistData();
}

function unarchiveDealFromModal(pid, did) {
  unarchiveDeal(pid, did);
  openArchive();
}

function openArchive() {
  const archived = persons.flatMap(p =>
    (p.deals || []).filter(d => d.archived).map(d => ({ ...d, personName: p.name || 'بدون اسم', _pid: p.id }))
  );
  const html = archived.length === 0
    ? `<div style="text-align:center;padding:40px;color:var(--muted)"><i class="fa-solid fa-box-open" style="font-size:40px;margin-bottom:12px;display:block;opacity:0.5"></i>لا توجد صفقات مؤرشفة</div>`
    : archived.map(d => `
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="font-weight:800;font-size:14px;color:var(--text)">${escapeHtml(d.deviceName || 'بدون اسم')}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:4px;"><i class="fa-solid fa-user" style="margin-left:4px"></i>${escapeHtml(d.personName)}</div>
        <div style="font-size:11px;color:var(--green);margin-top:4px;"><i class="fa-solid fa-sack-dollar" style="margin-left:4px"></i>إجمالي: ${fmtMoney(dTotal(d))}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;"><i class="fa-solid fa-calendar-days" style="margin-left:4px"></i>${fmtDate(d.dateFrom)} ← ${fmtDate(d.dateTo)}</div>
        <button class="btn btn-sm" style="margin-top:8px;width:100%;justify-content:center;background:var(--blue-l);border:1px solid var(--blue-b)!important;color:var(--blue);gap:6px;" onclick="unarchiveDealFromModal('${escapeJsArg(d._pid)}','${escapeJsArg(d.id)}')"><i class="fa-solid fa-box-open"></i> استعادة</button>
      </div>`).join('');
  const archiveList = document.getElementById('archiveList');
  if (archiveList) archiveList.innerHTML = html;
  openModal('modalArchive');
}

function togglePerson(pid) {
  const el = document.getElementById(`content_${pid}`);
  if (!el) return;
  const isCurrentlyOpen = el.style.display !== 'none';
  document.querySelectorAll('[id^="content_"]').forEach(div => { div.style.display = 'none'; });
  if (!isCurrentlyOpen) {
    el.style.display = 'block';
    setTimeout(() => {
      const y = el.getBoundingClientRect().top + window.pageYOffset - 140;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }, 150);
  }
}

// ========== إدارة الصفقات ==========
function openAddDeal(pid) {
  ctx = { mode: 'add', pid, currentImage: null };
  document.getElementById('dealModalTitle').textContent = 'إضافة صفقة جديدة';
  ['d_name', 'd_phone', 'd_notes', 'd_price', 'd_profit'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('d_count').value = 1;
  document.getElementById('d_months').value = 1;
  document.getElementById('d_check_amount').value = '';
  document.getElementById('d_price_all').value = '';
  document.getElementById('d_profit_all').value = '';
  document.getElementById('d_status').value = 'active';
  document.getElementById('d_image').value = '';
  document.getElementById('d_img_preview').style.display = 'none';
  document.getElementById('d_img_section').style.display = 'none';
  document.getElementById('d_img_size_warn').style.display = 'none';
  document.getElementById('d_hasPartner').checked = false;
  document.getElementById('partnerFields').style.display = 'none';
  document.getElementById('d_partnerName').value = '';
  document.getElementById('d_partnerType').value = 'amount';
  document.getElementById('d_partnerValue').value = '';
  document.getElementById('d_partnerPaid').value = '';
  document.getElementById('partnerValueLabel').textContent = '💰 المبلغ (ر.ق)';
  document.getElementById('partnerSharePreview').textContent = '';
  document.getElementById('partnerValueField').style.display = 'block';
  const today = parseLocalDate(new Date());
  setDateSelects('d_from', today);
  setDateSelects('d_to', addMonthsSafe(today, 1));
  previewDeal();
  openModal('modalDeal');
}

function openEditDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const d = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!p || !d) return;
  ctx = { mode: 'edit', pid, did, currentImage: d.image || null };
  document.getElementById('dealModalTitle').textContent = 'تعديل الصفقة';
  document.getElementById('d_name').value = d.deviceName || '';
  document.getElementById('d_count').value = d.deviceCount || 1;
  document.getElementById('d_price').value = d.devicePrice || '';
  document.getElementById('d_profit').value = d.profit || '';
  document.getElementById('d_months').value = d.months || monthsBetween(d.dateFrom, d.dateTo) || 1;
  document.getElementById('d_check_amount').value = d.checkAmount || '';
  document.getElementById('d_status').value = d.status || 'active';
  document.getElementById('d_notes').value = d.notes || '';
  document.getElementById('d_img_section').style.display = d.image ? 'block' : 'none';
  document.getElementById('d_img_preview').style.display = 'none';
  document.getElementById('d_phone').value = d.phone || '';
  document.getElementById('d_img_size_warn').style.display = 'none';
  document.getElementById('d_image').value = '';
  document.getElementById('d_hasPartner').checked = Boolean(d.hasPartner);
  document.getElementById('partnerFields').style.display = d.hasPartner ? 'block' : 'none';
  document.getElementById('d_partnerName').value = d.partnerName || '';
  document.getElementById('d_partnerType').value = d.partnerType || 'amount';
  document.getElementById('d_partnerValue').value = d.partnerValue || '';
  document.getElementById('d_partnerPaid').value = d.partnerPaid || '';
  togglePartnerValueLabel();
  const fromDate = parseLocalDate(d.dateFrom);
  const toDate = parseLocalDate(d.dateTo);
  if (fromDate) setDateSelects('d_from', fromDate);
  if (toDate) setDateSelects('d_to', toDate);
  previewDeal();
  openModal('modalDeal');
}

window.togglePartnerFields = function () {
  const checked = document.getElementById('d_hasPartner').checked;
  document.getElementById('partnerFields').style.display = checked ? 'block' : 'none';
  previewDeal();
};

window.togglePartnerValueLabel = function () {
  const type = document.getElementById('d_partnerType').value;
  const label = document.getElementById('partnerValueLabel');
  const valueField = document.getElementById('partnerValueField');
  if (type === 'half') {
    valueField.style.display = 'none';
  } else if (type === 'amount') {
    valueField.style.display = 'block';
    label.textContent = '💰 المبلغ (ر.ق)';
  } else if (type === 'percent') {
    valueField.style.display = 'block';
    label.textContent = '📊 النسبة (%)';
  }
  previewDeal();
};

function setDateSelects(prefix, date) {
  const d = parseLocalDate(date);
  if (!d) return;
  document.getElementById(prefix + '_d').value = d.getDate();
  document.getElementById(prefix + '_m').value = d.getMonth() + 1;
  document.getElementById(prefix + '_y').value = d.getFullYear();
  const preview = document.getElementById(prefix + '_preview');
  if (preview) preview.textContent = fmtDate(toLocalDateStr(d));
}

function getDateFromSelects(prefix) {
  const d = document.getElementById(prefix + '_d').value;
  const m = document.getElementById(prefix + '_m').value;
  const y = document.getElementById(prefix + '_y').value;
  if (!d || !m || !y) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function autoSetEndDate() {
  const from = getDateFromSelects('d_from');
  const months = Math.max(1, parseFloat(document.getElementById('d_months').value) || 1);
  const fromDate = parseLocalDate(from);
  if (fromDate) {
    setDateSelects('d_to', addMonthsSafe(fromDate, months));
    previewDeal();
  }
}

function previewDeal() {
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
  const partnerType = document.getElementById('d_partnerType').value;
  const partnerValue = Number(document.getElementById('d_partnerValue').value || 0);
  let partnerShare = 0;
  if (hasPartner) {
    if (partnerType === 'half') partnerShare = profitAll / 2;
    else if (partnerType === 'amount') partnerShare = Math.min(partnerValue, profitAll);
    else if (partnerType === 'percent') partnerShare = profitAll * (partnerValue / 100);
  }
  const netYourProfit = profitAll - partnerShare;
  const sadaqa = netYourProfit * 0.01;
  const dPriceAll = document.getElementById('d_price_all');
  const dProfitAll = document.getElementById('d_profit_all');
  const dCheckAmt = document.getElementById('d_check_amount');
  if (dPriceAll) dPriceAll.value = priceAll.toFixed(2);
  if (dProfitAll) dProfitAll.value = profitAll.toFixed(2);
  if (dCheckAmt) dCheckAmt.value = total.toFixed(2);
  updatePreviewElement('pv_cost', fmtMoney(priceAll), 'var(--text)');
  updatePreviewElement('pv_total', fmtMoney(total), 'var(--text)');
  updatePreviewElement('pv_profit', fmtMoney(netYourProfit), 'var(--green)');
  updatePreviewElement('pv_monthly', `<b style="color:var(--text)">${fmtMoney(installment)}</b> <small>(قسط)</small>`, null, 'html');
  updatePreviewElement('pv_roi', fmtPct(roi), 'var(--text)');
  updatePreviewElement('pv_pct', fmtMoney(monthlyProfit), 'var(--text)');
  updatePreviewElement('pv_expire', to ? fmtDate(to) : '—', 'var(--text)');
  updatePreviewElement('pv_sadaqa', fmtMoney(sadaqa), 'var(--green)');
  const pvPartner = document.getElementById('pv_partner');
  const pvPartnerVal = document.getElementById('pv_partner_val');
  if (pvPartner && pvPartnerVal) {
    if (hasPartner && partnerShare > 0) {
      pvPartner.style.display = 'flex';
      pvPartnerVal.textContent = fmtMoney(partnerShare);
    } else {
      pvPartner.style.display = 'none';
    }
  }
  const partnerPreview = document.getElementById('partnerSharePreview');
  if (partnerPreview) {
    if (hasPartner && partnerShare > 0) {
      partnerPreview.textContent = `💼 نصيب الشريك: ${fmtMoney(partnerShare)} | الصدقة: ${fmtMoney(sadaqa)}`;
    } else {
      partnerPreview.textContent = '';
    }
  }
  const fromPrev = document.getElementById('d_from_preview');
  const toPrev = document.getElementById('d_to_preview');
  if (fromPrev) fromPrev.textContent = from ? fmtDate(from) : '';
  if (toPrev) toPrev.textContent = to ? fmtDate(to) : '';
}

function updatePreviewElement(id, content, color = null, type = 'text') {
  const el = document.getElementById(id);
  if (!el) return;
  if (type === 'html') el.innerHTML = content;
  else el.textContent = content;
  if (color) el.style.color = color;
}

function handleImageUpload() {
  const file = document.getElementById('d_image').files[0];
  const preview = document.getElementById('d_img_preview');
  const warn = document.getElementById('d_img_size_warn');
  if (!file) {
    preview.style.display = 'none';
    warn.style.display = 'none';
    return;
  }
  const maxSize = 1 * 1024 * 1024;
  warn.style.display = file.size > maxSize ? 'block' : 'none';
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX = 500;
      let w = img.width;
      let h = img.height;
      if (w > MAX || h > MAX) {
        const ratio = Math.min(MAX / w, MAX / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.6);
      preview.src = compressed;
      preview.style.display = 'block';
      ctx.currentImage = compressed;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function viewDealImage() {
  if (ctx.currentImage) {
    document.getElementById('fullDealImage').src = ctx.currentImage;
    openModal('modalImageView');
  }
}

function deleteDealImage() {
  showConfirm('حذف صورة الشيك؟', 'لن تتمكن من استعادتها', () => {
    ctx.currentImage = null;
    document.getElementById('d_img_section').style.display = 'none';
    document.getElementById('d_image').value = '';
    document.getElementById('d_img_preview').style.display = 'none';
    document.getElementById('d_img_size_warn').style.display = 'none';
  });
}

function saveDeal() {
  const p = persons.find(x => x.id === ctx.pid);
  if (!p) return;
  p.deals = p.deals || [];

  const name = document.getElementById('d_name').value.trim();
  const count = Math.max(1, Number(document.getElementById('d_count').value || 1));
  const price = Number(document.getElementById('d_price').value || 0);
  const profit = Number(document.getElementById('d_profit').value || 0);
  const months = Math.max(1, parseFloat(document.getElementById('d_months').value) || 1);
  const dateFrom = getDateFromSelects('d_from');
  const dateTo = getDateFromSelects('d_to');
  const checkAmount = parseFloat(document.getElementById('d_check_amount').value) || ((price + profit) * count);
  const status = document.getElementById('d_status').value;
  const notes = document.getElementById('d_notes').value.trim();
  const image = ctx.currentImage || null;
  const phone = document.getElementById('d_phone')?.value?.trim() || '';
  const hasPartner = document.getElementById('d_hasPartner').checked;
  const partnerName = document.getElementById('d_partnerName').value.trim();
  const partnerType = document.getElementById('d_partnerType').value;
  const partnerValue = Number(document.getElementById('d_partnerValue').value || 0);
  const partnerPaid = Number(document.getElementById('d_partnerPaid').value || 0);

  const existing = ctx.mode === 'edit' ? p.deals.find(x => x.id === ctx.did) : null;
  const deal = {
    ...(existing || {}),
    id: existing ? existing.id : genId(),
    deviceName: name,
    deviceCount: count,
    devicePrice: price,
    profit,
    dateFrom,
    dateTo,
    months,
    checkAmount,
    status,
    notes,
    image,
    phone,
    hasPartner,
    partnerName,
    partnerType,
    partnerValue,
    partnerPaid,
    payments: existing ? (existing.payments || []) : [],
    sadaqaPayments: existing ? (existing.sadaqaPayments || []) : [],
    favorite: existing ? Boolean(existing.favorite) : false,
    archived: existing ? Boolean(existing.archived) : false,
  };

  if (ctx.mode === 'add') {
    p.deals.push(deal);
    showToast('تمت إضافة الصفقة بنجاح', 'success', 3000, '<i class="fa-solid fa-file-circle-plus"></i>');
  } else {
    const idx = p.deals.findIndex(x => x.id === ctx.did);
    if (idx !== -1) p.deals[idx] = deal;
    showToast('تم تعديل الصفقة بنجاح', 'success', 3000, '<i class="fa-solid fa-file-pen"></i>');
  }
  closeModal('modalDeal');
  render();
  persistData(true);
}

// ========== إدارة الدفعات ==========
function openAddPayment(pid, did) {
  const p = persons.find(x => x.id === pid);
  const d = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!d) return;
  const total = dTotal(d);
  const rem = Math.max(0, total - dPaid(d));
  if (rem <= 0) {
    showToast('هذه الصفقة مكتملة — لا يمكن إضافة دفعات', 'error', 3000, '<i class="fa-solid fa-circle-check"></i>');
    return;
  }
  ctx = { pid, did, maxPay: rem };
  document.getElementById('p_date').value = toLocalDateStr(new Date());
  document.getElementById('p_amount').value = '';
  document.getElementById('p_amount').max = rem.toFixed(2);
  document.getElementById('p_note').value = '';
  document.getElementById('p_hint').textContent = 'المتبقي: ' + fmtMoney(rem);
  openModal('modalPayment');
  setTimeout(() => document.getElementById('p_amount').focus(), 80);
}

function savePayment() {
  const amount = Number(document.getElementById('p_amount').value);
  if (!amount || amount <= 0) return;
  if (ctx.maxPay !== undefined && amount > ctx.maxPay + 0.01) {
    showToast('المبلغ المدخل أكبر من المتبقي (' + fmtMoney(ctx.maxPay) + ')', 'error', 3000, '<i class="fa-solid fa-circle-exclamation"></i>');
    return;
  }
  const p = persons.find(x => x.id === ctx.pid);
  const deal = p ? (p.deals || []).find(x => x.id === ctx.did) : null;
  if (!deal) return;
  deal.payments = deal.payments || [];
  const pmt = {
    id: genId(),
    date: document.getElementById('p_date').value || toLocalDateStr(new Date()),
    amount,
    note: document.getElementById('p_note').value.trim(),
  };
  deal.payments.push(pmt);
  openDetails.add(ctx.did);
  closeModal('modalPayment');
  showToast(`تم تسجيل دفعة ${fmtMoney(amount)}`, 'success', 3000, '<i class="fa-solid fa-money-bill-wave"></i>');
  render();
  persistData();
}

function deletePayment(pid, did, pmid) {
  const deal = findDealById(did);
  if (!deal) return;
  const payment = (deal.payments || []).find(p => p.id === pmid);
  const amount = payment ? payment.amount : 0;
  showConfirm(`حذف دفعة ${fmtMoney(amount)}؟`, 'سيتم حذف هذه الدفعة من السجل', () => {
    deal.payments = (deal.payments || []).filter(x => x.id !== pmid);
    openDetails.add(did);
    showToast('تم حذف الدفعة', 'error', 3000, '<i class="fa-solid fa-money-bill-slash"></i>');
    render();
    persistData();
    setTimeout(() => {
      const el = document.getElementById('det_' + did);
      if (el) el.classList.add('open');
    }, 100);
  });
}

// ========== تبديل عرض التفاصيل ==========
function toggleDeal(uid) {
  if (openDetails.has(uid)) {
    openDetails.delete(uid);
  } else {
    openDetails.clear();
    openDetails.add(uid);
  }
  document.querySelectorAll('.deal-detail').forEach(el => {
    const id = el.id.replace('det_', '');
    el.classList.toggle('open', openDetails.has(id));
  });
  document.querySelectorAll('.deal-chev').forEach(el => {
    const id = el.id.replace('chev_', '');
    el.classList.toggle('open', openDetails.has(id));
  });
  if (openDetails.size > 0) {
    const openId = [...openDetails][0];
    for (const p of persons) {
      if ((p.deals || []).some(d => d.id === openId)) {
        const el = document.getElementById('content_' + p.id);
        if (el) {
          el.style.display = 'block';
          setTimeout(() => {
            const y = el.getBoundingClientRect().top + window.pageYOffset - 140;
            window.scrollTo({ top: y, behavior: 'smooth' });
          }, 150);
        }
        break;
      }
    }
  }
}

window.togglePartnerCard = function (uid) {
  const card = document.getElementById('partnerCard_' + uid);
  if (!card) return;
  const btnText = document.getElementById('partnerBtnText_' + uid);
  const chev = document.getElementById('partnerChev_' + uid);
  if (card.style.display === 'none' || card.style.display === '') {
    card.style.display = 'block';
    if (btnText) btnText.textContent = 'إخفاء الشريك';
    if (chev) chev.style.transform = 'rotate(180deg)';
  } else {
    card.style.display = 'none';
    if (btnText) btnText.textContent = 'إظهار الشريك';
    if (chev) chev.style.transform = 'rotate(0deg)';
  }
};

// ========== عرض البطاقات ==========
function renderDealCard(deal, ci, pid, pci) {
  const color = PALETTE[(pci + ci + 1) % PALETTE.length];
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
  const rem = Math.max(0, total - paid);
  const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
  const done = isDone(deal);
  const late = daysLate(deal);
  const isLate = late > 0 && !done;
  const uid = deal.id;
  const safePid = escapeJsArg(pid);
  const safeUid = escapeJsArg(uid);
  const pgColor = isLate ? 'var(--red)' : done ? 'var(--green)' : color;
  const isOpen = openDetails.has(uid);

  const partnerShare = calcPartnerShare(deal);
  const netProfit = profitAll - partnerShare;
  const partnerPaidAmount = Number(deal.partnerPaid || 0);
  const partnerTotal = partnerPaidAmount + partnerShare;

  const statusBadge = done
    ? `<span class="status-badge sb-done">✓ مكتمل</span>`
    : isLate
      ? `<span class="status-badge sb-late">⚠ متأخر ${fmtNum(late)} يوم</span>`
      : `<span class="status-badge sb-active">نشط</span>`;

  const pmtsHtml = (deal.payments || []).length === 0
    ? `<div class="no-pmts">لا توجد دفعات مسجلة بعد</div>`
    : [...(deal.payments || [])].reverse().map(pm => `
      <div class="pmt-item">
        <div class="pmt-left">
          <div class="pmt-dot"></div>
          <span class="pmt-amt" style="color:var(--green)">${fmtMoney(pm.amount)}</span>
          ${pm.note ? `<span class="pmt-note">· ${escapeHtml(pm.note)}</span>` : ''}
        </div>
        <div class="pmt-right">
          <span class="pmt-date">${fmtDate(pm.date)}</span>
          <button class="pmt-del" onclick="deletePayment('${safePid}','${safeUid}','${escapeJsArg(pm.id)}')"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`).join('');

  const statsHtml = [
    ['سعر الجهاز', fmtMoney(price1)],
    ['مجموع الأسعار', fmtMoney(priceAll)],
    ['ربح الجهاز', fmtMoney(profit1)],
    ['مجموع الأرباح', fmtMoney(profitAll)],
    ['الإجمالي', fmtMoney(total)],
    ['القسط الشهري', fmtMoney(monthly)],
    ['ROI', fmtPct(roi)],
    ['ربح/شهر', fmtMoney(profitMonthly)],
    ['المدة', months + ' شهر'],
    ['العدد', fmtNum(cnt)],
  ].map(([l, v]) => `<div class="stat-tile"><div class="stat-lbl">${l}</div><div class="stat-val" style="color:var(--text)">${v}</div></div>`).join('');

  const partnerHtml = deal.hasPartner ? `
<div style="margin-bottom:10px">
  <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); togglePartnerCard('${safeUid}')" style="width:100%;justify-content:center;gap:6px;color:var(--blue);border:1px solid var(--blue-b)!important">
    <i class="fa-solid fa-handshake"></i> <span id="partnerBtnText_${escapeHtml(uid)}">إظهار الشريك</span>
    <i class="fa-solid fa-chevron-down" id="partnerChev_${escapeHtml(uid)}" style="font-size:10px;transition:transform 0.2s"></i>
  </button>
  <div id="partnerCard_${escapeHtml(uid)}" style="display:none;background:var(--blue-l);border:1px solid var(--blue-b);border-radius:14px;padding:14px;margin-top:8px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
      <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#1E3A5F,#3B82F6);display:flex;align-items:center;justify-content:center;flex-shrink:0">
        <i class="fa-solid fa-handshake" style="color:#fff;font-size:16px"></i>
      </div>
      <div style="flex:1">
        <div style="font-weight:800;font-size:13px;color:var(--blue)">${escapeHtml(deal.partnerName || 'شريك')}</div>
        <div style="font-size:10px;color:var(--sub);margin-top:2px">
          ${deal.partnerType === 'half' ? '💎 نصف الربح' : deal.partnerType === 'amount' ? '💰 مبلغ ثابت' : '📊 نسبة ' + escapeHtml(deal.partnerValue) + '%'}
        </div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:11px;margin-bottom:8px">
      <div style="background:var(--surface);border:1px solid var(--blue-b);border-radius:10px;padding:10px;text-align:center">
        <div style="color:var(--blue);margin-bottom:3px"><i class="fa-solid fa-money-bill-wave" style="margin-left:3px;color:var(--blue)"></i>دفع الشريك</div>
        <div style="font-weight:700;color:var(--blue);font-size:14px;font-family:'Inter',sans-serif">${fmtMoney(partnerPaidAmount)}</div>
      </div>
      <div style="background:var(--surface);border:1px solid var(--blue-b);border-radius:10px;padding:10px;text-align:center">
        <div style="color:var(--blue);margin-bottom:3px"><i class="fa-solid fa-chart-pie" style="margin-left:3px;color:var(--blue)"></i>نصيبه من الربح</div>
        <div style="font-weight:700;color:var(--blue);font-size:14px;font-family:'Inter',sans-serif">${fmtMoney(partnerShare)}</div>
      </div>
    </div>
    <div style="background:var(--green-l);border:1px solid var(--green-b);border-radius:10px;padding:10px;text-align:center;margin-bottom:10px">
      <div style="font-size:10px;color:var(--green);margin-bottom:3px"><i class="fa-solid fa-briefcase" style="margin-left:3px;color:var(--green)"></i>صافي ربحك بعد خصم الشريك</div>
      <div style="font-weight:800;color:var(--green);font-size:15px;font-family:'Inter',sans-serif">${fmtMoney(netProfit)}</div>
    </div>
    <div style="background:linear-gradient(135deg,#1E3A5F,#3B82F6);color:#fff;border-radius:10px;padding:12px;text-align:center;font-weight:800;font-size:14px;box-shadow:0 4px 15px rgba(30,58,95,0.4)">
      <span><i class="fa-solid fa-sack-dollar" style="margin-left:4px"></i>إجمالي مستحقات الشريك</span>
      <div style="font-size:20px;margin-top:4px">${fmtMoney(partnerTotal)}</div>
    </div>
  </div>
</div>` : '';

  const dateFromBadge = deal.dateFrom ? `<span class="date-badge"><i class="fa-solid fa-calendar-days"></i> ${fmtDate(deal.dateFrom)}</span>` : '';
  const dateToBadge = deal.dateTo ? `<span class="date-badge"><i class="fa-solid fa-hourglass-end"></i> ${fmtDate(deal.dateTo)}</span>` : '';
  const whatsappBtn = deal.phone && !done
    ? `<button class="btn btn-whatsapp btn-sm" onclick="shareWhatsAppById('${safePid}','${safeUid}')" title="واتساب" style="width:36px;height:36px;border-radius:8px;padding:0;justify-content:center;flex:0;min-width:36px"><i class="fa-brands fa-whatsapp" style="font-size:16px"></i></button>`
    : '';
  const payBtn = done
    ? `<button class="btn btn-sm" style="flex:1;justify-content:center;background:var(--green-l);border:1px solid var(--green-b)!important;color:var(--green);cursor:default" disabled><i class="fa-solid fa-circle-check" style="margin-left:4px"></i>المبلغ مكتمل</button>`
    : `<button class="btn btn-pay btn-sm" onclick="openAddPayment('${safePid}','${safeUid}')"><i class="fa-solid fa-plus" style="margin-left:4px"></i>دفعة جديدة</button>`;

  const archiveBtn = isFullyDone(deal) && !deal.archived
    ? `<button class="btn btn-sm" style="width:100%;justify-content:center;background:var(--green-l);border:1px solid var(--green-b)!important;color:var(--green);gap:6px;" onclick="archiveDeal('${safePid}','${safeUid}')"><i class="fa-solid fa-box-archive"></i> نقل إلى الأرشيف</button>`
    : deal.archived
      ? `<button class="btn btn-sm" style="width:100%;justify-content:center;background:var(--panel);border:1px solid var(--border)!important;color:var(--muted);gap:6px;" onclick="unarchiveDeal('${safePid}','${safeUid}')"><i class="fa-solid fa-box-open"></i> استعادة من الأرشيف</button>`
      : '';

  return `
<div class="deal-card${isLate ? ' is-late' : done ? ' is-done' : ''}">
  ${isLate ? `<div class="deal-late-bar"><i class="fa-solid fa-clock" style="margin-left:4px"></i>متأخر منذ <span class="num">${fmtNum(late)}</span> يوم — المتبقي: <span class="num" style="color:var(--red)">${fmtMoney(rem)}</span></div>` : ''}
  <div class="deal-row" onclick="toggleDeal('${safeUid}')">
    <div class="deal-dot" style="background:${color}"></div>
    <div class="deal-info">
      <div class="deal-name">${escapeHtml(deal.deviceName || 'جهاز بدون اسم')}</div>
      <div class="deal-dates-row">${dateFromBadge}<span class="date-sep">←</span>${dateToBadge}</div>
      <div class="deal-prog-wrap">
        <div class="deal-prog-track"><div class="deal-prog-fill" style="width:${pct.toFixed(1)}%;background:${pgColor}"></div></div>
        <div class="deal-prog-labels">
          <span>مدفوع: <b style="color:${pgColor};font-family:'Inter',sans-serif">${fmtMoney(paid)}</b> (<span class="num" style="color:var(--text)">${pct.toFixed(1)}</span>%)</span>
          <span>الإجمالي: <span class="num" style="color:var(--text)">${fmtMoney(total)}</span></span>
        </div>
      </div>
    </div>
    <div class="deal-right">
      <button onclick="event.stopPropagation(); toggleDealFavorite('${safeUid}')" style="background:none;border:none;cursor:pointer;font-size:16px;padding:0;line-height:1" title="مفضلة">${deal.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i>' : '<i class="fa-regular fa-star" style="color:var(--muted)"></i>'}</button>
      ${statusBadge}
      ${!done ? `<div class="deal-rem" style="color:${isLate ? 'var(--red)' : 'var(--amber)'}">${fmtMoney(rem)}</div>` : ''}
      <div class="deal-chev${isOpen ? ' open' : ''}" id="chev_${escapeHtml(uid)}"><i class="fa-solid fa-chevron-down"></i></div>
    </div>
  </div>
  <div class="deal-detail${isOpen ? ' open' : ''}" id="det_${escapeHtml(uid)}">
    <div class="stat-grid">${statsHtml}</div>
    ${partnerHtml}
    ${deal.notes ? `<div class="deal-notes-box"><span><i class="fa-solid fa-note-sticky"></i></span><span>${escapeHtml(deal.notes)}</span></div>` : ''}
    ${deal.image ? `<div style="margin:8px 0"><button class="btn btn-ghost btn-sm" onclick="viewDealImageById('${safeUid}')"><i class="fa-solid fa-image"></i> عرض صورة الشيك</button></div>` : ''}
    <div class="pmts-section">
      <div class="pmts-head">
        <span class="pmts-title"><i class="fa-solid fa-receipt" style="margin-left:4px"></i>سجل الدفعات (<span class="num">${(deal.payments || []).length}</span>)</span>
        ${!done ? `<span class="pmts-rem" style="color:${isLate ? 'var(--red)' : 'var(--amber)'}"><i class="fa-solid fa-coins" style="margin-left:4px"></i>المتبقي: ${fmtMoney(rem)}</span>` : `<span class="pmts-rem" style="color:var(--green)"><i class="fa-solid fa-circle-check" style="margin-left:4px"></i>مكتمل بالكامل</span>`}
      </div>
      ${pmtsHtml}
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;">
      <div class="deal-acts">
        ${payBtn}
        ${whatsappBtn}
        <button class="btn btn-ghost btn-sm" onclick="openEditDeal('${safePid}','${safeUid}')"><i class="fa-regular fa-pen-to-square"></i> تعديل</button>
        <button class="btn btn-danger btn-sm" style="background:rgba(225,29,72,0.05);border:1px solid rgba(225,29,72,0.2)!important;color:#e11d48;font-size:11px;display:flex;align-items:center;gap:5px;" onclick="deleteDeal('${safePid}','${safeUid}')">
          <i class="fa-solid fa-trash-can" style="margin-left:4px"></i><span>حذف الصفقة</span>
        </button>
      </div>
      ${archiveBtn}
    </div>
  </div>
</div>`;
}

window.viewDealImageById = id => {
  const deal = findDealById(id);
  if (deal && deal.image) {
    document.getElementById('fullDealImage').src = deal.image;
    openModal('modalImageView');
  }
};

function renderPersonBlock(p, ci) {
  const safeIndex = ci >= 0 ? ci : 0;
  const color = PALETTE[safeIndex % PALETTE.length];
  const deals = p.deals || [];
  const safePid = escapeJsArg(p.id);
  const dealsHtml = deals.length === 0
    ? `<div style="text-align:center; padding:15px; color:var(--sub); font-size:12px;"><i class="fa-solid fa-file-circle-question" style="font-size:30px;display:block;margin-bottom:8px;opacity:0.5"></i>لا توجد صفقات</div>`
    : deals.map((d, i) => renderDealCard(d, i, p.id, safeIndex)).join('');

  return `
<div class="person-block">
  <div class="person-head" onclick="togglePerson('${safePid}')" style="cursor:pointer; display:flex; align-items:center; padding:15px; border-bottom:1px solid var(--border); gap:12px;">
    <div class="person-avatar" style="width:40px; height:40px; border-radius:50%; background:linear-gradient(135deg, ${color}, #0f172a); display:flex; align-items:center; justify-content:center; color:white; font-weight:800;">
      ${escapeHtml((p.name || '?').charAt(0))}
    </div>
    <div style="flex:1;">
      <div style="font-weight:800; font-size:15px; color:var(--text)">${escapeHtml(p.name || '')}</div>
      <div style="font-size:10px; color:var(--sub);">${deals.length} صفقات</div>
    </div>
    <div style="display:flex; gap:8px;">
      <button onclick="event.stopPropagation(); togglePersonFavorite('${safePid}')" style="border:none; background:none; cursor:pointer; font-size:18px" title="مفضلة">${p.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i>' : '<i class="fa-regular fa-star" style="color:var(--muted)"></i>'}</button>
      <button onclick="event.stopPropagation(); openEditPerson('${safePid}')" style="border:none; background:none; cursor:pointer; color:var(--sub);" title="تعديل"><i class="fa-regular fa-pen-to-square"></i></button>
      <button onclick="event.stopPropagation(); deletePerson('${safePid}')" style="border:none; background:none; cursor:pointer; color:#e11d48;" title="حذف"><i class="fa-solid fa-trash"></i></button>
    </div>
  </div>
  <div id="content_${escapeHtml(p.id)}" style="display:none; padding:10px;">
    <div class="deals-container">${dealsHtml}</div>
    <button class="btn btn-ghost btn-sm" style="width:100%; margin-top:10px; height:35px; color:${color}; display:flex; justify-content:center; align-items:center; border:1px dashed ${color}66!important; border-radius:10px; font-weight:bold;" onclick="openAddDeal('${safePid}')">
      <i class="fa-solid fa-plus"></i> إضافة صفقة جديدة
    </button>
  </div>
</div>`;
}

function render() {
  const filtered = getFiltered();
  ['all', 'late', 'active', 'done'].forEach(t => {
    const el = document.getElementById('cnt-' + t);
    if (el) el.textContent = fmtNum(countTab(t));
  });
  const statsBar = document.getElementById('statsBar');
  const tabsBar = document.getElementById('tabsBar');
  const sortBar = document.getElementById('sortBar');
  const statsContainer = document.getElementById('statsContainer');
  updateFavCount();

  if (persons.length > 0) {
    tabsBar.style.display = 'block';
    statsBar.style.display = 'block';
    sortBar.style.display = 'flex';
    const activeDealsList = persons.flatMap(p => (p.deals || []).filter(d => !d.archived));
    const tot = activeDealsList.reduce((s, d) => s + dTotal(d), 0);
    const pd = activeDealsList.reduce((s, d) => s + dPaid(d), 0);
    const rem = tot - pd;
    const lt = activeDealsList.filter(d => daysLate(d) > 0).length;
    const dt = activeDealsList.length;
    const totalPartner = activeDealsList.reduce((s, d) => s + calcPartnerShare(d), 0);

    const chips = [
      { label: 'الأشخاص', value: persons.length, color: 'var(--text)', border: 'var(--border2)' },
      { label: 'الصفقات', value: dt, color: 'var(--text)', border: 'var(--border2)' },
      { label: 'الإجمالي', value: fmtMoney(tot), color: 'var(--text)', border: 'var(--border2)' },
      { label: 'مدفوع', value: fmtMoney(pd), color: 'var(--green)', border: 'var(--green-b)' },
      { label: 'متبقي', value: fmtMoney(rem), color: 'var(--amber)', border: 'var(--amber-b)' },
    ];
    if (lt > 0) chips.push({ label: 'متأخر', value: lt + ' صفقة', color: 'var(--red)', border: 'var(--red-b)' });
    if (totalPartner > 0) chips.push({ label: '🤝 الشريك', value: fmtMoney(totalPartner), color: 'var(--blue)', border: 'var(--blue-b)' });

    statsContainer.innerHTML = chips.map(c => `
<div class="stat-chip" style="border:1px solid ${c.border}">
  <span class="stat-chip-label" style="color:${c.color}">${c.label}</span>
  <span class="stat-chip-val" style="color:${c.color}">${c.value}</span>
</div>`).join('');
  } else {
    tabsBar.style.display = 'none';
    statsBar.style.display = 'none';
    sortBar.style.display = 'none';
  }

  const list = document.getElementById('personsList');
  const emptyState = document.getElementById('emptyState');
  const noResults = document.getElementById('noResults');
  if (persons.length === 0) {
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
    list.innerHTML = filtered.map(p => renderPersonBlock(p, persons.findIndex(x => x.id === p.id))).join('');
  }
}

// ========== القائمة الجانبية ==========
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (sidebar.classList.contains('open')) {
    closeSidebar();
  } else {
    sidebar.classList.add('open');
    overlay.classList.add('open');
  }
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

function toggleSection(id) {
  const el = document.getElementById(id);
  const arr = document.getElementById('arr-' + id);
  const isOpen = el.style.display !== 'none';
  document.querySelectorAll('.sidebar-menu').forEach(menu => { menu.style.display = 'none'; });
  document.querySelectorAll('[id^="arr-"] i').forEach(icon => { icon.style.transform = 'rotate(0deg)'; });
  if (!isOpen) {
    el.style.display = 'flex';
    if (arr) {
      const icon = arr.querySelector('i');
      if (icon) icon.style.transform = 'rotate(90deg)';
    }
  }
}

function openSettings() { showToast('الإعدادات — قريباً 🔜', 'info', 3000, '<i class="fa-solid fa-gear"></i>'); }
function changeLanguage() { showToast('تغيير اللغة — قريباً 🔜', 'info', 3000, '<i class="fa-solid fa-language"></i>'); }
function openAbout() { showToast('حول التطبيق — متتبع الأقساط v3.0 ⚡', 'info', 3000, '<i class="fa-solid fa-circle-info"></i>'); }

// ========== تصدير واستيراد ==========
function exportData() {
  if (!persons || persons.length === 0) {
    showToast('لا توجد بيانات للتصدير', 'error');
    return;
  }
  const dataStr = JSON.stringify(persons, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'installment-data.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('<i class="fa-solid fa-file-export"></i> تم تصدير البيانات بنجاح', 'success');
}

function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      try {
        const raw = JSON.parse(event.target.result);
        let data;
        if (Array.isArray(raw)) data = raw;
        else if (raw && Array.isArray(raw.data)) data = raw.data;
        else {
          showToast('الملف غير صالح ❌', 'error');
          return;
        }
        persons = data;
        render();
        persistData();
        showToast('<i class="fa-solid fa-file-import"></i> تم استيراد البيانات بنجاح', 'success');
      } catch (err) {
        showToast('خطأ في قراءة الملف ❌', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function createBackup() {
  if (!persons || persons.length === 0) {
    showToast('لا توجد بيانات للنسخ', 'error');
    return;
  }
  const backup = { date: new Date().toISOString(), data: JSON.parse(JSON.stringify(persons)) };
  const dataStr = JSON.stringify(backup, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const d = new Date();
  const dateStr = toLocalDateStr(d);
  const timeStr = `${String(d.getHours()).padStart(2, '0')}-${String(d.getMinutes()).padStart(2, '0')}`;
  a.download = `backup-${dateStr}-${timeStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('<i class="fa-solid fa-cloud-arrow-up"></i> تم تنزيل النسخة الاحتياطية', 'success');
}

// ========== تهيئة التاريخ ==========
(function initDateSelects() {
  const now = new Date();
  for (let i = 1; i <= 31; i++) {
    ['d_from_d', 'd_to_d'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.add(new Option(i, i));
    });
  }
  MN.forEach((m, i) => {
    ['d_from_m', 'd_to_m'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.add(new Option(m, i + 1));
    });
  });
  for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 5; y++) {
    ['d_from_y', 'd_to_y'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.add(new Option(y, y));
    });
  }
})();

// ========== لوحة التحكم ==========
function openDashboard() {
  const allDeals = persons.flatMap(p => p.deals || []);
  const totalDeals = allDeals.length;
  const totalAmount = allDeals.reduce((s, d) => s + dTotal(d), 0);
  const totalPaid = allDeals.reduce((s, d) => s + dPaid(d), 0);
  const remaining = totalAmount - totalPaid;
  const lateDeals = allDeals.filter(d => daysLate(d) > 0).length;
  const totalPartnerShare = allDeals.reduce((s, d) => s + calcPartnerShare(d), 0);
  const totalNetProfit = allDeals.reduce((s, d) => s + calcYourNetProfit(d), 0);
  const totalSadaqa = totalNetProfit * 0.01;

  const html = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--muted)"><i class="fa-solid fa-file-contract" style="margin-left:4px"></i>الصفقات</div>
        <div style="font-size:22px;font-weight:900;color:var(--text)">${totalDeals}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--muted)"><i class="fa-solid fa-sack-dollar" style="margin-left:4px"></i>الإجمالي</div>
        <div style="font-size:18px;font-weight:900;color:var(--text)">${fmtMoney(totalAmount)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--muted)"><i class="fa-solid fa-circle-check" style="margin-left:4px;color:var(--green)"></i>المدفوع</div>
        <div style="font-size:18px;font-weight:900;color:var(--green)">${fmtMoney(totalPaid)}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--muted)"><i class="fa-solid fa-coins" style="margin-left:4px"></i>المتبقي</div>
        <div style="font-size:18px;font-weight:900;color:var(--amber)">${fmtMoney(remaining)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--muted)"><i class="fa-solid fa-chart-line" style="margin-left:4px"></i>صافي ربحك</div>
        <div style="font-size:18px;font-weight:900;color:var(--green)">${fmtMoney(totalNetProfit)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center;cursor:pointer" onclick="openSadaqaDetails()">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-hand-holding-heart" style="margin-left:3px"></i>الصدقة (1%) <i class="fa-solid fa-arrow-left" style="font-size:9px"></i></div>
        <div style="font-size:18px;font-weight:900;color:var(--green)">${fmtMoney(totalSadaqa)}</div>
      </div>
    </div>
    ${totalPartnerShare > 0 ? `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
      <div style="background:var(--blue-l);border:1px solid var(--blue-b);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--blue)"><i class="fa-solid fa-handshake" style="margin-left:4px"></i>نصيب الشريك</div>
        <div style="font-size:18px;font-weight:900;color:var(--blue)">${fmtMoney(totalPartnerShare)}</div>
      </div>
      <div style="background:var(--green-l);border:1px solid var(--green-b);border-radius:12px;padding:14px;text-align:center">
        <div style="font-size:11px;color:var(--green)"><i class="fa-solid fa-briefcase" style="margin-left:4px"></i>صافي أرباحك</div>
        <div style="font-size:18px;font-weight:900;color:var(--green)">${fmtMoney(totalNetProfit)}</div>
      </div>
    </div>` : ''}
    ${lateDeals > 0 ? `
    <div style="background:var(--red-l);border:1px solid var(--red-b);border-radius:12px;padding:12px;text-align:center;color:var(--red);font-weight:700">
      <i class="fa-solid fa-triangle-exclamation" style="margin-left:4px"></i> يوجد ${lateDeals} صفقات متأخرة
    </div>` : ''}
  `;

  document.getElementById('dashboardContent').innerHTML = html;
  openModal('modalDashboard');
}

// ========== تفاصيل الصدقة ==========
function openSadaqaDetails() {
  closeModal('modalDashboard');
  let totalSadaqa = 0;
  let totalPaid = 0;
  let dealsList = '';
  const allPayments = [];

  persons.forEach(p => {
    (p.deals || []).forEach(d => {
      const dealSadaqaPayments = d.sadaqaPayments || [];
      dealSadaqaPayments.forEach(pmt => {
        allPayments.push({
          amount: Number(pmt.amount || 0),
          date: pmt.date,
          note: pmt.note,
          person: p.name || 'بدون اسم',
          deal: d.deviceName || 'بدون اسم',
          dealId: d.id,
        });
      });
      const netYourProfit = calcYourNetProfit(d);
      const sadaqa = Math.max(0, netYourProfit * 0.01);
      totalSadaqa += sadaqa;
      const paidForDeal = dealSadaqaPayments.reduce((s, pmt) => s + Number(pmt.amount || 0), 0);
      totalPaid += paidForDeal;
      const rem = Math.max(0, sadaqa - paidForDeal);
      dealsList += `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
          <div>
            <div style="font-weight:700;font-size:13px;color:var(--text)">${escapeHtml(d.deviceName || 'بدون اسم')}</div>
            <div style="font-size:10px;color:var(--muted)">${escapeHtml(p.name || 'بدون اسم')}</div>
          </div>
          <div style="text-align:left">
            ${rem > 0.005 ? `<span style="font-size:13px;font-weight:800;color:var(--red)">${fmtMoney(rem)}</span>` : `<span style="font-size:11px;color:var(--green)"><i class="fa-solid fa-circle-check"></i> مكتملة</span>`}
            <div style="font-size:9px;color:var(--muted)">من ${fmtMoney(sadaqa)}</div>
          </div>
        </div>`;
    });
  });

  const remaining = Math.max(0, totalSadaqa - totalPaid);
  const paymentsHtml = allPayments.length === 0
    ? '<div style="text-align:center;color:var(--muted);padding:10px;font-size:12px">لا توجد مدفوعات بعد</div>'
    : allPayments.map(pmt => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;font-size:11px;border-bottom:1px solid var(--border)">
        <span style="color:var(--sub)">${fmtDate(pmt.date)} · ${escapeHtml(pmt.deal)} (${escapeHtml(pmt.person)})${pmt.note ? ' · ' + escapeHtml(pmt.note) : ''}</span>
        <span style="color:var(--green);font-weight:700">${fmtMoney(pmt.amount)}</span>
      </div>`).join('');

  const html = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-hand-holding-heart" style="margin-left:3px"></i>إجمالي الصدقة</div>
        <div style="font-size:16px;font-weight:900;color:var(--green)">${fmtMoney(totalSadaqa)}</div>
        <div style="font-size:8px;color:var(--muted);margin-top:2px">1% من صافي ربحك</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-check" style="margin-left:3px;color:var(--green)"></i>مدفوعة</div>
        <div style="font-size:16px;font-weight:900;color:var(--green)">${fmtMoney(totalPaid)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-xmark" style="margin-left:3px;color:var(--red)"></i>متبقية</div>
        <div style="font-size:16px;font-weight:900;color:var(--red)">${fmtMoney(remaining)}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <input class="inp" type="number" id="sadaqaAmount" placeholder="المبلغ..." style="flex:1;padding:8px"/>
      <input class="inp" id="sadaqaNote" placeholder="ملاحظة (اختياري)..." style="flex:2;padding:8px"/>
      <button class="btn btn-sm" style="background:var(--green-l);border:1px solid var(--green-b);color:var(--green);white-space:nowrap" onclick="paySadaqa()"><i class="fa-solid fa-hand-holding-heart" style="margin-left:4px"></i>دفع</button>
    </div>
    <details style="margin-bottom:12px" open>
      <summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--sub);padding:8px 0"><i class="fa-solid fa-list-check" style="margin-left:4px"></i>المتبقي على كل صفقة</summary>
      <div style="max-height:200px;overflow-y:auto;margin-top:8px">${dealsList || '<div style="text-align:center;color:var(--muted);padding:10px">لا توجد صفقات</div>'}</div>
    </details>
    <details style="margin-bottom:12px">
      <summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--sub);padding:8px 0"><i class="fa-solid fa-receipt" style="margin-left:4px"></i>سجل المدفوعات</summary>
      <div style="max-height:200px;overflow-y:auto;margin-top:8px">${paymentsHtml}</div>
    </details>
  `;
  document.getElementById('sadaqaContent').innerHTML = html;
  openModal('modalSadaqa');
}

function paySadaqa() {
  const amount = Number(document.getElementById('sadaqaAmount')?.value);
  if (!amount || amount <= 0) {
    showToast('أدخل مبلغ صحيح', 'error');
    return;
  }
  let totalSadaqa = 0;
  let totalPaid = 0;
  persons.forEach(p => {
    (p.deals || []).forEach(d => {
      totalSadaqa += Math.max(0, calcYourNetProfit(d) * 0.01);
      totalPaid += (d.sadaqaPayments || []).reduce((s, pmt) => s + Number(pmt.amount || 0), 0);
    });
  });
  const remaining = Math.max(0, totalSadaqa - totalPaid);
  if (amount > remaining + 0.01) {
    showToast('المبلغ أكبر من المتبقي (' + fmtMoney(remaining) + ')', 'error');
    return;
  }
  let remainingAmount = amount;
  const note = document.getElementById('sadaqaNote')?.value?.trim() || '';
  const todayStr = toLocalDateStr(new Date());
  for (const p of persons) {
    for (const d of (p.deals || [])) {
      if (remainingAmount <= 0.001) break;
      const sadaqa = Math.max(0, calcYourNetProfit(d) * 0.01);
      const paidForDeal = (d.sadaqaPayments || []).reduce((s, pmt) => s + Number(pmt.amount || 0), 0);
      const remainingForDeal = sadaqa - paidForDeal;
      if (remainingForDeal > 0.001) {
        const payAmount = Math.min(remainingAmount, remainingForDeal);
        d.sadaqaPayments = d.sadaqaPayments || [];
        d.sadaqaPayments.push({ id: genId(), date: todayStr, amount: payAmount, note });
        remainingAmount -= payAmount;
      }
    }
    if (remainingAmount <= 0.001) break;
  }
  showToast(`<i class="fa-solid fa-hand-holding-heart"></i> تم توزيع ${fmtMoney(amount)} على الصفقات`, 'success');
  openSadaqaDetails();
  persistData();
}

// ========== المفضلة ==========
function toggleDealFavorite(did) {
  const deal = findDealById(did);
  if (!deal) return;
  deal.favorite = !deal.favorite;
  render();
  persistData();
  showToast(
    deal.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i> أضيف للمفضلة' : '<i class="fa-regular fa-star"></i> أزيل من المفضلة',
    'info'
  );
}

function togglePersonFavorite(pid) {
  const p = persons.find(x => x.id === pid);
  if (!p) return;
  p.favorite = !p.favorite;
  render();
  persistData();
  showToast(
    p.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i> أضيف الشخص للمفضلة' : '<i class="fa-regular fa-star"></i> أزيل الشخص من المفضلة',
    'info'
  );
}

function showFavorites() {
  showFavoritesFilter('all');
}

function updateFavCount() {
  let cnt = 0;
  persons.forEach(p => {
    if (p.favorite) cnt++;
    (p.deals || []).forEach(d => {
      if (!d.archived && d.favorite) cnt++;
    });
  });
  const el = document.getElementById('cnt-fav');
  if (el) el.textContent = cnt;
}

function showFavoritesFilter(type) {
  const filtered = [];
  persons.forEach(p => {
    const visibleDeals = (p.deals || []).filter(d => !d.archived);
    if (type === 'persons') {
      if (p.favorite) filtered.push({ ...p, deals: visibleDeals });
    } else if (type === 'deals') {
      const favDeals = visibleDeals.filter(d => d.favorite);
      if (favDeals.length > 0) filtered.push({ ...p, deals: favDeals });
    } else {
      if (p.favorite) {
        filtered.push({ ...p, deals: visibleDeals });
      } else {
        const favDeals = visibleDeals.filter(d => d.favorite);
        if (favDeals.length > 0) filtered.push({ ...p, deals: favDeals });
      }
    }
  });

  if (filtered.length === 0) {
    showToast('لا توجد عناصر في المفضلة', 'info');
    return;
  }

  document.getElementById('personsList').innerHTML =
    '<div style="text-align:center;margin-bottom:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
    '<button class="btn btn-ghost btn-sm" onclick="render()"><i class="fa-solid fa-house" style="margin-left:4px"></i>الرئيسية</button>' +
    '<button class="btn btn-ghost btn-sm' + (type === 'all' ? ' active' : '') + '" onclick="showFavoritesFilter(\'all\')"><i class="fa-solid fa-layer-group" style="margin-left:4px"></i>عرض الكل</button>' +
    '<button class="btn btn-ghost btn-sm' + (type === 'persons' ? ' active' : '') + '" onclick="showFavoritesFilter(\'persons\')"><i class="fa-solid fa-user" style="margin-left:4px"></i>الأشخاص</button>' +
    '<button class="btn btn-ghost btn-sm' + (type === 'deals' ? ' active' : '') + '" onclick="showFavoritesFilter(\'deals\')"><i class="fa-solid fa-file-contract" style="margin-left:4px"></i>الصفقات</button>' +
    '</div>' +
    filtered.map(p => renderPersonBlock(p, persons.findIndex(x => x.id === p.id))).join('');
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('noResults').style.display = 'none';
  setTimeout(() => {
    filtered.forEach(p => {
      const el = document.getElementById('content_' + p.id);
      if (el) el.style.display = 'block';
    });
  }, 100);
}

// ========== الوضع الليلي ==========
function applyDarkModeUI(isDark) {
  document.body.classList.toggle('dark-mode', isDark);
  const label = document.getElementById('darkModeLabel');
  if (label) label.textContent = isDark ? 'الوضع الفاتح' : 'الوضع الليلي';
  const iconEl = document.getElementById('btnDarkMode')?.querySelector('.item-icon');
  if (iconEl) iconEl.innerHTML = isDark ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
  const quickBtn = document.getElementById('quickDark');
  if (quickBtn) quickBtn.innerHTML = isDark ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
}

function toggleDarkMode() {
  const isDark = !document.body.classList.contains('dark-mode');
  applyDarkModeUI(isDark);
  try {
    localStorage.setItem('darkMode', String(isDark));
  } catch (e) {}
}

(function initDarkMode() {
  try {
    const saved = localStorage.getItem('darkMode') === 'true';
    applyDarkModeUI(saved);
  } catch (e) {}
})();

// ========== تنبيه الأقساط (مرة واحدة بعد تحميل البيانات) ==========
let alertTimer = null;
function showAlert(title, body) {
  const overlay = document.getElementById('alertOverlay');
  const bar = document.getElementById('alertBar');
  const line = document.getElementById('alertLine');
  const titleEl = document.getElementById('alertTitle');
  const bodyEl = document.getElementById('alertBody');
  if (!overlay || !bar) return;
  titleEl.textContent = title || 'تنبيه أقساط';
  bodyEl.innerHTML = body || '';
  line.style.transition = 'none';
  line.style.width = '0%';
  setTimeout(() => {
    line.style.transition = 'width 6s linear';
    line.style.width = '100%';
  }, 50);
  overlay.classList.add('show');
  bar.classList.add('show');
  clearTimeout(alertTimer);
  alertTimer = setTimeout(closeAlert, 6000);
}

function closeAlert() {
  clearTimeout(alertTimer);
  const bar = document.getElementById('alertBar');
  const overlay = document.getElementById('alertOverlay');
  if (bar) bar.classList.remove('show');
  if (overlay) overlay.classList.remove('show');
}

window.checkDueAlerts = function () {
  if (alertsCheckedThisSession || !persons || persons.length === 0) return;
  alertsCheckedThisSession = true;
  const today = parseLocalDate(new Date());
  const alerts = [];
  persons.forEach(p => {
    (p.deals || []).forEach(d => {
      if (d.archived || isDone(d) || !d.dateTo) return;
      const to = parseLocalDate(d.dateTo);
      if (!to) return;
      const daysLeft = Math.round((to - today) / 86400000);
      if (daysLeft >= 0 && daysLeft <= 3) {
        const rem = fmtMoney(Math.max(0, dTotal(d) - dPaid(d)));
        const dueText = daysLeft === 0
          ? 'يستحق اليوم'
          : daysLeft === 1
            ? 'باقي يوم واحد'
            : `باقي ${daysLeft} أيام`;
        const waAction = d.phone
          ? ` <button class="btn btn-whatsapp btn-sm" style="padding:2px 8px;font-size:11px;margin-right:6px" onclick="event.stopPropagation(); shareWhatsAppById('${escapeJsArg(p.id)}','${escapeJsArg(d.id)}')"><i class="fa-brands fa-whatsapp"></i> تذكير</button>`
          : '';
        alerts.push(`<b>${escapeHtml(d.deviceName || 'جهاز')}</b> · ${escapeHtml(p.name || '')}<br>⏳ ${dueText} · المتبقي: ${rem}${waAction}`);
      }
    });
  });
  if (alerts.length > 0) {
    showAlert('تذكير بالأقساط القريبة', alerts.join('<br><br>'));
  }
};

// ========== Offline / Online Support ==========
window.addEventListener('online', () => {
  if (window._syncData) window._syncData();
  showToast('🌐 تم الاتصال بالإنترنت - جاري المزامنة', 'success', 2000, '<i class="fa-solid fa-cloud-arrow-up"></i>');
});

window.addEventListener('offline', () => {
  showToast('⚠️ أنت الآن بدون اتصال - التعديلات ستحفظ محلياً', 'error', 3000, '<i class="fa-solid fa-cloud-bolt"></i>');
});

// ========== مشاركة واتساب ==========
function shareWhatsAppById(pid, did) {
  const p = persons.find(x => x.id === pid);
  const d = p ? (p.deals || []).find(x => x.id === did) : null;
  if (!p || !d) return;
  const rem = fmtMoney(Math.max(0, dTotal(d) - dPaid(d)));
  shareWhatsApp(d.phone, p.name || 'العميل', d.deviceName || 'الجهاز', rem);
}

function shareWhatsApp(phone, name, device, remaining) {
  const cleanPhone = String(phone || '').replace(/[^\d]/g, '');
  if (!cleanPhone) {
    showToast('الرجاء إضافة رقم العميل أولاً', 'error');
    return;
  }
  const msg = `مرحباً ${name}،\n\nباقي على قسط جهاز ${device} مبلغ ${remaining}.\n\nيرجى الدفع في أقرب وقت ممكن. شكراً لك.`;
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

// ========== عرض أولي ==========
render();
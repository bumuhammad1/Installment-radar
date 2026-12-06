'use strict';

// ========== إعدادات Firebase (تعمل مباشرة من المتصفح لموقع ثابت بدون خادم) ==========
const firebaseConfig = {
  apiKey: "AIzaSyD3rWogPgBnLdvkoG7cgYHYvPXuGSi_Kaw",
  authDomain: "installment-radar.firebaseapp.com",
  projectId: "installment-radar",
  storageBucket: "installment-radar.firebasestorage.app",
  messagingSenderId: "463849927907",
  appId: "1:463849927907:web:03e77f41c13cf256b101d6",
  measurementId: "G-WKQ7RCFVLW"
};
window.firebaseConfig = firebaseConfig;

// ========== المتغيرات العامة ==========
let persons   = [];
let activityLog = [];
let activeTab = 'all';
let searchQ   = '';
let activeSort= 'newest';
let ctx       = {};
let openPersons = new Set();
let openDetails = new Set();
let periodFilter = 'all';
let tagFilter = 'all';
let appSettings = loadSettings();

// ========== لوحة الألوان المتوازنة ==========
const PALETTE = ['#18181b','#3f3f46','#52525b','#27272a','#18181b','#3f3f46','#18181b'];

// ========== أسماء الشهور بالعربية ==========
const MN = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

// ========== دوال التنسيق ==========
function loadSettings() {
  try {
    return { reminderEnabled: true, reminderDays: 3, browserNotifications: false, darkMode: false, privacyMode: false, arabicNumerals: false, ...(JSON.parse(localStorage.getItem('installmentSettings') || '{}')) };
  } catch (error) {
    console.error('تعذر تحميل التفضيلات المحلية:', error);
    return { reminderEnabled: true, reminderDays: 3, browserNotifications: false, darkMode: false, privacyMode: false, arabicNumerals: false };
  }
}
const numberLocale = () => appSettings.arabicNumerals ? 'ar-QA' : 'en-US';
const fmtMoney = n => Number(n||0).toLocaleString(numberLocale(),{minimumFractionDigits:2,maximumFractionDigits:2}) + ' ر.ق';
const fmtNum   = n => Number(n||0).toLocaleString(numberLocale());
const fmtPct   = n => Number(n||0).toLocaleString(numberLocale(),{minimumFractionDigits:0,maximumFractionDigits:1}) + '%';
const fmtDealsCount = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return 'لا توجد صفقات';
  if (count === 1) return 'صفقة واحدة';
  if (count === 2) return 'صفقتان';
  if (mod >= 3 && mod <= 10) return `${fmtNum(count)} صفقات`;
  return `${fmtNum(count)} صفقة`;
};
const fmtDealsDeleteText = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return 'لا توجد صفقات لهذا العميل';
  if (count === 1) return 'سيتم حذف صفقة واحدة نهائياً';
  if (count === 2) return 'سيتم حذف صفقتين نهائياً';
  if (mod >= 3 && mod <= 10) return `سيتم حذف ${fmtNum(count)} صفقات نهائياً`;
  return `سيتم حذف ${fmtNum(count)} صفقة نهائياً`;
};
const fmtClientsCount = n => {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const mod = count % 100;
  if (count === 0) return `${fmtNum(0)} عميل`;
  if (count === 1) return 'عميل واحد';
  if (count === 2) return 'عميلان';
  if (mod >= 3 && mod <= 10) return `${fmtNum(count)} عملاء`;
  return `${fmtNum(count)} عميل`;
};
const fmtDate  = s => {
  if(!s) return '—';
  const parts = String(s).split('-').map(Number);
  const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(s);
  if(Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(appSettings.arabicNumerals ? 'ar-QA' : 'ar', { day:'numeric', month:'long', year:'numeric' }).format(d);
};
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const jsArg = value => escapeHTML(JSON.stringify(String(value??'')).replace(/</g,'\\u003c'));
const todayISO = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
};
const parseISODate = value => {
  if(!value) return null;
  const [year, month, day] = String(value).split('-').map(Number);
  if(!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) || date.getFullYear()!==year || date.getMonth()!==month-1 || date.getDate()!==day ? null : date;
};

// ========== دوال مساعدة للصفقات ==========
const round2 = n => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const genId  = () => crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substr(2,9)+Date.now().toString(36);
const dTotal = d => round2(((Number(d.devicePrice)||0)+(Number(d.profit)||0)) * (Number(d.deviceCount)||1));
const dPaid  = d => round2((d.payments||[]).reduce((s,p)=>s+(Number(p.amount)||0),0));
const isDone = d => dPaid(d) + 0.005 >= dTotal(d);
const isFullyDone = d => {
  if(!isDone(d) || !d.dateTo) return false;
  const endDate = parseISODate(d.dateTo);
  if(!endDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today >= endDate;
};

function findDealById(id) {
  for (let p of persons) {
    const deal = (p.deals||[]).find(d => d.id === id);
    if (deal) return deal;
  }
  return null;
}

const utcDayNum = date => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

function daysLate(d) {
  if(!d.dateTo) return 0;
  if(isDone(d)) return 0;
  const endDate = parseISODate(d.dateTo);
  if(!endDate) return 0;
  const today = new Date();
  const startDate = parseISODate(d.dateFrom);
  if(startDate && utcDayNum(today) < utcDayNum(startDate)) return 0;
  const diff = utcDayNum(today) - utcDayNum(endDate);
  return diff>0?diff:0;
}

function isDueWithinDays(deal, days) {
  const due = parseISODate(deal.dateTo);
  if(!due || isDone(deal)) return false;
  const delta = utcDayNum(due) - utcDayNum(new Date());
  return delta >= 0 && delta <= days;
}

function calcPartnerShare(d) {
  const profit = Number(d.profit || 0) * Number(d.deviceCount || 1);
  const capital = Number(d.devicePrice || 0) * Number(d.deviceCount || 1);
  return Math.min(Math.max(0, calcPartnerProfitShares(normalizePartners(d), profit, capital)
    .reduce((sum, item) => sum + item.share, 0)), Math.max(0, profit));
}

function calcPartnerProfitShares(partners, profit, capital) {
  return partners.map(partner => {
    let share = 0;
    const contribution= Math.max(0,Number(partner.paid||0));
    const value=Math.max(0,Number(partner.value||0));
    if(partner.type === 'half') share = profit / 2;
    else if(partner.type === 'amount') share = Math.min(value, profit);
    else if(partner.type === 'percent') share = profit * (value / 100);
    else if(partner.type === 'capital' && capital > 0) share = profit * (contribution / capital);
    return { partner, share };
  });
}

function allocatePartnerProfitShares(partners, profit, capital) {
  const shares=calcPartnerProfitShares(partners,profit,capital);
  const total=shares.reduce((sum,item)=>sum+item.share,0);
  const available=Math.max(0,profit);
  return total>available&&total>0
    ? shares.map(item=>({...item,share:item.share*available/total}))
    : shares;
}

function normalizePartners(d) {
  if(Array.isArray(d?.partners)) {
    const partners = d.partners.map(partner => ({
      name: String(partner.name || '').trim(),
      type: partner.type || 'percent',
      value: Number(partner.value || 0),
      paid: Number(partner.paid || 0)
    })).filter(partner => partner.name || partner.type === 'percent' || partner.type === 'half');
    if(partners.length > 0) return partners;
  }
  if(d?.hasPartner) {
    return [{
      name: String(d.partnerName || '').trim(),
      type: d.partnerType || 'amount',
      value: Number(d.partnerValue || 0),
      paid: Number(d.partnerPaid || 0)
    }];
  }
  return [];
}

function calcYourNetProfit(d) {
  const profitAll = Number(d.profit || 0) * Number(d.deviceCount || 1);
  const partnerShare = calcPartnerShare(d);
  return profitAll - partnerShare;
}

function calcYourCapital(d) {
  const capital = Number(d.devicePrice || 0) * Number(d.deviceCount || 1);
  const partnerCapital = normalizePartners(d).reduce((sum, partner) => sum + Math.max(0, partner.paid), 0);
  return Math.max(0, capital - partnerCapital);
}

function calcYourExpectedReceivable(d) {
  return calcYourCapital(d) + calcYourNetProfit(d);
}

function calcSadaqaAmount(deal) {
  return round2(Math.max(0, calcYourNetProfit(deal) * 0.01));
}

function calcSadaqaPaid(deal) {
  return round2((deal.sadaqaPayments || []).reduce((sum, payment) => sum + Math.max(0, Number(payment.amount) || 0), 0));
}

function calcSadaqaRemaining(deal) {
  return Math.max(0, round2(calcSadaqaAmount(deal) - calcSadaqaPaid(deal)));
}

function monthsBetween(from, to) {
  if(!from||!to) return 1;
  const a=parseISODate(from)||new Date(from), b=parseISODate(to)||new Date(to);
  if(Number.isNaN(a.getTime())||Number.isNaN(b.getTime())) return 1;
  return Math.max(1,(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth());
}

// ========== دوال العرض ==========
function showToast(msg, type = 'success', duration = 2300, customIcon = null, undoFn = null) {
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
  const iconHtml = customIcon && String(customIcon).includes('<i ')
    ? customIcon
    : `<i class="${icons[safeType]}"></i>`;
  const undoBtnHtml = typeof undoFn === 'function'
    ? `<button type="button" class="toast-undo-btn"><i class="fa-solid fa-rotate-left"></i> تراجع</button>`
    : '';
  const el = document.createElement('div');
  el.className = `toast toast-${safeType}`;
  el.innerHTML = `<div class="toast-top-row"><span class="toast-icon">${iconHtml}</span><span class="toast-text">${msg}</span>${undoBtnHtml}<button class="toast-close-btn" aria-label="إغلاق الإشعار"><i class="fa-solid fa-xmark"></i></button></div><div class="toast-progress"></div>`;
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

function showConfirm(msg, sub, onConfirm, confirmLabel = 'حذف') {
  document.getElementById('confirmMsg').textContent = msg;
  document.getElementById('confirmSub').textContent = sub || 'هذا الإجراء لا يمكن التراجع عنه';
  const btn = document.getElementById('confirmBtn');
  btn.innerHTML = confirmLabel === 'استبدال'
    ? '<i class="fa-solid fa-rotate"></i> استبدال'
    : `<i class="fa-solid fa-trash"></i> ${escapeHTML(confirmLabel)}`;
  btn.onclick = () => { closeModal('modalConfirm'); onConfirm(); };
  openModal('modalConfirm');
}

let lastFocusedElement=null;
function isTouchViewport(){
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 768);
}
function resetSheetTransform(modal){
  if(!modal)return;
  modal.style.backgroundColor='';
  const box=modal.querySelector('.modal-box');
  if(box){
    box.style.transform='';
    box.style.opacity='';
    box.style.transition='';
    box.style.animation='';
  }
}
function syncModalBodyLock(){
  const anyOpen=Boolean(document.querySelector('.modal-overlay.open'));
  document.body.classList.toggle('modal-open',anyOpen);
}
function openModal(id){
  const modal=document.getElementById(id);
  if(!modal)return;
  lastFocusedElement=document.activeElement;
  resetSheetTransform(modal);
  modal.classList.add('open');
  syncModalBodyLock();
  const box=modal.querySelector('.modal-box');
  if(box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex','-1');
  setTimeout(()=>{
    if(isTouchViewport()){
      box?.focus({preventScroll:true});
    }else{
      modal.querySelector('input:not([type="hidden"]),select,textarea,button')?.focus({preventScroll:true});
    }
  },0);
}
function closeModal(id){
  const modal=document.getElementById(id);
  if(!modal)return;
  modal.classList.remove('open');
  resetSheetTransform(modal);
  syncModalBodyLock();
  if(!isTouchViewport() && lastFocusedElement?.isConnected){
    lastFocusedElement.focus({preventScroll:true});
  }
}
document.querySelectorAll('.modal-overlay').forEach(el => el.addEventListener('click', e => { if(e.target===el) closeModal(el.id); }));

(function initBottomSheetSwipeDismiss(){
  const hasScrolledChild=(target, root)=>{
    let node=target;
    while(node && node!==root){
      if(node.scrollHeight > node.clientHeight + 2 && node.scrollTop > 0) return true;
      node=node.parentElement;
    }
    return false;
  };
  document.querySelectorAll('.modal-overlay').forEach(overlay=>{
    if(overlay.id==='modalConfirm' || overlay.id==='modalLogout') return;
    const box=overlay.querySelector('.modal-box');
    if(!box) return;
    let startY=0, startX=0, startTime=0, currentY=0, canDrag=false, isDragging=false, inTopZone=false;
    box.addEventListener('touchstart', e=>{
      if(!overlay.classList.contains('open') || e.touches.length!==1) return;
      if(e.target.closest('input, textarea, select, option')) { canDrag=false; return; }
      const t=e.touches[0];
      const rect=box.getBoundingClientRect();
      startY=t.clientY;
      startX=t.clientX;
      startTime=Date.now();
      currentY=0;
      isDragging=false;
      inTopZone=(t.clientY - rect.top <= 58) || Boolean(e.target.closest('.modal-head'));
      canDrag=inTopZone || (box.scrollTop <= 0 && !hasScrolledChild(e.target, box));
    }, {passive:true});
    box.addEventListener('touchmove', e=>{
      if(!canDrag || e.touches.length!==1) return;
      const t=e.touches[0];
      const dy=t.clientY - startY;
      const dx=t.clientX - startX;
      if(!isDragging){
        if(dy > 8 && Math.abs(dy) > Math.abs(dx)){
          if(!inTopZone && (box.scrollTop > 0 || hasScrolledChild(e.target, box))){
            canDrag=false;
            return;
          }
          isDragging=true;
          box.style.animation='none';
          box.style.transition='none';
        }else if(dy < -6 || Math.abs(dx) > 12){
          canDrag=false;
          return;
        }else{
          return;
        }
      }
      if(e.cancelable) e.preventDefault();
      currentY=Math.max(0, dy);
      box.style.transform=`translateY(${currentY}px)`;
      const fade=Math.min(1, currentY / 320);
      overlay.style.backgroundColor=`rgba(15,23,42,${(0.54 * (1 - fade * 0.65)).toFixed(3)})`;
    }, {passive:false});
    const finishDrag=()=>{
      if(!isDragging){ canDrag=false; return; }
      const dt=Math.max(1, Date.now() - startTime);
      const velocity=currentY / dt;
      const shouldClose=currentY > 95 || (currentY > 36 && velocity > 0.42);
      isDragging=false;
      canDrag=false;
      if(shouldClose){
        box.style.transition='transform .2s ease-out, opacity .2s ease-out';
        box.style.transform='translateY(100%)';
        box.style.opacity='0';
        overlay.style.backgroundColor='rgba(15,23,42,0)';
        setTimeout(()=>{
          if(overlay.classList.contains('open')) closeModal(overlay.id);
          else resetSheetTransform(overlay);
        }, 190);
      }else{
        box.style.transition='transform .24s cubic-bezier(0.16, 1, 0.3, 1)';
        box.style.transform='translateY(0)';
        overlay.style.backgroundColor='';
        setTimeout(()=>{
          box.style.transition='';
          if(!isDragging) box.style.transform='';
        }, 250);
      }
    };
    box.addEventListener('touchend', finishDrag, {passive:true});
    box.addEventListener('touchcancel', finishDrag, {passive:true});
  });
})();

// ========== الترتيب والتبويب ==========
function syncSortBarScrollState() {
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
document.getElementById('sortBar')?.addEventListener('scroll', syncSortBarScrollState, { passive: true });
window.addEventListener('resize', syncSortBarScrollState, { passive: true });
function setSort(s) {
  activeSort = s;
  document.querySelectorAll('.sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort===s));
  document.querySelector(`.sort-btn[data-sort="${s}"]`)?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  render();
}
function sortDeals(deals) {
  const arr = [...deals];
  const dateMs = s => parseISODate(s)?.getTime() || 0;
  if(activeSort === 'newest')    return arr.sort((a,b)=>dateMs(b.dateFrom)-dateMs(a.dateFrom));
  if(activeSort === 'oldest')    return arr.sort((a,b)=>dateMs(a.dateFrom)-dateMs(b.dateFrom));
  if(activeSort === 'late')      return arr.sort((a,b)=>daysLate(b)-daysLate(a));
  if(activeSort === 'remaining') return arr.sort((a,b)=>Math.max(0,dTotal(b)-dPaid(b))-Math.max(0,dTotal(a)-dPaid(a)));
  if(activeSort === 'progress')  return arr.sort((a,b)=>{ const pa=dTotal(a)>0?dPaid(a)/dTotal(a):0; const pb=dTotal(b)>0?dPaid(b)/dTotal(b):0; return pb-pa; });
  return arr;
}

function setTab(t) { activeTab = t; document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active', el.dataset.t===t)); render(); }
function onSearch(v) { searchQ = v; document.getElementById('searchClear').style.display = v ? 'flex':'none'; render(); }
function clearSearch() { searchQ = ''; document.getElementById('searchInput').value = ''; document.getElementById('searchClear').style.display = 'none'; render(); }
function setPeriodFilter(value) { periodFilter = value; render(); }
function setTagFilter(value) { tagFilter = value; render(); }
function refreshTagFilter(){
  const select=document.getElementById('tagFilter');
  if(!select)return;
  const tags=[...new Set(persons.flatMap(person=>(person.deals||[]).filter(deal=>!deal.archived).flatMap(deal=>Array.isArray(deal.tags)?deal.tags:[])))].sort((a,b)=>a.localeCompare(b,'ar'));
  if(tagFilter!=='all'&&!tags.includes(tagFilter))tagFilter='all';
  select.innerHTML='<option value="all">كل التصنيفات</option>'+tags.map(tag=>`<option value="${escapeHTML(tag)}" ${tag===tagFilter?'selected':''}>${escapeHTML(tag)}</option>`).join('');
  select.value=tagFilter;
}

function getFiltered() {
  const q = searchQ.trim().toLocaleLowerCase('ar');
  const hasDealFilters = activeTab !== 'all' || periodFilter !== 'all' || tagFilter !== 'all';
  return persons.map(p => {
    let deals = sortDeals((p.deals||[]).filter(d => !d.archived));
    if(activeTab==='late')   deals = deals.filter(d=>daysLate(d)>0);
    else if(activeTab==='active') deals = deals.filter(d=>!isDone(d)&&daysLate(d)===0);
    else if(activeTab==='done')   deals = deals.filter(d=>isDone(d));
    else if(activeTab==='upcoming') deals = deals.filter(d=>isDueWithinDays(d, 30));
    if(periodFilter==='upcoming30') deals = deals.filter(d=>isDueWithinDays(d, 30));
    else if(periodFilter==='overdue') deals = deals.filter(d=>daysLate(d)>0);
    else if(periodFilter==='month') {
      const now = new Date();
      deals = deals.filter(d => {
        const due = parseISODate(d.dateTo);
        return due && due.getFullYear()===now.getFullYear() && due.getMonth()===now.getMonth();
      });
    }
    if(tagFilter!=='all')deals=deals.filter(deal=>(deal.tags||[]).includes(tagFilter));
    const nameMatch = p.name.toLocaleLowerCase('ar').includes(q);
    const dealMatch = deals.filter(d => [d.deviceName, d.phone, d.notes, ...normalizePartners(d).map(partner => partner.name), ...(d.tags||[])].some(value => String(value||'').toLocaleLowerCase('ar').includes(q)));
    if(q) { if(nameMatch) { if(hasDealFilters && deals.length === 0) return null; return {...p, deals}; } else { if(dealMatch.length === 0) return null; return {...p, deals: dealMatch}; } }
    if(hasDealFilters && deals.length === 0) return null;
    return {...p, deals};
  }).filter(Boolean);
}

function countTab(t) {
  let n = 0;
  persons.forEach(p=>(p.deals||[]).forEach(d=>{
    if(d.archived) return;
    if(t==='all') n++;
    else if(t==='late'   && daysLate(d)>0)  n++;
    else if(t==='active' && !isDone(d) && daysLate(d)===0) n++;
    else if(t==='done'   && isDone(d)) n++;
    else if(t==='upcoming' && isDueWithinDays(d, 30)) n++;
  }));
  return n;
}

// ========== إدارة الأشخاص ==========
function openAddPerson() { ctx = { personMode: 'add' }; document.getElementById('personModalTitle').innerHTML = '<i class="fa-solid fa-user-plus"></i> إضافة شخص جديد'; document.getElementById('newPersonName').value = ''; openModal('modalPerson'); if(!isTouchViewport()) setTimeout(()=>document.getElementById('newPersonName').focus(),80); }
function openEditPerson(pid) { const p = persons.find(x=>x.id===pid); ctx = { personMode: 'edit', pid }; document.getElementById('personModalTitle').innerHTML = '<i class="fa-solid fa-user-pen"></i> تعديل اسم الشخص'; document.getElementById('newPersonName').value = p.name; openModal('modalPerson'); if(!isTouchViewport()) setTimeout(()=>document.getElementById('newPersonName').focus(),80); }

function savePersonModal() {
  const name = document.getElementById('newPersonName').value.trim();
  if(!name) { showToast('أدخل اسمًا صحيحًا قبل الحفظ', 'error'); document.getElementById('newPersonName').focus(); return; }
  if(ctx.personMode === 'edit') { persons.find(x=>x.id===ctx.pid).name = name; showToast('تم تعديل الاسم بنجاح', 'success', 3000, '<i class="fa-solid fa-user-pen"></i>'); }
  else { persons.push({id:genId(), name, deals:[]}); showToast('تمت إضافة الشخص بنجاح', 'success', 3000, '<i class="fa-solid fa-user-plus"></i>'); }
  recordActivity(ctx.personMode === 'edit' ? 'تعديل بيانات شخص' : 'إضافة شخص',name);
  closeModal('modalPerson'); render();
}

function deletePerson(pid) {
  const personIdx = persons.findIndex(x=>x.id===pid);
  const p = personIdx >= 0 ? persons[personIdx] : null;
  if(!p)return;
  const backupPerson = JSON.parse(JSON.stringify(p));
  const wasPersonOpen = openPersons.has(pid);
  const backupOpenDetails = (p.deals || []).map(d => d.id).filter(id => openDetails.has(id));
  showConfirm(`حذف "${p.name}" وجميع صفقاته؟`, fmtDealsDeleteText((p.deals||[]).length), () => {
    recordActivity('حذف شخص وصفقاته', p.name);
    persons = persons.filter(x=>x.id!==pid);
    openPersons.delete(pid);
    backupOpenDetails.forEach(id => openDetails.delete(id));
    showToast('تم حذف الشخص وصفقاته', 'error', 5000, '<i class="fa-solid fa-user-slash"></i>', () => {
      if (!persons.some(x => x.id === backupPerson.id)) {
        persons.splice(Math.min(personIdx, persons.length), 0, JSON.parse(JSON.stringify(backupPerson)));
      }
      if (wasPersonOpen) openPersons.add(pid);
      backupOpenDetails.forEach(id => openDetails.add(id));
      recordActivity('تراجع عن حذف شخص وصفقاته', backupPerson.name);
      render();
      showToast('تم التراجع واستعادة الشخص وصفقاته', 'info');
    });
    render();
  });
}
function deleteDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const dealIdx = p?.deals ? p.deals.findIndex(x => x.id === did) : -1;
  const deal = dealIdx >= 0 ? p.deals[dealIdx] : null;
  if(!p || !deal)return;
  const name = deal.deviceName || 'بدون اسم';
  const backupDeal = JSON.parse(JSON.stringify(deal));
  const wasPersonOpen = openPersons.has(pid);
  const wasDealOpen = openDetails.has(did);
  showConfirm(`حذف صفقة "${name}"؟`, `سيتم حذف الصفقة وكل دفعاتها نهائياً`, () => {
    recordActivity('حذف صفقة',`${p.name} · ${name}`);
    p.deals = p.deals.filter(x => x.id !== did);
    openDetails.delete(did);
    showToast('تم حذف الصفقة', 'error', 5000, '<i class="fa-solid fa-file-circle-xmark"></i>', () => {
      const targetPerson = persons.find(x => x.id === pid);
      if (!targetPerson) {
        showToast('تعذر استعادة الصفقة لأن العميل غير موجود', 'error');
        return;
      }
      targetPerson.deals = targetPerson.deals || [];
      if (!targetPerson.deals.some(x => x.id === backupDeal.id)) {
        targetPerson.deals.splice(Math.min(dealIdx, targetPerson.deals.length), 0, JSON.parse(JSON.stringify(backupDeal)));
      }
      if (wasPersonOpen) openPersons.add(pid);
      if (wasDealOpen) openDetails.add(did);
      recordActivity('تراجع عن حذف صفقة', `${targetPerson.name} · ${name}`);
      render();
      showToast('تم التراجع واستعادة الصفقة', 'info');
    });
    render();
  });
}

function archiveDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const deal = p?.deals?.find(x => x.id === did);
  if(!deal) return;
  deal.archived = true;
  recordActivity('أرشفة صفقة', `${p.name} · ${deal.deviceName||'بدون اسم'}`);
  showToast('تمت أرشفة الصفقة', 'success', 5000, '<i class="fa-solid fa-box-archive"></i>', () => {
    deal.archived = false;
    recordActivity('تراجع عن أرشفة صفقة', `${p.name} · ${deal.deviceName||'بدون اسم'}`);
    render();
    showToast('تم التراجع واستعادة الصفقة', 'info');
  });
  render();
}
function unarchiveDeal(pid, did) {
  const p = persons.find(x => x.id === pid);
  const deal = p?.deals?.find(x => x.id === did);
  if(!deal) return;
  deal.archived = false;
  recordActivity('استعادة صفقة', `${p.name} · ${deal.deviceName||'بدون اسم'}`);
  showToast('تمت استعادة الصفقة', 'success', 5000, '<i class="fa-solid fa-box-open"></i>', () => {
    deal.archived = true;
    recordActivity('تراجع عن استعادة صفقة', `${p.name} · ${deal.deviceName||'بدون اسم'}`);
    render();
    showToast('تم التراجع وإعادة الصفقة للأرشيف', 'info');
  });
  render();
}
function unarchiveDealFromModal(pid, did) { unarchiveDeal(pid, did); openArchive(); }

function openArchive() {
  const archived = persons.flatMap(p => (p.deals||[]).filter(d => d.archived).map(d => ({...d, personName: p.name || 'بدون اسم', _pid: p.id})));
  const html = archived.length === 0
    ? `<div class="empty-box"><i class="fa-solid fa-box-open empty-icon"></i><div class="empty-title">لا توجد صفقات مؤرشفة</div></div>`
    : archived.map(d => `<div class="report-row"><div><strong>${escapeHTML(d.deviceName || 'بدون اسم')}</strong><div>${escapeHTML(d.personName)} · ${fmtDate(d.dateFrom)} ← ${fmtDate(d.dateTo)}</div><div class="money-mask">${fmtMoney(dTotal(d))}</div></div><button class="btn btn-ghost btn-sm" onclick="unarchiveDealFromModal('${escapeHTML(d._pid)}','${escapeHTML(d.id)}')"><i class="fa-solid fa-box-open"></i> استعادة</button></div>`).join('');
  const archiveList = document.getElementById('archiveList');
  if(archiveList) { archiveList.innerHTML = html; syncPrivacyMasks(archiveList); }
  openModal('modalArchive');
}

function togglePerson(pid) {
  const el = document.getElementById(`content_${pid}`);
  const head = el?.previousElementSibling;
  if(!el) return;
  const prevTop = head ? head.getBoundingClientRect().top : null;
  const isCurrentlyOpen = el.style.display !== 'none';
  openPersons.clear();
  document.querySelectorAll('[id^="content_"]').forEach(div => { div.style.display = 'none'; });
  document.querySelectorAll('.person-head-clean[role="button"], .person-head[role="button"]').forEach(item => item.setAttribute('aria-expanded', 'false'));
  if(!isCurrentlyOpen) {
    openPersons.add(pid);
    el.style.display = 'block';
    if(head && prevTop !== null) {
      const delta = head.getBoundingClientRect().top - prevTop;
      if(Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'auto' });
    }
  }
  if(head) head.setAttribute('aria-expanded', String(!isCurrentlyOpen));
}

// ========== إدارة الصفقات ==========
function refreshPartnerNameSuggestions() {
  const list = document.getElementById('partnerNameSuggestions');
  if(!list) return;
  const names = [...new Set(persons.flatMap(person => (person.deals || []).flatMap(deal => normalizePartners(deal).map(partner => partner.name).filter(Boolean))))]
    .sort((a, b) => a.localeCompare(b, 'ar'));
  list.innerHTML = names.map(name => `<option value="${escapeHTML(name)}"></option>`).join('');
}

function syncDurationPresetUI() {
  const months = Number(document.getElementById('d_months')?.value || 0);
  document.querySelectorAll('#modalDeal .preset-chip').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.months) === months);
  });
}

window.setDealDurationPreset = function(months) {
  const el = document.getElementById('d_months');
  if(!el) return;
  el.value = String(months);
  autoSetEndDate();
  syncDurationPresetUI();
  previewDeal();
};

window.setDealStartToday = function() {
  setDateSelects('d_from', new Date());
  autoSetEndDate();
  previewDeal();
};

window.fillRemainingPartnerCapital = function(button) {
  const row = button.closest('[data-partner-row]');
  if(!row) return;
  const paidInput = row.querySelector('.partner-paid');
  if(!paidInput) return;
  const cnt = Math.max(1, Number(document.getElementById('d_count')?.value || 1));
  const priceAll = Number(document.getElementById('d_price')?.value || 0) * cnt;
  const otherPaid = [...document.querySelectorAll('#partnerRows [data-partner-row]')]
    .filter(item => item !== row)
    .reduce((sum, item) => sum + Number(item.querySelector('.partner-paid')?.value || 0), 0);
  const remaining = Math.max(0, round2(priceAll - otherPaid));
  paidInput.value = remaining > 0 ? remaining.toFixed(2) : '0';
  previewDeal();
};

function partnerRowTemplate(partner = {}, index = 0) {
  const type = partner.type || 'capital';
  const value = partner.value !== undefined && partner.value !== null && partner.value !== '' && Number(partner.value) > 0 ? Number(partner.value) : '';
  const paid = partner.paid !== undefined && partner.paid !== null && partner.paid !== '' && Number(partner.paid) > 0 ? Number(partner.paid) : '';
  return `
    <div class="partner-form-card" data-partner-row>
      <div class="partner-form-card-head">
        <span class="partner-num-badge"><i class="fa-solid fa-user-tie"></i><span class="partner-row-title">شريك ${index + 1}</span></span>
        <button type="button" class="partner-del-btn" onclick="removePartnerRow(this)">
          <i class="fa-solid fa-trash"></i> حذف
        </button>
      </div>
      <div class="field">
        <div class="field-lbl-row"><span class="field-lbl"><i class="fa-solid fa-user"></i>اسم الشريك</span></div>
        <input class="inp partner-name" list="partnerNameSuggestions" placeholder="اكتب اسم الشريك أو اختر من القائمة..." value="${escapeHTML(partner.name || '')}"/>
      </div>
      <div class="field-row">
        <div class="field">
          <div class="field-lbl-row"><span class="field-lbl"><i class="fa-solid fa-sliders"></i>نوع الحصة</span></div>
          <select class="inp partner-type" onchange="togglePartnerRowValue(this); previewDeal()" style="appearance:menulist">
            <option value="capital" ${type === 'capital' ? 'selected' : ''}>حسب رأس المال</option>
            <option value="percent" ${type === 'percent' ? 'selected' : ''}>نسبة ربح يدوية</option>
            <option value="amount" ${type === 'amount' ? 'selected' : ''}>مبلغ ربح ثابت</option>
            <option value="half" ${type === 'half' ? 'selected' : ''}>نصف الربح</option>
          </select>
        </div>
        <div class="field partner-value-field" ${type === 'half' || type === 'capital' ? 'style="display:none"' : ''}>
          <div class="field-lbl-row"><span class="field-lbl partner-value-label">${type === 'percent' ? 'النسبة (%)' : 'المبلغ (ر.ق)'}</span></div>
          <input class="inp partner-value" type="number" min="0" step="0.01" placeholder="0.00" value="${value}" oninput="previewDeal()"/>
        </div>
      </div>
      <div class="field">
        <div class="field-lbl-row">
          <span class="field-lbl"><i class="fa-solid fa-money-bill-wave"></i>مساهمة الشريك في رأس المال (ر.ق)</span>
          <button type="button" class="partner-fill-btn" onclick="fillRemainingPartnerCapital(this)">تعبئة المتبقي</button>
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

window.addPartnerRow = function(partner) {
  const container = document.getElementById('partnerRows');
  container.insertAdjacentHTML('beforeend', partnerRowTemplate(partner || {}, container.querySelectorAll('[data-partner-row]').length));
  const row = container.lastElementChild;
  row.querySelector('.partner-name').addEventListener('input', previewDeal);
  previewDeal();
};

window.removePartnerRow = function(button) {
  button.closest('[data-partner-row]').remove();
  [...document.querySelectorAll('#partnerRows [data-partner-row]')].forEach((row, index) => {
    const title = row.querySelector('.partner-row-title');
    if(title) title.textContent = `شريك ${index + 1}`;
  });
  previewDeal();
};

window.togglePartnerRowValue = function(select) {
  const row = select.closest('[data-partner-row]');
  const field = row.querySelector('.partner-value-field');
  const label = row.querySelector('.partner-value-label');
  if(select.value === 'half' || select.value === 'capital') {
    field.style.display = 'none';
  } else {
    field.style.display = 'block';
    label.textContent = select.value === 'percent' ? 'النسبة (%)' : 'المبلغ (ر.ق)';
  }
};

function openAddDeal(pid) {
  ctx = { mode:'add', pid };
  document.getElementById('dealModalTitle').textContent = 'إضافة صفقة جديدة';
  const icon = document.getElementById('dealModalIcon');
  if(icon) icon.className = 'fa-solid fa-file-signature';
  refreshPartnerNameSuggestions();
  ['d_name','d_phone','d_notes','d_tags'].forEach(id=>document.getElementById(id).value='');
  ['d_price','d_profit','d_count','d_months'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('d_check_amount').value=''; document.getElementById('d_price_all').value=''; document.getElementById('d_profit_all').value='';
  document.getElementById('d_status').value='active'; document.getElementById('d_image').value='';
  document.getElementById('d_img_preview').style.display='none'; document.getElementById('d_img_section').style.display='none'; document.getElementById('d_img_size_warn').style.display='none';
  document.getElementById('d_hasPartner').checked=false; document.getElementById('partnerFields').style.display='none';
  document.getElementById('partnerRows').innerHTML='';
  document.getElementById('partnerSharePreview').innerHTML='';
  const allocBar = document.getElementById('partnerAllocBar');
  if(allocBar) { allocBar.style.display='none'; allocBar.innerHTML=''; }
  const collapse = document.getElementById('dealAttachmentsCollapse');
  if(collapse) collapse.open = false;
  ctx.currentImage=null;
  const today=new Date(); setDateSelects('d_from',today); const end=new Date(today); end.setMonth(end.getMonth()+1); setDateSelects('d_to',end);
  previewDeal(); openModal('modalDeal');
}

function openEditDeal(pid, did) {
  const p=persons.find(x=>x.id===pid); const d=p.deals.find(x=>x.id===did);
  ctx={ mode:'edit', pid, did };
  document.getElementById('dealModalTitle').textContent='تعديل الصفقة';
  const icon = document.getElementById('dealModalIcon');
  if(icon) icon.className = 'fa-solid fa-pen-to-square';
  refreshPartnerNameSuggestions();
  document.getElementById('d_name').value=d.deviceName||''; document.getElementById('d_count').value=d.deviceCount||1;
  document.getElementById('d_price').value=d.devicePrice||''; document.getElementById('d_profit').value=d.profit||'';
  document.getElementById('d_months').value=d.months||monthsBetween(d.dateFrom,d.dateTo)||1;
  document.getElementById('d_check_amount').value=d.checkAmount||''; document.getElementById('d_status').value=d.status||'active'; document.getElementById('d_notes').value=d.notes||'';
  ctx.currentImage=d.image||null; document.getElementById('d_img_section').style.display=d.image?'block':'none'; document.getElementById('d_img_preview').style.display='none';
  document.getElementById('d_phone').value=d.phone||''; document.getElementById('d_tags').value=(d.tags||[]).join('، '); document.getElementById('d_img_size_warn').style.display='none'; document.getElementById('d_image').value='';
  const collapse = document.getElementById('dealAttachmentsCollapse');
  if(collapse) collapse.open = Boolean(d.notes || (d.tags && d.tags.length) || d.image);
  const savedPartners=normalizePartners(d);
  const hasSavedPartners=d.hasPartner||savedPartners.length>0;
  document.getElementById('d_hasPartner').checked=hasSavedPartners; document.getElementById('partnerFields').style.display=hasSavedPartners?'block':'none';
  document.getElementById('partnerRows').innerHTML='';
  savedPartners.forEach(partner => addPartnerRow(partner));
  if(d.hasPartner && savedPartners.length === 0) addPartnerRow();
  const parsedFrom = d.dateFrom ? parseISODate(d.dateFrom) : null;
  const parsedTo = d.dateTo ? parseISODate(d.dateTo) : null;
  if(parsedFrom) setDateSelects('d_from', parsedFrom);
  if(parsedTo) setDateSelects('d_to', parsedTo);
  previewDeal(); openModal('modalDeal');
}

window.togglePartnerFields = function() {
  const checked = document.getElementById('d_hasPartner').checked;
  document.getElementById('partnerFields').style.display = checked ? 'block' : 'none';
  if(checked && document.querySelectorAll('#partnerRows [data-partner-row]').length === 0) addPartnerRow();
  previewDeal();
};

function moneyInputToCents(input) {
  const raw = input.value.trim();
  if(!raw) return null;
  const amount = Number(raw);
  if(!Number.isFinite(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER / 100) return NaN;
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) ? cents : NaN;
}

function allocateProRataProfitCents(partners, profitCents, capitalCents) {
  const allocations = partners.map((partner, index) => {
    const weightedProfit = BigInt(profitCents) * BigInt(partner.amountCents);
    return {
      ...partner,
      index,
      profitCents: Number(weightedProfit / BigInt(capitalCents)),
      remainder: weightedProfit % BigInt(capitalCents)
    };
  });
  const totalPartnerCapitalCents = partners.reduce((sum, partner) => sum + partner.amountCents, 0);
  const totalWeightedProfit = BigInt(profitCents) * BigInt(totalPartnerCapitalCents);
  let targetPartnerProfitCents = totalWeightedProfit / BigInt(capitalCents);
  if((totalWeightedProfit % BigInt(capitalCents)) * 2n >= BigInt(capitalCents)) targetPartnerProfitCents++;
  const allocatedProfitCents = allocations.reduce((sum, partner) => sum + partner.profitCents, 0);
  const undistributedCents = Number(targetPartnerProfitCents - BigInt(allocatedProfitCents));
  const remainderOrder = [...allocations].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1));
  for(let i = 0; i < undistributedCents; i++) remainderOrder[i % remainderOrder.length].profitCents++;
  return allocations;
}

let profitPartnerRowId = 0;
function profitCalculatorPartnerTemplate(index) {
  return `
    <div class="profit-partner-row" data-profit-partner>
      <div class="field">
        <div class="field-lbl-row"><label class="field-lbl" for="profitPartnerName${index}">اسم الشريك</label></div>
        <input class="inp profit-partner-name" id="profitPartnerName${index}" placeholder="اسم الشريك..." oninput="updateProfitCalculator()"/>
      </div>
      <div class="field">
        <div class="field-lbl-row"><label class="field-lbl" for="profitPartnerAmount${index}">المساهمة (ر.ق)</label></div>
        <input class="inp profit-partner-amount" id="profitPartnerAmount${index}" type="number" min="0" step="0.01" placeholder="0.00" oninput="updateProfitCalculator()"/>
      </div>
      <label class="profit-remainder-option"><input class="profit-partner-remainder" type="checkbox" onchange="toggleProfitRemainder(this)"/> احسب المبلغ المتبقي لهذا الشريك</label>
      <button type="button" class="profit-remove-partner" onclick="removeProfitPartnerRow(this)" aria-label="حذف الشريك"><i class="fa-solid fa-trash"></i></button>
    </div>`;
}

function addProfitPartnerRow() {
  const container = document.getElementById('profitCalcPartners');
  container.insertAdjacentHTML('beforeend', profitCalculatorPartnerTemplate(++profitPartnerRowId));
  updateProfitCalculator();
}

function removeProfitPartnerRow(button) {
  button.closest('[data-profit-partner]').remove();
  updateProfitCalculator();
}

function toggleProfitRemainder(checkbox) {
  document.querySelectorAll('.profit-partner-remainder').forEach(item => {
    if(item !== checkbox && checkbox.checked && item.checked) {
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

function openProfitCalculator() {
  document.getElementById('profitCalcCost').value = '';
  document.getElementById('profitCalcProfit').value = '';
  document.getElementById('profitCalcPartners').innerHTML = '';
  addProfitPartnerRow();
  openModal('modalProfitCalculator');
}

function updateProfitCalculator() {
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

  if(Number.isNaN(costCents) || costCents === null || costCents <= 0) validationMessage = 'أدخل تكلفة إجمالية صحيحة أكبر من صفر.';
  else if(Number.isNaN(profitCents) || profitCents === null) validationMessage = 'أدخل إجمالي ربح صحيحاً (يمكن أن يكون صفراً).';

  let fixedTotalCents = 0;
  rows.forEach(row => {
    const name = row.querySelector('.profit-partner-name').value.trim();
    const amountInput = row.querySelector('.profit-partner-amount');
    const isRemainder = row.querySelector('.profit-partner-remainder').checked;
    const enteredCents = isRemainder ? 0 : moneyInputToCents(amountInput);
    if(!name && !amountInput.value.trim() && !isRemainder) return;
    if(!name) validationMessage ||= 'أدخل اسم كل شريك لديه مساهمة.';
    if(!isRemainder && (Number.isNaN(enteredCents) || enteredCents === null)) {
      validationMessage ||= 'أدخل مبلغاً صحيحاً لكل شريك.';
      hasInvalidPartnerAmount = true;
    }
    if(!isRemainder && Number.isSafeInteger(enteredCents)) {
      fixedTotalCents += enteredCents;
      if(!Number.isSafeInteger(fixedTotalCents)) validationMessage ||= 'إجمالي المساهمات أكبر من النطاق المدعوم.';
    }
    partners.push({ name, amountCents: enteredCents, isRemainder });
  });

  if(costCents !== null && Number.isSafeInteger(costCents) && fixedTotalCents > costCents) {
    validationMessage = 'مجموع مساهمات الشركاء يتجاوز التكلفة الإجمالية.';
  }

  if(autoRow && costCents !== null && Number.isSafeInteger(costCents)) {
    const remainderCents = costCents - fixedTotalCents;
    const amountInput = autoRow.querySelector('.profit-partner-amount');
    amountInput.value = remainderCents >= 0 ? (remainderCents / 100).toFixed(2) : '0.00';
    const partner = partners.find(item => item.isRemainder);
    if(partner) partner.amountCents = Math.max(0, remainderCents);
  }

  const totalContributionsCents = partners.reduce((sum, partner) => sum + (Number.isSafeInteger(partner.amountCents) ? partner.amountCents : 0), 0);
  if(!Number.isSafeInteger(totalContributionsCents)) validationMessage ||= 'إجمالي المساهمات أكبر من النطاق المدعوم.';
  capitalStatus.classList.remove('is-error');
  if(Number.isNaN(costCents) || costCents === null || !Number.isSafeInteger(costCents) || costCents <= 0) {
    capitalStatus.textContent = 'أدخل تكلفة إجمالية صحيحة لعرض المبلغ المتبقي.';
  } else if(hasInvalidPartnerAmount || !Number.isSafeInteger(totalContributionsCents)) {
    capitalStatus.textContent = 'أكمل مبالغ المساهمات أو صححها لعرض المبلغ المتبقي بدقة.';
  } else if(totalContributionsCents > costCents) {
    const excessCents = totalContributionsCents - costCents;
    capitalStatus.textContent = `تحذير: تجاوزت المساهمات التكلفة بمقدار ${fmtMoney(excessCents / 100)}؛ المتبقي للتوزيع ${fmtMoney(-excessCents / 100)}.`;
    capitalStatus.classList.add('is-error');
  } else {
    capitalStatus.textContent = `المبلغ المتبقي للتوزيع: ${fmtMoney((costCents - totalContributionsCents) / 100)}`;
  }
  if(!validationMessage && partners.length === 0) validationMessage = 'أضف شريكاً واحداً على الأقل.';
  if(!validationMessage && partners.some(partner => !partner.name)) validationMessage = 'أدخل اسم كل شريك لديه مساهمة.';
  if(!validationMessage && totalContributionsCents > costCents) validationMessage = 'مجموع مساهمات الشركاء يتجاوز التكلفة الإجمالية.';

  if(validationMessage) {
    status.textContent = validationMessage;
    status.classList.add('is-error');
    results.innerHTML = '';
    return;
  }

  status.textContent = totalContributionsCents < costCents
    ? `مساهمات الشركاء ${fmtMoney(totalContributionsCents / 100)} · المتبقي ${fmtMoney((costCents - totalContributionsCents) / 100)} غير موزع على الشركاء.`
    : `تم توزيع كامل رأس المال: ${fmtMoney(totalContributionsCents / 100)}`;
  status.classList.remove('is-error');
  const allocations = allocateProRataProfitCents(partners, profitCents, costCents);
  const totalPartnerProfitCents = allocations.reduce((sum, partner) => sum + partner.profitCents, 0);
  results.innerHTML = `
    <div class="profit-result-heading">التوزيع حسب مساهمة كل شريك</div>
    ${allocations.map(partner => `
      <div class="profit-result-row">
        <div><strong>${escapeHTML(partner.name)}</strong><small>${fmtPct(partner.amountCents / costCents * 100)} من التكلفة · رأس المال <span class="money-mask">${fmtMoney(partner.amountCents / 100)}</span></small></div>
        <div class="profit-result-values"><strong>الربح <span class="money-mask">${fmtMoney(partner.profitCents / 100)}</span></strong><small>المستحق <span class="money-mask">${fmtMoney((partner.amountCents + partner.profitCents) / 100)}</span></small></div>
      </div>`).join('')}
    <div class="profit-result-total"><span>إجمالي أرباح الشركاء</span><strong class="money-mask">${fmtMoney(totalPartnerProfitCents / 100)}</strong></div>
    <div class="profit-result-total"><span>إجمالي المستحق للشركاء</span><strong class="money-mask">${fmtMoney((totalContributionsCents + totalPartnerProfitCents) / 100)}</strong></div>`;
  syncPrivacyMasks(results);
}

function setDateSelects(prefix, date) {
  const yr = date.getFullYear();
  const yrEl = document.getElementById(prefix+'_y');
  if(yrEl && yrEl.options && ![...yrEl.options].some(o => Number(o.value) === yr)) {
    yrEl.add(new Option(yr, yr));
  }
  document.getElementById(prefix+'_d').value=date.getDate();
  document.getElementById(prefix+'_m').value=date.getMonth()+1;
  if(yrEl) yrEl.value=yr;
  const preview=document.getElementById(prefix+'_preview');
  if(preview) preview.textContent=fmtDate(`${yr}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`);
}
function getDateFromSelects(prefix) { const d=document.getElementById(prefix+'_d').value; const m=document.getElementById(prefix+'_m').value; const y=document.getElementById(prefix+'_y').value; if(!d||!m||!y) return ''; return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
function autoSetEndDate() { const from=getDateFromSelects('d_from'); const months=parseInt(document.getElementById('d_months').value,10); const start=parseISODate(from); if(start&&Number.isInteger(months)&&months>0){const day=start.getDate(); const end=new Date(start.getFullYear(),start.getMonth()+months,1); end.setDate(Math.min(day,new Date(end.getFullYear(),end.getMonth()+1,0).getDate())); setDateSelects('d_to',end); previewDeal();} }

function previewDeal() {
  const cnt=Math.max(1,Number(document.getElementById('d_count').value||1));
  const price=Number(document.getElementById('d_price').value||0);
  const profit=Number(document.getElementById('d_profit').value||0);
  const months=Math.max(1,parseFloat(document.getElementById('d_months').value)||1);
  const from=getDateFromSelects('d_from'); const to=getDateFromSelects('d_to');
  const priceAll=price*cnt; const profitAll=profit*cnt; const total=priceAll+profitAll;
  const installment=total/months; const monthlyProfit=profitAll/months;
  const roi=priceAll>0?(profitAll/priceAll)*100:0;
  const hasPartner=document.getElementById('d_hasPartner').checked;
  const partnerRows = hasPartner ? getPartnerRowsData() : [];
  const partnerShares = allocatePartnerProfitShares(partnerRows, profitAll, priceAll);
  const partnerShare = Math.min(partnerShares.reduce((sum, item) => sum + item.share, 0), profitAll);
  const requestedPartnerShare=calcPartnerProfitShares(partnerRows,profitAll,priceAll).reduce((sum,item)=>sum+item.share,0);
  const partnersPaid = partnerRows.reduce((sum, partner) => sum + partner.paid, 0);
  const partnersEntitled = partnersPaid + partnerShare;
  const ownerCapital = calcYourCapital({ devicePrice: price, deviceCount: cnt, hasPartner, partners: partnerRows });
  const netYourProfit=profitAll-partnerShare; const sadaqa=netYourProfit*0.01;
  const editingDeal=ctx.mode==='edit'?findDealById(ctx.did):null;
  const paidSadaqa=editingDeal?calcSadaqaPaid(editingDeal):0;
  const remainingSadaqa=Math.max(0,sadaqa-paidSadaqa);
  const sadaqaStatus=sadaqa<=0?'غير مستحقة':remainingSadaqa<=0?'مدفوعة بالكامل':paidSadaqa>0?'مدفوعة جزئيًا':'غير مدفوعة';
  partnerShares.forEach(({partner, share}, index) => {
    const row = document.querySelectorAll('#partnerRows [data-partner-row]')[index];
    if(!row) return;
    const capitalShare = priceAll > 0 ? partner.paid / priceAll * 100 : 0;
    const rate = partner.type === 'capital' ? capitalShare : partner.type === 'percent' ? partner.value : null;
    const preview = row.querySelector('.partner-capital-preview');
    if(preview) preview.innerHTML = partner.type === 'capital'
      ? `نسبة المشاركة: ${fmtPct(capitalShare)} · الربح المتوقع: <span class="money-mask">${fmtMoney(share)}</span>`
      : `مساهمة: <span class="money-mask">${fmtMoney(partner.paid)}</span>${rate === null ? '' : ` · نسبة الربح: ${fmtPct(rate)}`} · الربح المتوقع: <span class="money-mask">${fmtMoney(share)}</span>`;
  });
  syncDurationPresetUI();
  const dPriceAll=document.getElementById('d_price_all'); const dProfitAll=document.getElementById('d_profit_all'); const dCheckAmt=document.getElementById('d_check_amount');
  if(dPriceAll)dPriceAll.value=priceAll.toFixed(2); if(dProfitAll)dProfitAll.value=profitAll.toFixed(2); if(dCheckAmt)dCheckAmt.value=total.toFixed(2);
  updatePreviewElement('pv_cost',fmtMoney(priceAll),'var(--text)');
  updatePreviewElement('pv_total',fmtMoney(total),'var(--text)');
  updatePreviewElement('pv_profit',fmtMoney(netYourProfit),'var(--green)');
  updatePreviewElement('pv_monthly',`<span class="money-mask">${fmtMoney(installment)}</span> <small style="font-size:10px;color:var(--muted);font-family:'Tajawal',sans-serif">/ شهر</small>`,null,'html');
  updatePreviewElement('pv_roi',fmtPct(roi),'var(--text)');
  updatePreviewElement('pv_pct',fmtMoney(monthlyProfit),'var(--text)');
  updatePreviewElement('pv_expire',to?fmtDate(to):'—','var(--text)');
  updatePreviewElement('pv_sadaqa',fmtMoney(sadaqa),'var(--green)');
  updatePreviewElement('pv_sadaqa_status',sadaqaStatus);
  const pvPartner=document.getElementById('pv_partner'); const pvPartnerVal=document.getElementById('pv_partner_val');
  if(pvPartner&&pvPartnerVal){if(hasPartner&&(partnerShare>0||partnersPaid>0)){pvPartner.style.display='flex';pvPartnerVal.removeAttribute('data-real-val');pvPartnerVal.textContent=fmtMoney(partnersEntitled);}else{pvPartner.style.display='none';}}
  const allocBar = document.getElementById('partnerAllocBar');
  if(allocBar) {
    if(hasPartner && partnerRows.length && priceAll > 0) {
      const segColors = ['#174ea6','#3b82f6','#6366f1','#0284c7','#0ea5e9'];
      const partnerSegs = partnerRows.map((partner, idx) => {
        const pct = Math.max(0, Math.min(100, partner.paid / priceAll * 100));
        return { name: partner.name || `شريك ${idx + 1}`, pct, color: segColors[idx % segColors.length] };
      });
      const ownerPct = Math.max(0, ownerCapital / priceAll * 100);
      allocBar.style.display = 'block';
      allocBar.innerHTML = `
        <div class="partner-alloc-head">
          <span><i class="fa-solid fa-chart-bar" style="margin-left:4px;color:var(--blue)"></i>توزيع رأس المال (<span class="money-mask">${fmtMoney(priceAll)}</span>)</span>
          <span>المتبقي لك: ${fmtPct(ownerPct)}</span>
        </div>
        <div class="partner-alloc-bar">
          ${partnerSegs.map(seg => `<div class="partner-alloc-seg" style="width:${seg.pct.toFixed(2)}%;background:${seg.color}"></div>`).join('')}
          ${ownerPct > 0 ? `<div class="partner-alloc-seg" style="width:${ownerPct.toFixed(2)}%;background:var(--green)"></div>` : ''}
        </div>
        <div class="partner-alloc-legend">
          ${partnerSegs.map(seg => `<span class="partner-legend-item"><span class="partner-legend-dot" style="background:${seg.color}"></span>${escapeHTML(seg.name)} (${fmtPct(seg.pct)})</span>`).join('')}
          <span class="partner-legend-item" style="color:var(--green)"><span class="partner-legend-dot" style="background:var(--green)"></span>مبلغي (${fmtPct(ownerPct)})</span>
        </div>`;
    } else {
      allocBar.style.display = 'none';
      allocBar.innerHTML = '';
    }
  }
  const partnerPreview=document.getElementById('partnerSharePreview');
  if(partnerPreview){
    if(hasPartner && partnerRows.length){
      const warnings=[];
      if(partnerRows.some(partner=>partner.type==='capital')&&partnersPaid>priceAll+0.01)warnings.push('مجموع مساهماتهم يتجاوز رأس مال الصفقة');
      if(requestedPartnerShare>profitAll+0.01)warnings.push('مجموع حصص الربح يتجاوز ربح الصفقة');
      const ownerPct = priceAll > 0 ? (ownerCapital / priceAll) * 100 : 0;
      partnerPreview.innerHTML=`
        <div class="partner-summary-cards">
          <div class="partner-summary-box">
            <div class="partner-summary-box-title"><i class="fa-solid fa-users"></i>الشركاء (${partnerRows.length})</div>
            <div class="partner-summary-box-line">رأس المال: <strong class="money-mask">${fmtMoney(partnersPaid)}</strong></div>
            <div class="partner-summary-box-line">أرباحهم: <strong class="money-mask">${fmtMoney(partnerShare)}</strong></div>
          </div>
          <div class="partner-summary-box is-owner">
            <div class="partner-summary-box-title"><i class="fa-solid fa-wallet"></i>مبلغي (${fmtPct(ownerPct)})</div>
            <div class="partner-summary-box-line">مساهمتي: <strong class="money-mask">${fmtMoney(ownerCapital)}</strong></div>
            <div class="partner-summary-box-line">ربحي: <strong class="money-mask">${fmtMoney(netYourProfit)}</strong> · الإجمالي: <strong class="money-mask">${fmtMoney(ownerCapital + netYourProfit)}</strong></div>
          </div>
        </div>
        ${warnings.length ? `<div class="partner-summary-warn"><i class="fa-solid fa-triangle-exclamation"></i><span>${escapeHTML(warnings.join(' · '))}</span></div>` : ''}`;
    }else{partnerPreview.innerHTML='';}
  }
  const fromPrev=document.getElementById('d_from_preview'); const toPrev=document.getElementById('d_to_preview');
  if(fromPrev)fromPrev.textContent=from?fmtDate(from):''; if(toPrev)toPrev.textContent=to?fmtDate(to):'';
  syncPrivacyMasks(document.getElementById('modalDeal') || document);
}

function updatePreviewElement(id, content, color = null, type = 'text') { const el = document.getElementById(id); if(!el) return; el.removeAttribute('data-real-val'); if(type==='html'){el.innerHTML=content;}else{el.textContent=content;} if(color) el.style.color=color; }

function handleImageUpload() {
  const file=document.getElementById('d_image').files[0]; const preview=document.getElementById('d_img_preview'); const warn=document.getElementById('d_img_size_warn');
  if(!file){preview.style.display='none';warn.style.display='none';return;}
  warn.style.display=file.size>(5*1024*1024)?'block':'none';
  const reader=new FileReader();
  reader.onload=e=>{const img=new Image(); img.onload=()=>{const canvas=document.createElement('canvas'); const MAX=500; let w=img.width,h=img.height; if(w>MAX){h=h*MAX/w;w=MAX;} canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0,w,h); const compressed=canvas.toDataURL('image/jpeg',0.6); if(compressed.length>250000) warn.style.display='block'; preview.src=compressed;preview.style.display='block';ctx.currentImage=compressed;};img.src=e.target.result;};
  reader.readAsDataURL(file);
}

function viewDealImage(){if(ctx.currentImage){document.getElementById('fullDealImage').src=ctx.currentImage;openModal('modalImageView');}}
function deleteDealImage(){showConfirm('حذف صورة الشيك؟','لن تتمكن من استعادتها',()=>{ctx.currentImage=null;document.getElementById('d_img_section').style.display='none';document.getElementById('d_image').value='';document.getElementById('d_img_preview').style.display='none';document.getElementById('d_img_size_warn').style.display='none';});}

function saveDeal() {
  const name=document.getElementById('d_name').value.trim();
  const rawCount=document.getElementById('d_count').value.trim();
  const count=rawCount===''?1:Number(rawCount);
  const price=Number(document.getElementById('d_price').value||0); const profit=Number(document.getElementById('d_profit').value||0);
  const dateFrom=getDateFromSelects('d_from'); const dateTo=getDateFromSelects('d_to');
  const rawMonths=document.getElementById('d_months').value.trim();
  const months=rawMonths===''?Math.max(1,monthsBetween(dateFrom,dateTo)||1):Number(rawMonths);
  const checkAmount=parseFloat(document.getElementById('d_check_amount').value)||((price+profit)*count);
  const status=document.getElementById('d_status').value; const notes=document.getElementById('d_notes').value.trim();
  const image=ctx.currentImage||null; const phone=document.getElementById('d_phone')?.value?.trim()||'';
  const hasPartner=document.getElementById('d_hasPartner').checked;
  const partners=hasPartner ? getPartnerRowsData() : [];
  const tags=[...new Set(document.getElementById('d_tags').value.split(/[،,]/).map(tag=>tag.trim().slice(0,40)).filter(Boolean))].slice(0,12);
  const phoneDigits = phone.replace(/[\s()+-]/g, '');
  if(!name) { showToast('أدخل اسم العميل أو الجهاز', 'error'); document.getElementById('d_name').focus(); return; }
  if(!Number.isFinite(price) || price < 0 || !Number.isFinite(profit) || profit < 0) { showToast('أدخل أسعارًا وأرباحًا غير سالبة', 'error'); return; }
  if(!Number.isInteger(count) || count < 1 || !Number.isInteger(months) || months < 1) { showToast('عدد الأجهزة والمدة يجب أن يكونا رقمين صحيحين أكبر من صفر', 'error'); return; }
  if(!parseISODate(dateFrom) || !parseISODate(dateTo) || parseISODate(dateTo) < parseISODate(dateFrom)) { showToast('تحقق من تاريخ بداية الصفقة ونهايتها', 'error'); return; }
  if(phone && (!/^\+?[\d\s()-]{7,20}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)) { showToast('تحقق من رقم واتساب', 'error'); document.getElementById('d_phone').focus(); return; }
  if(hasPartner) {
    if(partners.length === 0) { showToast('أضف شريكًا واحدًا على الأقل', 'error'); return; }
    for(const partner of partners) {
      if(!partner.name) { showToast('أدخل اسم كل شريك', 'error'); return; }
      if(!Number.isFinite(partner.value) || partner.value < 0 || !Number.isFinite(partner.paid) || partner.paid < 0) { showToast('تحقق من مبالغ ونسب الشركاء', 'error'); return; }
      if(partner.type === 'capital' && partner.paid <= 0) { showToast('أدخل مساهمة رأس المال لكل شريك يعتمد على رأس المال', 'error'); return; }
      if(partner.type === 'percent' && partner.value > 100) { showToast('نسبة الشريك لا يمكن أن تزيد عن 100%', 'error'); return; }
    }
    const totalCapitalContributions = partners.reduce((sum, partner) => sum + partner.paid, 0);
    if(partners.some(partner => partner.type === 'capital') && totalCapitalContributions > price * count + 0.01) {
      showToast('مجموع مساهمات الشركاء لا يمكن أن يتجاوز رأس مال الصفقة', 'error');
      return;
    }
    const totalPartnerProfit = calcPartnerProfitShares(partners, profit * count, price * count).reduce((sum, item) => sum + item.share, 0);
    if(totalPartnerProfit > profit * count + 0.01) { showToast('مجموع أرباح الشركاء لا يمكن أن يتجاوز ربح الصفقة', 'error'); return; }
  }
  const existingDeal=ctx.mode==='edit'?persons.find(x=>x.id===ctx.pid).deals.find(x=>x.id===ctx.did):null;
  const deal={...(existingDeal||{}),id:ctx.mode==='edit'?ctx.did:genId(),deviceName:name,deviceCount:count,devicePrice:price,profit,dateFrom,dateTo,months,checkAmount,status,notes,image,phone,tags,hasPartner,partners,payments:existingDeal?.payments||[],sadaqaPayments:existingDeal?.sadaqaPayments||[]};
  const p=persons.find(x=>x.id===ctx.pid);
  if(ctx.mode==='add'){p.deals.push(deal);showToast('تمت إضافة الصفقة بنجاح','success',3000,'<i class="fa-solid fa-file-circle-plus"></i>');}
  else{const idx=p.deals.findIndex(x=>x.id===ctx.did);p.deals[idx]=deal;showToast('تم تعديل الصفقة بنجاح','success',3000,'<i class="fa-solid fa-file-pen"></i>');}
  openPersons.add(ctx.pid);
  openDetails.add(deal.id);
  recordActivity(ctx.mode==='add'?'إضافة صفقة':'تعديل صفقة',`${p.name} · ${name}`);
  closeModal('modalDeal');render();
}

// ========== إدارة الدفعات ==========
function openAddPayment(pid, did, prefillAmount = null, prefillNote = '') {
  const d = persons.find(x => x.id === pid)?.deals?.find(x => x.id === did);
  if(!d){ showToast('تعذر العثور على الصفقة', 'error'); return; }
  const total = dTotal(d);
  const rem = Math.max(0, round2(total - dPaid(d)));
  if(rem <= 0){ showToast('هذه الصفقة مكتملة — لا يمكن إضافة دفعات', 'error', 3000, '<i class="fa-solid fa-circle-check"></i>'); return; }
  ctx = { pid, did, maxPay: rem };
  document.getElementById('p_date').value = todayISO();
  const amt = prefillAmount !== null && Number.isFinite(Number(prefillAmount)) && Number(prefillAmount) > 0
    ? Math.min(rem, round2(Number(prefillAmount))).toFixed(2)
    : '';
  document.getElementById('p_amount').value = amt;
  document.getElementById('p_amount').max = rem.toFixed(2);
  document.getElementById('p_note').value = prefillNote || '';
  document.getElementById('p_hint').textContent = 'المتبقي: ' + fmtMoney(rem);
  openModal('modalPayment');
  if(!isTouchViewport()) setTimeout(() => document.getElementById('p_amount').focus(), 80);
}

function savePayment(){
  const amount=Number(document.getElementById('p_amount').value);
  const date=document.getElementById('p_date').value;
  if(!Number.isFinite(amount) || amount<=0){showToast('أدخل مبلغًا أكبر من صفر','error');document.getElementById('p_amount').focus();return;}
  if(!parseISODate(date)){showToast('اختر تاريخًا صحيحًا للدفعة','error');document.getElementById('p_date').focus();return;}
  if(ctx.maxPay!==undefined&&amount>ctx.maxPay+0.01){showToast('المبلغ المدخل أكبر من المتبقي ('+fmtMoney(ctx.maxPay)+')','error',3000,'<i class="fa-solid fa-circle-exclamation"></i>');return;}
  const pmt={id:genId(),date,amount,note:document.getElementById('p_note').value.trim()};
  const deal=persons.find(x=>x.id===ctx.pid)?.deals?.find(x=>x.id===ctx.did);if(!deal){showToast('تعذر العثور على الصفقة','error');return;}deal.payments=deal.payments||[];deal.payments.push(pmt);openPersons.add(ctx.pid);openDetails.add(ctx.did);
  recordActivity('تسجيل دفعة',`${deal.deviceName||'صفقة'} · ${fmtMoney(amount)}`);
  closeModal('modalPayment');showToast(`تم تسجيل دفعة ${fmtMoney(amount)}`,'success',3000,'<i class="fa-solid fa-money-bill-wave"></i>');render();
}

function printPaymentReceipt(pid, did, paymentId) {
  const person=persons.find(item=>item.id===pid);
  const deal=person?.deals?.find(item=>item.id===did);
  const payment=deal?.payments?.find(item=>item.id===paymentId);
  if(!person||!deal||!payment){showToast('تعذر العثور على الدفعة لطباعة الإيصال','error');return;}
  document.querySelector('.receipt-print')?.remove();
  const receipt=document.createElement('section');
  receipt.className='receipt-print';
  receipt.innerHTML=`<h1>إيصال استلام دفعة</h1><hr>
    <p><strong>رقم الإيصال:</strong> ${escapeHTML(payment.id)}</p>
    <p><strong>العميل:</strong> ${escapeHTML(person.name)}</p>
    <p><strong>الصفقة:</strong> ${escapeHTML(deal.deviceName||'بدون اسم')}</p>
    <p><strong>المبلغ المستلم:</strong> ${escapeHTML(fmtMoney(payment.amount))}</p>
    <p><strong>تاريخ الدفع:</strong> ${escapeHTML(fmtDate(payment.date))}</p>
    ${payment.note?`<p><strong>ملاحظة:</strong> ${escapeHTML(payment.note)}</p>`:''}
    <p><strong>إجمالي الصفقة:</strong> ${escapeHTML(fmtMoney(dTotal(deal)))}</p>
    <p><strong>المتبقي بعد الدفعة:</strong> ${escapeHTML(fmtMoney(Math.max(0,dTotal(deal)-dPaid(deal))))}</p>
    <hr><p>شكرًا لكم</p>`;
  document.body.appendChild(receipt);
  const cleanUp=()=>receipt.remove();
  window.addEventListener('afterprint',cleanUp,{once:true});
  window.print();
  setTimeout(cleanUp,60000);
}

function deletePayment(pid, did, pmid) {
  const deal = findDealById(did);
  const paymentIdx = deal ? (deal.payments || []).findIndex(p => p.id === pmid) : -1;
  const payment = paymentIdx >= 0 ? deal.payments[paymentIdx] : null;
  if(!deal || !payment) return;
  const backupPayment = { ...payment };
  const amount = payment.amount;
  showConfirm(`حذف دفعة ${fmtMoney(amount)}؟`, 'سيتم حذف هذه الدفعة من السجل', () => {
    recordActivity('حذف دفعة', `${deal.deviceName||'صفقة'} · ${fmtMoney(amount)}`);
    deal.payments = deal.payments.filter(x => x.id !== pmid);
    openPersons.add(pid);
    openDetails.add(did);
    showToast('تم حذف الدفعة', 'error', 5000, '<i class="fa-solid fa-money-bill-slash"></i>', () => {
      deal.payments = deal.payments || [];
      deal.payments.splice(Math.min(paymentIdx, deal.payments.length), 0, backupPayment);
      recordActivity('تراجع عن حذف دفعة', `${deal.deviceName||'صفقة'} · ${fmtMoney(amount)}`);
      openPersons.add(pid);
      openDetails.add(did);
      render();
      showToast('تمت استعادة الدفعة', 'info');
    });
    render();
  });
}

// ========== تبديل عرض التفاصيل ==========
function toggleDeal(uid){
  const targetDetail=document.getElementById('det_'+uid);
  const targetRow=targetDetail?.previousElementSibling;
  const prevTop=targetRow?targetRow.getBoundingClientRect().top:null;
  if(openDetails.has(uid)) openDetails.delete(uid);
  else { openDetails.clear(); openDetails.add(uid); }
  document.querySelectorAll('.deal-detail').forEach(el=>{
    const id=el.id.replace('det_','');
    const isOpen=openDetails.has(id);
    el.classList.toggle('open',isOpen);
    const row=el.previousElementSibling;
    if(row) row.setAttribute('aria-expanded',String(isOpen));
  });
  document.querySelectorAll('.deal-chev').forEach(el=>el.classList.toggle('open',openDetails.has(el.id.replace('chev_',''))));
  if(openDetails.size>0){
    const openId=[...openDetails][0];
    for(const person of persons){
      if((person.deals||[]).some(deal=>deal.id===openId)){
        openPersons.add(person.id);
        const el=document.getElementById('content_'+person.id);
        if(el){
          el.style.display='block';
          const head=el.previousElementSibling;
          if(head) head.setAttribute('aria-expanded','true');
        }
        break;
      }
    }
  }
  if(targetRow && prevTop!==null){
    const delta=targetRow.getBoundingClientRect().top - prevTop;
    if(Math.abs(delta)>1) window.scrollBy({top:delta, behavior:'auto'});
  }
}

window.togglePartnerCard = function(uid){
  const card=document.getElementById('partnerCard_'+uid);
  const btnText=document.getElementById('partnerBtnText_'+uid);
  const chev=document.getElementById('partnerChev_'+uid);
  const deal=findDealById(uid);
  const count=normalizePartners(deal||{}).length;
  if(card.style.display==='none'||card.style.display===''){
    card.style.display='block';
    if(btnText)btnText.textContent=`إخفاء الشركاء (${count})`;
    if(chev)chev.style.transform='rotate(180deg)';
  }else{
    card.style.display='none';
    if(btnText)btnText.textContent=`إظهار الشركاء (${count})`;
    if(chev)chev.style.transform='rotate(0deg)';
  }
};

function addMonthsToISO(isoStr, monthOffset) {
  const base = parseISODate(isoStr);
  if(!base) return '';
  const target = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(base.getDate(), maxDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}

function buildDealSchedule(deal) {
  const total = dTotal(deal);
  const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const monthly = months > 0 ? round2(total / months) : total;
  let paidPool = dPaid(deal);
  const todayDay = utcDayNum(new Date());
  const reminderDays = Number(appSettings.reminderDays) || 3;
  const rows = [];
  for (let i = 1; i <= months; i++) {
    const dueAmount = i === months ? Math.max(0, round2(total - monthly * (months - 1))) : monthly;
    const covered = round2(Math.min(dueAmount, Math.max(0, paidPool)));
    paidPool = round2(Math.max(0, paidPool - covered));
    const remainingForMonth = round2(Math.max(0, dueAmount - covered));
    const dueIso = deal.dateFrom ? addMonthsToISO(deal.dateFrom, i) : '';
    const dueDateObj = parseISODate(dueIso);
    const deltaDays = dueDateObj ? utcDayNum(dueDateObj) - todayDay : null;
    let state = 'upcoming';
    if (remainingForMonth <= 0.01) state = 'paid';
    else if (covered > 0.01) state = deltaDays !== null && deltaDays < 0 ? 'late' : 'partial';
    else if (deltaDays !== null && deltaDays < 0) state = 'late';
    else if (deltaDays !== null && deltaDays <= reminderDays) state = 'due';
    rows.push({ index: i, dueIso, dueAmount, covered, remainingForMonth, state });
  }
  return rows;
}

window.openPayInstallment = function(pid, did, monthIndex, amount) {
  openAddPayment(pid, did, amount, `قسط شهر ${monthIndex}`);
};

// ========== عرض البطاقات ==========
function renderDealCard(deal, ci, personName, pid, pci) {
  const color     = PALETTE[(pci+ci+1)%PALETTE.length];
  const cnt       = Math.max(1, Number(deal.deviceCount||1));
  const price1    = Number(deal.devicePrice||0);
  const profit1   = Number(deal.profit||0);
  const priceAll  = price1 * cnt;
  const profitAll = profit1 * cnt;
  const total     = priceAll + profitAll;
  const months    = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const monthly   = total / months;
  const roi       = priceAll > 0 ? (profitAll / priceAll) * 100 : 0;
  const profitMonthly = profitAll / months;
  const paid      = dPaid(deal);
  const done      = isDone(deal);
  const rem       = done ? 0 : Math.max(0, round2(total - paid));
  const pct       = done ? 100 : (total > 0 ? Math.min(100, (paid / total) * 100) : 0);
  const late      = daysLate(deal);
  const isLate    = late > 0 && !done;
  const uid       = deal.id;
  const pgColor   = isLate ? 'var(--red)' : done ? 'var(--green)' : 'var(--primary)';
  const isOpen    = openDetails.has(uid);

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
  const sadaqaStatus = sadaqaRemaining <= 0 ? 'مدفوعة بالكامل' : sadaqaPaid > 0 ? 'مدفوعة جزئيًا' : 'غير مدفوعة';
  const sadaqaStatusColor = sadaqaRemaining <= 0 ? 'var(--green)' : sadaqaPaid > 0 ? 'var(--amber)' : 'var(--red)';
  const sadaqaBadge = sadaqa > 0 ? `<span class="status-badge" style="background:var(--panel);color:${sadaqaStatusColor};border:1px solid var(--border)"><i class="fa-solid fa-hand-holding-heart"></i> ${sadaqaStatus}</span>` : '';
  const charityHtml = sadaqa > 0 ? `
    <div class="sadaqa-inline-box">
      <div>
        <strong style="font-size:12px;color:var(--text)"><i class="fa-solid fa-hand-holding-heart" style="margin-left:5px;color:var(--green)"></i>الصدقة: ${sadaqaStatus}</strong>
        <div style="font-size:11.5px;color:var(--muted);margin-top:3px">المستحق <span class="money-mask">${fmtMoney(sadaqa)}</span> · المدفوع <span class="money-mask">${fmtMoney(sadaqaPaid)}</span> · المتبقي <span class="money-mask">${fmtMoney(sadaqaRemaining)}</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${sadaqaRemaining > 0 ? `<button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); markSadaqaPaid('${escapeHTML(uid)}')" style="color:var(--green);border-color:var(--green-b)!important">تسجيل دفع المتبقي</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); openSadaqaDetails()">سجل الصدقة</button>
      </div>
    </div>` : '';

  const pendingBadge = !done && deal.status === 'pending'
    ? `<span class="status-badge sb-pending"><i class="fa-solid fa-money-check-dollar"></i> انتظار شيك</span>`
    : '';
  const statusBadge = done
    ? `<span class="status-badge sb-done"><i class="fa-solid fa-circle-check"></i> مكتمل</span>`
    : isLate
    ? `<span class="status-badge sb-late"><i class="fa-solid fa-triangle-exclamation"></i> متأخر ${fmtNum(late)} يوم</span>${pendingBadge}`
    : deal.status === 'pending'
    ? pendingBadge
    : deal.status === 'closed'
    ? `<span class="status-badge sb-done"><i class="fa-solid fa-check-double"></i> مغلقة</span>`
    : `<span class="status-badge sb-active"><i class="fa-solid fa-circle-check"></i> نشط</span>`;

  const pmtsHtml = (deal.payments||[]).length === 0
    ? `<div class="no-pmts">لا توجد دفعات مسجلة بعد</div>`
    : [...(deal.payments||[])].reverse().map(pm => `
      <div class="pmt-item">
        <div class="pmt-left">
          <span class="pmt-amt money-mask" style="color:var(--green)">${fmtMoney(pm.amount)}</span>
          ${pm.note ? `<span class="pmt-note">· ${escapeHTML(pm.note)}</span>` : ''}
        </div>
        <div class="pmt-right">
          <span class="pmt-date">${fmtDate(pm.date)}</span>
          <button type="button" class="pmt-print" onclick="printPaymentReceipt('${escapeHTML(pid)}','${escapeHTML(uid)}','${escapeHTML(pm.id)}')" aria-label="طباعة إيصال الدفعة"><i class="fa-solid fa-print"></i></button>
          <button type="button" class="pmt-del" onclick="deletePayment('${escapeHTML(pid)}','${escapeHTML(uid)}','${escapeHTML(pm.id)}')" aria-label="حذف الدفعة"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>`).join('');

  const statsHtml = [
    ['سعر الجهاز',    fmtMoney(price1)],
    ['مجموع الأسعار', fmtMoney(priceAll)],
    ['ربح الجهاز',    fmtMoney(profit1)],
    ['مجموع الأرباح', fmtMoney(profitAll)],
    ['الإجمالي',      fmtMoney(total)],
    ['القسط الشهري',  fmtMoney(monthly)],
    ['ROI',           fmtPct(roi)],
    ['ربح/شهر',       fmtMoney(profitMonthly)],
    ['المدة',         months + ' شهر'],
    ['العدد',         fmtNum(cnt)],
  ].map(([l,v]) => `<div class="stat-tile"><div class="stat-lbl">${l}</div><div class="stat-val ${String(v).includes('ر.ق') ? 'money-mask' : ''}">${v}</div></div>`).join('');

  // مؤشر استرداد رأس المال مقابل الربح المحقق فعلياً
  const capRecovered = round2(Math.min(paid, priceAll));
  const realizedCashProfit = round2(Math.max(0, paid - priceAll));
  const capLeft = round2(Math.max(0, priceAll - paid));
  const capFillPct = total > 0 ? Math.min(100, (capRecovered / total) * 100) : 0;
  const profFillPct = total > 0 ? Math.min(100 - capFillPct, (realizedCashProfit / total) * 100) : 0;
  const capitalRecoveryHtml = priceAll > 0 ? `
    <div class="cap-recovery-card">
      <div class="cap-recovery-head">
        <span><i class="fa-solid fa-shield-halved" style="margin-left:5px;color:var(--blue)"></i>استرداد رأس المال والربح الفعلي</span>
        <span style="color:${capLeft <= 0 ? 'var(--green)' : 'var(--blue)'}">${capLeft <= 0 ? 'تم استرداد رأس المال بالكامل' : `متبقي لرأس المال: <span class="money-mask">${fmtMoney(capLeft)}</span>`}</span>
      </div>
      <div class="cap-recovery-track">
        <div class="cap-recovery-cap" style="width:${capFillPct.toFixed(1)}%"></div>
        <div class="cap-recovery-prof" style="width:${profFillPct.toFixed(1)}%"></div>
      </div>
      <div class="cap-recovery-meta">
        <span>المسترد من رأس المال: <strong class="money-mask">${fmtMoney(capRecovered)}</strong> / <span class="money-mask">${fmtMoney(priceAll)}</span></span>
        <span>ربح محصّل فعلياً: <strong class="money-mask" style="color:var(--green)">${fmtMoney(realizedCashProfit)}</strong></span>
      </div>
    </div>` : '';

  // جدول الأقساط الشهري التلقائي مع الدفع بضغطة واحدة
  const scheduleRows = buildDealSchedule(deal);
  const paidScheduleCount = scheduleRows.filter(r => r.state === 'paid').length;
  const nextUnpaidIdx = scheduleRows.findIndex(r => r.remainingForMonth > 0.01);
  const stateMeta = {
    paid:     { cls: 'is-paid',     icon: 'fa-solid fa-circle-check',        label: 'مدفوع' },
    partial:  { cls: 'is-partial',  icon: 'fa-solid fa-circle-half-stroke',  label: 'جزئي' },
    late:     { cls: 'is-late',     icon: 'fa-solid fa-triangle-exclamation', label: 'متأخر' },
    due:      { cls: 'is-due',      icon: 'fa-solid fa-clock',               label: 'مستحق قريباً' },
    upcoming: { cls: 'is-upcoming', icon: 'fa-regular fa-calendar',          label: 'قادم' }
  };
  const scheduleHtml = `
    <details class="schedule-box">
      <summary>
        <span><i class="fa-solid fa-calendar-check" style="margin-left:6px;color:var(--blue)"></i>جدول الأقساط (${fmtNum(paidScheduleCount)} / ${fmtNum(months)})</span>
        <span class="schedule-summary-meta"><span>القسط: <span class="money-mask">${fmtMoney(monthly)}</span></span><i class="fa-solid fa-chevron-down"></i></span>
      </summary>
      <div class="schedule-list">
        ${scheduleRows.map((row, idx) => {
          const meta = stateMeta[row.state];
          const showQuickPay = !done && idx === nextUnpaidIdx;
          return `
            <div class="schedule-row">
              <div class="schedule-row-left">
                <strong>قسط ${fmtNum(row.index)}${row.dueIso ? ` · ${fmtDate(row.dueIso)}` : ''}</strong>
                <small>المستحق: <span class="money-mask">${fmtMoney(row.dueAmount)}</span>${row.covered > 0 && row.remainingForMonth > 0 ? ` · متبقي: <span class="money-mask">${fmtMoney(row.remainingForMonth)}</span>` : ''}</small>
              </div>
              <div class="schedule-row-right">
                <span class="schedule-state ${meta.cls}"><i class="${meta.icon}"></i> ${meta.label}</span>
                ${showQuickPay ? `<button type="button" class="schedule-pay-btn" onclick="openPayInstallment('${escapeHTML(pid)}','${escapeHTML(uid)}',${row.index},${row.remainingForMonth})">دفع القسط</button>` : ''}
              </div>
            </div>`;
        }).join('')}
      </div>
    </details>`;

  const partnerRowsHtml = partnerShareDetails.map(({partner, share: partnerShareForPartner}) => {
    const partnerEntitlement = partner.paid + partnerShareForPartner;
    const capitalPercent = priceAll > 0 ? partner.paid / priceAll * 100 : 0;
    const profitPercent = profitAll > 0 ? partnerShareForPartner / profitAll * 100 : 0;
    const barPercent = Math.max(0, Math.min(100, partner.type === 'capital' ? capitalPercent : profitPercent));
    const partnerInitial = escapeHTML((partner.name || 'ش').trim().charAt(0) || 'ش');
    const partnerDescription = partner.type === 'half'
      ? 'نصف الربح'
      : partner.type === 'amount'
      ? `مبلغ ربح ثابت ${fmtMoney(partner.value)}`
      : partner.type === 'capital'
      ? `حسب رأس المال · ${fmtPct(capitalPercent)}`
      : `نسبة ربح ${fmtPct(partner.value)}`;
    return `
      <div class="partner-detail-card">
        <div class="partner-detail-top">
          <div class="partner-detail-identity">
            <span class="partner-mini-avatar">${partnerInitial}</span>
            <strong class="partner-detail-name">${escapeHTML(partner.name || 'شريك')}</strong>
          </div>
          <span class="partner-rule-pill">${partnerDescription}</span>
        </div>
        <div class="partner-share-track"><div class="partner-share-fill" style="width:${barPercent.toFixed(1)}%"></div></div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>مساهمته</span><strong class="money-mask">${fmtMoney(partner.paid)}</strong></div>
          <div class="partner-metric-cell"><span>نصيبه من الربح</span><strong class="money-mask">${fmtMoney(partnerShareForPartner)}</strong></div>
          <div class="partner-metric-cell"><span>رأس المال + الربح</span><strong class="money-mask">${fmtMoney(partnerEntitlement)}</strong></div>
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
            <strong class="partner-detail-name">مبلغي</strong>
          </div>
          <span class="partner-rule-pill" style="color:var(--green);border-color:var(--green-b)">المتبقي بعد الشركاء · ${fmtPct(ownerCapitalPercent)}</span>
        </div>
        <div class="partner-share-track"><div class="partner-share-fill" style="width:${ownerBarPercent.toFixed(1)}%"></div></div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>مساهمتي</span><strong class="money-mask">${fmtMoney(ownerCapital)}</strong></div>
          <div class="partner-metric-cell"><span>نصيبي من الربح</span><strong class="money-mask">${fmtMoney(netProfit)}</strong></div>
          <div class="partner-metric-cell"><span>رأس المال + الربح</span><strong class="money-mask">${fmtMoney(yourExpectedReceivable)}</strong></div>
        </div>
      </div>`;

  const partnerHtml = hasPartners && partners.length ? `
<div style="margin-bottom:10px">
  <button type="button" class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); togglePartnerCard('${uid}')" style="width:100%;justify-content:center;gap:6px">
    <i class="fa-solid fa-handshake"></i> <span id="partnerBtnText_${uid}">إظهار الشركاء (${partners.length})</span>
    <i class="fa-solid fa-chevron-down" id="partnerChev_${uid}" style="font-size:10px;transition:transform 0.2s"></i>
  </button>
  <div id="partnerCard_${uid}" class="partner-detail-drawer">
    ${partnerRowsHtml}
    ${ownerCardHtml}
  </div>
</div>` : '';

  const dateFromBadge = deal.dateFrom ? `<span class="date-badge"><i class="fa-regular fa-calendar"></i> ${fmtDate(deal.dateFrom)}</span>` : '';
  const dateToBadge = deal.dateTo ? `<span class="date-badge">${fmtDate(deal.dateTo)}</span>` : '';
  const whatsappBtn = deal.phone ? `<button type="button" class="btn btn-whatsapp btn-sm" onclick="shareWhatsApp(${jsArg(deal.phone)},${jsArg(personName)},${jsArg(deal.deviceName)},${jsArg(fmtMoney(rem))})" title="واتساب" aria-label="إرسال تذكير واتساب" style="width:38px;height:38px;padding:0;justify-content:center;flex:0;min-width:38px"><i class="fa-brands fa-whatsapp" style="font-size:15px"></i></button>` : '';
  const payBtn = done
    ? `<button type="button" class="btn btn-sm" style="flex:1;justify-content:center;background:var(--green-l);border:1px solid var(--green-b)!important;color:var(--green);cursor:default" disabled><i class="fa-solid fa-circle-check"></i> المبلغ مكتمل</button>`
    : `<button type="button" class="btn btn-pay btn-sm" onclick="openAddPayment('${pid}','${uid}')"><i class="fa-solid fa-plus"></i> دفعة جديدة</button>`;

  const archiveBtn = isFullyDone(deal) && !deal.archived
    ? `<button type="button" class="btn btn-ghost btn-sm" style="width:100%;justify-content:center;color:var(--green);border-color:var(--green-b)!important" onclick="archiveDeal('${pid}','${uid}')"><i class="fa-solid fa-box-archive"></i> نقل إلى الأرشيف</button>`
    : deal.archived
    ? `<button type="button" class="btn btn-ghost btn-sm" style="width:100%;justify-content:center;color:var(--muted)" onclick="unarchiveDeal('${pid}','${uid}')"><i class="fa-solid fa-box-open"></i> استعادة من الأرشيف</button>`
    : '';

  return `
<div class="deal-card${isLate ? ' is-late' : done ? ' is-done' : ''}">
  ${isLate ? `<div class="deal-late-bar"><i class="fa-solid fa-clock"></i>متأخر منذ <span class="num">${fmtNum(late)}</span> يوم — المتبقي: <span class="num money-mask">${fmtMoney(rem)}</span></div>` : ''}
  <div class="deal-row" role="button" tabindex="0" aria-expanded="${isOpen}" onclick="toggleDeal('${escapeHTML(uid)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleDeal('${escapeHTML(uid)}')}">
    <div class="deal-info">
      <div class="deal-name">${escapeHTML(deal.deviceName || 'جهاز بدون اسم')}</div>
      ${(deal.tags||[]).length?`<div class="deal-tags">${deal.tags.map(tag=>`<span class="deal-tag">${escapeHTML(tag)}</span>`).join('')}</div>`:''}
      <div class="deal-dates-row">${dateFromBadge}<span class="date-sep">←</span>${dateToBadge}</div>
      <div class="deal-prog-wrap">
        <div class="deal-prog-track"><div class="deal-prog-fill" style="width:${pct.toFixed(1)}%;background:${pgColor}"></div></div>
        <div class="deal-prog-labels">
          <span>مدفوع: <b class="money-mask" style="color:${pgColor};font-family:'IBM Plex Mono','Tajawal',monospace">${fmtMoney(paid)}</b> (<span class="num">${fmtPct(pct)}</span>)</span>
          <span>الإجمالي: <span class="num money-mask">${fmtMoney(total)}</span></span>
        </div>
      </div>
    </div>
    <div class="deal-right">
      <button type="button" onclick="event.stopPropagation(); toggleDealFavorite('${escapeHTML(uid)}')" style="background:none;border:none;cursor:pointer;font-size:15px;padding:0;line-height:1" title="مفضلة" aria-label="تبديل المفضلة">${deal.favorite ? '<i class="fa-solid fa-star" style="color:#f59e0b"></i>' : '<i class="fa-regular fa-star" style="color:var(--muted)"></i>'}</button>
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
    ${deal.image ? `<div style="margin:8px 0"><button class="btn btn-ghost btn-sm" onclick="viewDealImageById('${uid}')"><i class="fa-solid fa-image"></i> عرض صورة الشيك</button></div>` : ''}
    <div class="pmts-section">
      <div class="pmts-head">
        <span class="pmts-title"><i class="fa-solid fa-receipt" style="margin-left:4px"></i>سجل الدفعات (<span class="num">${(deal.payments||[]).length}</span>)</span>
        ${!done ? `<span class="pmts-rem" style="color:${isLate ? 'var(--red)' : 'var(--amber)'}"><i class="fa-solid fa-coins" style="margin-left:4px"></i>المتبقي على العميل: <span class="money-mask">${fmtMoney(rem)}</span></span>` : `<span class="pmts-rem" style="color:var(--green)"><i class="fa-solid fa-circle-check" style="margin-left:4px"></i>مكتمل بالكامل</span>`}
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
          <button class="btn btn-ghost btn-sm" onclick="openDealStatement('${pid}','${uid}')" title="كشف حساب ومشاركة"><i class="fa-solid fa-file-invoice"></i> كشف</button>
          <button class="btn btn-ghost btn-sm" onclick="openEditDeal('${pid}','${uid}')"><i class="fa-regular fa-pen-to-square"></i> تعديل</button>
          <button class="btn btn-danger btn-sm deal-del-icon-btn" onclick="deleteDeal('${pid}','${uid}')" title="حذف الصفقة" aria-label="حذف الصفقة">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>
      ${archiveBtn}
    </div>
  </div>
</div>`;}

window.viewDealImageById = id => { const deal = findDealById(id); if(deal && deal.image) { document.getElementById('fullDealImage').src = deal.image; openModal('modalImageView'); } };

function renderPersonBlock(p, ci) {
  const deals = p.deals || [];
  const activeDeals = deals.filter(d => !d.archived);
  const pTotal = activeDeals.reduce((sum, d) => sum + dTotal(d), 0);
  const pPaid  = activeDeals.reduce((sum, d) => sum + dPaid(d), 0);
  const pRem   = Math.max(0, round2(pTotal - pPaid));
  const pPct   = pTotal > 0 ? Math.min(100, (pPaid / pTotal) * 100) : 0;
  const lateCount = activeDeals.filter(d => daysLate(d) > 0 && !isDone(d)).length;
  const allDone = activeDeals.length > 0 && pRem <= 0.01;
  const barColor = lateCount > 0 ? 'var(--red)' : allDone ? 'var(--green)' : 'var(--primary)';
  const avatarStateClass = lateCount > 0 ? ' is-late' : allDone ? ' is-done' : '';
  const isPersonOpen = openPersons.has(p.id);
  const dealsHtml = deals.length===0
    ? `<div class="person-empty-deals"><i class="fa-solid fa-file-circle-question"></i>لا توجد صفقات</div>`
    : deals.map((d,i)=>renderDealCard(d,i,p.name,p.id,ci)).join('');

  return `
<div class="person-block">
  <div class="person-head-clean" role="button" tabindex="0" aria-expanded="${isPersonOpen}" aria-controls="content_${escapeHTML(p.id)}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();togglePerson('${escapeHTML(p.id)}')}" onclick="togglePerson('${escapeHTML(p.id)}')">
    <div class="person-head-main">
      <div class="person-avatar-badge${avatarStateClass}">
        ${escapeHTML((p.name||'?').charAt(0))}
      </div>
      <div class="person-info-col">
        <div class="person-title-row">
          <span class="person-name-text">${escapeHTML(p.name)}</span>
          ${lateCount > 0 ? `<span class="person-late-tag"><i class="fa-solid fa-triangle-exclamation"></i> ${fmtNum(lateCount)} متأخرة</span>` : ''}
        </div>
        <div class="person-meta-line">
          ${activeDeals.length > 0 ? `
            <span class="person-meta-group">المتبقي: ${allDone ? `<strong class="is-rem-done">مكتمل</strong>` : `<strong class="money-mask ${lateCount > 0 ? 'is-rem-late' : ''}">${fmtMoney(pRem)}</strong>`}</span>
            <span class="person-meta-group">${fmtDealsCount(activeDeals.length)} · ${fmtPct(pPct)}</span>
          ` : `<span class="person-meta-group">لا توجد صفقات</span>`}
        </div>
        ${activeDeals.length > 0 ? `<div class="person-mini-track"><div class="person-mini-fill" style="width:${pPct.toFixed(1)}%;background:${barColor}"></div></div>` : ''}
      </div>
    </div>
    <div class="person-actions-bar">
      <button type="button" class="person-act-btn" onclick="event.stopPropagation(); togglePersonFavorite('${escapeHTML(p.id)}')" title="مفضلة" aria-label="تبديل مفضلة الشخص">${p.favorite ? '<i class="fa-solid fa-star" style="color:#f59e0b"></i>' : '<i class="fa-regular fa-star"></i>'}</button>
      <button type="button" class="person-act-btn" onclick="event.stopPropagation(); openEditPerson('${escapeHTML(p.id)}')" title="تعديل" aria-label="تعديل الشخص"><i class="fa-regular fa-pen-to-square"></i></button>
      <button type="button" class="person-act-btn is-danger" onclick="event.stopPropagation(); deletePerson('${escapeHTML(p.id)}')" title="حذف" aria-label="حذف الشخص"><i class="fa-solid fa-trash-can"></i></button>
    </div>
  </div>
  <div class="person-deals-wrap" id="content_${escapeHTML(p.id)}" style="display:${isPersonOpen ? 'block' : 'none'}">
    <div class="deals-container">${dealsHtml}</div>
    <button type="button" class="btn btn-ghost btn-sm person-add-deal-btn" onclick="openAddDeal('${escapeHTML(p.id)}')">
      <i class="fa-solid fa-plus"></i> إضافة صفقة جديدة
    </button>
  </div>
</div>`;
}

function updateAlertsBellBadge() {
  const badge = document.getElementById('notifBellCount');
  const menuBadge = document.getElementById('menuAlertsCount');
  const reminderDays = Number(appSettings.reminderDays) || 3;
  let count = 0;
  persons.forEach(p => (p.deals || []).forEach(d => {
    if (d.archived || isDone(d)) return;
    if (daysLate(d) > 0 || isDueWithinDays(d, reminderDays)) count++;
  }));
  const txt = count > 99 ? '99+' : String(count);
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

function render() {
  refreshTagFilter();
  const filtered = getFiltered();
  if(!window._suppressSync && window._syncData) window._syncData();
  ['all','late','active','done','upcoming'].forEach(t=> document.getElementById('cnt-'+t).textContent = fmtNum(countTab(t)));
  const statsBar = document.getElementById('statsBar');
  const tabsBar = document.getElementById('tabsBar');
  const sortBar = document.getElementById('sortBar');
  const statsContainer = document.getElementById('statsContainer');
  updateFavCount();
  updateAlertsBellBadge();
  document.body.classList.toggle('has-thumb-bar', Boolean(window._getUser?.()) || persons.length > 0);

  if(persons.length > 0) {
    tabsBar.style.display = 'block'; statsBar.style.display= 'block'; sortBar.style.display = 'flex';
    const activeDealsForPerson = p => (p.deals||[]).filter(d => !d.archived);
    const tot = persons.reduce((s,p)=>s+activeDealsForPerson(p).reduce((ds,d)=>ds+dTotal(d),0),0);
    const pd  = persons.reduce((s,p)=>s+activeDealsForPerson(p).reduce((ds,d)=>ds+dPaid(d),0),0);
    const rem = Math.max(0, round2(tot-pd));
    const lt  = persons.reduce((s,p)=>s+activeDealsForPerson(p).filter(d=>daysLate(d)>0).length,0);
    const dt  = persons.reduce((s,p)=>s+activeDealsForPerson(p).length,0);
    const totalPartner = persons.reduce((s,p)=>s+activeDealsForPerson(p).reduce((ds,d)=>ds+calcPartnerShare(d),0),0);
    const pct = tot > 0 ? Math.min(100, Math.round((pd / tot) * 100)) : 0;

    statsContainer.innerHTML = `
<div class="stats-bento">
  <div class="stats-bento-cols">
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-wallet" aria-hidden="true"></i><span>الإجمالي</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--text)">${fmtMoney(tot)}</div>
    </div>
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>المحصّل</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--green)">${fmtMoney(pd)}</div>
    </div>
    <div class="stats-bento-col">
      <div class="stats-bento-lbl"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>المتبقي</span></div>
      <div class="stats-bento-val money-mask" style="color:var(--amber)">${fmtMoney(rem)}</div>
    </div>
  </div>
  <div class="stats-bento-prog" aria-hidden="true">
    <div class="stats-bento-prog-fill" style="width:${pct}%"></div>
  </div>
  <div class="stats-bento-foot">
    <div class="stats-bento-meta">
      <span class="stats-bento-chip">${fmtClientsCount(persons.length)}</span>
      <span>·</span>
      <span class="stats-bento-chip">${fmtDealsCount(dt)}</span>
      ${lt > 0 ? `<span>·</span><button type="button" class="stats-bento-link is-danger" onclick="setTab('late')"><i class="fa-solid fa-triangle-exclamation"></i> ${fmtNum(lt)} متأخرة</button>` : ''}
      ${totalPartner > 0 ? `<span>·</span><button type="button" class="stats-bento-link is-info" onclick="openPartnersHub()"><i class="fa-solid fa-handshake"></i> الشركاء: <span class="money-mask">${fmtMoney(totalPartner)}</span></button>` : ''}
    </div>
    <span class="stats-bento-pct">التحصيل ${fmtPct(pct)}</span>
  </div>
</div>`;
  } else {
    tabsBar.style.display = 'none'; statsBar.style.display= 'none'; sortBar.style.display = 'none';
  }

  const list = document.getElementById('personsList');
  const emptyState = document.getElementById('emptyState');
  const noResults = document.getElementById('noResults');
  if(persons.length===0) { emptyState.style.display='block'; noResults.style.display='none'; list.innerHTML=''; }
  else if(filtered.length===0) { emptyState.style.display='none'; noResults.style.display='block'; list.innerHTML=''; }
  else { emptyState.style.display='none'; noResults.style.display='none'; list.innerHTML = filtered.map(p=>renderPersonBlock(p,persons.findIndex(x=>x.id===p.id))).join(''); }
  syncPrivacyMasks();
  requestAnimationFrame(syncSortBarScrollState);
}

// ========== قائمة الهيدر والقائمة الجانبية ==========
function toggleHeaderMoreMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('headerMoreMenu');
  const btn = document.getElementById('btnHeaderMore');
  if (!menu) return;
  const willOpen = !menu.classList.contains('open');
  menu.classList.toggle('open', willOpen);
  if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
}
function closeHeaderMoreMenu() {
  const menu = document.getElementById('headerMoreMenu');
  const btn = document.getElementById('btnHeaderMore');
  if (menu) menu.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}
document.addEventListener('click', e => {
  const wrap = document.querySelector('.header-menu-wrap');
  if (wrap && !wrap.contains(e.target)) closeHeaderMoreMenu();
});
function toggleSidebar(){closeHeaderMoreMenu();const sidebar=document.getElementById('sidebar');const overlay=document.getElementById('sidebarOverlay');if(sidebar.classList.contains('open')){closeSidebar();}else{sidebar.classList.add('open');overlay.classList.add('open');}}
function closeSidebar(){document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('open');}
function toggleSection(id){const el=document.getElementById(id);const arr=document.getElementById('arr-'+id);const isOpen=el.style.display!=='none';document.querySelectorAll('.sidebar-menu').forEach(menu=>{menu.style.display='none';});document.querySelectorAll('[id^="arr-"] i').forEach(icon=>{icon.style.transform='rotate(0deg)';});if(!isOpen){el.style.display='flex';if(arr){const icon=arr.querySelector('i');if(icon)icon.style.transform='rotate(90deg)';}}}
function openSettings(){
  document.getElementById('reminderEnabled').checked=appSettings.reminderEnabled!==false;
  document.getElementById('reminderDays').value=String(appSettings.reminderDays||3);
  document.getElementById('browserNotifications').checked=appSettings.browserNotifications===true;
  document.getElementById('settingsDarkMode').checked=document.body.classList.contains('dark-mode');
  const privChk = document.getElementById('settingsPrivacyMode');
  if(privChk) privChk.checked=document.body.classList.contains('privacy-mode');
  document.getElementById('arabicNumerals').checked=appSettings.arabicNumerals===true;
  openModal('modalSettings');
}
function saveSettings(){
  appSettings={
    ...appSettings,
    reminderEnabled:document.getElementById('reminderEnabled').checked,
    reminderDays:Number(document.getElementById('reminderDays').value)||3,
    arabicNumerals:document.getElementById('arabicNumerals').checked
  };
  try{localStorage.setItem('installmentSettings',JSON.stringify(appSettings));}
  catch(error){console.error('تعذر حفظ التفضيلات:',error);showToast('تعذر حفظ التفضيلات على هذا الجهاز','error');return;}
  render();
  window._syncSettings?.(appSettings);
  window._checkDueReminders?.();
}
function syncThemeControls(enabled){
  const label=document.getElementById('darkModeLabel');
  if(label)label.textContent=enabled?'الوضع الفاتح':'الوضع الليلي';
  const icon=document.querySelector('#btnDarkMode .item-icon');
  if(icon)icon.innerHTML=enabled?'<i class="fa-solid fa-sun"></i>':'<i class="fa-solid fa-moon"></i>';
  const quick=document.getElementById('quickDark');
  if(quick)quick.innerHTML=enabled?'<i class="fa-solid fa-sun"></i>':'<i class="fa-solid fa-moon"></i>';
  const hdrThemeIcon=document.querySelector('#btnHeaderTheme i');
  if(hdrThemeIcon)hdrThemeIcon.className=enabled?'fa-solid fa-sun':'fa-solid fa-moon';
  const hdrThemeLabel=document.getElementById('headerThemeLabel');
  if(hdrThemeLabel)hdrThemeLabel.textContent=enabled?'الوضع الفاتح':'الوضع الليلي';
  const metaTheme=document.querySelector('meta[name="theme-color"]');
  if(metaTheme)metaTheme.setAttribute('content',enabled?'#09090b':'#ffffff');
  const setting=document.getElementById('settingsDarkMode');
  if(setting)setting.checked=enabled;
}
function setDarkMode(enabled){
  document.body.classList.toggle('dark-mode',enabled);
  appSettings.darkMode=enabled;
  syncThemeControls(enabled);
  try{localStorage.setItem('installmentSettings',JSON.stringify(appSettings));}
  catch(error){console.error('تعذر حفظ تفضيل المظهر:',error);showToast('تعذر حفظ تفضيل المظهر','error');}
  window._syncSettings?.(appSettings);
}
function toggleDarkMode(){setDarkMode(!document.body.classList.contains('dark-mode'));}

function syncPrivacyMasks(root = document) {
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

function applyPrivacyUI(enabled) {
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
function setPrivacyMode(enabled) {
  appSettings.privacyMode = Boolean(enabled);
  applyPrivacyUI(Boolean(enabled));
  try { localStorage.setItem('installmentSettings', JSON.stringify(appSettings)); }
  catch (error) { console.error('تعذر حفظ وضع الخصوصية:', error); }
  window._syncSettings?.(appSettings);
}
function togglePrivacyMode() {
  const next = !document.body.classList.contains('privacy-mode');
  setPrivacyMode(next);
  showToast(next ? 'تم تفعيل وضع الخصوصية وإخفاء المبالغ' : 'تم إظهار المبالغ المالية', 'info', 2200);
}
function scrollToTopHome() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function toggleBrowserNotifications(enabled){
  if(!enabled){appSettings.browserNotifications=false;saveSettings();return;}
  if(!('Notification' in window)){document.getElementById('browserNotifications').checked=false;showToast('هذا المتصفح لا يدعم إشعارات سطح المكتب','error');return;}
  let permission=Notification.permission;
  if(permission==='default'){
    try{permission=await Notification.requestPermission();}
    catch(error){console.error('تعذر طلب إذن الإشعارات:',error);document.getElementById('browserNotifications').checked=false;showToast('تعذر طلب إذن الإشعارات من المتصفح','error');return;}
  }
  if(permission!=='granted'){document.getElementById('browserNotifications').checked=false;showToast('لم يتم السماح بإشعارات المتصفح','error');return;}
  appSettings.browserNotifications=true;
  saveSettings();
}
function changeLanguage(){
  document.getElementById('infoTitle').textContent='اللغة';
  document.getElementById('infoContent').innerHTML='<p>واجهة التطبيق متاحة حاليًا باللغة العربية. يمكنك تغيير تنسيق الأرقام من الإعدادات. إضافة ترجمة إنجليزية كاملة تحتاج اعتماد قاموس ترجمة لجميع شاشات التطبيق.</p><button class="btn btn-ghost btn-sm" onclick="closeModal(\'modalInfo\');openSettings()">فتح إعدادات العرض</button>';
  openModal('modalInfo');
}
function openHelp(){
  document.getElementById('infoTitle').textContent='المساعدة والدعم';
  document.getElementById('infoContent').innerHTML='<ul><li>أضف شخصًا ثم أضف صفقة من بطاقة الشخص.</li><li>افتح تفاصيل الصفقة لتسجيل دفعة أو مراجعة سجل الدفعات.</li><li>استخدم النسخ الاحتياطي قبل استيراد بيانات جديدة.</li><li>يمكنك البحث بالاسم أو الجهاز أو رقم الهاتف أو الملاحظات.</li></ul>';
  openModal('modalInfo');
}
function openPrivacy(){
  document.getElementById('infoTitle').textContent='الخصوصية والأمان';
  document.getElementById('infoContent').innerHTML='<p>تُحفظ بيانات الحساب في Firebase Firestore، وتبقى تفضيلات العرض محليًا وعلى حسابك عند توفر الاتصال. استخدم تسجيل الخروج على الأجهزة المشتركة، واحتفظ بنسخة احتياطية آمنة.</p><p>لا تُرسل رسائل واتساب تلقائيًا؛ يفتح التطبيق رسالة لمراجعتها قبل إرسالها. لا تضع معلومات حساسة غير لازمة في الملاحظات أو صور المرفقات.</p>';
  openModal('modalInfo');
}
function openAbout(){
  document.getElementById('infoTitle').textContent='حول متتبع الأقساط';
  document.getElementById('infoContent').innerHTML='<p>إدارة العملاء والصفقات والدفعات بالريال القطري، مع تقارير ونسخ احتياطي وتذكيرات أثناء استخدام الموقع.</p><p>الإصدار 4.0 · الواجهة باللغة العربية.</p>';
  openModal('modalInfo');
}

// ========== تصدير واستيراد ==========
function downloadFile(filename, content, type){
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadCsv(filename, rows){
  const csv=rows.map(row=>row.map(cell=>{
    const value=String(cell??'');
    const safe=/^[\t\r ]*[=+\-@]/.test(value)?`'${value}`:value;
    return `"${safe.replace(/"/g,'""')}"`;
  }).join(',')).join('\r\n');
  downloadFile(filename,`\uFEFF${csv}`,'text/csv;charset=utf-8');
}
function exportData(){
  downloadFile('installment-data.json',JSON.stringify(persons,null,2),'application/json');
  showToast('تم تصدير البيانات بصيغة JSON','success');
}
function exportCsv(){
  const rows=[['record_type','person_id','person_name','person_favorite','deal_id','device_name','phone','device_price','profit','device_count','months','date_from','date_to','status','deal_archived','deal_favorite','check_amount','notes','tags','has_partner','partner_name','partner_type','partner_value','partner_paid','partners_json','sadaqa_payments_json','payment_id','payment_date','payment_amount','payment_note']];
  persons.forEach(person=>{
    rows.push(['person',person.id,person.name,Boolean(person.favorite)]);
    (person.deals||[]).forEach(deal=>{
      const partners=normalizePartners(deal);
      const legacyPartner=partners[0]||{};
      rows.push(['deal',person.id,person.name,Boolean(person.favorite),deal.id,deal.deviceName,deal.phone,deal.devicePrice,deal.profit,deal.deviceCount,deal.months,deal.dateFrom,deal.dateTo,deal.status,Boolean(deal.archived),Boolean(deal.favorite),deal.checkAmount??'',deal.notes,(deal.tags||[]).join('، '),deal.hasPartner||partners.length>0,legacyPartner.name||'',legacyPartner.type||'',legacyPartner.value||0,legacyPartner.paid||0,JSON.stringify(partners),JSON.stringify(deal.sadaqaPayments||[])]);
      (deal.payments||[]).forEach(payment=>rows.push(['payment',person.id,person.name,Boolean(person.favorite),deal.id,deal.deviceName,deal.phone,deal.devicePrice,deal.profit,deal.deviceCount,deal.months,deal.dateFrom,deal.dateTo,deal.status,Boolean(deal.archived),Boolean(deal.favorite),deal.checkAmount??'',deal.notes,(deal.tags||[]).join('، '),deal.hasPartner||partners.length>0,legacyPartner.name||'',legacyPartner.type||'',legacyPartner.value||0,legacyPartner.paid||0,JSON.stringify(partners),JSON.stringify(deal.sadaqaPayments||[]),payment.id,payment.date,payment.amount,payment.note]));
    });
  });
  downloadCsv('installment-data.csv',rows);
  showToast('تم تصدير البيانات بصيغة CSV المتوافقة مع Excel','success');
}
function validateImportedPersons(data){
  if(!Array.isArray(data))throw new Error('الملف لا يحتوي على قائمة أشخاص');
  const seenPeople=new Set(),seenDeals=new Set();
  return data.map(rawPerson=>{
    if(!rawPerson||typeof rawPerson!=='object'||typeof rawPerson.name!=='string'||!rawPerson.name.trim()||!Array.isArray(rawPerson.deals))throw new Error('بيانات أحد الأشخاص غير صالحة');
    let personId=typeof rawPerson.id==='string'&&/^[\w-]{1,100}$/.test(rawPerson.id)?rawPerson.id:genId();
    if(seenPeople.has(personId))personId=genId();
    seenPeople.add(personId);
    const deals=rawPerson.deals.map(rawDeal=>{
      if(!rawDeal||typeof rawDeal!=='object')throw new Error('توجد صفقة غير صالحة');
      const devicePrice=Number(rawDeal.devicePrice??0),profit=Number(rawDeal.profit??0);
      const deviceCount=Number(rawDeal.deviceCount??1),months=Number(rawDeal.months??1);
      if(![devicePrice,profit,deviceCount,months].every(Number.isFinite)||devicePrice<0||profit<0||!Number.isInteger(deviceCount)||deviceCount<1||!Number.isInteger(months)||months<1)throw new Error('توجد صفقة تحتوي على مبالغ أو مدة غير صالحة');
      for(const date of [rawDeal.dateFrom,rawDeal.dateTo])if(date&&!parseISODate(date))throw new Error('توجد صفقة تحتوي على تاريخ غير صالح');
      if(rawDeal.partners!==undefined&&!Array.isArray(rawDeal.partners))throw new Error('قائمة الشركاء في إحدى الصفقات غير صالحة');
      const partners=Array.isArray(rawDeal.partners)?rawDeal.partners.map(partner=>{
        if(!partner||typeof partner!=='object'||Array.isArray(partner)||partner.name!==undefined&&typeof partner.name!=='string')throw new Error('توجد بيانات شريك غير صالحة');
        const type=partner.type||'percent',value=Number(partner.value??0),paid=Number(partner.paid??0);
        if(!['capital','percent','amount','half'].includes(type)||![value,paid].every(Number.isFinite)||value<0||paid<0)throw new Error('توجد بيانات شريك غير صالحة');
        return {...partner,name:(partner.name||'').trim(),type,value,paid};
      }):undefined;
      let dealId=typeof rawDeal.id==='string'&&/^[\w-]{1,100}$/.test(rawDeal.id)?rawDeal.id:genId();
      if(seenDeals.has(dealId))dealId=genId();
      seenDeals.add(dealId);
      const payments=(Array.isArray(rawDeal.payments)?rawDeal.payments:[]).map(payment=>{
        const amount=Number(payment?.amount);
        if(!Number.isFinite(amount)||amount<=0||!parseISODate(payment.date))throw new Error('توجد دفعة بمبلغ أو تاريخ غير صالح');
        return {...payment,id:typeof payment.id==='string'&&/^[\w-]{1,100}$/.test(payment.id)?payment.id:genId(),amount};
      });
      const tags=[...new Set((Array.isArray(rawDeal.tags)?rawDeal.tags:[]).map(tag=>String(tag).trim().slice(0,40)).filter(Boolean))].slice(0,12);
      return {...rawDeal,id:dealId,deviceName:String(rawDeal.deviceName||''),devicePrice,profit,deviceCount,months,tags,payments,...(partners?{partners}:{})};
    });
    return {...rawPerson,id:personId,name:rawPerson.name.trim(),deals};
  });
}
function normalizeLoadedPersons(data){
  if(!Array.isArray(data))throw new Error('بيانات قائمة الأشخاص ليست مصفوفة');
  const personIds=new Set(),dealIds=new Set(),paymentIds=new Set();
  return data.map(raw=>{
    if(!raw||typeof raw!=='object'||!Array.isArray(raw.deals))throw new Error('تركيب بيانات أحد الأشخاص غير صالح');
    let id=typeof raw.id==='string'&&/^[\w-]{1,100}$/.test(raw.id)?raw.id:genId();
    if(personIds.has(id))id=genId();
    personIds.add(id);
    const deals=raw.deals.map(item=>{
      if(!item||typeof item!=='object')throw new Error('تركيب بيانات إحدى الصفقات غير صالح');
      let dealId=typeof item.id==='string'&&/^[\w-]{1,100}$/.test(item.id)?item.id:genId();
      if(dealIds.has(dealId))dealId=genId();
      dealIds.add(dealId);
      const devicePrice=Math.max(0,Number(item.devicePrice)||0);
      const profit=Math.max(0,Number(item.profit)||0);
      const deviceCount=Math.max(1,Math.round(Number(item.deviceCount)||1));
      const months=Math.max(1,Math.round(Number(item.months)||1));
      const payments=(Array.isArray(item.payments)?item.payments:[]).map(payment=>{
        let paymentId=typeof payment?.id==='string'&&/^[\w-]{1,100}$/.test(payment.id)?payment.id:genId();
        if(paymentIds.has(paymentId))paymentId=genId();
        paymentIds.add(paymentId);
        return {...payment,id:paymentId,amount:Math.max(0,Number(payment?.amount)||0)};
      });
      const sadaqaPayments=(Array.isArray(item.sadaqaPayments)?item.sadaqaPayments:[]).map(payment=>{
        let paymentId=typeof payment?.id==='string'&&/^[\w-]{1,100}$/.test(payment.id)?payment.id:genId();
        if(paymentIds.has(paymentId))paymentId=genId();
        paymentIds.add(paymentId);
        return {...payment,id:paymentId,amount:Math.max(0,Number(payment?.amount)||0)};
      });
      const tags=Array.isArray(item.tags)?item.tags.map(tag=>String(tag).slice(0,40)).slice(0,12):[];
      return {...item,id:dealId,deviceName:String(item.deviceName||''),devicePrice,profit,deviceCount,months,tags,payments,sadaqaPayments,image:typeof item.image==='string'&&item.image.startsWith('data:image/')?item.image:null};
    });
    return {...raw,id,name:String(raw.name||'بدون اسم'),deals};
  });
}
window.normalizeLoadedPersons=normalizeLoadedPersons;
function parseCsv(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(quoted&&char==='"'&&text[i+1]==='"'){cell+='"';i++;}
    else if(char==='"'){quoted=!quoted;}
    else if(char===','&&!quoted){row.push(cell);cell='';}
    else if((char==='\n'||char==='\r')&&!quoted){
      if(char==='\r'&&text[i+1]==='\n')i++;
      row.push(cell);if(row.some(value=>value!==''))rows.push(row);
      row=[];cell='';
    }else cell+=char;
  }
  if(quoted)throw new Error('الملف يحتوي على اقتباس CSV غير مكتمل');
  if(cell!==''||row.length){row.push(cell);if(row.some(value=>value!==''))rows.push(row);}
  if(rows.length<2)throw new Error('ملف CSV فارغ أو لا يحتوي على بيانات');
  const headers=rows.shift().map(header=>header.replace(/^\uFEFF/,'').trim());
  const index=Object.fromEntries(headers.map((header,i)=>[header,i]));
  for(const field of ['record_type','person_id','person_name','deal_id'])if(index[field]===undefined)throw new Error(`عمود CSV المطلوب مفقود: ${field}`);
  return rows.map(values=>Object.fromEntries(headers.map((header,i)=>{
    const value=values[i]??'';
    return [header,/^'(?=[=+\-@])/.test(value)?value.slice(1):value];
  })));
}
function csvToPersons(text){
  const rows=parseCsv(text),people=new Map(),deals=new Map(),payments=[];
  const getPerson=row=>{
    const id=row.person_id||genId();
    if(!people.has(id))people.set(id,{id,name:row.person_name,favorite:row.person_favorite==='true',deals:[]});
    else if(row.person_favorite==='true')people.get(id).favorite=true;
    return people.get(id);
  };
  rows.forEach(row=>{
    if(row.record_type==='person'){getPerson(row);return;}
    if(row.record_type!=='deal'&&row.record_type!=='payment')throw new Error('نوع سجل CSV غير معروف');
    const person=getPerson(row);
    const dealKey=JSON.stringify([person.id,row.deal_id]);
    if(!deals.has(dealKey)){
      let partners=[];
      if(row.partners_json) {
        try {
          partners=JSON.parse(row.partners_json);
          if(!Array.isArray(partners))throw new Error('قائمة الشركاء غير صالحة');
        } catch(error) {
          throw new Error('بيانات الشركاء في ملف CSV غير صالحة');
        }
      }
      if(partners.length===0 && row.has_partner==='true') {
        partners=[{name:row.partner_name||'',type:row.partner_type||'amount',value:Number(row.partner_value||0),paid:Number(row.partner_paid||0)}];
      }
      let sadaqaPayments=[];
      if(row.sadaqa_payments_json) {
        try {
          const parsedSadaqaPayments=JSON.parse(row.sadaqa_payments_json);
          if(Array.isArray(parsedSadaqaPayments))sadaqaPayments=parsedSadaqaPayments;
        } catch(error) {
          throw new Error('بيانات دفعات الصدقة في ملف CSV غير صالحة');
        }
      }
      const deal={id:row.deal_id||genId(),deviceName:row.device_name||'',phone:row.phone||'',devicePrice:row.device_price||0,profit:row.profit||0,deviceCount:row.device_count||1,months:row.months||1,dateFrom:row.date_from||'',dateTo:row.date_to||'',status:row.status||'active',archived:row.deal_archived==='true',favorite:row.deal_favorite==='true',...(row.check_amount!==undefined&&row.check_amount!==''?{checkAmount:Number(row.check_amount)}:{}),notes:row.notes||'',tags:(row.tags||'').split(/[،,]/).map(tag=>tag.trim()).filter(Boolean),hasPartner:row.has_partner==='true'||partners.length>0,partners,payments:[],sadaqaPayments};
      deals.set(dealKey,deal);person.deals.push(deal);
    }
    if(row.record_type==='payment')payments.push({dealKey,row});
  });
  payments.forEach(({dealKey,row})=>deals.get(dealKey).payments.push({id:row.payment_id||genId(),date:row.payment_date,amount:row.payment_amount,note:row.payment_note||''}));
  return [...people.values()];
}
function importData(){
  const input=document.createElement('input');input.type='file';input.accept='.json,.csv,application/json,text/csv';
  input.onchange=()=>{
    const file=input.files?.[0];if(!file)return;
    const reader=new FileReader();
    reader.onerror=()=>showToast('تعذرت قراءة الملف من الجهاز','error');
    reader.onload=()=>{
      try{
        const raw=file.name.toLowerCase().endsWith('.csv')?csvToPersons(String(reader.result||'')):(()=>{
          const parsed=JSON.parse(String(reader.result||''));
          return Array.isArray(parsed)?parsed:parsed?.data;
        })();
        const imported=validateImportedPersons(raw);
        showConfirm('استبدال بيانات الحساب؟',`سيتم استبدال بياناتك الحالية بـ ${imported.length} شخص. نزّل نسخة احتياطية قبل المتابعة.`,()=>{
          persons=imported;recordActivity('استيراد بيانات',`${imported.length} شخص`);render();window._syncData?.();
          showToast('تم استيراد البيانات والتحقق منها','success');
        },'استبدال');
      }catch(error){console.error('فشل استيراد البيانات:',error);showToast(`تعذر الاستيراد: ${escapeHTML(error.message||'الملف غير صالح')}`,'error',5000);}
    };
    reader.readAsText(file);
  };
  input.click();
}
function createBackup(){
  const backup={date:new Date().toISOString(),data:JSON.parse(JSON.stringify(persons)),activityLog:JSON.parse(JSON.stringify(activityLog))};
  downloadFile(`backup-${todayISO()}.json`,JSON.stringify(backup,null,2),'application/json');
  showToast('تم تنزيل النسخة الاحتياطية','success');
}

// ========== تهيئة التاريخ ==========
(function initDateSelects(){const now=new Date();for(let i=1;i<=31;i++){['d_from_d','d_to_d'].forEach(id=>{const el=document.getElementById(id);if(el)el.add(new Option(i,i));});}MN.forEach((m,i)=>{['d_from_m','d_to_m'].forEach(id=>{const el=document.getElementById(id);if(el)el.add(new Option(m,i+1));});});for(let y=now.getFullYear()-2;y<=now.getFullYear()+5;y++){['d_from_y','d_to_y'].forEach(id=>{const el=document.getElementById(id);if(el)el.add(new Option(y,y));});}})();

// ========== لوحة التحكم ==========
function openDashboard() {
  const period = todayISO().slice(0,7);
  renderDashboard(period);
  openModal('modalDashboard');
}

function reportPaymentsForMonth(month) {
  return persons.flatMap(person => (person.deals||[]).flatMap(deal => (deal.payments||[])
    .filter(payment => month==='all' || String(payment.date||'').startsWith(month))
    .map(payment => ({person,deal,payment}))));
}

function renderDashboard(period) {
  const deals=persons.flatMap(person => (person.deals||[]).map(deal=>({person,deal})));
  const activeDeals=deals.filter(item=>!item.deal.archived);
  const payments=reportPaymentsForMonth(period);
  const totalAmount=activeDeals.reduce((sum,item)=>sum+dTotal(item.deal),0);
  const totalPaid=activeDeals.reduce((sum,item)=>sum+dPaid(item.deal),0);
  const remaining=Math.max(0,round2(totalAmount-totalPaid));
  const late=activeDeals.filter(item=>daysLate(item.deal)>0);
  const upcoming=activeDeals.filter(item=>isDueWithinDays(item.deal,30)).sort((a,b)=>a.deal.dateTo.localeCompare(b.deal.dateTo));
  const collected=payments.reduce((sum,item)=>sum+Number(item.payment.amount||0),0);
  const profit=activeDeals.reduce((sum,item)=>sum+calcYourNetProfit(item.deal),0);
  const ownerCapital=activeDeals.reduce((sum,item)=>sum+calcYourCapital(item.deal),0);
  const ownerReceivable=ownerCapital+profit;
  const sadaqa=activeDeals.reduce((sum,item)=>sum+calcSadaqaAmount(item.deal),0);
  const sadaqaPaid=activeDeals.reduce((sum,item)=>sum+calcSadaqaPaid(item.deal),0);
  const sadaqaRemaining=Math.max(0,round2(sadaqa-sadaqaPaid));
  const partnerSummary=new Map();
  activeDeals.forEach(({deal})=>{
    const profitAll=Number(deal.profit||0)*Number(deal.deviceCount||1);
    const capital=Number(deal.devicePrice||0)*Number(deal.deviceCount||1);
    allocatePartnerProfitShares(normalizePartners(deal),profitAll,capital).forEach(({partner,share})=>{
      const name=partner.name||'شريك بدون اسم';
      const row=partnerSummary.get(name)||{capital:0,profit:0,deals:0};
      row.capital+=partner.paid;
      row.profit+=share;
      row.deals+=1;
      partnerSummary.set(name,row);
    });
  });
  const partnerReportHtml=[...partnerSummary.entries()].map(([name,item])=>`
    <div class="report-row"><div><strong>${escapeHTML(name)}</strong><div>${fmtDealsCount(item.deals)} · رأس المال <span class="money-mask">${fmtMoney(item.capital)}</span></div></div><strong style="color:var(--blue)">ربح مستحق <span class="money-mask">${fmtMoney(item.profit)}</span></strong></div>
  `).join('');
  const monthOptions=[];
  const now=new Date();
  for(let offset=0;offset<12;offset++){
    const date=new Date(now.getFullYear(),now.getMonth()-offset,1);
    const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
    monthOptions.push(`<option value="${key}" ${period===key?'selected':''}>${escapeHTML(new Intl.DateTimeFormat('ar',{month:'long',year:'numeric'}).format(date))}</option>`);
  }
  monthOptions.push(`<option value="all" ${period==='all'?'selected':''}>كل الفترات</option>`);
  const chartMonths=[];
  for(let offset=5;offset>=0;offset--){
    const date=new Date(now.getFullYear(),now.getMonth()-offset,1);
    const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
    const amount=reportPaymentsForMonth(key).reduce((sum,item)=>sum+Number(item.payment.amount||0),0);
    chartMonths.push({key,label:new Intl.DateTimeFormat('ar',{month:'short'}).format(date),amount});
  }
  const maxAmount=Math.max(1,...chartMonths.map(item=>item.amount));
  const chart=chartMonths.map(item=>`<div class="report-month"><span class="money-mask">${escapeHTML(fmtMoney(item.amount))}</span><div class="report-bar" style="height:${Math.max(3,item.amount/maxAmount*85)}%"></div><span>${escapeHTML(item.label)}</span></div>`).join('');
  const schedule=[...late.map(item=>({...item,lateDays:daysLate(item.deal)})),...upcoming.map(item=>({...item,lateDays:0}))]
    .filter((item,index,array)=>array.findIndex(other=>other.deal.id===item.deal.id)===index)
    .slice(0,12);
  const scheduleHtml=schedule.length? schedule.map(item=>`<div class="report-row"><div><strong>${escapeHTML(item.deal.deviceName||'بدون اسم')}</strong><div>${escapeHTML(item.person.name)} · ${item.lateDays?`متأخر ${fmtNum(item.lateDays)} يوم`:`الاستحقاق ${fmtDate(item.deal.dateTo)}`}</div></div><div><strong class="money-mask">${fmtMoney(Math.max(0,dTotal(item.deal)-dPaid(item.deal)))}</strong><br><button class="btn btn-ghost btn-sm" onclick="focusDeal('${escapeHTML(item.person.id)}','${escapeHTML(item.deal.id)}')">عرض الصفقة</button></div></div>`).join(''):'<p class="settings-note">لا توجد أقساط متأخرة أو مستحقة خلال 30 يومًا.</p>';
  const ownerCapitalRecovered = activeDeals.reduce((sum, item) => {
    const capitalAll = Number(item.deal.devicePrice || 0) * Number(item.deal.deviceCount || 1);
    return sum + Math.min(dPaid(item.deal), capitalAll);
  }, 0);
  const realizedCashProfit = activeDeals.reduce((sum, item) => {
    const capitalAll = Number(item.deal.devicePrice || 0) * Number(item.deal.deviceCount || 1);
    return sum + Math.max(0, round2(dPaid(item.deal) - capitalAll));
  }, 0);
  const cards=[
    ['عدد الصفقات',fmtNum(activeDeals.length)],['قيمة الصفقات',fmtMoney(totalAmount)],['المحصل','period'],
    ['إجمالي المدفوع',fmtMoney(totalPaid)],['المتبقي',fmtMoney(remaining)],['مستحقاتي المتوقعة',fmtMoney(ownerReceivable),'owner-total'],
    ['رأس مالي المتوقع استرداده',fmtMoney(ownerCapital)],['صافي أرباحي بعد الشركاء',fmtMoney(profit)],
    ['رأس المال المسترد فعلياً',fmtMoney(ownerCapitalRecovered)],['الأرباح المحصلة فعلياً',fmtMoney(realizedCashProfit)],
    ['المتأخرة',fmtNum(late.length)],['الصدقة المستحقة (1%)',fmtMoney(sadaqa)],
    ['الصدقة المدفوعة',fmtMoney(sadaqaPaid)],['الصدقة المتبقية',fmtMoney(sadaqaRemaining)]
  ].map(([label,value,variant])=>`<div class="dashboard-card${variant==='owner-total'?' dashboard-card-owner-total':''}"><div class="dashboard-card-label">${label==='المحصل'?`المحصل · ${period==='all'?'كل الفترات':escapeHTML(period)}`:escapeHTML(label)}</div><div class="dashboard-card-value ${String(value).includes('ر.ق') || value==='period' ? 'money-mask' : ''}">${value==='period'?fmtMoney(collected):escapeHTML(value)}</div>${variant==='owner-total'?'<div class="dashboard-card-note">رأس مالك + صافي ربحك بعد الشركاء، قبل الصدقة</div>':''}</div>`).join('');
  const dashEl = document.getElementById('dashboardContent');
  dashEl.innerHTML=`
    <div class="dashboard-filters"><label for="dashboardPeriod">الفترة:</label><select id="dashboardPeriod" onchange="renderDashboard(this.value)">${monthOptions.join('')}</select>
      <button class="btn btn-ghost btn-sm" onclick="closeModal('modalDashboard'); openPartnersHub()"><i class="fa-solid fa-handshake"></i> ملف الشركاء</button>
      <button class="btn btn-ghost btn-sm" onclick="openSadaqaDetails()"><i class="fa-solid fa-hand-holding-heart"></i> إدارة الصدقة</button>
      <button class="btn btn-ghost btn-sm" onclick="exportReportCsv(document.getElementById('dashboardPeriod').value)"><i class="fa-solid fa-file-csv"></i> تصدير التقرير CSV</button>
      <button class="btn btn-ghost btn-sm" onclick="printDashboard()"><i class="fa-solid fa-print"></i> طباعة</button>
    </div>
    <div class="dashboard-grid">${cards}</div>
    <h3 class="section-heading">ملخص الشركاء</h3><div class="report-list">${partnerReportHtml||'<p class="settings-note">لا توجد مساهمات شركاء.</p>'}</div>
    <h3 class="section-heading">التحصيل خلال آخر 6 أشهر</h3><div class="report-chart">${chart}</div>
    <h3 class="section-heading">الأقساط المتأخرة والقادمة</h3><div class="report-list">${scheduleHtml}</div>`;
  syncPrivacyMasks(dashEl);
}

function focusDeal(pid,did){
  closeModal('modalDashboard');
  closeModal('modalPartnersHub');
  closeModal('modalAlertsHub');
  activeTab='all'; periodFilter='all'; tagFilter='all';
  document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active', el.dataset.t==='all'));
  const pf=document.getElementById('periodFilter'); if(pf) pf.value='all';
  const deal=persons.find(person=>person.id===pid)?.deals?.find(item=>item.id===did);
  if(deal){ openPersons.add(pid); openDetails.clear(); openDetails.add(did); }
  render();
  if(!deal)return;
  const detail=document.getElementById(`det_${did}`);
  setTimeout(()=>detail?.scrollIntoView({behavior:'smooth',block:'center'}),100);
}

function exportReportCsv(month) {
  const rows=[['العميل','الصفقة','رقم العميل','تاريخ الدفعة','المبلغ','ملاحظة','رأس مال الشركاء','أرباح الشركاء','صافي ربحك','الصدقة المستحقة','الصدقة المدفوعة','الصدقة المتبقية']];
  reportPaymentsForMonth(month).forEach(({person,deal,payment})=>{
    rows.push([
      person.name,deal.deviceName,deal.phone,payment.date,payment.amount,payment.note,
      normalizePartners(deal).reduce((sum,partner)=>sum+partner.paid,0),
      calcPartnerShare(deal),
      calcYourNetProfit(deal),
      calcSadaqaAmount(deal),
      calcSadaqaPaid(deal),
      calcSadaqaRemaining(deal)
    ]);
  });
  downloadCsv(`installment-report-${month}.csv`,rows);
}

function printDashboard(){
  document.body.classList.add('print-dashboard');
  const cleanup=()=>document.body.classList.remove('print-dashboard');
  window.addEventListener('afterprint',cleanup,{once:true});
  window.print();
  setTimeout(cleanup,60000);
}

// ========== تفاصيل الصدقة ==========
function openSadaqaDetails() {
  closeModal('modalDashboard');
  let totalSadaqa = 0; let totalPaid = 0; let dealsList = '';
  let allPayments = [];
  persons.forEach(p => { (p.deals||[]).forEach(d => { if(d.archived) return; (d.sadaqaPayments||[]).forEach(pmt => { allPayments.push({ ...pmt, person: p.name, deal: d.deviceName || 'بدون اسم', dealId:d.id }); }); }); });
  totalPaid = allPayments.reduce((s,pmt) => s + Number(pmt.amount || 0), 0);
  persons.forEach(p => { (p.deals||[]).forEach(d => {
    if(d.archived) return;
    const sadaqa = calcSadaqaAmount(d);
    const paidForDeal = calcSadaqaPaid(d);
    const rem = calcSadaqaRemaining(d);
    totalSadaqa += sadaqa;
    const status = sadaqa <= 0 ? 'غير مستحقة' : rem <= 0 ? 'مدفوعة بالكامل' : paidForDeal > 0 ? 'مدفوعة جزئيًا' : 'غير مدفوعة';
    const statusColor = rem <= 0 ? '#059669' : paidForDeal > 0 ? '#D97706' : '#DC2626';
    const remainingLabel=sadaqa>0?`<span class="money-mask">${fmtMoney(rem)}</span> متبقية`:'لا يوجد مبلغ مستحق';
    dealsList += `<div class="report-row"><div><strong>${escapeHTML(d.deviceName || 'بدون اسم')}</strong><div>${escapeHTML(p.name)} · <span style="color:${statusColor}">${status}</span></div></div><div style="text-align:left"><strong style="color:${sadaqa>0?'#DC2626':'#64748B'}">${remainingLabel}</strong><div>مدفوع <span class="money-mask">${fmtMoney(paidForDeal)}</span> من <span class="money-mask">${fmtMoney(sadaqa)}</span></div>${rem > 0 ? `<button class="btn btn-ghost btn-sm" onclick="markSadaqaPaid('${escapeHTML(d.id)}')">تسجيل دفع المتبقي</button>` : ''}</div></div>`;
  }); });
  const remaining = Math.max(0, round2(totalSadaqa - totalPaid));
  let paymentsHtml = allPayments.length === 0 ? '<div class="settings-note">لا توجد مدفوعات بعد</div>' : allPayments.map(pmt => `<div class="report-row"><span>${fmtDate(pmt.date)} · ${escapeHTML(pmt.deal)} (${escapeHTML(pmt.person)})${pmt.note ? ' · ' + escapeHTML(pmt.note) : ''}</span><div style="text-align:left"><strong class="money-mask" style="color:#059669">${fmtMoney(pmt.amount)}</strong><div style="display:flex;gap:4px;justify-content:flex-end;margin-top:4px"><button class="btn btn-ghost btn-sm" onclick="editSadaqaPayment(${jsArg(pmt.dealId)},${jsArg(pmt.id)})">تعديل</button><button class="btn btn-ghost btn-sm" onclick="deleteSadaqaPayment(${jsArg(pmt.dealId)},${jsArg(pmt.id)})" style="color:#DC2626">حذف</button></div></div></div>`).join('');
  
  const html = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-bottom:16px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-hand-holding-heart" style="margin-left:3px"></i>إجمالي الصدقة</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#059669">${fmtMoney(totalSadaqa)}</div>
        <div style="font-size:8px;color:var(--muted);margin-top:2px">1% من صافي ربحك</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-check" style="margin-left:3px;color:#059669"></i>مدفوعة</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#059669">${fmtMoney(totalPaid)}</div>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:12px;text-align:center">
        <div style="font-size:10px;color:var(--muted)"><i class="fa-solid fa-circle-xmark" style="margin-left:3px;color:#DC2626"></i>متبقية</div>
        <div class="money-mask" style="font-size:16px;font-weight:900;color:#DC2626">${fmtMoney(remaining)}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input class="inp" type="number" id="sadaqaAmount" placeholder="المبلغ..." style="flex:1 1 100px;padding:8px"/>
      <input class="inp" id="sadaqaNote" placeholder="ملاحظة (اختياري)..." style="flex:2 1 150px;padding:8px"/>
      <button class="btn btn-sm" style="background:rgba(5,150,105,0.1);border:1px solid rgba(5,150,105,0.3);color:#059669;white-space:nowrap" onclick="paySadaqa()"><i class="fa-solid fa-hand-holding-heart" style="margin-left:4px"></i>دفع</button>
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
  const sadaqaEl = document.getElementById('sadaqaContent');
  sadaqaEl.innerHTML = html;
  syncPrivacyMasks(sadaqaEl);
  openModal('modalSadaqa');
}

function paySadaqa() {
  let amount = Number(document.getElementById('sadaqaAmount')?.value);
  if(!amount || amount <= 0) { showToast('أدخل مبلغ صحيح', 'error'); return; }
  let allPayments = [];
  persons.forEach(p => { (p.deals||[]).forEach(d => { if(d.archived) return; (d.sadaqaPayments||[]).forEach(pmt => { allPayments.push({...pmt, person: p.name, deal: d.deviceName || 'بدون اسم', dealId: d.id}); }); }); });
  const totalSadaqa = persons.reduce((sum,p)=>sum+(p.deals||[]).filter(d=>!d.archived).reduce((dealSum,d)=>dealSum+calcSadaqaAmount(d),0),0);
  const totalPaid = allPayments.reduce((s,pmt) => s + Number(pmt.amount || 0), 0);
  const remaining = Math.max(0, round2(totalSadaqa - totalPaid));
  if(amount > remaining + 0.01) { showToast('المبلغ أكبر من المتبقي (' + fmtMoney(remaining) + ')', 'error'); return; }
  let remainingAmount = amount;
  const note = document.getElementById('sadaqaNote')?.value?.trim() || '';
  for(let p of persons) { for(let d of (p.deals||[])) { if(d.archived) continue; if(remainingAmount <= 0) break; const remainingForDeal = calcSadaqaRemaining(d); if(remainingForDeal > 0) { const payAmount = round2(Math.min(remainingAmount, remainingForDeal)); d.sadaqaPayments = d.sadaqaPayments || []; d.sadaqaPayments.push({ id: genId(), date: todayISO(), amount: payAmount, note: note }); remainingAmount = round2(remainingAmount - payAmount); } } if(remainingAmount <= 0) break; }
  document.getElementById('sadaqaAmount').value = ''; document.getElementById('sadaqaNote').value = '';
  recordActivity('تسجيل مبلغ صدقة',fmtMoney(amount));
  render();
  showToast(`<i class="fa-solid fa-hand-holding-heart"></i> تم توزيع ${fmtMoney(amount)} على الصفقات`, 'success');
  openSadaqaDetails();
}

function markSadaqaPaid(dealId) {
  const deal=findDealById(dealId);
  if(!deal){showToast('تعذر العثور على الصفقة','error');return;}
  const amount=calcSadaqaRemaining(deal);
  if(amount<=0){showToast('الصدقة مسجلة كمدفوعة بالكامل','info');return;}
  deal.sadaqaPayments=deal.sadaqaPayments||[];
  deal.sadaqaPayments.push({id:genId(),date:todayISO(),amount,note:'تسجيل دفع المتبقي'});
  recordActivity('تسجيل دفع الصدقة',`${deal.deviceName||'صفقة'} · ${fmtMoney(amount)}`);
  render();
  if(document.getElementById('modalSadaqa')?.classList.contains('open'))openSadaqaDetails();
  showToast(`تم تسجيل دفع الصدقة ${fmtMoney(amount)}`,'success');
}

function editSadaqaPayment(dealId,paymentId) {
  const deal=findDealById(dealId);
  const payment=deal?.sadaqaPayments?.find(item=>item.id===paymentId);
  if(!payment){showToast('تعذر العثور على دفعة الصدقة','error');return;}
  const maximum=Math.max(0, round2(calcSadaqaAmount(deal)-(calcSadaqaPaid(deal)-Number(payment.amount||0))));
  ctx = { sadaqaDealId: dealId, sadaqaPaymentId: paymentId, sadaqaMax: maximum };
  const amtEl = document.getElementById('es_amount');
  const noteEl = document.getElementById('es_note');
  const hintEl = document.getElementById('es_hint');
  if(!amtEl) return;
  amtEl.value = String(payment.amount);
  amtEl.max = maximum.toFixed(2);
  if(noteEl) noteEl.value = payment.note || '';
  if(hintEl) hintEl.textContent = `الحد الأقصى: ${fmtMoney(maximum)}`;
  openModal('modalEditSadaqa');
}

function saveEditedSadaqaPayment() {
  const deal = findDealById(ctx.sadaqaDealId);
  const payment = deal?.sadaqaPayments?.find(item => item.id === ctx.sadaqaPaymentId);
  if(!deal || !payment){ closeModal('modalEditSadaqa'); showToast('تعذر العثور على دفعة الصدقة','error'); return; }
  const amount = Number(document.getElementById('es_amount').value);
  if(!Number.isFinite(amount) || amount <= 0){ showToast('أدخل مبلغًا صحيحًا أكبر من صفر','error'); return; }
  const maximum = Math.max(0, round2(calcSadaqaAmount(deal) - (calcSadaqaPaid(deal) - Number(payment.amount || 0))));
  if(amount > maximum + 0.01){ showToast(`المبلغ يتجاوز المستحق لهذه الصفقة (${fmtMoney(maximum)})`,'error'); return; }
  payment.amount = amount;
  payment.note = document.getElementById('es_note')?.value?.trim() || '';
  recordActivity('تعديل دفعة صدقة', `${deal.deviceName||'صفقة'} · ${fmtMoney(amount)}`);
  closeModal('modalEditSadaqa');
  render();
  openSadaqaDetails();
  showToast('تم تعديل دفعة الصدقة','success');
}

function deleteSadaqaPayment(dealId,paymentId) {
  const deal=findDealById(dealId);
  if(!deal){showToast('تعذر العثور على الصفقة','error');return;}
  const idx = (deal.sadaqaPayments || []).findIndex(item => item.id === paymentId);
  const payment = idx >= 0 ? deal.sadaqaPayments[idx] : null;
  if(!payment){showToast('تعذر العثور على دفعة الصدقة','error');return;}
  const backup = { ...payment };
  showConfirm('حذف دفعة الصدقة؟',`سيعود ${fmtMoney(payment.amount)} إلى المبلغ المتبقي`,()=>{
    deal.sadaqaPayments=deal.sadaqaPayments.filter(item=>item.id!==paymentId);
    recordActivity('حذف دفعة صدقة',`${deal.deviceName||'صفقة'} · ${fmtMoney(payment.amount)}`);
    render();
    openSadaqaDetails();
    showToast('تم حذف دفعة الصدقة','success', 5000, null, () => {
      deal.sadaqaPayments = deal.sadaqaPayments || [];
      deal.sadaqaPayments.splice(Math.min(idx, deal.sadaqaPayments.length), 0, backup);
      recordActivity('تراجع عن حذف صدقة', `${deal.deviceName||'صفقة'} · ${fmtMoney(backup.amount)}`);
      render();
      if(document.getElementById('modalSadaqa')?.classList.contains('open')) openSadaqaDetails();
      showToast('تمت استعادة دفعة الصدقة', 'info');
    });
  });
}

// ========== المفضلة ==========
function toggleDealFavorite(did) { const deal = findDealById(did); if(deal) { deal.favorite = !deal.favorite; recordActivity(deal.favorite?'إضافة صفقة للمفضلة':'إزالة صفقة من المفضلة',deal.deviceName||'صفقة'); render(); showToast(deal.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i> أضيف للمفضلة' : '<i class="fa-regular fa-star"></i> أزيل من المفضلة', 'info'); } }
function togglePersonFavorite(pid) { const p = persons.find(x => x.id === pid); if(p) { p.favorite = !p.favorite; recordActivity(p.favorite?'إضافة شخص للمفضلة':'إزالة شخص من المفضلة',p.name); render(); showToast(p.favorite ? '<i class="fa-solid fa-star" style="color:#FFD700"></i> أضيف الشخص للمفضلة' : '<i class="fa-regular fa-star"></i> أزيل الشخص للمفضلة', 'info'); } }

function getFavoritesList(type = 'all') {
  const filtered = [];
  persons.forEach(p => {
    const activeDeals = (p.deals||[]).filter(d => !d.archived);
    if(type === 'persons') {
      if(p.favorite && activeDeals.length > 0) filtered.push({...p, deals: activeDeals});
    } else if(type === 'deals') {
      const favDeals = activeDeals.filter(d => d.favorite);
      if(favDeals.length > 0) filtered.push({...p, deals: favDeals});
    } else {
      if(p.favorite && activeDeals.length > 0) filtered.push({...p, deals: activeDeals});
      else {
        const favDeals = activeDeals.filter(d => d.favorite);
        if(favDeals.length > 0) filtered.push({...p, deals: favDeals});
      }
    }
  });
  return filtered;
}

function showFavorites() {
  const filtered = getFavoritesList('all');
  if(filtered.length === 0) { showToast('لا توجد عناصر في المفضلة', 'info'); return; }
  filtered.forEach(p => openPersons.add(p.id));
  document.getElementById('personsList').innerHTML = '<div style="text-align:center;margin-bottom:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' + '<button class="btn btn-ghost btn-sm" onclick="render()"><i class="fa-solid fa-house" style="margin-left:4px"></i>الرئيسية</button>' + '<button class="btn btn-ghost btn-sm active" onclick="showFavoritesFilter(\'all\')"><i class="fa-solid fa-layer-group" style="margin-left:4px"></i>عرض الكل</button>' + '<button class="btn btn-ghost btn-sm" onclick="showFavoritesFilter(\'persons\')"><i class="fa-solid fa-user" style="margin-left:4px"></i>الأشخاص</button>' + '<button class="btn btn-ghost btn-sm" onclick="showFavoritesFilter(\'deals\')"><i class="fa-solid fa-file-contract" style="margin-left:4px"></i>الصفقات</button>' + '</div>' + filtered.map(p => renderPersonBlock(p, persons.findIndex(x => x.id === p.id))).join('');
  document.getElementById('emptyState').style.display = 'none'; document.getElementById('noResults').style.display = 'none';
}

function updateFavCount() { let cnt = 0; persons.forEach(p => { if(p.favorite) cnt++; (p.deals||[]).forEach(d => { if(!d.archived && d.favorite) cnt++; }); }); const el = document.getElementById('cnt-fav'); if(el) el.textContent = cnt; }

function recordActivity(action, details=''){
  activityLog.unshift({id:genId(),at:new Date().toISOString(),action,details:String(details).slice(0,160)});
  activityLog=activityLog.slice(0,50);
  const userId=window._getUser?.()?.uid||'local';
  try{localStorage.setItem(`installmentActivity:${userId}`,JSON.stringify(activityLog));}
  catch(error){console.error('تعذر حفظ سجل النشاطات:',error);}
  window._syncActivity?.(activityLog);
}
window._applyActivityLog=log=>{
  activityLog=Array.isArray(log)?log.slice(0,50):[];
  const userId=window._getUser?.()?.uid||'local';
  try{localStorage.setItem(`installmentActivity:${userId}`,JSON.stringify(activityLog));}
  catch(error){console.error('تعذر حفظ سجل النشاطات المتزامن:',error);}
};
function openActivityLog(){
  const fmtAt = raw => { const d = raw ? new Date(raw) : null; return !d || Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('ar',{dateStyle:'medium',timeStyle:'short'}).format(d); };
  const rows=activityLog.length?activityLog.map(item=>`<div class="report-row"><div><strong>${escapeHTML(item.action)}</strong><div>${escapeHTML(item.details||'')}</div></div><span>${escapeHTML(fmtAt(item.at))}</span></div>`).join(''):'<p class="settings-note">لا توجد نشاطات مسجلة بعد.</p>';
  document.getElementById('infoTitle').textContent='سجل النشاطات';
  document.getElementById('infoContent').innerHTML=`<p class="settings-note">آخر 50 إجراءً على الحساب.</p><div class="report-list">${rows}</div>`;
  openModal('modalInfo');
}

function showFavoritesFilter(type) {
  const filtered = getFavoritesList(type);
  if(filtered.length === 0) { showToast('لا توجد عناصر', 'info'); return; }
  filtered.forEach(p => openPersons.add(p.id));
  document.getElementById('personsList').innerHTML = '<div style="text-align:center;margin-bottom:16px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' + '<button class="btn btn-ghost btn-sm" onclick="render()"><i class="fa-solid fa-house" style="margin-left:4px"></i>الرئيسية</button>' + '<button class="btn btn-ghost btn-sm' + (type==='all'?' active':'') + '" onclick="showFavoritesFilter(\'all\')"><i class="fa-solid fa-layer-group" style="margin-left:4px"></i>عرض الكل</button>' + '<button class="btn btn-ghost btn-sm' + (type==='persons'?' active':'') + '" onclick="showFavoritesFilter(\'persons\')"><i class="fa-solid fa-user" style="margin-left:4px"></i>الأشخاص</button>' + '<button class="btn btn-ghost btn-sm' + (type==='deals'?' active':'') + '" onclick="showFavoritesFilter(\'deals\')"><i class="fa-solid fa-file-contract" style="margin-left:4px"></i>الصفقات</button>' + '</div>' + filtered.map(p => renderPersonBlock(p, persons.findIndex(x => x.id === p.id))).join('');
  document.getElementById('emptyState').style.display = 'none'; document.getElementById('noResults').style.display = 'none';
}

// ========== عرض أولي ==========
render();

// ========== تنبيه الأقساط ==========
let alertTimer = null;
function showAlert(title, body) { const overlay = document.getElementById('alertOverlay'); const bar = document.getElementById('alertBar'); const line = document.getElementById('alertLine'); const titleEl = document.getElementById('alertTitle'); const bodyEl = document.getElementById('alertBody'); if(!overlay || !bar) return; titleEl.textContent = title || 'تنبيه أقساط'; bodyEl.innerHTML = body || ''; line.style.transition = 'none'; line.style.width = '0%'; setTimeout(() => { line.style.transition = 'width 5s linear'; line.style.width = '100%'; }, 50); overlay.classList.add('show'); bar.classList.add('show'); clearTimeout(alertTimer); alertTimer = setTimeout(closeAlert, 5000); }
function closeAlert() { clearTimeout(alertTimer); const bar = document.getElementById('alertBar'); const overlay = document.getElementById('alertOverlay'); if(bar) bar.classList.remove('show'); if(overlay) overlay.classList.remove('show'); }

function checkDueReminders(){
  if(appSettings.reminderEnabled===false||!persons.length)return;
  const reminders=[];
  persons.forEach(person=>(person.deals||[]).forEach(deal=>{
    if(deal.archived||isDone(deal)||!deal.dateTo)return;
    const lateDays=daysLate(deal);
    if(lateDays>0)reminders.push({person,deal,lateDays});
    else if(isDueWithinDays(deal,Number(appSettings.reminderDays)||3)){
      const due=parseISODate(deal.dateTo),today=parseISODate(todayISO());
      reminders.push({person,deal,daysLeft:utcDayNum(due)-utcDayNum(today)});
    }
  }));
  if(!reminders.length)return;
  const today=todayISO();
  const reminderKey=`remindersShownOn:${window._getUser?.()?.uid||'local'}`;
  try{if(localStorage.getItem(reminderKey)===today)return;localStorage.setItem(reminderKey,today);}
  catch(error){console.error('تعذر حفظ حالة التذكير اليومية:',error);}
  const message=reminders.slice(0,8).map(({person,deal,daysLeft,lateDays})=>
    `${escapeHTML(deal.deviceName||'صفقة')} · ${escapeHTML(person.name)} — ${lateDays?`متأخر ${fmtNum(lateDays)} يوم`:`بعد ${fmtNum(daysLeft)} يوم`} · ${escapeHTML(fmtMoney(Math.max(0,dTotal(deal)-dPaid(deal))))}`
  ).join('\n');
  if(appSettings.browserNotifications&&'Notification' in window&&Notification.permission==='granted'){
    try{new Notification('تذكير بالأقساط',{body:message.replace(/\n/g,' | '),icon:'./icon-192.png'});}
    catch(error){console.error('تعذر عرض إشعار المتصفح:',error);showToast('تعذر عرض إشعار المتصفح','error');}
  }else{
    showAlert('تذكير بالأقساط',message.replace(/\n/g,'<br>'));
  }
}
window._checkDueReminders=checkDueReminders;
window._applySettings=settings=>{
  appSettings={...appSettings,...settings};
  try{localStorage.setItem('installmentSettings',JSON.stringify(appSettings));}
  catch(error){console.error('تعذر حفظ الإعدادات المتزامنة:',error);}
  const enabled=appSettings.darkMode===true;
  document.body.classList.toggle('dark-mode',enabled);
  syncThemeControls(enabled);
  applyPrivacyUI(appSettings.privacyMode===true);
  render();
};
document.body.classList.toggle('dark-mode',appSettings.darkMode===true);
syncThemeControls(appSettings.darkMode===true);
applyPrivacyUI(appSettings.privacyMode===true);
document.addEventListener('keydown',event=>{
  const modal=[...document.querySelectorAll('.modal-overlay.open')].at(-1);
  if(event.key==='Escape'){
    if(modal)closeModal(modal.id);
    closeSidebar();
    closeHeaderMoreMenu();
  }else if(event.key==='Tab'&&modal){
    const focusable=[...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
});

function shareWhatsApp(phone, name, device, remaining) { const digits=String(phone||'').replace(/\D/g,''); if(digits.length<7||digits.length>15) { showToast('تحقق من رقم واتساب للعميل', 'error'); return; } const msg = `مرحباً ${name}،\n\nباقي على قسط جهاز ${device} مبلغ ${remaining}.\n\nيرجى الدفع في أقرب وقت ممكن. شكراً لك.`; const url = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`; window.open(url, '_blank', 'noopener,noreferrer'); }

// ========== ملف الشركاء ومركز التنبيهات وكشف الحساب ==========
function collectPartnersHubData() {
  const map = new Map();
  persons.forEach(person => {
    (person.deals || []).filter(d => !d.archived).forEach(deal => {
      const partners = normalizePartners(deal);
      if (!partners.length) return;
      const profitAll = Number(deal.profit || 0) * Math.max(1, Number(deal.deviceCount || 1));
      const capitalAll = Number(deal.devicePrice || 0) * Math.max(1, Number(deal.deviceCount || 1));
      allocatePartnerProfitShares(partners, profitAll, capitalAll).forEach(({ partner, share }) => {
        const key = (partner.name || 'شريك بدون اسم').trim() || 'شريك بدون اسم';
        if (!map.has(key)) map.set(key, { name: key, capital: 0, profit: 0, deals: [] });
        const entry = map.get(key);
        entry.capital += Math.max(0, Number(partner.paid || 0));
        entry.profit += share;
        entry.deals.push({
          pid: person.id,
          did: deal.id,
          personName: person.name || 'عميل',
          deviceName: deal.deviceName || 'صفقة',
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
    `كشف حساب الشريك: ${entry.name}`,
    `عدد الصفقات النشطة: ${entry.deals.length}`,
    `إجمالي رأس المال: ${fmtMoney(entry.capital)}`,
    `إجمالي الأرباح المستحقة: ${fmtMoney(entry.profit)}`,
    `الإجمالي الكلي (رأس المال + الربح): ${fmtMoney(entry.capital + entry.profit)}`,
    '--- الصفقات ---',
    ...entry.deals.map((d, i) => `${i + 1}. ${d.deviceName} (${d.personName}) — مساهمة: ${fmtMoney(d.capital)} · ربح: ${fmtMoney(d.profit)}`)
  ];
  return lines.join('\n');
}

function copyTextWithFallback(text, successMsg = 'تم النسخ للحافظة') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(successMsg, 'success')).catch(() => showToast('تعذر النسخ التلقائي', 'error'));
  } else {
    showToast('المتصفح لا يدعم النسخ التلقائي', 'info');
  }
}

window._partnersHubSnapshot = [];
function openPartnersHub() {
  const list = collectPartnersHubData();
  window._partnersHubSnapshot = list;
  const totalCap = list.reduce((s, e) => s + e.capital, 0);
  const totalProf = list.reduce((s, e) => s + e.profit, 0);
  const container = document.getElementById('partnersHubContent');
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `<div class="empty-box" style="padding:40px 16px"><div class="empty-icon"><i class="fa-solid fa-handshake"></i></div><div class="empty-title">لا يوجد شركاء في الصفقات النشطة</div><div class="empty-sub">عند إضافة شريك داخل أي صفقة سيظهر ملفه وكشف حسابه هنا تلقائياً</div></div>`;
    openModal('modalPartnersHub');
    return;
  }
  container.innerHTML = `
    <div class="hub-summary-strip">
      <div class="hub-stat-card"><span>عدد الشركاء</span><strong>${fmtNum(list.length)}</strong></div>
      <div class="hub-stat-card"><span>رأس مال الشركاء</span><strong class="money-mask">${fmtMoney(totalCap)}</strong></div>
      <div class="hub-stat-card"><span>أرباح الشركاء</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(totalProf)}</strong></div>
    </div>
    ${list.map((entry, idx) => `
      <div class="hub-partner-card">
        <div class="hub-partner-head">
          <div class="partner-detail-identity">
            <span class="partner-mini-avatar">${escapeHTML(entry.name.charAt(0))}</span>
            <div>
              <strong style="font-size:14px;color:var(--text)">${escapeHTML(entry.name)}</strong>
              <div style="font-size:11px;color:var(--muted)">${fmtDealsCount(entry.deals.length)} · الإجمالي <span class="money-mask" style="color:var(--blue);font-weight:700">${fmtMoney(entry.capital + entry.profit)}</span></div>
            </div>
          </div>
          <div class="hub-partner-acts">
            <button type="button" class="btn btn-ghost btn-sm" onclick="copyPartnerStatement(${idx})"><i class="fa-regular fa-copy"></i> نسخ الكشف</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="sharePartnerWhatsApp(${idx})"><i class="fa-brands fa-whatsapp" style="color:#25D366"></i> مشاركة</button>
          </div>
        </div>
        <div class="partner-metrics-grid">
          <div class="partner-metric-cell"><span>رأس المال</span><strong class="money-mask">${fmtMoney(entry.capital)}</strong></div>
          <div class="partner-metric-cell"><span>الأرباح</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(entry.profit)}</strong></div>
          <div class="partner-metric-cell"><span>المستحق الكلي</span><strong class="money-mask">${fmtMoney(entry.capital + entry.profit)}</strong></div>
        </div>
        <div class="hub-partner-deals">
          ${entry.deals.map(d => `
            <div class="hub-deal-line">
              <div><strong>${escapeHTML(d.deviceName)}</strong> · ${escapeHTML(d.personName)} ${d.late > 0 && !d.done ? `<span style="color:var(--red);font-weight:700">(متأخر ${fmtNum(d.late)} يوم)</span>` : d.done ? `<span style="color:var(--green);font-weight:700">(مكتمل)</span>` : ''}</div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                <span class="money-mask" style="font-weight:700;color:var(--blue)">${fmtMoney(d.capital + d.profit)}</span>
                <button type="button" class="btn btn-ghost btn-sm" onclick="focusDeal('${escapeHTML(d.pid)}','${escapeHTML(d.did)}')">فتح</button>
              </div>
            </div>`).join('')}
        </div>
      </div>`).join('')}`;
  syncPrivacyMasks(container);
  openModal('modalPartnersHub');
}

window.copyPartnerStatement = function(index) {
  const entry = (window._partnersHubSnapshot || [])[index];
  if (!entry) return;
  copyTextWithFallback(buildPartnerSummaryText(entry), `تم نسخ كشف الشريك ${entry.name}`);
};

window.sharePartnerWhatsApp = function(index) {
  const entry = (window._partnersHubSnapshot || [])[index];
  if (!entry) return;
  const text = buildPartnerSummaryText(entry);
  if (navigator.share) {
    navigator.share({ title: `كشف حساب ${entry.name}`, text }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }
};

function openAlertsHub() {
  const reminderDays = Number(appSettings.reminderDays) || 3;
  const items = [];
  persons.forEach(person => {
    (person.deals || []).filter(d => !d.archived && !isDone(d)).forEach(deal => {
      const late = daysLate(deal);
      const upcoming = isDueWithinDays(deal, Math.max(reminderDays, 7));
      if (late > 0 || upcoming) {
        const due = parseISODate(deal.dateTo);
        const daysLeft = due ? utcDayNum(due) - utcDayNum(new Date()) : 999;
        items.push({ person, deal, late, daysLeft, rem: Math.max(0, round2(dTotal(deal) - dPaid(deal))) });
      }
    });
  });
  items.sort((a, b) => (b.late - a.late) || (a.daysLeft - b.daysLeft));
  const container = document.getElementById('alertsHubContent');
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="empty-box" style="padding:40px 16px"><div class="empty-icon" style="color:var(--green)"><i class="fa-solid fa-circle-check"></i></div><div class="empty-title">لا توجد أقساط متأخرة أو مستحقة قريباً</div><div class="empty-sub">جميع الصفقات النشطة منتظمة حالياً</div></div>`;
    openModal('modalAlertsHub');
    return;
  }
  container.innerHTML = `<div class="report-list">${items.map(item => `
    <div class="report-row" style="align-items:center">
      <div>
        <strong>${escapeHTML(item.deal.deviceName || 'صفقة')} · ${escapeHTML(item.person.name)}</strong>
        <div style="font-size:11px;color:${item.late > 0 ? 'var(--red)' : 'var(--amber)'};font-weight:700;margin-top:2px">
          ${item.late > 0 ? `متأخر ${fmtNum(item.late)} يوم` : item.daysLeft === 0 ? 'يستحق اليوم' : `يستحق خلال ${fmtNum(item.daysLeft)} يوم`}
        </div>
        <div style="font-size:11px;color:var(--muted)">المتبقي: <span class="money-mask">${fmtMoney(item.rem)}</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        ${item.deal.phone ? `<button type="button" class="btn btn-whatsapp btn-sm" onclick="shareWhatsApp(${jsArg(item.deal.phone)},${jsArg(item.person.name)},${jsArg(item.deal.deviceName)},${jsArg(fmtMoney(item.rem))})" title="واتساب" style="flex:0;padding:6px 10px"><i class="fa-brands fa-whatsapp"></i></button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" onclick="focusDeal('${escapeHTML(item.person.id)}','${escapeHTML(item.deal.id)}')">عرض</button>
      </div>
    </div>`).join('')}</div>`;
  syncPrivacyMasks(container);
  openModal('modalAlertsHub');
}

let _currentStatementText = '';
let _currentStatementPhone = '';
function openDealStatement(pid, did) {
  const person = persons.find(p => p.id === pid);
  const deal = person?.deals?.find(d => d.id === did);
  if (!person || !deal) return;
  const total = dTotal(deal);
  const paid = dPaid(deal);
  const rem = Math.max(0, round2(total - paid));
  const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const monthly = total / months;
  const payments = deal.payments || [];
  _currentStatementPhone = deal.phone || '';
  _currentStatementText = [
    `كشف حساب صفقة: ${deal.deviceName || 'بدون اسم'}`,
    `العميل: ${person.name}`,
    `الفترة: ${fmtDate(deal.dateFrom)} ← ${fmtDate(deal.dateTo)} (${months} شهر)`,
    `القسط الشهري: ${fmtMoney(monthly)}`,
    `إجمالي الصفقة: ${fmtMoney(total)}`,
    `إجمالي المدفوع: ${fmtMoney(paid)}`,
    `المتبقي: ${fmtMoney(rem)}`,
    payments.length ? '--- سجل الدفعات ---' : 'لا توجد دفعات مسجلة بعد',
    ...payments.map((pm, idx) => `${idx + 1}. ${fmtDate(pm.date)} — ${fmtMoney(pm.amount)}${pm.note ? ` (${pm.note})` : ''}`)
  ].join('\n');

  const container = document.getElementById('statementContent');
  if (!container) return;
  container.innerHTML = `
    <div class="statement-box">
      <div class="statement-line"><span>العميل</span><strong>${escapeHTML(person.name)}</strong></div>
      <div class="statement-line"><span>الصفقة</span><strong>${escapeHTML(deal.deviceName || 'بدون اسم')}</strong></div>
      <div class="statement-line"><span>المدة والقسط</span><strong>${fmtNum(months)} شهر · <span class="money-mask">${fmtMoney(monthly)}</span></strong></div>
      <div class="statement-line"><span>الإجمالي</span><strong class="money-mask">${fmtMoney(total)}</strong></div>
      <div class="statement-line"><span>المدفوع</span><strong class="money-mask" style="color:var(--green)">${fmtMoney(paid)}</strong></div>
      <div class="statement-line"><span>المتبقي</span><strong class="money-mask" style="color:${rem > 0 ? 'var(--amber)' : 'var(--green)'}">${fmtMoney(rem)}</strong></div>
    </div>
    <div class="modal-acts" style="justify-content:center;flex-wrap:wrap">
      <button type="button" class="btn btn-ghost btn-sm" onclick="copyDealStatement()"><i class="fa-regular fa-copy"></i> نسخ الكشف</button>
      <button type="button" class="btn btn-blue btn-sm" onclick="shareDealStatement()"><i class="fa-solid fa-share-nodes"></i> مشاركة</button>
    </div>`;
  syncPrivacyMasks(container);
  openModal('modalStatement');
}

window.copyDealStatement = function() {
  if (!_currentStatementText) return;
  copyTextWithFallback(_currentStatementText, 'تم نسخ كشف الحساب');
};

window.shareDealStatement = function() {
  if (!_currentStatementText) return;
  const digits = String(_currentStatementPhone || '').replace(/\D/g, '');
  if (navigator.share) {
    navigator.share({ title: 'كشف حساب الأقساط', text: _currentStatementText }).catch(() => {});
  } else if (digits.length >= 7 && digits.length <= 15) {
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(_currentStatementText)}`, '_blank', 'noopener,noreferrer');
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(_currentStatementText)}`, '_blank', 'noopener,noreferrer');
  }
};

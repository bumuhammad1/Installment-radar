import {
  state,
  round2,
  parseISODate,
  utcDayNum,
  monthsBetween,
  addMonthsToISO
} from './state.js';

export const dTotal = d =>
  round2(((Number(d.devicePrice) || 0) + (Number(d.profit) || 0)) * (Number(d.deviceCount) || 1));

export const dPaid = d =>
  round2((d.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0));

export const isDone = d => dPaid(d) + 0.005 >= dTotal(d);

export const isFullyDone = d => {
  if (!isDone(d) || !d.dateTo) return false;
  const endDate = parseISODate(d.dateTo);
  if (!endDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today >= endDate;
};

export function getDealPaymentPlan(deal) {
  if (deal?.paymentPlan === 'lump_sum' || deal?.paymentPlan === 'monthly') {
    return deal.paymentPlan;
  }
  return deal?.status === 'pending' ? 'lump_sum' : 'monthly';
}

export function getNextUnpaidDueISO(deal) {
  if (!deal || isDone(deal)) return '';
  if (getDealPaymentPlan(deal) === 'lump_sum') {
    const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
    return deal.dateTo || (deal.dateFrom ? addMonthsToISO(deal.dateFrom, months) : '');
  }
  const schedule = buildDealSchedule(deal);
  const nextUnpaid = schedule.find(row => row.remainingForMonth > 0.01 && row.dueIso);
  if (nextUnpaid?.dueIso) return nextUnpaid.dueIso;
  return deal.dateTo || '';
}

export function daysLate(d) {
  if (!d || isDone(d)) return 0;
  const dueIso = getNextUnpaidDueISO(d);
  if (!dueIso) return 0;
  const dueDate = parseISODate(dueIso);
  if (!dueDate) return 0;
  const today = new Date();
  const startDate = parseISODate(d.dateFrom);
  if (startDate && utcDayNum(today) < utcDayNum(startDate)) return 0;
  const diff = utcDayNum(today) - utcDayNum(dueDate);
  return diff > 0 ? diff : 0;
}

export function isDueWithinDays(deal, days) {
  if (!deal || isDone(deal)) return false;
  const dueIso = getNextUnpaidDueISO(deal);
  const due = parseISODate(dueIso);
  if (!due) return false;
  const delta = utcDayNum(due) - utcDayNum(new Date());
  return delta >= 0 && delta <= days;
}

export function normalizePartners(d) {
  if (Array.isArray(d?.partners)) {
    const partners = d.partners
      .map(partner => ({
        name: String(partner.name || '').trim(),
        type: partner.type || 'percent',
        value: Number(partner.value || 0),
        paid: Number(partner.paid || 0)
      }))
      .filter(partner => partner.name || partner.type === 'percent' || partner.type === 'half');
    if (partners.length > 0) return partners;
  }
  if (d?.hasPartner) {
    return [{
      name: String(d.partnerName || '').trim(),
      type: d.partnerType || 'amount',
      value: Number(d.partnerValue || 0),
      paid: Number(d.partnerPaid || 0)
    }];
  }
  return [];
}

export function calcPartnerProfitShares(partners, profit, capital) {
  return partners.map(partner => {
    let share = 0;
    const contribution = Math.max(0, Number(partner.paid || 0));
    const value = Math.max(0, Number(partner.value || 0));
    if (partner.type === 'half') share = profit / 2;
    else if (partner.type === 'amount') share = Math.min(value, profit);
    else if (partner.type === 'percent') share = profit * (value / 100);
    else if (partner.type === 'capital' && capital > 0) share = profit * (contribution / capital);
    return { partner, share };
  });
}

export function allocatePartnerProfitShares(partners, profit, capital) {
  const shares = calcPartnerProfitShares(partners, profit, capital);
  const total = shares.reduce((sum, item) => sum + item.share, 0);
  const available = Math.max(0, profit);
  return total > available && total > 0
    ? shares.map(item => ({ ...item, share: item.share * available / total }))
    : shares;
}

export function calcPartnerShare(d) {
  const profit = Number(d.profit || 0) * Number(d.deviceCount || 1);
  const capital = Number(d.devicePrice || 0) * Number(d.deviceCount || 1);
  return Math.min(
    Math.max(
      0,
      calcPartnerProfitShares(normalizePartners(d), profit, capital)
        .reduce((sum, item) => sum + item.share, 0)
    ),
    Math.max(0, profit)
  );
}

export function calcYourNetProfit(d) {
  const profitAll = Number(d.profit || 0) * Number(d.deviceCount || 1);
  const partnerShare = calcPartnerShare(d);
  return profitAll - partnerShare;
}

export function calcYourCapital(d) {
  const capital = Number(d.devicePrice || 0) * Number(d.deviceCount || 1);
  const partnerCapital = normalizePartners(d).reduce(
    (sum, partner) => sum + Math.max(0, partner.paid),
    0
  );
  return Math.max(0, capital - partnerCapital);
}

export function calcYourExpectedReceivable(d) {
  return calcYourCapital(d) + calcYourNetProfit(d);
}

export function calcSadaqaAmount(deal) {
  return round2(Math.max(0, calcYourNetProfit(deal) * 0.01));
}

export function calcSadaqaPaid(deal) {
  return round2(
    (deal.sadaqaPayments || []).reduce(
      (sum, payment) => sum + Math.max(0, Number(payment.amount) || 0),
      0
    )
  );
}

export function calcSadaqaRemaining(deal) {
  return Math.max(0, round2(calcSadaqaAmount(deal) - calcSadaqaPaid(deal)));
}

export function buildDealSchedule(deal) {
  const total = dTotal(deal);
  const months = Math.max(1, Number(deal.months) || monthsBetween(deal.dateFrom, deal.dateTo));
  const todayDay = utcDayNum(new Date());
  const reminderDays = Number(state.appSettings.reminderDays) || 3;
  if (getDealPaymentPlan(deal) === 'lump_sum') {
    const covered = round2(Math.min(total, Math.max(0, dPaid(deal))));
    const remainingForMonth = round2(Math.max(0, total - covered));
    const dueIso = deal.dateTo || (deal.dateFrom ? addMonthsToISO(deal.dateFrom, months) : '');
    const dueDateObj = parseISODate(dueIso);
    const deltaDays = dueDateObj ? utcDayNum(dueDateObj) - todayDay : null;
    let stateCode = 'upcoming';
    if (remainingForMonth <= 0.01) stateCode = 'paid';
    else if (covered > 0.01) stateCode = deltaDays !== null && deltaDays < 0 ? 'late' : 'partial';
    else if (deltaDays !== null && deltaDays < 0) stateCode = 'late';
    else if (deltaDays !== null && deltaDays <= reminderDays) stateCode = 'due';
    return [{ index: 1, dueIso, dueAmount: total, covered, remainingForMonth, state: stateCode }];
  }
  const monthly = months > 0 ? round2(total / months) : total;
  let paidPool = dPaid(deal);
  const rows = [];
  for (let i = 1; i <= months; i++) {
    const dueAmount = i === months ? Math.max(0, round2(total - monthly * (months - 1))) : monthly;
    const covered = round2(Math.min(dueAmount, Math.max(0, paidPool)));
    paidPool = round2(Math.max(0, paidPool - covered));
    const remainingForMonth = round2(Math.max(0, dueAmount - covered));
    const dueIso = (months === 1 && deal.dateTo)
      ? deal.dateTo
      : (deal.dateFrom ? addMonthsToISO(deal.dateFrom, i) : (i === months ? (deal.dateTo || '') : ''));
    const dueDateObj = parseISODate(dueIso);
    const deltaDays = dueDateObj ? utcDayNum(dueDateObj) - todayDay : null;
    let stateCode = 'upcoming';
    if (remainingForMonth <= 0.01) stateCode = 'paid';
    else if (covered > 0.01) stateCode = deltaDays !== null && deltaDays < 0 ? 'late' : 'partial';
    else if (deltaDays !== null && deltaDays < 0) stateCode = 'late';
    else if (deltaDays !== null && deltaDays <= reminderDays) stateCode = 'due';
    rows.push({ index: i, dueIso, dueAmount, covered, remainingForMonth, state: stateCode });
  }
  return rows;
}

export function moneyInputToCents(input) {
  const raw = input.value.trim();
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER / 100) return NaN;
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) ? cents : NaN;
}

export function allocateProRataProfitCents(partners, profitCents, capitalCents) {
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
  if ((totalWeightedProfit % BigInt(capitalCents)) * 2n >= BigInt(capitalCents)) {
    targetPartnerProfitCents++;
  }
  const allocatedProfitCents = allocations.reduce((sum, partner) => sum + partner.profitCents, 0);
  const undistributedCents = Number(targetPartnerProfitCents - BigInt(allocatedProfitCents));
  const remainderOrder = [...allocations].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1)
  );
  for (let i = 0; i < undistributedCents; i++) {
    remainderOrder[i % remainderOrder.length].profitCents++;
  }
  return allocations;
}

export const ALLOCATION_CATEGORIES = ['reinvest', 'bank', 'partner', 'envelope', 'cash', 'personal', 'debt', 'other'];

export const ALLOCATION_CATEGORY_META = {
  reinvest: { key: 'allocCatReinvest', icon: 'fa-solid fa-rotate',              noteKey: 'allocNotePhReinvest' },
  bank:     { key: 'allocCatBank',     icon: 'fa-solid fa-building-columns',    noteKey: 'allocNotePhBank' },
  partner:  { key: 'allocCatPartner',  icon: 'fa-solid fa-handshake',           noteKey: 'allocNotePhPartner' },
  envelope: { key: 'allocCatEnvelope', icon: 'fa-solid fa-envelope-open-text',  noteKey: 'allocNotePhEnvelope' },
  cash:     { key: 'allocCatCash',     icon: 'fa-solid fa-wallet',              noteKey: 'allocNotePhCash' },
  personal: { key: 'allocCatPersonal', icon: 'fa-solid fa-bag-shopping',        noteKey: 'allocNotePhPersonal' },
  debt:     { key: 'allocCatDebt',     icon: 'fa-solid fa-file-invoice-dollar', noteKey: 'allocNotePhDebt' },
  other:    { key: 'allocCatOther',    icon: 'fa-solid fa-note-sticky',         noteKey: 'allocNotePh' }
};

export function normalizeAllocations(deal) {
  if (!Array.isArray(deal?.allocations)) return [];
  return deal.allocations
    .map(item => ({
      id: typeof item?.id === 'string' && item.id ? item.id : '',
      category: ALLOCATION_CATEGORIES.includes(item?.category) ? item.category : 'other',
      amount: round2(Math.max(0, Number(item?.amount) || 0)),
      date: typeof item?.date === 'string' && parseISODate(item.date) ? item.date : '',
      note: String(item?.note || '').trim().slice(0, 160)
    }))
    .filter(item => item.amount > 0);
}

export function calcDealAllocated(deal) {
  return round2(normalizeAllocations(deal).reduce((sum, item) => sum + item.amount, 0));
}

export function calcDealUnallocated(deal) {
  return Math.max(0, round2(dPaid(deal) - calcDealAllocated(deal)));
}

export function getDealAllocationStatus(deal) {
  const paid = dPaid(deal);
  const allocated = calcDealAllocated(deal);
  if (allocated <= 0.01) return 'unallocated';
  if (allocated + 0.01 < paid) return 'partial';
  return 'complete';
}

export function trimAllocationsToLimit(allocations, maxAmount) {
  if (!Array.isArray(allocations) || !allocations.length) return { allocations: [], trimmed: false };
  const cap = Math.max(0, round2(maxAmount));
  const total = round2(allocations.reduce((s, a) => s + (Number(a?.amount) || 0), 0));
  if (total <= cap + 0.01) {
    return { allocations: allocations.map(a => ({ ...a })), trimmed: false };
  }
  let excess = round2(total - cap);
  const next = allocations.map(a => ({ ...a }));
  for (let i = next.length - 1; i >= 0 && excess > 0.005; i--) {
    const amt = round2(Number(next[i]?.amount) || 0);
    if (amt <= excess + 0.005) {
      excess = round2(Math.max(0, excess - amt));
      next.splice(i, 1);
    } else {
      next[i].amount = round2(amt - excess);
      excess = 0;
    }
  }
  return { allocations: next, trimmed: true };
}


export function trimAllocationsToLimit(allocations, maxAmount) {
  if (!Array.isArray(allocations) || !allocations.length) return { allocations: [], trimmed: false };
  const cap = Math.max(0, round2(maxAmount));
  const total = round2(allocations.reduce((s, a) => s + (Number(a?.amount) || 0), 0));
  if (total <= cap + 0.01) {
    return { allocations: allocations.map(a => ({ ...a })), trimmed: false };
  }
  let excess = round2(total - cap);
  const next = allocations.map(a => ({ ...a }));
  for (let i = next.length - 1; i >= 0 && excess > 0.005; i--) {
    const amt = round2(Number(next[i]?.amount) || 0);
    if (amt <= excess + 0.005) {
      excess = round2(Math.max(0, excess - amt));
      next.splice(i, 1);
    } else {
      next[i].amount = round2(amt - excess);
      excess = 0;
    }
  }
  return { allocations: next, trimmed: true };
}


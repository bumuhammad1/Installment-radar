package com.installmenttracker.app.model

import androidx.compose.runtime.Immutable
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Calendar
import java.util.Locale
import java.util.UUID
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

enum class FilterTab(val label: String) {
    ALL("الكل"),
    LATE("متأخر"),
    ACTIVE("نشط"),
    DONE("مكتمل")
}

enum class SortOption(val label: String) {
    NEWEST("الأحدث"),
    OLDEST("الأقدم"),
    LATE("الأكثر تأخراً"),
    REMAINING("الأعلى متبقي"),
    PROGRESS("الأقرب اكتمالاً")
}

enum class FavoritesFilter(val label: String) {
    ALL("عرض الكل"),
    PERSONS("الأشخاص"),
    DEALS("الصفقات")
}

enum class DealStatus(val key: String, val label: String) {
    ACTIVE("active", "نشطة"),
    PENDING("pending", "انتظار شيك"),
    CLOSED("closed", "مكتملة");

    companion object {
        fun fromKey(key: String?): DealStatus = entries.find { it.key == key } ?: ACTIVE
    }
}

@Immutable
data class PartnerEntry(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val contribution: Double = 0.0,
    val isAutoRemaining: Boolean = false
)

@Immutable
data class PartnerShareResult(
    val partnerId: String,
    val name: String,
    val contribution: Double,
    val percentage: Double,
    val profitShare: Double,
    val totalDue: Double,
    val isAutoRemaining: Boolean
)

@Immutable
data class ProRataDistribution(
    val totalCost: Double,
    val totalProfit: Double,
    val partnerResults: List<PartnerShareResult>,
    val totalPartnersContribution: Double,
    val totalPartnersProfit: Double,
    val totalPartnersDue: Double,
    val yourContribution: Double,
    val yourPercentage: Double,
    val yourProfit: Double,
    val yourTotalDue: Double,
    val exceedsTotalCost: Boolean
)

@Immutable
data class Payment(
    val id: String = UUID.randomUUID().toString(),
    val date: String = todayDateString(),
    val amount: Double = 0.0,
    val note: String = ""
)

@Immutable
data class SadaqaPayment(
    val id: String = UUID.randomUUID().toString(),
    val date: String = todayDateString(),
    val amount: Double = 0.0,
    val note: String = ""
)

@Immutable
data class Deal(
    val id: String = UUID.randomUUID().toString(),
    val deviceName: String = "",
    val deviceCount: Int = 1,
    val devicePrice: Double = 0.0,
    val profit: Double = 0.0,
    val dateFrom: String = todayDateString(),
    val dateTo: String = addMonthsToDateString(todayDateString(), 1),
    val months: Int = 1,
    val checkAmount: Double = 0.0,
    val status: String = DealStatus.ACTIVE.key,
    val notes: String = "",
    val image: String? = null,
    val phone: String = "",
    val hasPartner: Boolean = false,
    val partners: List<PartnerEntry> = emptyList(),
    val payments: List<Payment> = emptyList(),
    val sadaqaPayments: List<SadaqaPayment> = emptyList(),
    val favorite: Boolean = false,
    val archived: Boolean = false
)

@Immutable
data class Person(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val favorite: Boolean = false,
    val deals: List<Deal> = emptyList()
)

@Immutable
data class DueAlertItem(
    val personId: String,
    val personName: String,
    val dealId: String,
    val deviceName: String,
    val phone: String,
    val daysLeft: Int,
    val remaining: Double
)

val ARABIC_MONTHS = listOf(
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
)

private val usSymbols = DecimalFormatSymbols(Locale.US)

private val moneyFormatter = ThreadLocal.withInitial {
    DecimalFormat("#,##0.00", usSymbols)
}

private val intFormatter = ThreadLocal.withInitial {
    DecimalFormat("#,##0.##", usSymbols)
}

fun formatMoney(amount: Double): String {
    val safe = if (amount.isNaN() || amount.isInfinite()) 0.0 else amount
    return "${moneyFormatter.get()!!.format(safe)} ر.ق"
}

fun formatNumber(value: Number): String {
    return intFormatter.get()!!.format(value)
}

fun formatPercent(value: Double): String {
    val safe = if (value.isNaN() || value.isInfinite()) 0.0 else value
    return "${moneyFormatter.get()!!.format(safe)}%"
}

/**
 * Calculates exact Pro-rata profit distribution across any number of partners plus
 * the owner's remaining capital share, using the Largest Remainder Method (Hamilton's method)
 * in halalas (0.01 QAR) so the sum of all allocated profits matches totalProfit identically.
 */
fun calculateProRataDistribution(
    totalCost: Double,
    totalProfit: Double,
    partners: List<PartnerEntry>
): ProRataDistribution {
    val safeCost = max(0.0, totalCost)
    val safeProfit = totalProfit
    if (partners.isEmpty()) {
        return ProRataDistribution(
            totalCost = safeCost,
            totalProfit = safeProfit,
            partnerResults = emptyList(),
            totalPartnersContribution = 0.0,
            totalPartnersProfit = 0.0,
            totalPartnersDue = 0.0,
            yourContribution = safeCost,
            yourPercentage = if (safeCost > 0.0) 100.0 else 0.0,
            yourProfit = safeProfit,
            yourTotalDue = safeCost + safeProfit,
            exceedsTotalCost = false
        )
    }

    val fixedSum = partners.filter { !it.isAutoRemaining }.sumOf { max(0.0, it.contribution) }
    val exceeds = fixedSum > safeCost + 0.001

    var autoRemainingAssigned = false
    val effectiveContribs = partners.map { p ->
        if (p.isAutoRemaining && !autoRemainingAssigned) {
            autoRemainingAssigned = true
            max(0.0, safeCost - fixedSum)
        } else {
            max(0.0, p.contribution)
        }
    }

    val totalPartnersContrib = effectiveContribs.sum()
    val finalExceeds = exceeds || (totalPartnersContrib > safeCost + 0.001)
    val yourContrib = max(0.0, safeCost - totalPartnersContrib)

    if (safeCost <= 0.0 || finalExceeds) {
        val zeroResults = partners.mapIndexed { idx, p ->
            val c = effectiveContribs[idx]
            PartnerShareResult(
                partnerId = p.id,
                name = p.name.ifBlank { "شريك ${idx + 1}" },
                contribution = c,
                percentage = if (safeCost > 0.0) (c / safeCost) * 100.0 else 0.0,
                profitShare = 0.0,
                totalDue = c,
                isAutoRemaining = p.isAutoRemaining
            )
        }
        return ProRataDistribution(
            totalCost = safeCost,
            totalProfit = safeProfit,
            partnerResults = zeroResults,
            totalPartnersContribution = totalPartnersContrib,
            totalPartnersProfit = 0.0,
            totalPartnersDue = totalPartnersContrib,
            yourContribution = yourContrib,
            yourPercentage = 0.0,
            yourProfit = 0.0,
            yourTotalDue = yourContrib,
            exceedsTotalCost = finalExceeds
        )
    }

    // Participants: indices 0..partners.lastIndex are partners; last index (partners.size) is owner ("أنت") if yourContrib > 0
    val includeOwner = yourContrib > 0.0001
    val participantContribs = ArrayList<Double>(partners.size + if (includeOwner) 1 else 0)
    participantContribs.addAll(effectiveContribs)
    if (includeOwner) {
        participantContribs.add(yourContrib)
    }

    // Largest Remainder Method in halalas (0.01 QAR units)
    val profitSign = if (safeProfit < 0.0) -1L else 1L
    val totalProfitHalalas = abs(safeProfit * 100.0).roundToLong()

    val floors = LongArray(participantContribs.size)
    val remainders = DoubleArray(participantContribs.size)
    var floorSum = 0L

    for (i in participantContribs.indices) {
        val exact = (participantContribs[i] / safeCost) * totalProfitHalalas.toDouble()
        val fl = floor(exact).toLong()
        floors[i] = fl
        remainders[i] = exact - fl
        floorSum += fl
    }

    val leftover = (totalProfitHalalas - floorSum).toInt()
    if (leftover > 0 && participantContribs.isNotEmpty()) {
        val order = participantContribs.indices.sortedWith(
            compareByDescending<Int> { remainders[it] }
                .thenByDescending { participantContribs[it] }
                .thenBy { it }
        )
        for (k in 0 until min(leftover, order.size)) {
            floors[order[k]] += 1L
        }
    }

    val partnerResults = partners.mapIndexed { idx, p ->
        val c = effectiveContribs[idx]
        val pProfit = (floors[idx] * profitSign) / 100.0
        PartnerShareResult(
            partnerId = p.id,
            name = p.name.ifBlank { "شريك ${idx + 1}" },
            contribution = c,
            percentage = (c / safeCost) * 100.0,
            profitShare = pProfit,
            totalDue = c + pProfit,
            isAutoRemaining = p.isAutoRemaining
        )
    }

    val yourProfit = if (includeOwner) (floors[partners.size] * profitSign) / 100.0 else 0.0
    val totalPartnersProfit = partnerResults.sumOf { it.profitShare }
    val totalPartnersDue = partnerResults.sumOf { it.totalDue }

    return ProRataDistribution(
        totalCost = safeCost,
        totalProfit = safeProfit,
        partnerResults = partnerResults,
        totalPartnersContribution = totalPartnersContrib,
        totalPartnersProfit = totalPartnersProfit,
        totalPartnersDue = totalPartnersDue,
        yourContribution = yourContrib,
        yourPercentage = (yourContrib / safeCost) * 100.0,
        yourProfit = yourProfit,
        yourTotalDue = yourContrib + yourProfit,
        exceedsTotalCost = false
    )
}

/**
 * Fast, allocation-free parser for YYYY-MM-DD strings.
 */
private fun parseYmd(dateStr: String?): IntArray? {
    if (dateStr.isNullOrBlank()) return null
    val s = dateStr.trim()
    val dash1 = s.indexOf('-')
    if (dash1 <= 0) return null
    val dash2 = s.indexOf('-', dash1 + 1)
    if (dash2 <= dash1 + 1) return null
    var end = dash2 + 1
    while (end < s.length && s[end] in '0'..'9') end++
    if (end == dash2 + 1) return null
    val year = s.substring(0, dash1).toIntOrNull() ?: return null
    val month = s.substring(dash1 + 1, dash2).toIntOrNull() ?: return null
    val day = s.substring(dash2 + 1, end).toIntOrNull() ?: return null
    if (month !in 1..12 || day !in 1..31) return null
    return intArrayOf(year, month, day)
}

private fun toJulianDay(year: Int, month: Int, day: Int): Int {
    val a = (14 - month) / 12
    val y = year + 4800 - a
    val m = month + 12 * a - 3
    return day + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
}

fun parseDateToDayNumber(dateStr: String?): Int? {
    val ymd = parseYmd(dateStr) ?: return null
    return toJulianDay(ymd[0], ymd[1], ymd[2])
}

@Volatile
private var cachedTodayMillisBucket: Long = -1L
@Volatile
private var cachedTodayDayNumber: Int = 0
@Volatile
private var cachedTodayString: String = ""

fun todayDayNumber(): Int {
    val nowBucket = System.currentTimeMillis() / 60_000L
    if (nowBucket != cachedTodayMillisBucket) {
        val cal = Calendar.getInstance()
        val y = cal.get(Calendar.YEAR)
        val m = cal.get(Calendar.MONTH) + 1
        val d = cal.get(Calendar.DAY_OF_MONTH)
        cachedTodayDayNumber = toJulianDay(y, m, d)
        cachedTodayString = String.format(Locale.US, "%04d-%02d-%02d", y, m, d)
        cachedTodayMillisBucket = nowBucket
    }
    return cachedTodayDayNumber
}

fun todayDateString(): String {
    todayDayNumber()
    return cachedTodayString
}

fun parseLocalCalendar(dateStr: String?): Calendar? {
    val ymd = parseYmd(dateStr) ?: return null
    return Calendar.getInstance().apply {
        set(Calendar.YEAR, ymd[0])
        set(Calendar.MONTH, ymd[1] - 1)
        set(Calendar.DAY_OF_MONTH, ymd[2])
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
}

fun todayCalendar(): Calendar = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
}

fun calendarToDateString(cal: Calendar): String {
    val y = cal.get(Calendar.YEAR)
    val m = cal.get(Calendar.MONTH) + 1
    val d = cal.get(Calendar.DAY_OF_MONTH)
    return String.format(Locale.US, "%04d-%02d-%02d", y, m, d)
}

fun addMonthsToDateString(fromDateStr: String, monthsToAdd: Int): String {
    val base = parseLocalCalendar(fromDateStr) ?: todayCalendar()
    val originalDay = base.get(Calendar.DAY_OF_MONTH)
    val target = Calendar.getInstance().apply {
        set(Calendar.YEAR, base.get(Calendar.YEAR))
        set(Calendar.MONTH, base.get(Calendar.MONTH) + max(1, monthsToAdd))
        set(Calendar.DAY_OF_MONTH, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    val maxDay = target.getActualMaximum(Calendar.DAY_OF_MONTH)
    target.set(Calendar.DAY_OF_MONTH, min(originalDay, maxDay))
    return calendarToDateString(target)
}

fun formatArabicDate(dateStr: String?): String {
    val ymd = parseYmd(dateStr) ?: return "—"
    val month = ARABIC_MONTHS.getOrElse(ymd[1] - 1) { "" }
    return "${ymd[2]} $month ${ymd[0]}"
}

fun Deal.totalCost(): Double = devicePrice * max(1, deviceCount)

fun Deal.totalProfit(): Double = profit * max(1, deviceCount)

fun Deal.totalAmount(): Double = (devicePrice + profit) * max(1, deviceCount)

fun Deal.paidAmount(): Double = payments.sumOf { it.amount }

fun Deal.remainingAmount(): Double = max(0.0, totalAmount() - paidAmount())

fun Deal.isDone(): Boolean {
    val total = totalAmount()
    return if (total > 0.0) paidAmount() >= total - 0.001 else paidAmount() >= 0.0
}

fun Deal.isFullyDone(): Boolean {
    if (!isDone()) return false
    val endDay = parseDateToDayNumber(dateTo) ?: return false
    return todayDayNumber() >= endDay
}

fun Deal.daysLate(): Int {
    if (archived || isDone()) return 0
    val today = todayDayNumber()
    val startDay = parseDateToDayNumber(dateFrom)
    if (startDay != null && today < startDay) return 0
    val endDay = parseDateToDayNumber(dateTo) ?: return 0
    val diff = today - endDay
    return if (diff > 0) diff else 0
}

fun Deal.daysUntilDue(): Int? {
    if (archived || isDone()) return null
    val endDay = parseDateToDayNumber(dateTo) ?: return null
    return endDay - todayDayNumber()
}

fun Deal.proRataDistribution(): ProRataDistribution {
    val activePartners = if (hasPartner) partners else emptyList()
    return calculateProRataDistribution(
        totalCost = totalCost(),
        totalProfit = totalProfit(),
        partners = activePartners
    )
}

fun Deal.partnerShare(): Double = proRataDistribution().totalPartnersProfit

fun Deal.yourNetProfit(): Double = proRataDistribution().yourProfit

fun Deal.sadaqaRequired(): Double = max(0.0, yourNetProfit() * 0.01)

fun Deal.sadaqaPaid(): Double = sadaqaPayments.sumOf { it.amount }

fun Deal.effectiveMonths(): Int {
    if (months > 0) return months
    val a = parseYmd(dateFrom) ?: return 1
    val b = parseYmd(dateTo) ?: return 1
    val diff = (b[0] - a[0]) * 12 + (b[1] - a[1])
    return max(1, diff)
}

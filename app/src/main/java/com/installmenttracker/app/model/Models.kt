package com.installmenttracker.app.model

import androidx.compose.runtime.Immutable
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Calendar
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlin.math.min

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

enum class PartnerType(val key: String, val label: String) {
    AMOUNT("amount", "مبلغ ثابت"),
    PERCENT("percent", "نسبة مئوية"),
    HALF("half", "نصف الربح");

    companion object {
        fun fromKey(key: String?): PartnerType = entries.find { it.key == key } ?: AMOUNT
    }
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
    val partnerName: String = "",
    val partnerType: String = PartnerType.AMOUNT.key,
    val partnerValue: Double = 0.0,
    val partnerPaid: Double = 0.0,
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

fun Deal.partnerShare(): Double {
    if (!hasPartner) return 0.0
    val profitAll = profit * max(1, deviceCount)
    return when (PartnerType.fromKey(partnerType)) {
        PartnerType.HALF -> profitAll / 2.0
        PartnerType.AMOUNT -> min(partnerValue, profitAll)
        PartnerType.PERCENT -> profitAll * (partnerValue / 100.0)
    }
}

fun Deal.yourNetProfit(): Double {
    val profitAll = profit * max(1, deviceCount)
    return profitAll - partnerShare()
}

fun Deal.sadaqaRequired(): Double = max(0.0, yourNetProfit() * 0.01)

fun Deal.sadaqaPaid(): Double = sadaqaPayments.sumOf { it.amount }

fun Deal.effectiveMonths(): Int {
    if (months > 0) return months
    val a = parseYmd(dateFrom) ?: return 1
    val b = parseYmd(dateTo) ?: return 1
    val diff = (b[0] - a[0]) * 12 + (b[1] - a[1])
    return max(1, diff)
}

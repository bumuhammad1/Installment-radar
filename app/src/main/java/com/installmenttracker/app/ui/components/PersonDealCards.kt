package com.installmenttracker.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Archive
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Handshake
import androidx.compose.material.icons.filled.HourglassBottom
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Notes
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Unarchive
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.installmenttracker.app.model.Deal
import com.installmenttracker.app.model.Payment
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.ProRataDistribution
import com.installmenttracker.app.model.daysLate
import com.installmenttracker.app.model.effectiveMonths
import com.installmenttracker.app.model.formatArabicDate
import com.installmenttracker.app.model.formatMoney
import com.installmenttracker.app.model.formatNumber
import com.installmenttracker.app.model.formatPercent
import com.installmenttracker.app.model.isDone
import com.installmenttracker.app.model.isFullyDone
import com.installmenttracker.app.model.paidAmount
import com.installmenttracker.app.model.proRataDistribution
import com.installmenttracker.app.model.remainingAmount
import com.installmenttracker.app.model.totalAmount
import com.installmenttracker.app.ui.theme.DealPalette
import com.installmenttracker.app.ui.theme.InterFontFamily
import com.installmenttracker.app.ui.theme.LocalExtendedColors
import kotlin.math.max

@Composable
fun PersonCard(
    person: Person,
    colorIndex: Int,
    isExpanded: Boolean,
    expandedDealId: String?,
    onToggleExpand: () -> Unit,
    onToggleFavorite: () -> Unit,
    onEditPerson: () -> Unit,
    onDeletePerson: () -> Unit,
    onAddDeal: () -> Unit,
    onToggleDeal: (String) -> Unit,
    onToggleDealFavorite: (String) -> Unit,
    onAddPayment: (Deal) -> Unit,
    onDeletePayment: (Deal, Payment) -> Unit,
    onEditDeal: (Deal) -> Unit,
    onDeleteDeal: (Deal) -> Unit,
    onArchiveDeal: (Deal, Boolean) -> Unit,
    onViewDealImage: (String) -> Unit,
    onWhatsApp: (Person, Deal) -> Unit
) {
    val ext = LocalExtendedColors.current
    val safeIndex = if (colorIndex >= 0) colorIndex else 0
    val accentColor = DealPalette[safeIndex % DealPalette.size]

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, ext.cardBorder),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 6.dp)
    ) {
        Column {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onToggleExpand() }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(listOf(accentColor, Color(0xFF0F172A)))
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = person.name.firstOrNull()?.toString() ?: "؟",
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = person.name,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${person.deals.size} صفقات",
                        style = MaterialTheme.typography.bodySmall,
                        color = ext.subtleText
                    )
                }

                IconButton(onClick = onToggleFavorite, modifier = Modifier.size(40.dp)) {
                    Icon(
                        imageVector = if (person.favorite) Icons.Default.Star else Icons.Outlined.StarOutline,
                        contentDescription = "مفضلة",
                        tint = if (person.favorite) Color(0xFFFFC107) else ext.mutedText,
                        modifier = Modifier.size(20.dp)
                    )
                }
                IconButton(onClick = onEditPerson, modifier = Modifier.size(40.dp)) {
                    Icon(
                        imageVector = Icons.Default.Edit,
                        contentDescription = "تعديل الشخص",
                        tint = ext.subtleText,
                        modifier = Modifier.size(19.dp)
                    )
                }
                IconButton(onClick = onDeletePerson, modifier = Modifier.size(40.dp)) {
                    Icon(
                        imageVector = Icons.Default.Delete,
                        contentDescription = "حذف الشخص",
                        tint = ext.crimson,
                        modifier = Modifier.size(19.dp)
                    )
                }
            }

            AnimatedVisibility(visible = isExpanded) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 10.dp, end = 10.dp, bottom = 12.dp)
                ) {
                    HorizontalDivider(color = ext.cardBorder, modifier = Modifier.padding(bottom = 10.dp))
                    if (person.deals.isEmpty()) {
                        Text(
                            text = "لا توجد صفقات لهذا الشخص بعد",
                            style = MaterialTheme.typography.bodyMedium,
                            color = ext.mutedText,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 14.dp),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                    } else {
                        person.deals.forEachIndexed { idx, deal ->
                            DealCard(
                                deal = deal,
                                color = DealPalette[(safeIndex + idx + 1) % DealPalette.size],
                                isExpanded = expandedDealId == deal.id,
                                onToggle = { onToggleDeal(deal.id) },
                                onToggleFavorite = { onToggleDealFavorite(deal.id) },
                                onAddPayment = { onAddPayment(deal) },
                                onDeletePayment = { pmt -> onDeletePayment(deal, pmt) },
                                onEdit = { onEditDeal(deal) },
                                onDelete = { onDeleteDeal(deal) },
                                onArchive = { archived -> onArchiveDeal(deal, archived) },
                                onViewImage = { img -> onViewDealImage(img) },
                                onWhatsApp = { onWhatsApp(person, deal) }
                            )
                            Spacer(Modifier.height(8.dp))
                        }
                    }

                    OutlinedButton(
                        onClick = onAddDeal,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, accentColor.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            imageVector = Icons.Default.Add,
                            contentDescription = null,
                            tint = accentColor,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "إضافة صفقة جديدة",
                            color = accentColor,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

private data class DealMetrics(
    val count: Int,
    val priceAll: Double,
    val profitAll: Double,
    val total: Double,
    val months: Int,
    val monthly: Double,
    val roi: Double,
    val profitMonthly: Double,
    val paid: Double,
    val remaining: Double,
    val progress: Float,
    val done: Boolean,
    val lateDays: Int,
    val isLate: Boolean,
    val dateFromFormatted: String,
    val dateToFormatted: String,
    val tiles: List<Pair<String, String>>,
    val distribution: ProRataDistribution
)

@Composable
private fun DealCard(
    deal: Deal,
    color: Color,
    isExpanded: Boolean,
    onToggle: () -> Unit,
    onToggleFavorite: () -> Unit,
    onAddPayment: () -> Unit,
    onDeletePayment: (Payment) -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onArchive: (Boolean) -> Unit,
    onViewImage: (String) -> Unit,
    onWhatsApp: () -> Unit
) {
    val ext = LocalExtendedColors.current
    val m = remember(deal) {
        val count = max(1, deal.deviceCount)
        val priceAll = deal.devicePrice * count
        val profitAll = deal.profit * count
        val total = deal.totalAmount()
        val months = deal.effectiveMonths()
        val monthly = total / months
        val roi = if (priceAll > 0.0) (profitAll / priceAll) * 100.0 else 0.0
        val profitMonthly = profitAll / months
        val paid = deal.paidAmount()
        val remaining = deal.remainingAmount()
        val progress = if (total > 0.0) (paid / total).toFloat().coerceIn(0f, 1f) else 0f
        val done = deal.isDone()
        val lateDays = deal.daysLate()
        val isLate = lateDays > 0 && !done
        DealMetrics(
            count = count,
            priceAll = priceAll,
            profitAll = profitAll,
            total = total,
            months = months,
            monthly = monthly,
            roi = roi,
            profitMonthly = profitMonthly,
            paid = paid,
            remaining = remaining,
            progress = progress,
            done = done,
            lateDays = lateDays,
            isLate = isLate,
            dateFromFormatted = formatArabicDate(deal.dateFrom),
            dateToFormatted = formatArabicDate(deal.dateTo),
            tiles = listOf(
                "سعر الجهاز" to formatMoney(deal.devicePrice),
                "مجموع الأسعار" to formatMoney(priceAll),
                "ربح الجهاز" to formatMoney(deal.profit),
                "مجموع الأرباح" to formatMoney(profitAll),
                "الإجمالي" to formatMoney(total),
                "القسط الشهري" to formatMoney(monthly),
                "ROI" to formatPercent(roi),
                "ربح/شهر" to formatMoney(profitMonthly),
                "المدة" to "$months شهر",
                "العدد" to formatNumber(count)
            ),
            distribution = deal.proRataDistribution()
        )
    }
    val total = m.total
    val paid = m.paid
    val remaining = m.remaining
    val progress = m.progress
    val done = m.done
    val lateDays = m.lateDays
    val isLate = m.isLate
    val pgColor = when {
        isLate -> ext.crimson
        done -> ext.emerald
        else -> color
    }
    val cardBg = when {
        isLate -> ext.crimsonSoft
        done -> ext.emeraldSoft
        else -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
    }
    val cardBorder = when {
        isLate -> ext.crimson.copy(alpha = 0.35f)
        done -> ext.emerald.copy(alpha = 0.35f)
        else -> ext.cardBorder
    }

    var partnerExpanded by remember(deal.id) { mutableStateOf(false) }

    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = cardBg),
        border = BorderStroke(1.dp, cardBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column {
            if (isLate) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(ext.crimson.copy(alpha = 0.14f))
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.Schedule,
                        contentDescription = null,
                        tint = ext.crimson,
                        modifier = Modifier.size(15.dp)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "متأخر منذ ${formatNumber(lateDays)} يوم — المتبقي: ${formatMoney(remaining)}",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = ext.crimson
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onToggle() }
                    .padding(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(color)
                )
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = deal.deviceName.ifBlank { "جهاز بدون اسم" },
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (deal.dateFrom.isNotBlank()) {
                            DatePill(Icons.Default.CalendarMonth, m.dateFromFormatted)
                        }
                        Text("←", color = ext.mutedText, fontSize = 11.sp)
                        if (deal.dateTo.isNotBlank()) {
                            DatePill(Icons.Default.HourglassBottom, m.dateToFormatted)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    LinearProgressIndicator(
                        progress = { progress },
                        color = pgColor,
                        trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(CircleShape)
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "مدفوع: ${formatMoney(paid)} (${String.format(java.util.Locale.US, "%.1f", progress * 100f)}%)",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = pgColor
                        )
                        Text(
                            text = "الإجمالي: ${formatMoney(total)}",
                            fontSize = 10.sp,
                            color = ext.mutedText
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                Column(horizontalAlignment = Alignment.End) {
                    IconButton(onClick = onToggleFavorite, modifier = Modifier.size(30.dp)) {
                        Icon(
                            imageVector = if (deal.favorite) Icons.Default.Star else Icons.Outlined.StarOutline,
                            contentDescription = "تفضيل الصفقة",
                            tint = if (deal.favorite) Color(0xFFFFC107) else ext.mutedText,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    StatusPill(done = done, isLate = isLate, lateDays = lateDays)
                    if (!done) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = formatMoney(remaining),
                            fontFamily = InterFontFamily,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 12.sp,
                            color = if (isLate) ext.crimson else ext.amber
                        )
                    }
                    Icon(
                        imageVector = if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                        contentDescription = null,
                        tint = ext.mutedText,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            AnimatedVisibility(visible = isExpanded) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 12.dp, bottom = 12.dp)
                ) {
                    HorizontalDivider(color = ext.cardBorder, modifier = Modifier.padding(bottom = 10.dp))

                    // 10-tile stat grid (2 columns x 5 rows)
                    m.tiles.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            pair.forEach { (label, value) ->
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, ext.cardBorder),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Text(label, style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
                                        Spacer(Modifier.height(2.dp))
                                        Text(
                                            text = value,
                                            fontFamily = InterFontFamily,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 12.sp,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Dynamic Multi-Partner Pro-rata Collapsible Section (no Sadaqa on partners)
                    if (deal.hasPartner && m.distribution.partnerResults.isNotEmpty()) {
                        val dist = m.distribution
                        val partnerCount = dist.partnerResults.size
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = { partnerExpanded = !partnerExpanded },
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, ext.navy.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Handshake, contentDescription = null, tint = ext.navy, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (partnerExpanded) "إخفاء الشركاء ($partnerCount)" else "إظهار الشركاء ($partnerCount)",
                                color = ext.navy,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        AnimatedVisibility(visible = partnerExpanded) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = ext.navySoft,
                                border = BorderStroke(1.dp, ext.navy.copy(alpha = 0.3f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 6.dp)
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "توزيع الأرباح النسبي (Pro-rata)",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = ext.navy
                                        )
                                        Surface(
                                            shape = CircleShape,
                                            color = MaterialTheme.colorScheme.surface,
                                            border = BorderStroke(1.dp, ext.navy.copy(alpha = 0.25f))
                                        ) {
                                            Text(
                                                text = if (partnerCount == 1) "شريك واحد" else "$partnerCount شركاء",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = ext.navy,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                            )
                                        }
                                    }

                                    // Individual partner cards
                                    dist.partnerResults.forEach { pr ->
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.surface,
                                            border = BorderStroke(1.dp, ext.navy.copy(alpha = 0.2f)),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(10.dp),
                                                verticalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Row(
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                        modifier = Modifier.weight(1f)
                                                    ) {
                                                        Text(
                                                            text = pr.name,
                                                            style = MaterialTheme.typography.titleSmall,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = MaterialTheme.colorScheme.onSurface,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis
                                                        )
                                                        if (pr.isAutoRemaining) {
                                                            Surface(
                                                                shape = CircleShape,
                                                                color = ext.amberSoft
                                                            ) {
                                                                Text(
                                                                    text = "المتبقي",
                                                                    style = MaterialTheme.typography.labelSmall,
                                                                    fontWeight = FontWeight.Bold,
                                                                    color = ext.amber,
                                                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                                                )
                                                            }
                                                        }
                                                    }
                                                    Surface(
                                                        shape = CircleShape,
                                                        color = ext.navySoft
                                                    ) {
                                                        Text(
                                                            text = formatPercent(pr.percentage),
                                                            fontFamily = InterFontFamily,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            fontSize = 11.sp,
                                                            color = ext.navy,
                                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                                        )
                                                    }
                                                }
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    MiniInfoBox("المشاركة", formatMoney(pr.contribution), ext.subtleText, Modifier.weight(1f))
                                                    MiniInfoBox("الربح", formatMoney(pr.profitShare), ext.emerald, Modifier.weight(1f))
                                                    MiniInfoBox("المستحق", formatMoney(pr.totalDue), ext.navy, Modifier.weight(1f))
                                                }
                                            }
                                        }
                                    }

                                    // Owner share summary
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        MiniInfoBox(
                                            label = "مشاركتك (${formatPercent(dist.yourPercentage)})",
                                            value = formatMoney(dist.yourContribution),
                                            color = ext.navy,
                                            modifier = Modifier.weight(1f)
                                        )
                                        MiniInfoBox(
                                            label = "صافي ربحك",
                                            value = formatMoney(dist.yourProfit),
                                            color = ext.emerald,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }

                                    // Highlighted total partners due banner
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color(0xFF1E3A5F),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(10.dp),
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            Text(
                                                text = "إجمالي مستحقات الشركاء",
                                                color = Color.White.copy(alpha = 0.9f),
                                                style = MaterialTheme.typography.labelMedium
                                            )
                                            Text(
                                                text = formatMoney(dist.totalPartnersDue),
                                                fontFamily = InterFontFamily,
                                                fontWeight = FontWeight.ExtraBold,
                                                fontSize = 18.sp,
                                                color = Color.White
                                            )
                                            Text(
                                                text = "رأس مال الشركاء: ${formatMoney(dist.totalPartnersContribution)} + أرباحهم: ${formatMoney(dist.totalPartnersProfit)}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = Color.White.copy(alpha = 0.8f)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Notes
                    if (deal.notes.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Icon(Icons.Default.Notes, contentDescription = null, tint = ext.mutedText, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(deal.notes, style = MaterialTheme.typography.bodySmall, color = ext.subtleText)
                            }
                        }
                    }

                    // Check Image Button
                    if (!deal.image.isNullOrBlank()) {
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = { onViewImage(deal.image) },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Default.Image, contentDescription = null, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("عرض صورة الشيك")
                        }
                    }

                    // Payments History
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.ReceiptLong, contentDescription = null, tint = ext.subtleText, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = "سجل الدفعات (${deal.payments.size})",
                                style = MaterialTheme.typography.labelLarge,
                                color = ext.subtleText
                            )
                        }
                        Text(
                            text = if (done) "مكتمل بالكامل" else "المتبقي: ${formatMoney(remaining)}",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (done) ext.emerald else if (isLate) ext.crimson else ext.amber,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    if (deal.payments.isEmpty()) {
                        Text(
                            text = "لا توجد دفعات مسجلة بعد",
                            style = MaterialTheme.typography.bodySmall,
                            color = ext.mutedText,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 8.dp),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                    } else {
                        deal.payments.reversed().forEach { pmt ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(bottom = 4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(ext.emerald)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = formatMoney(pmt.amount),
                                            fontFamily = InterFontFamily,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 13.sp,
                                            color = ext.emerald
                                        )
                                        if (pmt.note.isNotBlank()) {
                                            Spacer(Modifier.width(6.dp))
                                            Text(
                                                text = "· ${pmt.note}",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = ext.mutedText,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = formatArabicDate(pmt.date),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = ext.mutedText
                                        )
                                        IconButton(
                                            onClick = { onDeletePayment(pmt) },
                                            modifier = Modifier.size(30.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Close,
                                                contentDescription = "حذف الدفعة",
                                                tint = ext.crimson,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Action Buttons Row
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (done) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = ext.emeraldSoft,
                                border = BorderStroke(1.dp, ext.emerald.copy(alpha = 0.35f)),
                                modifier = Modifier.weight(1f)
                            ) {
                                Row(
                                    modifier = Modifier.padding(vertical = 9.dp),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = ext.emerald, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("المبلغ مكتمل", color = ext.emerald, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        } else {
                            Button(
                                onClick = onAddPayment,
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary
                                ),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("دفعة جديدة", style = MaterialTheme.typography.labelLarge)
                            }
                        }

                        if (deal.phone.isNotBlank() && !done) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = ext.whatsappGreen,
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { onWhatsApp() }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.Chat,
                                        contentDescription = "تذكير واتساب",
                                        tint = Color.White,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                        }

                        OutlinedButton(
                            onClick = onEdit,
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Default.Edit, contentDescription = "تعديل الصفقة", modifier = Modifier.size(16.dp))
                        }

                        OutlinedButton(
                            onClick = onDelete,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, ext.crimson.copy(alpha = 0.4f)),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Default.Delete, contentDescription = "حذف الصفقة", tint = ext.crimson, modifier = Modifier.size(16.dp))
                        }
                    }

                    // Archive / Restore Button
                    if (deal.isFullyDone() && !deal.archived) {
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = { onArchive(true) },
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, ext.emerald.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Archive, contentDescription = null, tint = ext.emerald, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("نقل إلى الأرشيف", color = ext.emerald, fontWeight = FontWeight.Bold)
                        }
                    } else if (deal.archived) {
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = { onArchive(false) },
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Unarchive, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("استعادة من الأرشيف", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DatePill(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    val ext = LocalExtendedColors.current
    Surface(
        shape = RoundedCornerShape(7.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, ext.cardBorder)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(icon, contentDescription = null, tint = ext.subtleText, modifier = Modifier.size(11.dp))
            Spacer(Modifier.width(3.dp))
            Text(text, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = ext.subtleText)
        }
    }
}

@Composable
private fun StatusPill(done: Boolean, isLate: Boolean, lateDays: Int) {
    val ext = LocalExtendedColors.current
    val (label, bg, fg) = when {
        done -> Triple("✓ مكتمل", ext.emeraldSoft, ext.emerald)
        isLate -> Triple("متأخر $lateDays ي", ext.crimsonSoft, ext.crimson)
        else -> Triple("نشط", ext.amberSoft, ext.amber)
    }
    Surface(
        shape = CircleShape,
        color = bg,
        border = BorderStroke(1.dp, fg.copy(alpha = 0.35f))
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.ExtraBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
        )
    }
}

@Composable
private fun MiniInfoBox(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, color.copy(alpha = 0.25f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = color)
            Spacer(Modifier.height(2.dp))
            Text(
                text = value,
                fontFamily = InterFontFamily,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 13.sp,
                color = color
            )
        }
    }
}

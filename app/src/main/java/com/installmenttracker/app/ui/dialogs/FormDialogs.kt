package com.installmenttracker.app.ui.dialogs

import android.app.DatePickerDialog
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.installmenttracker.app.data.InstallmentRepository
import com.installmenttracker.app.model.Deal
import com.installmenttracker.app.model.DealStatus
import com.installmenttracker.app.model.PartnerEntry
import com.installmenttracker.app.model.addMonthsToDateString
import com.installmenttracker.app.model.calculateProRataDistribution
import com.installmenttracker.app.model.calendarToDateString
import com.installmenttracker.app.model.effectiveMonths
import com.installmenttracker.app.model.formatArabicDate
import com.installmenttracker.app.model.formatMoney
import com.installmenttracker.app.model.formatPercent
import com.installmenttracker.app.model.parseLocalCalendar
import com.installmenttracker.app.model.remainingAmount
import com.installmenttracker.app.model.todayCalendar
import com.installmenttracker.app.model.todayDateString
import com.installmenttracker.app.ui.theme.InterFontFamily
import com.installmenttracker.app.ui.theme.LocalExtendedColors
import kotlinx.coroutines.launch
import java.util.Calendar
import java.util.UUID
import kotlin.math.max

@Composable
fun PersonFormDialog(
    initialName: String,
    isEdit: Boolean,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit
) {
    var name by remember(initialName) { mutableStateOf(initialName) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = if (isEdit) "تعديل اسم الشخص" else "إضافة شخص جديد",
                fontWeight = FontWeight.ExtraBold
            )
        },
        text = {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("الاسم الكامل") },
                placeholder = { Text("أدخل الاسم...") },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("person_name_input")
            )
        },
        confirmButton = {
            Button(
                onClick = {
                    if (name.trim().isNotEmpty()) {
                        onSave(name.trim())
                    }
                },
                modifier = Modifier.testTag("save_person_button")
            ) {
                Text("حفظ")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@Composable
fun DealFormDialog(
    initialDeal: Deal?,
    repository: InstallmentRepository,
    onDismiss: () -> Unit,
    onSave: (Deal) -> Unit
) {
    val context = LocalContext.current
    val ext = LocalExtendedColors.current
    val isEdit = initialDeal != null

    var deviceName by remember(initialDeal) { mutableStateOf(initialDeal?.deviceName ?: "") }
    var phone by remember(initialDeal) { mutableStateOf(initialDeal?.phone ?: "") }
    var priceText by remember(initialDeal) { mutableStateOf(if (initialDeal != null && initialDeal.devicePrice > 0) initialDeal.devicePrice.toString() else "") }
    var profitText by remember(initialDeal) { mutableStateOf(if (initialDeal != null && initialDeal.profit > 0) initialDeal.profit.toString() else "") }
    var countText by remember(initialDeal) { mutableStateOf((initialDeal?.deviceCount ?: 1).toString()) }
    var monthsText by remember(initialDeal) { mutableStateOf((initialDeal?.effectiveMonths() ?: 1).toString()) }
    var dateFrom by remember(initialDeal) { mutableStateOf(initialDeal?.dateFrom?.ifBlank { todayDateString() } ?: todayDateString()) }
    var dateTo by remember(initialDeal) { mutableStateOf(initialDeal?.dateTo?.ifBlank { addMonthsToDateString(todayDateString(), 1) } ?: addMonthsToDateString(todayDateString(), 1)) }
    var status by remember(initialDeal) { mutableStateOf(DealStatus.fromKey(initialDeal?.status)) }
    var notes by remember(initialDeal) { mutableStateOf(initialDeal?.notes ?: "") }
    var imageDataUrl by remember(initialDeal) { mutableStateOf(initialDeal?.image) }

    var hasPartner by remember(initialDeal) {
        mutableStateOf(initialDeal?.hasPartner == true && initialDeal.partners.isNotEmpty())
    }
    var partnerDrafts by remember(initialDeal) {
        mutableStateOf<List<PartnerDraft>>(
            initialDeal?.partners?.map { p ->
                PartnerDraft(
                    id = p.id,
                    name = p.name,
                    contributionText = if (p.contribution > 0.0 && !p.isAutoRemaining) {
                        if (p.contribution % 1.0 == 0.0) p.contribution.toLong().toString() else p.contribution.toString()
                    } else "",
                    isAutoRemaining = p.isAutoRemaining
                )
            } ?: emptyList()
        )
    }

    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var isEncodingImage by remember { mutableStateOf(false) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            isEncodingImage = true
            scope.launch {
                val encoded = repository.encodeImageUriToDataUrlAsync(uri)
                if (encoded != null) {
                    imageDataUrl = encoded
                }
                isEncodingImage = false
            }
        }
    }

    val count = max(1, countText.toIntOrNull() ?: 1)
    val price = priceText.toDoubleOrNull() ?: 0.0
    val profit = profitText.toDoubleOrNull() ?: 0.0
    val months = max(1, monthsText.toIntOrNull() ?: 1)
    val priceAll = price * count
    val profitAll = profit * count
    val total = priceAll + profitAll
    val installment = total / months
    val monthlyProfit = profitAll / months
    val roi = if (priceAll > 0.0) (profitAll / priceAll) * 100.0 else 0.0

    val activePartnerEntries = remember(hasPartner, partnerDrafts) {
        if (!hasPartner) emptyList()
        else partnerDrafts.map { d ->
            PartnerEntry(
                id = d.id,
                name = d.name,
                contribution = if (d.isAutoRemaining) 0.0 else max(0.0, d.contributionText.toDoubleOrNull() ?: 0.0),
                isAutoRemaining = d.isAutoRemaining
            )
        }
    }
    val distribution = remember(priceAll, profitAll, activePartnerEntries) {
        calculateProRataDistribution(
            totalCost = priceAll,
            totalProfit = profitAll,
            partners = activePartnerEntries
        )
    }
    val hasPartnerError = hasPartner && distribution.exceedsTotalCost
    val excessAmount = max(0.0, distribution.totalPartnersContribution - priceAll)
    val netYourProfit = if (hasPartner && partnerDrafts.isNotEmpty()) distribution.yourProfit else profitAll
    // Sadaqa (1%) applies strictly to the owner's net profit only — never to partners.
    val sadaqa = max(0.0, netYourProfit * 0.01)

    fun showDatePicker(current: String, onPicked: (String) -> Unit) {
        val cal = parseLocalCalendar(current) ?: todayCalendar()
        DatePickerDialog(
            context,
            { _, year, month, day ->
                val picked = Calendar.getInstance().apply {
                    set(year, month, day, 0, 0, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                onPicked(calendarToDateString(picked))
            },
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH),
            cal.get(Calendar.DAY_OF_MONTH)
        ).show()
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 6.dp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 20.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (isEdit) "تعديل الصفقة" else "إضافة صفقة جديدة",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, contentDescription = "إغلاق")
                    }
                }

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = deviceName,
                        onValueChange = { deviceName = it },
                        label = { Text("اسم العميل / نوع الجهاز") },
                        placeholder = { Text("مثال: iPhone 15 Pro Max") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("deal_name_input")
                    )

                    OutlinedTextField(
                        value = phone,
                        onValueChange = { phone = it },
                        label = { Text("رقم العميل (واتساب - اختياري)") },
                        placeholder = { Text("974XXXXXXXX") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = priceText,
                            onValueChange = { priceText = it },
                            label = { Text("سعر الجهاز (ر.ق)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = profitText,
                            onValueChange = { profitText = it },
                            label = { Text("الربح لكل جهاز") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = countText,
                            onValueChange = { countText = it },
                            label = { Text("عدد الأجهزة") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = monthsText,
                            onValueChange = {
                                monthsText = it
                                val m = it.toIntOrNull()
                                if (m != null && m >= 1) {
                                    dateTo = addMonthsToDateString(dateFrom, m)
                                }
                            },
                            label = { Text("المدة (شهر)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        DateFieldButton(
                            label = "تاريخ الشراء",
                            value = formatArabicDate(dateFrom),
                            modifier = Modifier.weight(1f),
                            onClick = {
                                showDatePicker(dateFrom) { picked ->
                                    dateFrom = picked
                                    dateTo = addMonthsToDateString(picked, months)
                                }
                            }
                        )
                        DateFieldButton(
                            label = "تاريخ الانتهاء",
                            value = formatArabicDate(dateTo),
                            modifier = Modifier.weight(1f),
                            onClick = {
                                showDatePicker(dateTo) { picked -> dateTo = picked }
                            }
                        )
                    }

                    // Status selector
                    Text("حالة الصفقة", style = MaterialTheme.typography.labelLarge, color = ext.subtleText)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        DealStatus.entries.forEach { st ->
                            val selected = st == status
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (selected) ext.navySoft else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                                border = BorderStroke(1.dp, if (selected) ext.navy else ext.cardBorder),
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { status = st }
                            ) {
                                Text(
                                    text = st.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (selected) ext.navy else ext.subtleText,
                                    modifier = Modifier.padding(vertical = 8.dp),
                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                )
                            }
                        }
                    }

                    // Dynamic Multi-Partner Pro-rata Toggle
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                val next = !hasPartner
                                hasPartner = next
                                if (next && partnerDrafts.isEmpty()) {
                                    partnerDrafts = listOf(PartnerDraft())
                                }
                            }
                            .testTag("toggle_partners_row")
                    ) {
                        Checkbox(
                            checked = hasPartner,
                            onCheckedChange = { checked ->
                                hasPartner = checked
                                if (checked && partnerDrafts.isEmpty()) {
                                    partnerDrafts = listOf(PartnerDraft())
                                }
                            }
                        )
                        Column {
                            Text(
                                text = "يوجد شركاء في الصفقة (توزيع نسبي Pro-rata)",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "توزيع الأرباح تلقائياً حسب مبلغ مشاركة كل شريك",
                                style = MaterialTheme.typography.labelSmall,
                                color = ext.mutedText
                            )
                        }
                    }

                    if (hasPartner) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = ext.navySoft.copy(alpha = 0.65f),
                            border = BorderStroke(
                                1.dp,
                                if (hasPartnerError) ext.crimson else ext.navy.copy(alpha = 0.35f)
                            ),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                // Capital Allocation Summary Strip
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, ext.cardBorder),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        PreviewRow(
                                            "التكلفة الإجمالية (رأس المال)",
                                            formatMoney(priceAll),
                                            MaterialTheme.colorScheme.onSurface
                                        )
                                        PreviewRow(
                                            "مجموع مشاركات الشركاء",
                                            formatMoney(distribution.totalPartnersContribution),
                                            if (hasPartnerError) ext.crimson else ext.navy
                                        )
                                        PreviewRow(
                                            "المتبقي (مشاركتك أنت · ${formatPercent(distribution.yourPercentage)})",
                                            formatMoney(distribution.yourContribution),
                                            ext.emerald
                                        )
                                    }
                                }

                                // Over-cost validation error banner
                                if (hasPartnerError) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = ext.crimsonSoft,
                                        border = BorderStroke(1.dp, ext.crimson.copy(alpha = 0.5f)),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("partners_exceed_cost_error")
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Warning,
                                                contentDescription = "تنبيه تجاوز التكلفة",
                                                tint = ext.crimson,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = "مجموع مبالغ الشركاء يتجاوز التكلفة الإجمالية بمقدار ${formatMoney(excessAmount)} — يرجى تعديل المبالغ للحفظ",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = ext.crimson
                                            )
                                        }
                                    }
                                }

                                // Open list of partners (supports 1 to 100+ partners)
                                partnerDrafts.forEachIndexed { idx, draft ->
                                    val shareRes = distribution.partnerResults.getOrNull(idx)
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        border = BorderStroke(
                                            1.dp,
                                            if (draft.isAutoRemaining) ext.amber.copy(alpha = 0.6f) else ext.cardBorder
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(10.dp),
                                            verticalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "شريك #${idx + 1}",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    color = ext.navy
                                                )
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                                ) {
                                                    Surface(
                                                        shape = RoundedCornerShape(8.dp),
                                                        color = if (draft.isAutoRemaining) ext.amberSoft else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                                                        border = BorderStroke(
                                                            1.dp,
                                                            if (draft.isAutoRemaining) ext.amber else ext.cardBorder
                                                        ),
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(8.dp))
                                                            .clickable {
                                                                val enableAuto = !draft.isAutoRemaining
                                                                partnerDrafts = partnerDrafts.mapIndexed { i, item ->
                                                                    if (i == idx) {
                                                                        item.copy(
                                                                            isAutoRemaining = enableAuto,
                                                                            contributionText = if (enableAuto) "" else item.contributionText
                                                                        )
                                                                    } else {
                                                                        if (enableAuto) item.copy(isAutoRemaining = false) else item
                                                                    }
                                                                }
                                                            }
                                                            .testTag("partner_auto_remaining_$idx")
                                                    ) {
                                                        Row(
                                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                                        ) {
                                                            Icon(
                                                                imageVector = Icons.Default.AutoAwesome,
                                                                contentDescription = null,
                                                                tint = if (draft.isAutoRemaining) ext.amber else ext.mutedText,
                                                                modifier = Modifier.size(13.dp)
                                                            )
                                                            Text(
                                                                text = "المبلغ المتبقي",
                                                                style = MaterialTheme.typography.labelSmall,
                                                                fontWeight = FontWeight.Bold,
                                                                color = if (draft.isAutoRemaining) ext.amber else ext.subtleText
                                                            )
                                                        }
                                                    }
                                                    IconButton(
                                                        onClick = {
                                                            val updated = partnerDrafts.filterIndexed { i, _ -> i != idx }
                                                            partnerDrafts = updated
                                                            if (updated.isEmpty()) {
                                                                hasPartner = false
                                                            }
                                                        },
                                                        modifier = Modifier
                                                            .size(34.dp)
                                                            .testTag("delete_partner_$idx")
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Default.Delete,
                                                            contentDescription = "حذف الشريك",
                                                            tint = ext.crimson,
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                }
                                            }

                                            OutlinedTextField(
                                                value = draft.name,
                                                onValueChange = { newName ->
                                                    partnerDrafts = partnerDrafts.mapIndexed { i, item ->
                                                        if (i == idx) item.copy(name = newName) else item
                                                    }
                                                },
                                                label = { Text("اسم الشريك") },
                                                placeholder = { Text("مثال: محمد / أحمد") },
                                                singleLine = true,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .testTag("partner_name_input_$idx")
                                            )

                                            if (draft.isAutoRemaining) {
                                                OutlinedTextField(
                                                    value = formatMoney(shareRes?.contribution ?: 0.0),
                                                    onValueChange = {},
                                                    enabled = false,
                                                    label = { Text("مبلغ المشاركة (تلقائي من المتبقي)") },
                                                    singleLine = true,
                                                    modifier = Modifier.fillMaxWidth()
                                                )
                                            } else {
                                                OutlinedTextField(
                                                    value = draft.contributionText,
                                                    onValueChange = { newVal ->
                                                        partnerDrafts = partnerDrafts.mapIndexed { i, item ->
                                                            if (i == idx) item.copy(contributionText = newVal) else item
                                                        }
                                                    },
                                                    label = { Text("مبلغ مشاركة الشريك (ر.ق)") },
                                                    singleLine = true,
                                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .testTag("partner_contribution_input_$idx")
                                                )
                                            }

                                            // Live Pro-rata breakdown per partner (no Sadaqa shown on partners)
                                            if (shareRes != null && priceAll > 0.0 && !hasPartnerError) {
                                                Surface(
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = ext.navySoft.copy(alpha = 0.7f),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Row(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .padding(horizontal = 8.dp, vertical = 6.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween
                                                    ) {
                                                        PartnerMiniMetric("النسبة", formatPercent(shareRes.percentage), ext.navy)
                                                        PartnerMiniMetric("الربح", formatMoney(shareRes.profitShare), ext.emerald)
                                                        PartnerMiniMetric("المستحق", formatMoney(shareRes.totalDue), MaterialTheme.colorScheme.onSurface)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                // Add Partner Buttons
                                val hasAutoPartner = partnerDrafts.any { it.isAutoRemaining }
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            partnerDrafts = partnerDrafts + PartnerDraft()
                                        },
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, ext.navy.copy(alpha = 0.5f)),
                                        modifier = Modifier
                                            .weight(1f)
                                            .testTag("add_partner_button")
                                    ) {
                                        Icon(Icons.Default.Add, contentDescription = null, tint = ext.navy, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("إضافة شريك", color = ext.navy, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                                    }

                                    OutlinedButton(
                                        onClick = {
                                            partnerDrafts = partnerDrafts + PartnerDraft(
                                                name = "شريك المتبقي",
                                                isAutoRemaining = true
                                            )
                                        },
                                        enabled = !hasAutoPartner,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(
                                            1.dp,
                                            if (!hasAutoPartner) ext.amber.copy(alpha = 0.7f) else ext.cardBorder
                                        ),
                                        modifier = Modifier
                                            .weight(1f)
                                            .testTag("add_auto_remaining_partner_button")
                                    ) {
                                        Icon(
                                            Icons.Default.AutoAwesome,
                                            contentDescription = null,
                                            tint = if (!hasAutoPartner) ext.amber else ext.mutedText,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Spacer(Modifier.width(4.dp))
                                        Text(
                                            text = "شريك المتبقي",
                                            color = if (!hasAutoPartner) ext.amber else ext.mutedText,
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("ملاحظات (اختياري)") },
                        maxLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // Check photo picker
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        OutlinedButton(
                            onClick = {
                                photoPicker.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            enabled = !isEncodingImage,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.Image, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                when {
                                    isEncodingImage -> "جاري تجهيز الصورة..."
                                    imageDataUrl != null -> "تغيير صورة الشيك"
                                    else -> "إرفاق صورة الشيك"
                                }
                            )
                        }
                        if (imageDataUrl != null) {
                            IconButton(onClick = { imageDataUrl = null }) {
                                Icon(Icons.Default.Delete, contentDescription = "حذف الصورة", tint = ext.crimson)
                            }
                        }
                    }

                    // Instant Live Preview
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                        border = BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("معاينة فورية", style = MaterialTheme.typography.labelLarge, color = ext.subtleText)
                            PreviewRow("التكلفة الإجمالية (رأس المال)", formatMoney(priceAll), MaterialTheme.colorScheme.onSurface)
                            PreviewRow("إجمالي الصفقة", formatMoney(total), MaterialTheme.colorScheme.onSurface)
                            if (hasPartner && partnerDrafts.isNotEmpty()) {
                                PreviewRow(
                                    "مشاركتك أنت (${formatPercent(distribution.yourPercentage)})",
                                    formatMoney(distribution.yourContribution),
                                    MaterialTheme.colorScheme.onSurface
                                )
                            }
                            PreviewRow("صافي ربحك", formatMoney(netYourProfit), ext.emerald)
                            PreviewRow("القسط الشهري", formatMoney(installment), MaterialTheme.colorScheme.onSurface)
                            PreviewRow("ROI الكلي", formatPercent(roi), ext.crimson)
                            PreviewRow("ربح/شهر", formatMoney(monthlyProfit), MaterialTheme.colorScheme.onSurface)
                            PreviewRow("الصدقة (1% من صافي ربحك)", formatMoney(sadaqa), ext.emerald)
                            if (hasPartner && distribution.partnerResults.isNotEmpty() && !hasPartnerError) {
                                HorizontalDivider(color = ext.navy.copy(alpha = 0.25f), modifier = Modifier.padding(vertical = 3.dp))
                                PreviewRow("إجمالي أرباح الشركاء (${distribution.partnerResults.size})", formatMoney(distribution.totalPartnersProfit), ext.navy)
                                PreviewRow("إجمالي مستحقات الشركاء", formatMoney(distribution.totalPartnersDue), ext.gold)
                            }
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) { Text("إلغاء") }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (hasPartnerError) return@Button
                            val cleanedPartners = if (hasPartner) {
                                partnerDrafts.mapNotNull { d ->
                                    val amt = if (d.isAutoRemaining) 0.0 else max(0.0, d.contributionText.toDoubleOrNull() ?: 0.0)
                                    if (!d.isAutoRemaining && d.name.isBlank() && amt <= 0.0) null
                                    else PartnerEntry(
                                        id = d.id,
                                        name = d.name.trim(),
                                        contribution = amt,
                                        isAutoRemaining = d.isAutoRemaining
                                    )
                                }
                            } else emptyList()

                            val deal = Deal(
                                id = initialDeal?.id ?: UUID.randomUUID().toString(),
                                deviceName = deviceName.trim(),
                                deviceCount = count,
                                devicePrice = price,
                                profit = profit,
                                dateFrom = dateFrom,
                                dateTo = dateTo,
                                months = months,
                                checkAmount = total,
                                status = status.key,
                                notes = notes.trim(),
                                image = imageDataUrl,
                                phone = phone.trim(),
                                hasPartner = hasPartner && cleanedPartners.isNotEmpty(),
                                partners = cleanedPartners
                            )
                            onSave(deal)
                        },
                        enabled = !hasPartnerError,
                        colors = ButtonDefaults.buttonColors(containerColor = ext.emerald, contentColor = Color.White),
                        modifier = Modifier.testTag("save_deal_button")
                    ) {
                        Text("حفظ الصفقة")
                    }
                }
            }
        }
    }
}

@Composable
private fun DateFieldButton(label: String, value: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val ext = LocalExtendedColors.current
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
        border = BorderStroke(1.dp, ext.cardBorder),
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable { onClick() }
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = ext.mutedText, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(label, style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
            }
            Spacer(Modifier.height(4.dp))
            Text(value, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

private data class PartnerDraft(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val contributionText: String = "",
    val isAutoRemaining: Boolean = false
)

@Composable
private fun PartnerMiniMetric(label: String, value: String, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = LocalExtendedColors.current.mutedText, fontSize = 10.sp)
        Text(
            text = value,
            fontFamily = InterFontFamily,
            fontWeight = FontWeight.Bold,
            fontSize = 11.sp,
            color = color
        )
    }
}

@Composable
private fun PreviewRow(label: String, value: String, valueColor: Color) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = LocalExtendedColors.current.subtleText)
        Text(
            text = value,
            fontFamily = InterFontFamily,
            fontWeight = FontWeight.Bold,
            fontSize = 12.sp,
            color = valueColor
        )
    }
}

@Composable
fun PaymentFormDialog(
    deal: Deal,
    onDismiss: () -> Unit,
    onSave: (date: String, amount: Double, note: String) -> Unit
) {
    val context = LocalContext.current
    val ext = LocalExtendedColors.current
    val remaining = deal.remainingAmount()

    var date by remember(deal.id) { mutableStateOf(todayDateString()) }
    var amountText by remember(deal.id) { mutableStateOf("") }
    var note by remember(deal.id) { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("تسجيل دفعة جديدة", fontWeight = FontWeight.ExtraBold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "المتبقي: ${formatMoney(remaining)}",
                    style = MaterialTheme.typography.labelLarge,
                    color = ext.amber,
                    fontWeight = FontWeight.Bold
                )
                DateFieldButton(
                    label = "تاريخ الدفع",
                    value = formatArabicDate(date),
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val cal = parseLocalCalendar(date) ?: todayCalendar()
                        DatePickerDialog(
                            context,
                            { _, y, m, d ->
                                val picked = Calendar.getInstance().apply { set(y, m, d, 0, 0, 0) }
                                date = calendarToDateString(picked)
                            },
                            cal.get(Calendar.YEAR),
                            cal.get(Calendar.MONTH),
                            cal.get(Calendar.DAY_OF_MONTH)
                        ).show()
                    }
                )
                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it },
                    label = { Text("المبلغ (ر.ق)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("payment_amount_input")
                )
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("ملاحظة (اختياري)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val amt = amountText.toDoubleOrNull() ?: 0.0
                    if (amt > 0.0) {
                        onSave(date, amt, note)
                    }
                },
                modifier = Modifier.testTag("save_payment_button")
            ) {
                Text("تسجيل الدفعة")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@Composable
fun ConfirmActionDialog(
    title: String,
    message: String,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    val ext = LocalExtendedColors.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, fontWeight = FontWeight.ExtraBold) },
        text = { Text(message) },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = ButtonDefaults.buttonColors(containerColor = ext.crimson, contentColor = Color.White)
            ) {
                Text("تأكيد الحذف")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@Composable
fun ImagePreviewDialog(
    dataUrl: String,
    repository: InstallmentRepository,
    onDismiss: () -> Unit
) {
    var bitmap by remember(dataUrl) { mutableStateOf<android.graphics.Bitmap?>(null) }
    var isLoading by remember(dataUrl) { mutableStateOf(true) }

    androidx.compose.runtime.LaunchedEffect(dataUrl) {
        isLoading = true
        bitmap = repository.decodeDataUrlToBitmapAsync(dataUrl)
        isLoading = false
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text("صورة الشيك", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(12.dp))
                when {
                    isLoading -> {
                        androidx.compose.material3.CircularProgressIndicator(modifier = Modifier.padding(24.dp))
                    }
                    bitmap != null -> {
                        Image(
                            bitmap = bitmap!!.asImageBitmap(),
                            contentDescription = "صورة الشيك المرفقة",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 380.dp)
                                .clip(RoundedCornerShape(12.dp))
                        )
                    }
                    else -> {
                        Text("تعذر عرض الصورة", color = LocalExtendedColors.current.mutedText)
                    }
                }
                Spacer(Modifier.height(12.dp))
                OutlinedButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text("إغلاق")
                }
            }
        }
    }
}

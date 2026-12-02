package com.installmenttracker.app.ui.dialogs

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Unarchive
import androidx.compose.material.icons.filled.VolunteerActivism
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.daysLate
import com.installmenttracker.app.model.formatArabicDate
import com.installmenttracker.app.model.formatMoney
import com.installmenttracker.app.model.formatNumber
import com.installmenttracker.app.model.paidAmount
import com.installmenttracker.app.model.partnerShare
import com.installmenttracker.app.model.sadaqaPaid
import com.installmenttracker.app.model.sadaqaRequired
import com.installmenttracker.app.model.totalAmount
import com.installmenttracker.app.model.yourNetProfit
import com.installmenttracker.app.ui.theme.InterFontFamily
import com.installmenttracker.app.ui.theme.LocalExtendedColors
import kotlin.math.max

@Composable
fun DashboardDialog(
    persons: List<Person>,
    onDismiss: () -> Unit,
    onOpenSadaqa: () -> Unit
) {
    val ext = LocalExtendedColors.current
    val allDeals = persons.flatMap { it.deals }
    val totalAmount = allDeals.sumOf { it.totalAmount() }
    val totalPaid = allDeals.sumOf { it.paidAmount() }
    val remaining = max(0.0, totalAmount - totalPaid)
    val lateCount = allDeals.count { it.daysLate() > 0 }
    val totalPartner = allDeals.sumOf { it.partnerShare() }
    val totalNetProfit = allDeals.sumOf { it.yourNetProfit() }
    val totalSadaqa = max(0.0, totalNetProfit * 0.01)

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("لوحة التحكم", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "إغلاق") }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DashTile("الصفقات", formatNumber(allDeals.size), MaterialTheme.colorScheme.onSurface, Modifier.weight(1f))
                    DashTile("الإجمالي", formatMoney(totalAmount), MaterialTheme.colorScheme.onSurface, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DashTile("المدفوع", formatMoney(totalPaid), ext.emerald, Modifier.weight(1f))
                    DashTile("المتبقي", formatMoney(remaining), ext.amber, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DashTile("صافي ربحك", formatMoney(totalNetProfit), ext.emerald, Modifier.weight(1f))
                    DashTile(
                        label = "الصدقة (1%) ←",
                        value = formatMoney(totalSadaqa),
                        color = ext.emerald,
                        modifier = Modifier
                            .weight(1f)
                            .clickable { onOpenSadaqa() }
                    )
                }

                if (totalPartner > 0.0) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        DashTile("أرباح الشركاء", formatMoney(totalPartner), ext.navy, Modifier.weight(1f))
                        DashTile("صافي أرباحك", formatMoney(totalNetProfit), ext.emerald, Modifier.weight(1f))
                    }
                }

                if (lateCount > 0) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = ext.crimsonSoft,
                        border = BorderStroke(1.dp, ext.crimson.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Warning, contentDescription = null, tint = ext.crimson, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("يوجد $lateCount صفقات متأخرة", color = ext.crimson, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DashTile(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        border = BorderStroke(1.dp, LocalExtendedColors.current.cardBorder),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = LocalExtendedColors.current.mutedText)
            Spacer(Modifier.height(4.dp))
            Text(
                text = value,
                fontFamily = InterFontFamily,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 15.sp,
                color = color,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun SadaqaDialog(
    persons: List<Person>,
    onDismiss: () -> Unit,
    onPaySadaqa: (Double, String) -> Boolean
) {
    val ext = LocalExtendedColors.current
    var amountText by remember { mutableStateOf("") }
    var noteText by remember { mutableStateOf("") }

    val allEntries = persons.flatMap { p -> p.deals.map { d -> p.name to d } }
    val totalReq = allEntries.sumOf { (_, d) -> d.sadaqaRequired() }
    val totalPaid = allEntries.sumOf { (_, d) -> d.sadaqaPaid() }
    val remaining = max(0.0, totalReq - totalPaid)

    val paymentLog = allEntries.flatMap { (pName, d) ->
        d.sadaqaPayments.map { sp -> Triple(sp, pName, d.deviceName.ifBlank { "بدون اسم" }) }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 20.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.VolunteerActivism, contentDescription = null, tint = ext.emerald)
                        Spacer(Modifier.width(6.dp))
                        Column {
                            Text("تفاصيل الصدقة (1%)", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                            Text("تُحسب من صافي أرباحك فقط (لا تُخصم من الشركاء)", style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
                        }
                    }
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "إغلاق") }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    DashTile("إجمالي الصدقة", formatMoney(totalReq), ext.emerald, Modifier.weight(1f))
                    DashTile("مدفوعة", formatMoney(totalPaid), ext.emerald, Modifier.weight(1f))
                    DashTile("متبقية", formatMoney(remaining), ext.crimson, Modifier.weight(1f))
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = amountText,
                        onValueChange = { amountText = it },
                        label = { Text("المبلغ") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = noteText,
                        onValueChange = { noteText = it },
                        label = { Text("ملاحظة") },
                        singleLine = true,
                        modifier = Modifier.weight(1.3f)
                    )
                }
                Button(
                    onClick = {
                        val amt = amountText.toDoubleOrNull() ?: 0.0
                        if (onPaySadaqa(amt, noteText)) {
                            amountText = ""
                            noteText = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ext.emerald, contentColor = Color.White),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("تسجيل دفعة صدقة")
                }

                HorizontalDivider(color = ext.cardBorder)
                Text("المتبقي على كل صفقة", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = ext.subtleText)
                if (allEntries.isEmpty()) {
                    Text("لا توجد صفقات", color = ext.mutedText, style = MaterialTheme.typography.bodySmall)
                } else {
                    allEntries.forEach { (pName, d) ->
                        val req = d.sadaqaRequired()
                        val rem = max(0.0, req - d.sadaqaPaid())
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(d.deviceName.ifBlank { "بدون اسم" }, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                Text(pName, style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(
                                    text = if (rem > 0.005) formatMoney(rem) else "مكتملة",
                                    fontFamily = InterFontFamily,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp,
                                    color = if (rem > 0.005) ext.crimson else ext.emerald
                                )
                                Text("من ${formatMoney(req)}", style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
                            }
                        }
                    }
                }

                if (paymentLog.isNotEmpty()) {
                    HorizontalDivider(color = ext.cardBorder)
                    Text("سجل مدفوعات الصدقة", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = ext.subtleText)
                    paymentLog.reversed().forEach { (sp, pName, dName) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${formatArabicDate(sp.date)} · $dName ($pName)${if (sp.note.isNotBlank()) " · ${sp.note}" else ""}",
                                style = MaterialTheme.typography.bodySmall,
                                color = ext.subtleText,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = formatMoney(sp.amount),
                                fontFamily = InterFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                                color = ext.emerald
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ArchiveDialog(
    persons: List<Person>,
    onDismiss: () -> Unit,
    onRestore: (personId: String, dealId: String) -> Unit
) {
    val ext = LocalExtendedColors.current
    val archived = persons.flatMap { p ->
        p.deals.filter { it.archived }.map { d -> p to d }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp)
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
                    Text("الأرشيف (${archived.size})", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "إغلاق") }
                }
                Spacer(Modifier.height(8.dp))
                Column(
                    modifier = Modifier
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (archived.isEmpty()) {
                        Text(
                            text = "لا توجد صفقات مؤرشفة",
                            color = ext.mutedText,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 32.dp),
                            textAlign = TextAlign.Center
                        )
                    } else {
                        archived.forEach { (p, d) ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                border = BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(d.deviceName.ifBlank { "بدون اسم" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.ExtraBold)
                                    Text(p.name, style = MaterialTheme.typography.bodySmall, color = ext.mutedText)
                                    Text("إجمالي: ${formatMoney(d.totalAmount())}", style = MaterialTheme.typography.bodySmall, color = ext.emerald, fontWeight = FontWeight.Bold)
                                    Text("${formatArabicDate(d.dateFrom)} ← ${formatArabicDate(d.dateTo)}", style = MaterialTheme.typography.labelSmall, color = ext.mutedText)
                                    Spacer(Modifier.height(8.dp))
                                    OutlinedButton(
                                        onClick = { onRestore(p.id, d.id) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Icon(Icons.Default.Unarchive, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("استعادة")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AboutDialog(onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("حول متتبع الأقساط", fontWeight = FontWeight.ExtraBold) },
        text = {
            Text("متتبع الأقساط v3.1 · تطبيق لإدارة صفقات التقسيط بالريال القطري، تتبع الدفعات والمتأخرات، حاسبة توزيع أرباح الشركاء بنظام النسبة والتناسب (Pro-rata)، وحساب الصدقة (1% من صافي ربحك)، مع تصدير واستيراد النسخ الاحتياطية بصيغة JSON.")
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("حسناً") }
        }
    )
}

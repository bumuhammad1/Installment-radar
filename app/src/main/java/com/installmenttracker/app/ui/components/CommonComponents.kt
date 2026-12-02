package com.installmenttracker.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Sort
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Archive
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.FileDownload
import androidx.compose.material.icons.filled.FileUpload
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.VolunteerActivism
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.installmenttracker.app.model.DueAlertItem
import com.installmenttracker.app.model.FavoritesFilter
import com.installmenttracker.app.model.FilterTab
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.SortOption
import com.installmenttracker.app.model.daysLate
import com.installmenttracker.app.model.formatMoney
import com.installmenttracker.app.model.formatNumber
import com.installmenttracker.app.model.paidAmount
import com.installmenttracker.app.model.partnerShare
import com.installmenttracker.app.model.totalAmount
import com.installmenttracker.app.ui.theme.InterFontFamily
import com.installmenttracker.app.ui.theme.LocalExtendedColors

@Composable
fun AppHeaderBar(
    onOpenDrawer: () -> Unit,
    onAddPerson: () -> Unit
) {
    val ext = LocalExtendedColors.current
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 2.dp,
        shadowElevation = 3.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f)
            ) {
                IconButton(
                    onClick = onOpenDrawer,
                    modifier = Modifier.testTag("menu_drawer_button")
                ) {
                    Icon(
                        imageVector = Icons.Default.Menu,
                        contentDescription = "القائمة الجانبية",
                        tint = MaterialTheme.colorScheme.onSurface
                    )
                }
                Spacer(Modifier.width(4.dp))
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(
                            Brush.linearGradient(
                                listOf(Color(0xFF1E3A5F), Color(0xFF8B0000))
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.AccountBalanceWallet,
                        contentDescription = "شعار متتبع الأقساط",
                        tint = Color.White,
                        modifier = Modifier.size(22.dp)
                    )
                }
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(
                        text = "متتبع الأقساط",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "الريال القطري · إدارة الصفقات",
                        style = MaterialTheme.typography.labelSmall,
                        color = ext.mutedText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Button(
                onClick = onAddPerson,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary
                ),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                modifier = Modifier.testTag("header_add_person_button")
            ) {
                Icon(
                    imageVector = Icons.Default.PersonAdd,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "إضافة شخص",
                    style = MaterialTheme.typography.labelLarge
                )
            }
        }
    }
}

private data class StatsSummary(
    val personCount: Int,
    val activeDealCount: Int,
    val total: Double,
    val paid: Double,
    val remaining: Double,
    val lateCount: Int,
    val partnerTotal: Double
)

@Composable
fun StatsSummaryBar(persons: List<Person>) {
    val ext = LocalExtendedColors.current
    val summary = androidx.compose.runtime.remember(persons) {
        val activeDeals = persons.flatMap { p -> p.deals.filter { !it.archived } }
        val total = activeDeals.sumOf { it.totalAmount() }
        val paid = activeDeals.sumOf { it.paidAmount() }
        val remaining = (total - paid).coerceAtLeast(0.0)
        val lateCount = activeDeals.count { it.daysLate() > 0 }
        val partnerTotal = activeDeals.sumOf { it.partnerShare() }
        StatsSummary(
            personCount = persons.size,
            activeDealCount = activeDeals.size,
            total = total,
            paid = paid,
            remaining = remaining,
            lateCount = lateCount,
            partnerTotal = partnerTotal
        )
    }

    data class StatChipData(val label: String, val value: String, val color: Color, val border: Color)

    val chips = buildList {
        add(StatChipData("الأشخاص", formatNumber(summary.personCount), MaterialTheme.colorScheme.onSurface, ext.cardBorder))
        add(StatChipData("الصفقات", formatNumber(summary.activeDealCount), MaterialTheme.colorScheme.onSurface, ext.cardBorder))
        add(StatChipData("الإجمالي", formatMoney(summary.total), MaterialTheme.colorScheme.onSurface, ext.cardBorder))
        add(StatChipData("مدفوع", formatMoney(summary.paid), ext.emerald, ext.emerald.copy(alpha = 0.35f)))
        add(StatChipData("متبقي", formatMoney(summary.remaining), ext.amber, ext.amber.copy(alpha = 0.35f)))
        if (summary.lateCount > 0) {
            add(StatChipData("متأخر", "${summary.lateCount} صفقة", ext.crimson, ext.crimson.copy(alpha = 0.35f)))
        }
        if (summary.partnerTotal > 0.0) {
            add(StatChipData("أرباح الشركاء", formatMoney(summary.partnerTotal), ext.navy, ext.navy.copy(alpha = 0.35f)))
        }
    }

    Surface(
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.9f),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            chips.forEach { chip ->
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    border = BorderStroke(1.dp, chip.border)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = chip.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = chip.color.copy(alpha = 0.85f)
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = chip.value,
                            fontFamily = InterFontFamily,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 12.sp,
                            color = chip.color
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun FilterTabsAndSearch(
    activeTab: FilterTab,
    tabCounts: Map<FilterTab, Int>,
    searchQuery: String,
    activeSort: SortOption,
    onTabSelected: (FilterTab) -> Unit,
    onSearchChanged: (String) -> Unit,
    onSortSelected: (SortOption) -> Unit
) {
    val ext = LocalExtendedColors.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface)
            .padding(bottom = 8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterTab.entries.forEach { tab ->
                val selected = tab == activeTab
                val badgeBg = when (tab) {
                    FilterTab.ALL -> ext.navySoft
                    FilterTab.LATE -> ext.crimsonSoft
                    FilterTab.ACTIVE -> ext.amberSoft
                    FilterTab.DONE -> ext.emeraldSoft
                }
                val badgeFg = when (tab) {
                    FilterTab.ALL -> ext.navy
                    FilterTab.LATE -> ext.crimson
                    FilterTab.ACTIVE -> ext.amber
                    FilterTab.DONE -> ext.emerald
                }
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
                    border = if (selected) BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f)) else null,
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onTabSelected(tab) }
                        .testTag("tab_${tab.name.lowercase()}")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = tab.label,
                            style = MaterialTheme.typography.labelLarge,
                            color = if (selected) MaterialTheme.colorScheme.primary else ext.mutedText
                        )
                        Surface(
                            shape = CircleShape,
                            color = badgeBg
                        ) {
                            Text(
                                text = formatNumber(tabCounts[tab] ?: 0),
                                fontFamily = InterFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 10.sp,
                                color = badgeFg,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }
        }

        OutlinedTextField(
            value = searchQuery,
            onValueChange = onSearchChanged,
            singleLine = true,
            placeholder = {
                Text(
                    text = "بحث بالاسم أو الجهاز...",
                    style = MaterialTheme.typography.bodyMedium,
                    color = ext.mutedText
                )
            },
            leadingIcon = {
                Icon(
                    imageVector = Icons.Default.Search,
                    contentDescription = "بحث",
                    tint = ext.mutedText
                )
            },
            trailingIcon = {
                if (searchQuery.isNotEmpty()) {
                    IconButton(onClick = { onSearchChanged("") }) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = "مسح البحث",
                            tint = ext.crimson
                        )
                    }
                }
            },
            shape = RoundedCornerShape(24.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = MaterialTheme.colorScheme.primary,
                unfocusedBorderColor = ext.cardBorder
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 6.dp)
                .testTag("search_input")
        )

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Filled.Sort,
                contentDescription = null,
                tint = ext.mutedText,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = "ترتيب:",
                style = MaterialTheme.typography.labelMedium,
                color = ext.mutedText
            )
            SortOption.entries.forEach { option ->
                val selected = option == activeSort
                Surface(
                    shape = RoundedCornerShape(99.dp),
                    color = if (selected) ext.navySoft else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    border = BorderStroke(
                        1.dp,
                        if (selected) ext.navy.copy(alpha = 0.45f) else ext.cardBorder
                    ),
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .clickable { onSortSelected(option) }
                        .testTag("sort_${option.name.lowercase()}")
                ) {
                    Text(
                        text = option.label,
                        style = MaterialTheme.typography.labelMedium,
                        color = if (selected) ext.navy else ext.subtleText,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        }
    }
}

@Composable
fun DueAlertsBanner(
    alerts: List<DueAlertItem>,
    visible: Boolean,
    onDismiss: () -> Unit,
    onWhatsAppClick: (DueAlertItem) -> Unit
) {
    val ext = LocalExtendedColors.current
    AnimatedVisibility(visible = visible && alerts.isNotEmpty()) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = ext.crimsonSoft),
            border = BorderStroke(1.5.dp, ext.crimson.copy(alpha = 0.5f)),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 8.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.NotificationsActive,
                            contentDescription = null,
                            tint = ext.crimson,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "تنبيه الأقساط القريبة (${alerts.size})",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.ExtraBold,
                            color = ext.crimson
                        )
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = "إغلاق التنبيه",
                            tint = ext.crimson,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
                Spacer(Modifier.height(6.dp))
                alerts.take(4).forEach { alert ->
                    val dueText = when (alert.daysLeft) {
                        0 -> "يستحق اليوم"
                        1 -> "باقي يوم واحد"
                        else -> "باقي ${alert.daysLeft} أيام"
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${alert.deviceName} · ${alert.personName}",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "$dueText · المتبقي: ${formatMoney(alert.remaining)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = ext.subtleText
                            )
                        }
                        if (alert.phone.isNotBlank()) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = ext.whatsappGreen,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { onWhatsAppClick(alert) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.Chat,
                                        contentDescription = "تذكير واتساب",
                                        tint = Color.White,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = "تذكير",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold
                                    )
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
fun FavoritesFilterBar(
    currentFilter: FavoritesFilter,
    onSelectFilter: (FavoritesFilter) -> Unit,
    onBackHome: () -> Unit
) {
    val ext = LocalExtendedColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Surface(
            shape = RoundedCornerShape(10.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, ext.cardBorder),
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .clickable { onBackHome() }
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Default.Home, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(4.dp))
                Text("الرئيسية", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
            }
        }
        FavoritesFilter.entries.forEach { f ->
            val selected = f == currentFilter
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (selected) ext.navySoft else MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, if (selected) ext.navy.copy(alpha = 0.45f) else ext.cardBorder),
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .clickable { onSelectFilter(f) }
            ) {
                Text(
                    text = f.label,
                    style = MaterialTheme.typography.labelLarge,
                    color = if (selected) ext.navy else ext.subtleText,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        }
    }
}

@Composable
fun AppDrawerContent(
    isDarkMode: Boolean,
    favCount: Int,
    onHome: () -> Unit,
    onDashboard: () -> Unit,
    onSadaqa: () -> Unit,
    onAddPerson: () -> Unit,
    onFavorites: () -> Unit,
    onArchive: () -> Unit,
    onExport: () -> Unit,
    onImport: () -> Unit,
    onBackup: () -> Unit,
    onToggleDark: () -> Unit,
    onAbout: () -> Unit
) {
    val ext = LocalExtendedColors.current
    ModalDrawerSheet(
        drawerContainerColor = MaterialTheme.colorScheme.surface,
        modifier = Modifier.width(300.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.linearGradient(
                            listOf(ext.navySoft, MaterialTheme.colorScheme.surface)
                        )
                    )
                    .padding(18.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(listOf(Color(0xFF1E3A5F), Color(0xFF8B0000)))
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.AccountBalanceWallet,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(
                        text = "متتبع الأقساط",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "الريال القطري · حفظ محلي آمن",
                        style = MaterialTheme.typography.bodySmall,
                        color = ext.mutedText
                    )
                    Spacer(Modifier.height(4.dp))
                    Surface(shape = CircleShape, color = ext.emeraldSoft) {
                        Text(
                            text = "نشط",
                            style = MaterialTheme.typography.labelSmall,
                            color = ext.emerald,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            HorizontalDivider(color = ext.cardBorder)
            Spacer(Modifier.height(8.dp))

            DrawerSectionLabel("الرئيسية")
            NavigationDrawerItem(
                label = { Text("الصفحة الرئيسية") },
                selected = false,
                onClick = onHome,
                icon = { Icon(Icons.Default.Home, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("لوحة التحكم") },
                selected = false,
                onClick = onDashboard,
                icon = { Icon(Icons.Default.PieChart, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("تفاصيل الصدقة (1%)") },
                selected = false,
                onClick = onSadaqa,
                icon = { Icon(Icons.Default.VolunteerActivism, contentDescription = null, tint = ext.emerald) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("إضافة شخص جديد") },
                selected = false,
                onClick = onAddPerson,
                icon = { Icon(Icons.Default.PersonAdd, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("المفضلة") },
                selected = false,
                onClick = onFavorites,
                icon = { Icon(Icons.Default.Star, contentDescription = null, tint = Color(0xFFFFC107)) },
                badge = {
                    Text(
                        text = formatNumber(favCount),
                        fontFamily = InterFontFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp
                    )
                },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )

            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = ext.cardBorder)
            DrawerSectionLabel("البيانات")
            NavigationDrawerItem(
                label = { Text("تصدير البيانات (JSON)") },
                selected = false,
                onClick = onExport,
                icon = { Icon(Icons.Default.FileUpload, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("استيراد البيانات (JSON)") },
                selected = false,
                onClick = onImport,
                icon = { Icon(Icons.Default.FileDownload, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("الأرشيف") },
                selected = false,
                onClick = onArchive,
                icon = { Icon(Icons.Default.Archive, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("نسخ احتياطي") },
                selected = false,
                onClick = onBackup,
                icon = { Icon(Icons.Default.Backup, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )

            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = ext.cardBorder)
            DrawerSectionLabel("الإعدادات والمساعدة")
            NavigationDrawerItem(
                label = { Text(if (isDarkMode) "الوضع الفاتح" else "الوضع الليلي") },
                selected = false,
                onClick = onToggleDark,
                icon = {
                    Icon(
                        imageVector = if (isDarkMode) Icons.Default.LightMode else Icons.Default.DarkMode,
                        contentDescription = null
                    )
                },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            NavigationDrawerItem(
                label = { Text("حول التطبيق") },
                selected = false,
                onClick = onAbout,
                icon = { Icon(Icons.Default.Info, contentDescription = null) },
                modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
            )
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun DrawerSectionLabel(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelMedium,
        color = LocalExtendedColors.current.mutedText,
        modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp)
    )
}

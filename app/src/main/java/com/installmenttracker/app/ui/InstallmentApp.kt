package com.installmenttracker.app.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PersonOff
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.installmenttracker.app.model.Deal
import com.installmenttracker.app.model.FilterTab
import com.installmenttracker.app.model.Payment
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.formatMoney
import com.installmenttracker.app.model.remainingAmount
import com.installmenttracker.app.model.todayDateString
import com.installmenttracker.app.ui.components.AppDrawerContent
import com.installmenttracker.app.ui.components.AppHeaderBar
import com.installmenttracker.app.ui.components.DueAlertsBanner
import com.installmenttracker.app.ui.components.FavoritesFilterBar
import com.installmenttracker.app.ui.components.FilterTabsAndSearch
import com.installmenttracker.app.ui.components.PersonCard
import com.installmenttracker.app.ui.components.StatsSummaryBar
import com.installmenttracker.app.ui.dialogs.AboutDialog
import com.installmenttracker.app.ui.dialogs.ArchiveDialog
import com.installmenttracker.app.ui.dialogs.ConfirmActionDialog
import com.installmenttracker.app.ui.dialogs.DashboardDialog
import com.installmenttracker.app.ui.dialogs.DealFormDialog
import com.installmenttracker.app.ui.dialogs.ImagePreviewDialog
import com.installmenttracker.app.ui.dialogs.PaymentFormDialog
import com.installmenttracker.app.ui.dialogs.PersonFormDialog
import com.installmenttracker.app.ui.dialogs.SadaqaDialog
import com.installmenttracker.app.ui.theme.LocalExtendedColors
import com.installmenttracker.app.viewmodel.InstallmentViewModel
import kotlinx.coroutines.launch
import java.net.URLEncoder

private data class ConfirmDialogData(
    val title: String,
    val message: String,
    val onConfirm: () -> Unit
)

@Composable
fun InstallmentApp(viewModel: InstallmentViewModel) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val snackbarHostState = remember { SnackbarHostState() }

    // Dialog states
    var showAddPersonDialog by remember { mutableStateOf(false) }
    var editingPerson by remember { mutableStateOf<Person?>(null) }
    var dealFormTarget by remember { mutableStateOf<Pair<String, Deal?>?>(null) }
    var paymentTarget by remember { mutableStateOf<Pair<String, Deal>?>(null) }
    var confirmData by remember { mutableStateOf<ConfirmDialogData?>(null) }
    var previewImageUrl by remember { mutableStateOf<String?>(null) }
    var showDashboard by remember { mutableStateOf(false) }
    var showSadaqa by remember { mutableStateOf(false) }
    var showArchive by remember { mutableStateOf(false) }
    var showAbout by remember { mutableStateOf(false) }
    var pendingExportAsBackup by remember { mutableStateOf(false) }

    val exportLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            viewModel.exportToUri(uri, pendingExportAsBackup)
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            viewModel.importFromUri(uri)
        }
    }

    LaunchedEffect(uiState.snackbarMessage) {
        val msg = uiState.snackbarMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg)
            viewModel.consumeSnackbar()
        }
    }

    val filteredPersons = remember(
        uiState.persons,
        uiState.activeTab,
        uiState.activeSort,
        uiState.searchQuery,
        uiState.showingFavorites,
        uiState.favoritesFilter
    ) {
        viewModel.getFilteredPersons(uiState)
    }

    val tabCounts = remember(uiState.persons) {
        FilterTab.entries.associateWith { tab -> viewModel.countTab(uiState.persons, tab) }
    }

    val favCount = remember(uiState.persons) { viewModel.countFavorites(uiState.persons) }

    val personIndexMap = remember(uiState.persons) {
        uiState.persons.withIndex().associate { it.value.id to it.index }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            AppDrawerContent(
                isDarkMode = uiState.isDarkMode,
                favCount = favCount,
                onHome = {
                    scope.launch { drawerState.close() }
                    viewModel.exitFavorites()
                },
                onDashboard = {
                    scope.launch { drawerState.close() }
                    showDashboard = true
                },
                onSadaqa = {
                    scope.launch { drawerState.close() }
                    showSadaqa = true
                },
                onAddPerson = {
                    scope.launch { drawerState.close() }
                    showAddPersonDialog = true
                },
                onFavorites = {
                    scope.launch { drawerState.close() }
                    viewModel.openFavorites()
                },
                onArchive = {
                    scope.launch { drawerState.close() }
                    showArchive = true
                },
                onExport = {
                    scope.launch { drawerState.close() }
                    if (uiState.persons.isEmpty()) {
                        viewModel.showMessage("لا توجد بيانات للتصدير")
                    } else {
                        pendingExportAsBackup = false
                        exportLauncher.launch("installment-data.json")
                    }
                },
                onImport = {
                    scope.launch { drawerState.close() }
                    importLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
                },
                onBackup = {
                    scope.launch { drawerState.close() }
                    if (uiState.persons.isEmpty()) {
                        viewModel.showMessage("لا توجد بيانات للنسخ")
                    } else {
                        pendingExportAsBackup = true
                        exportLauncher.launch("backup-${todayDateString()}.json")
                    }
                },
                onToggleDark = {
                    viewModel.toggleDarkMode()
                },
                onAbout = {
                    scope.launch { drawerState.close() }
                    showAbout = true
                }
            )
        }
    ) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                AppHeaderBar(
                    onOpenDrawer = { scope.launch { drawerState.open() } },
                    onAddPerson = { showAddPersonDialog = true }
                )
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentAlignment = Alignment.TopCenter
            ) {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 720.dp)
                        .navigationBarsPadding(),
                    contentPadding = PaddingValues(bottom = 28.dp)
                ) {
                    item(key = "due_alerts") {
                        DueAlertsBanner(
                            alerts = uiState.dueAlerts,
                            visible = uiState.showDueAlertBanner,
                            onDismiss = { viewModel.dismissDueAlerts() },
                            onWhatsAppClick = { alert ->
                                openWhatsApp(
                                    context = context,
                                    phone = alert.phone,
                                    personName = alert.personName,
                                    deviceName = alert.deviceName,
                                    remaining = formatMoney(alert.remaining)
                                )
                            }
                        )
                    }

                    if (uiState.persons.isNotEmpty()) {
                        item(key = "stats_bar") {
                            StatsSummaryBar(persons = uiState.persons)
                        }
                        item(key = "tabs_and_search") {
                            if (uiState.showingFavorites) {
                                FavoritesFilterBar(
                                    currentFilter = uiState.favoritesFilter,
                                    onSelectFilter = { viewModel.setFavoritesFilter(it) },
                                    onBackHome = { viewModel.exitFavorites() }
                                )
                            } else {
                                FilterTabsAndSearch(
                                    activeTab = uiState.activeTab,
                                    tabCounts = tabCounts,
                                    searchQuery = uiState.searchQuery,
                                    activeSort = uiState.activeSort,
                                    onTabSelected = { viewModel.setTab(it) },
                                    onSearchChanged = { viewModel.setSearch(it) },
                                    onSortSelected = { viewModel.setSort(it) }
                                )
                            }
                        }
                    }

                    if (uiState.isLoading) {
                        item(key = "loading_indicator") {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 48.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                androidx.compose.material3.CircularProgressIndicator()
                            }
                        }
                    } else if (uiState.persons.isEmpty()) {
                        item(key = "empty_persons") {
                            EmptyStateCard(
                                icon = Icons.Default.PersonOff,
                                title = "لا يوجد أشخاص بعد",
                                subtitle = "ابدأ بإضافة شخص لتتبع أقساطه ومدفوعاته بالريال القطري"
                            )
                        }
                    } else if (filteredPersons.isEmpty()) {
                        item(key = "no_results") {
                            EmptyStateCard(
                                icon = Icons.Default.SearchOff,
                                title = "لا توجد نتائج",
                                subtitle = "جرب تغيير كلمات البحث أو التبويب المحدد"
                            )
                        }
                    } else {
                        items(filteredPersons, key = { it.id }) { person ->
                            val originalIndex = personIndexMap[person.id] ?: 0
                            val isExpanded = uiState.showingFavorites || uiState.expandedPersonId == person.id
                            PersonCard(
                                person = person,
                                colorIndex = originalIndex,
                                isExpanded = isExpanded,
                                expandedDealId = uiState.expandedDealId,
                                onToggleExpand = { viewModel.togglePersonExpanded(person.id) },
                                onToggleFavorite = { viewModel.togglePersonFavorite(person.id) },
                                onEditPerson = { editingPerson = person },
                                onDeletePerson = {
                                    confirmData = ConfirmDialogData(
                                        title = "حذف \"${person.name}\"؟",
                                        message = "سيتم حذف ${person.deals.size} صفقة نهائياً ولا يمكن التراجع.",
                                        onConfirm = { viewModel.deletePerson(person.id) }
                                    )
                                },
                                onAddDeal = { dealFormTarget = person.id to null },
                                onToggleDeal = { dealId -> viewModel.toggleDealExpanded(person.id, dealId) },
                                onToggleDealFavorite = { dealId -> viewModel.toggleDealFavorite(person.id, dealId) },
                                onAddPayment = { deal -> paymentTarget = person.id to deal },
                                onDeletePayment = { deal, pmt ->
                                    confirmData = ConfirmDialogData(
                                        title = "حذف دفعة ${formatMoney(pmt.amount)}؟",
                                        message = "سيتم حذف هذه الدفعة من سجل الصفقات.",
                                        onConfirm = { viewModel.deletePayment(person.id, deal.id, pmt.id) }
                                    )
                                },
                                onEditDeal = { deal -> dealFormTarget = person.id to deal },
                                onDeleteDeal = { deal ->
                                    confirmData = ConfirmDialogData(
                                        title = "حذف صفقة \"${deal.deviceName.ifBlank { "بدون اسم" }}\"؟",
                                        message = "سيتم حذف الصفقة وكل دفعاتها نهائياً.",
                                        onConfirm = { viewModel.deleteDeal(person.id, deal.id) }
                                    )
                                },
                                onArchiveDeal = { deal, archived ->
                                    viewModel.setDealArchived(person.id, deal.id, archived)
                                },
                                onViewDealImage = { img -> previewImageUrl = img },
                                onWhatsApp = { p, deal ->
                                    openWhatsApp(
                                        context = context,
                                        phone = deal.phone,
                                        personName = p.name.ifBlank { "العميل" },
                                        deviceName = deal.deviceName.ifBlank { "الجهاز" },
                                        remaining = formatMoney(deal.remainingAmount())
                                    )
                                }
                            )
                        }
                    }

                    item(key = "add_bottom_button") {
                        OutlinedButton(
                            onClick = { showAddPersonDialog = true },
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.5.dp, LocalExtendedColors.current.cardBorder),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp)
                                .height(50.dp)
                                .testTag("bottom_add_person_button")
                        ) {
                            Icon(Icons.Default.PersonAdd, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("إضافة شخص جديد", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }

    // Active Modals
    if (showAddPersonDialog) {
        PersonFormDialog(
            initialName = "",
            isEdit = false,
            onDismiss = { showAddPersonDialog = false },
            onSave = { name ->
                viewModel.addPerson(name)
                showAddPersonDialog = false
            }
        )
    }

    editingPerson?.let { p ->
        PersonFormDialog(
            initialName = p.name,
            isEdit = true,
            onDismiss = { editingPerson = null },
            onSave = { newName ->
                viewModel.editPerson(p.id, newName)
                editingPerson = null
            }
        )
    }

    dealFormTarget?.let { (personId, dealToEdit) ->
        DealFormDialog(
            initialDeal = dealToEdit,
            repository = viewModel.repository,
            onDismiss = { dealFormTarget = null },
            onSave = { savedDeal ->
                viewModel.saveDeal(personId, savedDeal, isEdit = dealToEdit != null)
                dealFormTarget = null
            }
        )
    }

    paymentTarget?.let { (personId, deal) ->
        PaymentFormDialog(
            deal = deal,
            onDismiss = { paymentTarget = null },
            onSave = { date, amount, note ->
                viewModel.addPayment(personId, deal.id, date, amount, note)
                paymentTarget = null
            }
        )
    }

    confirmData?.let { data ->
        ConfirmActionDialog(
            title = data.title,
            message = data.message,
            onDismiss = { confirmData = null },
            onConfirm = {
                data.onConfirm()
                confirmData = null
            }
        )
    }

    previewImageUrl?.let { url ->
        ImagePreviewDialog(
            dataUrl = url,
            repository = viewModel.repository,
            onDismiss = { previewImageUrl = null }
        )
    }

    if (showDashboard) {
        DashboardDialog(
            persons = uiState.persons,
            onDismiss = { showDashboard = false },
            onOpenSadaqa = {
                showDashboard = false
                showSadaqa = true
            }
        )
    }

    if (showSadaqa) {
        SadaqaDialog(
            persons = uiState.persons,
            onDismiss = { showSadaqa = false },
            onPaySadaqa = { amount, note -> viewModel.paySadaqa(amount, note) }
        )
    }

    if (showArchive) {
        ArchiveDialog(
            persons = uiState.persons,
            onDismiss = { showArchive = false },
            onRestore = { pid, did -> viewModel.setDealArchived(pid, did, false) }
        )
    }

    if (showAbout) {
        AboutDialog(onDismiss = { showAbout = false })
    }
}

@Composable
private fun EmptyStateCard(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String
) {
    val ext = LocalExtendedColors.current
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.5.dp, ext.cardBorder),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 20.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 44.dp, horizontal = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = ext.mutedText.copy(alpha = 0.7f),
                modifier = Modifier.size(52.dp)
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.ExtraBold,
                color = ext.subtleText
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = ext.mutedText,
                textAlign = TextAlign.Center
            )
        }
    }
}

private fun openWhatsApp(
    context: Context,
    phone: String,
    personName: String,
    deviceName: String,
    remaining: String
) {
    val cleanPhone = phone.filter { it.isDigit() }
    if (cleanPhone.isEmpty()) return
    val message = "مرحباً $personName،\n\nباقي على قسط جهاز $deviceName مبلغ $remaining.\n\nيرجى الدفع في أقرب وقت ممكن. شكراً لك."
    val encoded = URLEncoder.encode(message, "UTF-8")
    val uri = Uri.parse("https://wa.me/$cleanPhone?text=$encoded")
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (_: Exception) {
    }
}

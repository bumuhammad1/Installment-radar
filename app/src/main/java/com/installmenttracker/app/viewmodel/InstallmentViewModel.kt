package com.installmenttracker.app.viewmodel

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.Immutable
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.installmenttracker.app.data.InstallmentRepository
import com.installmenttracker.app.model.Deal
import com.installmenttracker.app.model.DueAlertItem
import com.installmenttracker.app.model.FavoritesFilter
import com.installmenttracker.app.model.FilterTab
import com.installmenttracker.app.model.Payment
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.SadaqaPayment
import com.installmenttracker.app.model.SortOption
import com.installmenttracker.app.model.daysLate
import com.installmenttracker.app.model.daysUntilDue
import com.installmenttracker.app.model.isDone
import com.installmenttracker.app.model.paidAmount
import com.installmenttracker.app.model.parseDateToDayNumber
import com.installmenttracker.app.model.remainingAmount
import com.installmenttracker.app.model.sadaqaPaid
import com.installmenttracker.app.model.sadaqaRequired
import com.installmenttracker.app.model.todayDateString
import com.installmenttracker.app.model.totalAmount
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID
import kotlin.math.max
import kotlin.math.min

@Immutable
data class InstallmentUiState(
    val isLoading: Boolean = true,
    val persons: List<Person> = emptyList(),
    val activeTab: FilterTab = FilterTab.ALL,
    val activeSort: SortOption = SortOption.NEWEST,
    val searchQuery: String = "",
    val isDarkMode: Boolean = false,
    val expandedPersonId: String? = null,
    val expandedDealId: String? = null,
    val showingFavorites: Boolean = false,
    val favoritesFilter: FavoritesFilter = FavoritesFilter.ALL,
    val dueAlerts: List<DueAlertItem> = emptyList(),
    val showDueAlertBanner: Boolean = false,
    val snackbarMessage: String? = null
)

class InstallmentViewModel(application: Application) : AndroidViewModel(application) {

    val repository = InstallmentRepository(application.applicationContext)

    private val _uiState = MutableStateFlow(InstallmentUiState(isDarkMode = repository.isDarkMode()))
    val uiState: StateFlow<InstallmentUiState> = _uiState.asStateFlow()

    private var saveJob: Job? = null

    init {
        viewModelScope.launch {
            val loaded = repository.loadPersonsAsync()
            val alerts = withContext(Dispatchers.Default) { computeDueAlerts(loaded) }
            _uiState.update { state ->
                state.copy(
                    isLoading = false,
                    persons = loaded,
                    dueAlerts = alerts,
                    showDueAlertBanner = alerts.isNotEmpty()
                )
            }
        }
    }

    private fun scheduleBackgroundSave(snapshot: List<Person>) {
        saveJob?.cancel()
        saveJob = viewModelScope.launch(Dispatchers.IO) {
            delay(150)
            repository.savePersons(snapshot)
        }
    }

    private fun updatePersons(transform: (List<Person>) -> List<Person>, toast: String? = null) {
        var latestSnapshot: List<Person> = emptyList()
        _uiState.update { state ->
            val updated = transform(state.persons)
            latestSnapshot = updated
            state.copy(
                persons = updated,
                snackbarMessage = toast ?: state.snackbarMessage
            )
        }
        scheduleBackgroundSave(latestSnapshot)
    }

    fun consumeSnackbar() {
        _uiState.update { it.copy(snackbarMessage = null) }
    }

    fun showMessage(msg: String) {
        _uiState.update { it.copy(snackbarMessage = msg) }
    }

    fun dismissDueAlerts() {
        _uiState.update { it.copy(showDueAlertBanner = false) }
    }

    fun toggleDarkMode() {
        _uiState.update { state ->
            val next = !state.isDarkMode
            repository.setDarkMode(next)
            state.copy(isDarkMode = next)
        }
    }

    fun setTab(tab: FilterTab) {
        _uiState.update { it.copy(activeTab = tab, showingFavorites = false) }
    }

    fun setSort(sort: SortOption) {
        _uiState.update { it.copy(activeSort = sort) }
    }

    fun setSearch(query: String) {
        _uiState.update { it.copy(searchQuery = query, showingFavorites = false) }
    }

    fun togglePersonExpanded(personId: String) {
        _uiState.update { state ->
            state.copy(expandedPersonId = if (state.expandedPersonId == personId) null else personId)
        }
    }

    fun toggleDealExpanded(personId: String, dealId: String) {
        _uiState.update { state ->
            val nextDeal = if (state.expandedDealId == dealId) null else dealId
            state.copy(
                expandedPersonId = if (nextDeal != null) personId else state.expandedPersonId,
                expandedDealId = nextDeal
            )
        }
    }

    fun openFavorites() {
        val favCount = countFavorites(_uiState.value.persons)
        if (favCount == 0) {
            showMessage("لا توجد عناصر في المفضلة")
            return
        }
        _uiState.update { it.copy(showingFavorites = true, favoritesFilter = FavoritesFilter.ALL) }
    }

    fun setFavoritesFilter(filter: FavoritesFilter) {
        _uiState.update { it.copy(showingFavorites = true, favoritesFilter = filter) }
    }

    fun exitFavorites() {
        _uiState.update { it.copy(showingFavorites = false) }
    }

    fun addPerson(name: String) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        val newPerson = Person(id = UUID.randomUUID().toString(), name = clean)
        updatePersons({ it + newPerson }, "تمت إضافة الشخص بنجاح")
        _uiState.update { it.copy(expandedPersonId = newPerson.id) }
    }

    fun editPerson(personId: String, newName: String) {
        val clean = newName.trim()
        if (clean.isEmpty()) return
        updatePersons(
            { list -> list.map { if (it.id == personId) it.copy(name = clean) else it } },
            "تم تعديل الاسم بنجاح"
        )
    }

    fun deletePerson(personId: String) {
        updatePersons(
            { list -> list.filterNot { it.id == personId } },
            "تم حذف الشخص وصفقاته"
        )
    }

    fun togglePersonFavorite(personId: String) {
        var added = false
        updatePersons({ list ->
            list.map { p ->
                if (p.id == personId) {
                    added = !p.favorite
                    p.copy(favorite = added)
                } else p
            }
        })
        showMessage(if (added) "أضيف الشخص للمفضلة" else "أزيل الشخص من المفضلة")
    }

    fun saveDeal(personId: String, deal: Deal, isEdit: Boolean) {
        updatePersons(
            { list ->
                list.map { p ->
                    if (p.id != personId) p
                    else if (!isEdit) p.copy(deals = p.deals + deal)
                    else {
                        val existing = p.deals.find { it.id == deal.id }
                        val merged = if (existing != null) {
                            deal.copy(
                                payments = existing.payments,
                                sadaqaPayments = existing.sadaqaPayments,
                                favorite = existing.favorite,
                                archived = existing.archived
                            )
                        } else deal
                        p.copy(deals = p.deals.map { if (it.id == deal.id) merged else it })
                    }
                }
            },
            if (isEdit) "تم تعديل الصفقة بنجاح" else "تمت إضافة الصفقة بنجاح"
        )
        _uiState.update { it.copy(expandedPersonId = personId) }
    }

    fun deleteDeal(personId: String, dealId: String) {
        updatePersons(
            { list ->
                list.map { p ->
                    if (p.id == personId) p.copy(deals = p.deals.filterNot { it.id == dealId }) else p
                }
            },
            "تم حذف الصفقة"
        )
    }

    fun toggleDealFavorite(personId: String, dealId: String) {
        var added = false
        updatePersons({ list ->
            list.map { p ->
                if (p.id != personId) p
                else p.copy(deals = p.deals.map { d ->
                    if (d.id == dealId) {
                        added = !d.favorite
                        d.copy(favorite = added)
                    } else d
                })
            }
        })
        showMessage(if (added) "أضيفت الصفقة للمفضلة" else "أزيلت الصفقة من المفضلة")
    }

    fun setDealArchived(personId: String, dealId: String, archived: Boolean) {
        updatePersons(
            { list ->
                list.map { p ->
                    if (p.id != personId) p
                    else p.copy(deals = p.deals.map { d ->
                        if (d.id == dealId) d.copy(archived = archived) else d
                    })
                }
            },
            if (archived) "تمت أرشفة الصفقة" else "تمت استعادة الصفقة"
        )
    }

    fun addPayment(personId: String, dealId: String, date: String, amount: Double, note: String) {
        if (amount <= 0.0) return
        val person = _uiState.value.persons.find { it.id == personId } ?: return
        val deal = person.deals.find { it.id == dealId } ?: return
        val rem = deal.remainingAmount()
        if (amount > rem + 0.01) {
            showMessage("المبلغ المدخل أكبر من المتبقي")
            return
        }
        val payment = Payment(
            id = UUID.randomUUID().toString(),
            date = date.ifBlank { todayDateString() },
            amount = amount,
            note = note.trim()
        )
        updatePersons(
            { list ->
                list.map { p ->
                    if (p.id != personId) p
                    else p.copy(deals = p.deals.map { d ->
                        if (d.id == dealId) d.copy(payments = d.payments + payment) else d
                    })
                }
            },
            "تم تسجيل الدفعة بنجاح"
        )
        _uiState.update { it.copy(expandedPersonId = personId, expandedDealId = dealId) }
    }

    fun deletePayment(personId: String, dealId: String, paymentId: String) {
        updatePersons(
            { list ->
                list.map { p ->
                    if (p.id != personId) p
                    else p.copy(deals = p.deals.map { d ->
                        if (d.id == dealId) d.copy(payments = d.payments.filterNot { it.id == paymentId }) else d
                    })
                }
            },
            "تم حذف الدفعة"
        )
    }

    fun paySadaqa(amount: Double, note: String): Boolean {
        if (amount <= 0.0) {
            showMessage("أدخل مبلغاً صحيحاً")
            return false
        }
        val allDeals = _uiState.value.persons.flatMap { it.deals }
        val totalReq = allDeals.sumOf { it.sadaqaRequired() }
        val totalPaid = allDeals.sumOf { it.sadaqaPaid() }
        val remaining = max(0.0, totalReq - totalPaid)
        if (amount > remaining + 0.01) {
            showMessage("المبلغ أكبر من المتبقي للصدقة")
            return false
        }

        var left = amount
        val today = todayDateString()
        val cleanNote = note.trim()
        updatePersons(
            { list ->
                list.map { p ->
                    p.copy(deals = p.deals.map { d ->
                        if (left <= 0.001) d
                        else {
                            val remForDeal = max(0.0, d.sadaqaRequired() - d.sadaqaPaid())
                            if (remForDeal > 0.001) {
                                val payAmt = min(left, remForDeal)
                                left -= payAmt
                                d.copy(
                                    sadaqaPayments = d.sadaqaPayments + SadaqaPayment(
                                        id = UUID.randomUUID().toString(),
                                        date = today,
                                        amount = payAmt,
                                        note = cleanNote
                                    )
                                )
                            } else d
                        }
                    })
                }
            },
            "تم توزيع دفعة الصدقة على الصفقات"
        )
        return true
    }

    fun exportToUri(uri: Uri, wrapAsBackup: Boolean) {
        val snapshot = _uiState.value.persons
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val json = repository.personsToJsonString(snapshot, wrapAsBackup = wrapAsBackup, prettyPrint = true)
                getApplication<Application>().contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(json.toByteArray(Charsets.UTF_8))
                }
                showMessage(
                    if (wrapAsBackup) "تم تنزيل النسخة الاحتياطية بنجاح" else "تم تصدير البيانات بنجاح"
                )
            } catch (_: Exception) {
                showMessage("تعذر حفظ الملف")
            }
        }
    }

    fun importFromUri(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val raw = getApplication<Application>().contentResolver.openInputStream(uri)
                    ?.bufferedReader(Charsets.UTF_8)
                    ?.use { it.readText() }
                val parsed = raw?.let { repository.parsePersonsJson(it) }
                if (parsed == null) {
                    showMessage("الملف غير صالح")
                    return@launch
                }
                repository.savePersons(parsed)
                val alerts = computeDueAlerts(parsed)
                _uiState.update { state ->
                    state.copy(
                        persons = parsed,
                        dueAlerts = alerts,
                        showDueAlertBanner = alerts.isNotEmpty(),
                        snackbarMessage = "تم استيراد البيانات بنجاح"
                    )
                }
            } catch (_: Exception) {
                showMessage("خطأ في قراءة الملف")
            }
        }
    }

    fun getFilteredPersons(state: InstallmentUiState): List<Person> {
        if (state.showingFavorites) {
            return state.persons.mapNotNull { p ->
                val visibleDeals = sortDeals(p.deals.filter { !it.archived }, state.activeSort)
                when (state.favoritesFilter) {
                    FavoritesFilter.PERSONS -> if (p.favorite) p.copy(deals = visibleDeals) else null
                    FavoritesFilter.DEALS -> {
                        val favDeals = visibleDeals.filter { it.favorite }
                        if (favDeals.isNotEmpty()) p.copy(deals = favDeals) else null
                    }
                    FavoritesFilter.ALL -> {
                        if (p.favorite) p.copy(deals = visibleDeals)
                        else {
                            val favDeals = visibleDeals.filter { it.favorite }
                            if (favDeals.isNotEmpty()) p.copy(deals = favDeals) else null
                        }
                    }
                }
            }
        }

        val q = state.searchQuery.trim().lowercase()
        return state.persons.mapNotNull { p ->
            var deals = sortDeals(p.deals.filter { !it.archived }, state.activeSort)
            deals = when (state.activeTab) {
                FilterTab.ALL -> deals
                FilterTab.LATE -> deals.filter { it.daysLate() > 0 }
                FilterTab.ACTIVE -> deals.filter { !it.isDone() && it.daysLate() == 0 }
                FilterTab.DONE -> deals.filter { it.isDone() }
            }

            if (q.isNotEmpty()) {
                val nameMatch = p.name.lowercase().contains(q)
                val dealMatch = deals.filter { it.deviceName.lowercase().contains(q) }
                if (nameMatch) {
                    if (state.activeTab != FilterTab.ALL && deals.isEmpty()) null else p.copy(deals = deals)
                } else {
                    if (dealMatch.isEmpty()) null else p.copy(deals = dealMatch)
                }
            } else {
                if (state.activeTab != FilterTab.ALL && deals.isEmpty()) null else p.copy(deals = deals)
            }
        }
    }

    fun countTab(persons: List<Person>, tab: FilterTab): Int {
        var count = 0
        persons.forEach { p ->
            p.deals.forEach { d ->
                if (!d.archived) {
                    val match = when (tab) {
                        FilterTab.ALL -> true
                        FilterTab.LATE -> d.daysLate() > 0
                        FilterTab.ACTIVE -> !d.isDone() && d.daysLate() == 0
                        FilterTab.DONE -> d.isDone()
                    }
                    if (match) count++
                }
            }
        }
        return count
    }

    fun countFavorites(persons: List<Person>): Int {
        var count = 0
        persons.forEach { p ->
            if (p.favorite) count++
            p.deals.forEach { d ->
                if (!d.archived && d.favorite) count++
            }
        }
        return count
    }

    private fun sortDeals(deals: List<Deal>, sort: SortOption): List<Deal> {
        if (deals.size <= 1) return deals
        return when (sort) {
            SortOption.NEWEST -> deals.sortedByDescending { parseDateToDayNumber(it.dateFrom) ?: 0 }
            SortOption.OLDEST -> deals.sortedBy { parseDateToDayNumber(it.dateFrom) ?: 0 }
            SortOption.LATE -> deals.sortedByDescending { it.daysLate() }
            SortOption.REMAINING -> deals.sortedByDescending { it.remainingAmount() }
            SortOption.PROGRESS -> deals.sortedByDescending { d ->
                val t = d.totalAmount()
                if (t > 0.0) d.paidAmount() / t else 0.0
            }
        }
    }

    private fun computeDueAlerts(persons: List<Person>): List<DueAlertItem> {
        val alerts = mutableListOf<DueAlertItem>()
        persons.forEach { p ->
            p.deals.forEach { d ->
                val daysLeft = d.daysUntilDue()
                if (daysLeft != null && daysLeft in 0..3) {
                    alerts.add(
                        DueAlertItem(
                            personId = p.id,
                            personName = p.name,
                            dealId = d.id,
                            deviceName = d.deviceName.ifBlank { "جهاز" },
                            phone = d.phone,
                            daysLeft = daysLeft,
                            remaining = d.remainingAmount()
                        )
                    )
                }
            }
        }
        return alerts
    }
}

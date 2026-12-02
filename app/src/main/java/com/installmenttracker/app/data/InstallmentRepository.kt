package com.installmenttracker.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import com.installmenttracker.app.model.Deal
import com.installmenttracker.app.model.DealStatus
import com.installmenttracker.app.model.PartnerEntry
import com.installmenttracker.app.model.Payment
import com.installmenttracker.app.model.Person
import com.installmenttracker.app.model.SadaqaPayment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.math.min
import kotlin.math.roundToInt

class InstallmentRepository(private val context: Context) {

    private val dataFile: File
        get() = File(context.filesDir, "installments_data.json")

    private val tempFile: File
        get() = File(context.filesDir, "installments_data.json.tmp")

    private val prefs by lazy {
        context.getSharedPreferences("installment_tracker_prefs", Context.MODE_PRIVATE)
    }

    fun isDarkMode(): Boolean = prefs.getBoolean("dark_mode", false)

    fun setDarkMode(enabled: Boolean) {
        prefs.edit().putBoolean("dark_mode", enabled).apply()
    }

    suspend fun loadPersonsAsync(): List<Person> = withContext(Dispatchers.IO) {
        loadPersons()
    }

    fun loadPersons(): List<Person> {
        return try {
            if (!dataFile.exists()) return emptyList()
            val text = dataFile.readText(Charsets.UTF_8)
            parsePersonsJson(text) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun savePersons(persons: List<Person>) {
        try {
            val json = personsToJsonString(persons, prettyPrint = false)
            tempFile.writeText(json, Charsets.UTF_8)
            if (!tempFile.renameTo(dataFile)) {
                dataFile.writeText(json, Charsets.UTF_8)
            }
        } catch (_: Exception) {
        }
    }

    fun personsToJsonString(
        persons: List<Person>,
        wrapAsBackup: Boolean = false,
        prettyPrint: Boolean = true
    ): String {
        val arr = JSONArray()
        persons.forEach { person ->
            val pObj = JSONObject().apply {
                put("id", person.id)
                put("name", person.name)
                put("favorite", person.favorite)
                val dealsArr = JSONArray()
                person.deals.forEach { d ->
                    val dObj = JSONObject().apply {
                        put("id", d.id)
                        put("deviceName", d.deviceName)
                        put("deviceCount", d.deviceCount)
                        put("devicePrice", d.devicePrice)
                        put("profit", d.profit)
                        put("dateFrom", d.dateFrom)
                        put("dateTo", d.dateTo)
                        put("months", d.months)
                        put("checkAmount", d.checkAmount)
                        put("status", d.status)
                        put("notes", d.notes)
                        if (d.image != null) put("image", d.image) else put("image", JSONObject.NULL)
                        put("phone", d.phone)
                        put("hasPartner", d.hasPartner && d.partners.isNotEmpty())
                        put("favorite", d.favorite)
                        put("archived", d.archived)

                        val partnersArr = JSONArray()
                        d.partners.forEach { partner ->
                            partnersArr.put(JSONObject().apply {
                                put("id", partner.id)
                                put("name", partner.name)
                                put("contribution", partner.contribution)
                                put("isAutoRemaining", partner.isAutoRemaining)
                            })
                        }
                        put("partners", partnersArr)

                        val pmtsArr = JSONArray()
                        d.payments.forEach { pm ->
                            pmtsArr.put(JSONObject().apply {
                                put("id", pm.id)
                                put("date", pm.date)
                                put("amount", pm.amount)
                                put("note", pm.note)
                            })
                        }
                        put("payments", pmtsArr)

                        val sadaqaArr = JSONArray()
                        d.sadaqaPayments.forEach { sp ->
                            sadaqaArr.put(JSONObject().apply {
                                put("id", sp.id)
                                put("date", sp.date)
                                put("amount", sp.amount)
                                put("note", sp.note)
                            })
                        }
                        put("sadaqaPayments", sadaqaArr)
                    }
                    dealsArr.put(dObj)
                }
                put("deals", dealsArr)
            }
            arr.put(pObj)
        }

        return if (wrapAsBackup) {
            val wrapper = JSONObject().apply {
                put("date", System.currentTimeMillis())
                put("data", arr)
            }
            if (prettyPrint) wrapper.toString(2) else wrapper.toString()
        } else {
            if (prettyPrint) arr.toString(2) else arr.toString()
        }
    }

    fun parsePersonsJson(rawText: String): List<Person>? {
        return try {
            val trimmed = rawText.trim()
            val arr: JSONArray = when {
                trimmed.startsWith("[") -> JSONArray(trimmed)
                trimmed.startsWith("{") -> {
                    val obj = JSONObject(trimmed)
                    when {
                        obj.has("data") && obj.optJSONArray("data") != null -> obj.getJSONArray("data")
                        obj.has("my_list") && obj.optJSONArray("my_list") != null -> obj.getJSONArray("my_list")
                        else -> return null
                    }
                }
                else -> return null
            }

            val result = ArrayList<Person>(arr.length())
            for (i in 0 until arr.length()) {
                val pObj = arr.optJSONObject(i) ?: continue
                val dealsArr = pObj.optJSONArray("deals") ?: JSONArray()
                val deals = ArrayList<Deal>(dealsArr.length())
                for (j in 0 until dealsArr.length()) {
                    val dObj = dealsArr.optJSONObject(j) ?: continue
                    val pmtsArr = dObj.optJSONArray("payments") ?: JSONArray()
                    val payments = ArrayList<Payment>(pmtsArr.length())
                    for (k in 0 until pmtsArr.length()) {
                        val pmObj = pmtsArr.optJSONObject(k) ?: continue
                        payments.add(
                            Payment(
                                id = pmObj.optString("id").ifBlank { UUID.randomUUID().toString() },
                                date = pmObj.optString("date", ""),
                                amount = pmObj.optDouble("amount", 0.0),
                                note = pmObj.optString("note", "")
                            )
                        )
                    }

                    val spArr = dObj.optJSONArray("sadaqaPayments") ?: JSONArray()
                    val sadaqaPayments = ArrayList<SadaqaPayment>(spArr.length())
                    for (k in 0 until spArr.length()) {
                        val spObj = spArr.optJSONObject(k) ?: continue
                        sadaqaPayments.add(
                            SadaqaPayment(
                                id = spObj.optString("id").ifBlank { UUID.randomUUID().toString() },
                                date = spObj.optString("date", ""),
                                amount = spObj.optDouble("amount", 0.0),
                                note = spObj.optString("note", "")
                            )
                        )
                    }

                    val deviceCount = dObj.optInt("deviceCount", 1).coerceAtLeast(1)
                    val devicePrice = dObj.optDouble("devicePrice", 0.0)
                    val totalCost = devicePrice * deviceCount

                    // Parse new multi-partner list, or gracefully migrate legacy single-partner fields
                    val partners = mutableListOf<PartnerEntry>()
                    val partnersArr = dObj.optJSONArray("partners")
                    if (partnersArr != null) {
                        for (k in 0 until partnersArr.length()) {
                            val ptObj = partnersArr.optJSONObject(k) ?: continue
                            partners.add(
                                PartnerEntry(
                                    id = ptObj.optString("id").ifBlank { UUID.randomUUID().toString() },
                                    name = ptObj.optString("name", ""),
                                    contribution = ptObj.optDouble("contribution", 0.0).coerceAtLeast(0.0),
                                    isAutoRemaining = ptObj.optBoolean("isAutoRemaining", false)
                                )
                            )
                        }
                    } else if (dObj.optBoolean("hasPartner", false)) {
                        val legacyName = dObj.optString("partnerName", "شريك").ifBlank { "شريك" }
                        val legacyPaid = dObj.optDouble("partnerPaid", 0.0).coerceAtLeast(0.0)
                        val legacyType = dObj.optString("partnerType", "amount")
                        val legacyVal = dObj.optDouble("partnerValue", 0.0).coerceAtLeast(0.0)
                        val migratedContrib = when {
                            legacyPaid > 0.0 -> legacyPaid.coerceAtMost(totalCost)
                            legacyType == "half" -> totalCost / 2.0
                            legacyType == "percent" -> (totalCost * (legacyVal.coerceIn(0.0, 100.0) / 100.0))
                            else -> 0.0
                        }
                        partners.add(
                            PartnerEntry(
                                name = legacyName,
                                contribution = migratedContrib,
                                isAutoRemaining = false
                            )
                        )
                    }

                    val hasPartner = dObj.optBoolean("hasPartner", false) && partners.isNotEmpty()
                    val imageVal = if (dObj.isNull("image")) null else dObj.optString("image").ifBlank { null }

                    deals.add(
                        Deal(
                            id = dObj.optString("id").ifBlank { UUID.randomUUID().toString() },
                            deviceName = dObj.optString("deviceName", ""),
                            deviceCount = deviceCount,
                            devicePrice = devicePrice,
                            profit = dObj.optDouble("profit", 0.0),
                            dateFrom = dObj.optString("dateFrom", ""),
                            dateTo = dObj.optString("dateTo", ""),
                            months = dObj.optInt("months", 1).coerceAtLeast(1),
                            checkAmount = dObj.optDouble("checkAmount", 0.0),
                            status = dObj.optString("status", DealStatus.ACTIVE.key),
                            notes = dObj.optString("notes", ""),
                            image = imageVal,
                            phone = dObj.optString("phone", ""),
                            hasPartner = hasPartner,
                            partners = partners,
                            payments = payments,
                            sadaqaPayments = sadaqaPayments,
                            favorite = dObj.optBoolean("favorite", false),
                            archived = dObj.optBoolean("archived", false)
                        )
                    )
                }

                result.add(
                    Person(
                        id = pObj.optString("id").ifBlank { UUID.randomUUID().toString() },
                        name = pObj.optString("name", ""),
                        favorite = pObj.optBoolean("favorite", false),
                        deals = deals
                    )
                )
            }
            result
        } catch (_: Exception) {
            null
        }
    }

    suspend fun encodeImageUriToDataUrlAsync(uri: Uri): String? = withContext(Dispatchers.IO) {
        try {
            val input = context.contentResolver.openInputStream(uri) ?: return@withContext null
            val original = input.use { BitmapFactory.decodeStream(it) } ?: return@withContext null
            val maxDim = 500
            val w = original.width
            val h = original.height
            val bitmap = if (w > maxDim || h > maxDim) {
                val ratio = min(maxDim.toFloat() / w, maxDim.toFloat() / h)
                Bitmap.createScaledBitmap(
                    original,
                    (w * ratio).roundToInt().coerceAtLeast(1),
                    (h * ratio).roundToInt().coerceAtLeast(1),
                    true
                )
            } else {
                original
            }
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 65, out)
            if (bitmap !== original) original.recycle()
            val base64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            "data:image/jpeg;base64,$base64"
        } catch (_: Exception) {
            null
        }
    }

    suspend fun decodeDataUrlToBitmapAsync(dataUrl: String?): Bitmap? = withContext(Dispatchers.IO) {
        if (dataUrl.isNullOrBlank()) return@withContext null
        try {
            val pureBase64 = dataUrl.substringAfter("base64,", dataUrl)
            val bytes = Base64.decode(pureBase64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) {
            null
        }
    }
}

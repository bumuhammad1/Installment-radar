package com.installmenttracker.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.installmenttracker.app.R

val TajawalFontFamily = FontFamily(
    Font(R.font.tajawal, FontWeight.Normal),
    Font(R.font.tajawal, FontWeight.Medium),
    Font(R.font.tajawal, FontWeight.SemiBold),
    Font(R.font.tajawal, FontWeight.Bold),
    Font(R.font.tajawal, FontWeight.ExtraBold)
)

val InterFontFamily = FontFamily(
    Font(R.font.inter, FontWeight.Normal),
    Font(R.font.inter, FontWeight.Medium),
    Font(R.font.inter, FontWeight.SemiBold),
    Font(R.font.inter, FontWeight.Bold),
    Font(R.font.inter, FontWeight.ExtraBold)
)

val DealPalette = listOf(
    Color(0xFF1E3A5F),
    Color(0xFFDC2626),
    Color(0xFF059669),
    Color(0xFF2563EB),
    Color(0xFFD97706),
    Color(0xFF7C3AED),
    Color(0xFF0F766E)
)

@Immutable
data class ExtendedColors(
    val emerald: Color,
    val emeraldSoft: Color,
    val amber: Color,
    val amberSoft: Color,
    val crimson: Color,
    val crimsonSoft: Color,
    val navy: Color,
    val navySoft: Color,
    val whatsappGreen: Color,
    val gold: Color,
    val subtleText: Color,
    val mutedText: Color,
    val cardBorder: Color
)

private val LightExtendedColors = ExtendedColors(
    emerald = Color(0xFF059669),
    emeraldSoft = Color(0x18059669),
    amber = Color(0xFFD97706),
    amberSoft = Color(0x1AD97706),
    crimson = Color(0xFFDC2626),
    crimsonSoft = Color(0x16DC2626),
    navy = Color(0xFF1E3A5F),
    navySoft = Color(0x161E3A5F),
    whatsappGreen = Color(0xFF25D366),
    gold = Color(0xFFB8860B),
    subtleText = Color(0xFF5C3D2E),
    mutedText = Color(0xFF8B7355),
    cardBorder = Color(0x1F1A1A1A)
)

private val DarkExtendedColors = ExtendedColors(
    emerald = Color(0xFF4ADE80),
    emeraldSoft = Color(0x264ADE80),
    amber = Color(0xFFF59E0B),
    amberSoft = Color(0x26F59E0B),
    crimson = Color(0xFFFF5A5A),
    crimsonSoft = Color(0x26FF5A5A),
    navy = Color(0xFF60A5FA),
    navySoft = Color(0x263B82F6),
    whatsappGreen = Color(0xFF25D366),
    gold = Color(0xFFF59E0B),
    subtleText = Color(0xFFC4A97D),
    mutedText = Color(0xFF9C866A),
    cardBorder = Color(0x24F0E6D2)
)

val LocalExtendedColors = staticCompositionLocalOf { LightExtendedColors }

private val LightColorScheme = lightColorScheme(
    primary = Color(0xFF1E3A5F),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE1EAF6),
    onPrimaryContainer = Color(0xFF1E3A5F),
    secondary = Color(0xFF8B0000),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFFCE8E8),
    onSecondaryContainer = Color(0xFF8B0000),
    tertiary = Color(0xFF059669),
    onTertiary = Color.White,
    background = Color(0xFFF8F6F2),
    onBackground = Color(0xFF1A1A1A),
    surface = Color(0xFFFFFDF9),
    onSurface = Color(0xFF1A1A1A),
    surfaceVariant = Color(0xFFF0EAE0),
    onSurfaceVariant = Color(0xFF5C3D2E),
    outline = Color(0x331A1A1A),
    error = Color(0xFFDC2626),
    onError = Color.White
)

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFF60A5FA),
    onPrimary = Color(0xFF0A192F),
    primaryContainer = Color(0xFF1E3A5F),
    onPrimaryContainer = Color(0xFFE0EDFF),
    secondary = Color(0xFFEF4444),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFF4C1111),
    onSecondaryContainer = Color(0xFFFFDAD6),
    tertiary = Color(0xFF4ADE80),
    onTertiary = Color(0xFF052E16),
    background = Color(0xFF0A0A0A),
    onBackground = Color(0xFFF0E6D3),
    surface = Color(0xFF161616),
    onSurface = Color(0xFFF0E6D3),
    surfaceVariant = Color(0xFF22201D),
    onSurfaceVariant = Color(0xFFC4A97D),
    outline = Color(0x33F0E6D2),
    error = Color(0xFFFF5A5A),
    onError = Color(0xFF3B0808)
)

val AppTypography = Typography(
    displaySmall = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 26.sp, lineHeight = 32.sp),
    headlineSmall = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Bold, fontSize = 20.sp, lineHeight = 26.sp),
    titleLarge = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Bold, fontSize = 18.sp, lineHeight = 24.sp),
    titleMedium = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 20.sp),
    titleSmall = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, lineHeight = 18.sp),
    bodyLarge = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 22.sp),
    bodyMedium = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Normal, fontSize = 13.sp, lineHeight = 19.sp),
    bodySmall = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Normal, fontSize = 11.sp, lineHeight = 16.sp),
    labelLarge = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Bold, fontSize = 13.sp, lineHeight = 18.sp),
    labelMedium = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, lineHeight = 15.sp),
    labelSmall = TextStyle(fontFamily = TajawalFontFamily, fontWeight = FontWeight.Medium, fontSize = 10.sp, lineHeight = 13.sp)
)

@Composable
fun InstallmentTrackerTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val extended = if (darkTheme) DarkExtendedColors else LightExtendedColors
    CompositionLocalProvider(LocalExtendedColors provides extended) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = AppTypography,
            content = content
        )
    }
}

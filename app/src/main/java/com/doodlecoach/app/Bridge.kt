package com.doodlecoach.app

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import androidx.webkit.WebViewCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * window.DC in the web app. Every method catches its own errors: a failing
 * phone feature must never crash the app in front of a child.
 */
class Bridge(private val act: MainActivity) : TextToSpeech.OnInitListener {

    @Volatile private var state = "init"   // init | ready | no-english | none
    @Volatile private var info = ""
    private var tts: TextToSpeech? = null

    private data class Pending(val file: File, val name: String, val mime: String, var bytes: Long = 0L)
    private val saves = ConcurrentHashMap<String, Pending>()

    init {
        try {
            tts = TextToSpeech(act.applicationContext, this)
        } catch (e: Exception) {
            state = "none"
            info = "no speech engine"
        }
    }

    /* ---------------- text to speech ---------------- */
    override fun onInit(status: Int) {
        val t = tts
        if (status != TextToSpeech.SUCCESS || t == null) {
            state = "none"
            info = "speech engine did not start"
            return
        }
        try {
            val wanted = listOf(Locale.US, Locale.UK, Locale.forLanguageTag("en-IN"), Locale.forLanguageTag("en-AU"), Locale.ENGLISH)
            val loc = wanted.firstOrNull { t.isLanguageAvailable(it) >= TextToSpeech.LANG_AVAILABLE }
            if (loc == null) {
                state = "no-english"
                info = "engine ${t.defaultEngine}"
                return
            }
            val languageStatus = t.setLanguage(loc)
            if (languageStatus == TextToSpeech.LANG_MISSING_DATA || languageStatus == TextToSpeech.LANG_NOT_SUPPORTED) {
                state = "no-english"
                info = "English voice data is not installed"
                return
            }
            // Only use an installed offline English voice. Never silently depend on network TTS.
            val voices = try {
                t.voices?.filter {
                    it.locale.language == "en" && !it.isNetworkConnectionRequired &&
                        !it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
                }
            } catch (e: Exception) { null } ?: emptyList()
            val best = voices.filter { it.locale.country == loc.country }.maxByOrNull { it.quality }
                ?: voices.maxByOrNull { it.quality }
            if (best == null) {
                state = "no-english"
                info = "No offline English voice is installed"
                return
            }
            t.setVoice(best)
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {}
                override fun onDone(utteranceId: String?) = done(utteranceId)
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) = done(utteranceId)
                override fun onError(utteranceId: String?, errorCode: Int) = done(utteranceId)
                override fun onStop(utteranceId: String?, interrupted: Boolean) = done(utteranceId)
            })
            state = "ready"
            info = "${voices.size} offline English voices · ${t.defaultEngine}"
        } catch (e: Exception) {
            state = "none"
            info = "speech error"
        }
    }

    private fun done(id: String?) {
        if (id == null) return
        act.js("window.DCApp && DCApp.onTtsDone(${JSONObject.quote(id)})")
    }

    @JavascriptInterface
    fun ttsStatus(): String = JSONObject().put("state", state).put("info", info).toString()

    @JavascriptInterface
    fun speak(text: String, rate: Float, pitch: Float, id: String): Boolean {
        val t = tts ?: return false
        if (state != "ready") return false
        return try {
            t.setSpeechRate(rate.coerceIn(0.3f, 2f))
            t.setPitch(pitch.coerceIn(0.5f, 2f))
            t.speak(text.take(400), TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun stopSpeak() {
        try { tts?.stop() } catch (_: Exception) { }
    }

    @JavascriptInterface
    fun openTtsSettings() {
        act.runOnUiThread {
            try {
                act.startActivity(Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) {
                try {
                    act.startActivity(Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (_: Exception) { }
            }
        }
    }

    /* ---------------- device facts for the self-check ---------------- */
    @JavascriptInterface
    fun freeBytes(): Double = try { act.filesDir.usableSpace.toDouble() } catch (e: Exception) { -1.0 }

    @JavascriptInterface
    fun isLowRam(): Boolean = try {
        (act.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager)?.isLowRamDevice ?: false
    } catch (e: Exception) { false }

    @JavascriptInterface
    fun deviceInfo(): String = try {
        val am = act.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val mi = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(mi)
        val wv = try { WebViewCompat.getCurrentWebViewPackage(act)?.versionName } catch (e: Exception) { null } ?: "?"
        "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}) · WebView $wv · RAM ${mi.totalMem / 1048576} MB"
    } catch (e: Exception) { "unknown device" }

    @JavascriptInterface
    fun vibrate(ms: Int) = act.haptic()

    /** versionName from the installed APK, shown in the parent "About" section. */
    @JavascriptInterface
    fun appVersion(): String = try {
        act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: "?"
    } catch (e: Exception) { "?" }

    /** Delete the camera hand-off file once the web app has read it (and on "Erase everything"). */
    @JavascriptInterface
    fun clearTemp() {
        try { File(act.cacheDir, "camera").listFiles()?.forEach { it.delete() } } catch (_: Exception) { }
    }

    /* ---------------- chunked file save (backups, worksheets) ---------------- */
    @JavascriptInterface
    fun beginSave(name: String, mime: String): String {
        val dir = File(act.cacheDir, "out").apply { mkdirs() }
        val tok = UUID.randomUUID().toString()
        val f = File(dir, tok)
        f.writeBytes(ByteArray(0))
        val safe = name.replace(Regex("[^A-Za-z0-9._ -]"), "_").take(80).ifBlank { "Dhanvanth-Drawing.dat" }
        saves[tok] = Pending(f, safe, mime)
        return tok
    }

    @JavascriptInterface
    fun appendSave(tok: String, b64: String): Boolean {
        return try {
            val p = saves[tok]
            if (p == null || b64.length > 512 * 1024) false
            else {
                val chunk = Base64.decode(b64, Base64.DEFAULT)
                if (p.bytes + chunk.size > MAX_SAVE_BYTES) false
                else {
                    FileOutputStream(p.file, true).use { it.write(chunk) }
                    p.bytes += chunk.size
                    true
                }
            }
        } catch (e: Exception) { false }
    }

    @JavascriptInterface
    fun cancelSave(tok: String) {
        saves.remove(tok)?.file?.delete()
    }

    @JavascriptInterface
    fun finishSave(tok: String) {
        val p = saves.remove(tok)
        if (p == null) {
            act.js("window.DCApp && DCApp.onSaved(false, 'Save failed.')")
            return
        }
        val actual = try { p.file.length() } catch (e: Exception) { -1L }
        if (actual < 0L || actual != p.bytes) {
            try { p.file.delete() } catch (e: Exception) { }
            Log.w(MainActivity.TAG, "save size mismatch expected=${p.bytes} actual=$actual")
            act.js("window.DCApp && DCApp.onSaved(false, 'Save did not finish. Please try again.')")
            return
        }
        act.launchSave(p.file, p.name, p.mime)
    }

    fun shutdown() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) { }
        tts = null
        saves.values.forEach { try { it.file.delete() } catch (_: Exception) { } }
        saves.clear()
    }

    companion object {
        private const val MAX_SAVE_BYTES = 32L * 1024L * 1024L
    }
}

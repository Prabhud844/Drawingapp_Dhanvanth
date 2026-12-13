package com.doodlecoach.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.util.Log
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * One screen: a WebView that shows the offline app from assets/www.
 * The native side adds what a WebView cannot do alone:
 *  - text-to-speech (Android WebView has no speechSynthesis)  -> Bridge
 *  - camera + gallery for the paper photo (file chooser)
 *  - saving backups / worksheets to a place the parent chooses (Storage Access Framework)
 *  - recovery if the WebView renderer crashes (no "app stopped" dialog for a child)
 */
class MainActivity : ComponentActivity() {

    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private lateinit var bridge: Bridge

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraFile: File? = null
    private var cameraUri: Uri? = null
    private var pendingSave: File? = null

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val cb = fileCallback
        fileCallback = null
        val cam = cameraFile
        val camUri = cameraUri
        cameraFile = null
        cameraUri = null
        var uris: Array<Uri>? = null
        if (result.resultCode == Activity.RESULT_OK) {
            val picked = result.data?.data
            if (picked != null) {
                uris = arrayOf(picked)
            } else {
                // Some manufacturer camera apps ignore EXTRA_OUTPUT and return only a thumbnail.
                // Save that small fallback image to our FileProvider cache file.
                if (cam != null && (!cam.exists() || cam.length() == 0L)) {
                    try {
                        val bmp: Bitmap? = if (Build.VERSION.SDK_INT >= 33) {
                            result.data?.extras?.getParcelable("data", Bitmap::class.java)
                        } else {
                            @Suppress("DEPRECATION")
                            result.data?.extras?.get("data") as? Bitmap
                        }
                        if (bmp != null) {
                            FileOutputStream(cam).use { out ->
                                bmp.compress(Bitmap.CompressFormat.JPEG, 92, out)
                            }
                            bmp.recycle()
                        }
                    } catch (e: Exception) { Log.w(TAG, "camera thumbnail fallback failed", e) }
                }
                if (cam != null && cam.exists() && cam.length() > 0L && camUri != null) {
                    uris = arrayOf(camUri)
                } else if (cam != null && cam.exists() && cam.length() == 0L) {
                    try { cam.delete() } catch (e: Exception) { Log.w(TAG, "camera temp cleanup failed", e) }
                }
            }
        } else {
            // Cancelled: clean up the empty camera temp file.
            if (cam != null && cam.exists() && cam.length() == 0L) {
                try { cam.delete() } catch (e: Exception) { Log.w(TAG, "camera temp cleanup failed", e) }
            }
        }
        try { cb?.onReceiveValue(uris) } catch (e: Exception) { Log.e(TAG, "file callback", e) }
    }

    private val createDoc = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val src = pendingSave
        pendingSave = null
        var ok = false
        var msg = ""
        val target = result.data?.data
        if (result.resultCode == Activity.RESULT_OK && target != null && src != null) {
            ok = try {
                val out = contentResolver.openOutputStream(target) ?: throw IOException("no stream")
                out.use { o -> src.inputStream().use { it.copyTo(o) } }
                true
            } catch (e: Exception) {
                msg = "Could not save the file."
                false
            }
        }
        src?.delete()
        js("window.DCApp && DCApp.onSaved($ok, ${JSONObject.quote(msg)})")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        root = FrameLayout(this)
        root.setBackgroundColor(0xFFFFFDF7.toInt())
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val b = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            )
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        // leftovers from a crash during a save
        File(cacheDir, "out").listFiles()?.forEach { it.delete() }

        bridge = Bridge(this)
        createWebView()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val w = web
                if (w == null) {
                    finish()
                    return
                }
                w.evaluateJavascript("(window.DCApp ? DCApp.back() : 'false')") { r ->
                    if (r == null || !r.contains("true")) {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView() {
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val w = WebView(this)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true          // localStorage + IndexedDB
            allowFileAccess = false
            allowContentAccess = true         // read the photo the camera / gallery returns
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100                    // the app has its own "Big buttons" setting
        }
        w.setBackgroundColor(0xFFFFFDF7.toInt())
        w.isHapticFeedbackEnabled = true

        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val url = request?.url ?: return null
                if (url.host == ASSET_HOST) return loader.shouldInterceptRequest(url)
                if (url.scheme == "blob" || url.scheme == "data") return null
                // everything else is refused: the app is offline by design
                return WebResourceResponse("text/plain", "utf-8", 403, "Offline app", emptyMap(), ByteArrayInputStream(ByteArray(0)))
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean =
                request?.url?.host != ASSET_HOST

            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                // The web page crashed or was killed for memory. Rebuild it instead of crashing the app.
                Log.w(TAG, "WebView renderer gone (crash=${detail?.didCrash()}), recreating")
                root.post { recreateWebView() }
                return true
            }
        }

        w.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: WebChromeClient.FileChooserParams?
            ): Boolean = openChooser(filePathCallback, fileChooserParams)

            override fun onConsoleMessage(m: ConsoleMessage?): Boolean {
                if (m != null) Log.d(TAG, "${m.messageLevel()} ${m.message()} @${m.lineNumber()}")
                return true
            }
        }

        w.addJavascriptInterface(bridge, "DC")
        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true)

        root.addView(w, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        web = w
        w.loadUrl("https://$ASSET_HOST/assets/www/index.html")
    }

    private fun recreateWebView() {
        web?.let {
            root.removeView(it)
            try { it.destroy() } catch (_: Exception) { }
        }
        web = null
        createWebView()
    }

    /* ---------------- camera / gallery for <input type=file> ---------------- */
    private fun openChooser(cb: ValueCallback<Array<Uri>>, p: WebChromeClient.FileChooserParams?): Boolean {
        fileCallback?.onReceiveValue(null)
        fileCallback = cb
        val accept = p?.acceptTypes?.joinToString(",") ?: ""
        val image = accept.contains("image")
        val get = Intent(Intent.ACTION_GET_CONTENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(if (image) "image/*" else "*/*")
        var intent: Intent = get
        if (image) {
            val cam = cameraIntent()
            if (cam != null) {
                intent = if (p?.isCaptureEnabled == true) cam
                else Intent.createChooser(get, "Choose a photo").putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cam))
            }
        }
        return try {
            pickFile.launch(intent)
            true
        } catch (e: Exception) {
            fileCallback = null
            cb.onReceiveValue(null)
            Toast.makeText(this, "No camera or file app found.", Toast.LENGTH_LONG).show()
            true
        }
    }

    private fun cameraIntent(): Intent? = try {
        val dir = File(cacheDir, "camera").apply { mkdirs() }
        val f = File(dir, "shot.jpg")
        if (f.exists()) f.delete()
        val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
        cameraFile = f
        cameraUri = uri
        val i = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        i.clipData = ClipData.newRawUri("", uri)
        if (i.resolveActivity(packageManager) != null) i else null
    } catch (e: Exception) {
        null
    }

    /* ---------------- save a file where the parent chooses ---------------- */
    fun launchSave(file: File, name: String, mime: String) = runOnUiThread {
        pendingSave = file
        val i = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime)
            .putExtra(Intent.EXTRA_TITLE, name)
        try {
            createDoc.launch(i)
        } catch (e: ActivityNotFoundException) {
            pendingSave = null
            file.delete()
            js("window.DCApp && DCApp.onSaved(false, 'No file app on this phone.')")
        }
    }

    fun js(code: String) = runOnUiThread {
        try { web?.evaluateJavascript(code, null) } catch (_: Exception) { }
    }

    fun haptic() = runOnUiThread {
        try { web?.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY) } catch (_: Exception) { }
    }

    override fun onPause() {
        super.onPause()
        js("window.DCApp && DCApp.onPause()")
        bridge.stopSpeak()
        web?.onPause()
    }

    override fun onResume() {
        super.onResume()
        web?.onResume()
    }

    override fun onDestroy() {
        bridge.shutdown()
        web?.let {
            root.removeView(it)
            try { it.destroy() } catch (_: Exception) { }
        }
        web = null
        super.onDestroy()
    }

    companion object {
        const val TAG = "DhanvanthDrawing"
        val ASSET_HOST: String = WebViewAssetLoader.DEFAULT_DOMAIN
    }
}

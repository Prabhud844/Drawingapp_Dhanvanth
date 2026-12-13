# Keep the JavaScript bridge methods (called by name from the web app)
-keepclassmembers class com.doodlecoach.app.Bridge {
    @android.webkit.JavascriptInterface <methods>;
}

package expo.modules.ketewidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest

/** What the app wants drawn, to show a widget before it is on the home screen. */
class PreviewOptions : Record {
  @Field val kind: String = "dial"
  @Field val size: String = "small"
  @Field val width: Double = 170.0
  @Field val height: Double = 170.0
  @Field val dark: Boolean = false
}

/** The app's end of the store. */
class KeteWidgetsModule : Module() {
  private val context: Context? get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("KeteWidgets")

    // Every widget is drawn here, twice, which is too long to hold the app up for.
    AsyncFunction("setSnapshot") { json: String, files: Map<String, String> ->
      context?.let {
        WidgetStore.keep(it, at(files))
        publish(it, json)
      }
    }

    AsyncFunction("clearSnapshot") {
      context?.let {
        publish(it, null)
        WidgetStore.keep(it, emptyMap())
        // They have a plate on them too.
        previews(it).deleteRecursively()
      }
    }

    // Drawn by the widget's own code, from a document that need not be on the home screen.
    AsyncFunction("preview") { json: String, files: Map<String, String>, options: PreviewOptions ->
      val context = context ?: return@AsyncFunction null
      val kind = Kind.of(options.kind) ?: return@AsyncFunction null
      val drawing = WidgetDrawing(
        context, kind, WidgetStore.preview(json, kind, at(files)), options.width.toFloat(),
        options.height.toFloat(), live = false)
      val png = ByteArrayOutputStream()
        .also { drawing.bitmap(options.dark).compress(Bitmap.CompressFormat.PNG, 100, it) }
        .toByteArray()
      // Named after what is in it, so a changed one is a new picture to the image view.
      val digest = MessageDigest.getInstance("SHA-256").digest(png).take(8)
        .joinToString("") { "%02x".format(it) }
      val file = File(previews(context).apply { mkdirs() }, "$digest.png")
      if (!file.exists()) file.writeBytes(png)
      Uri.fromFile(file).toString()
    }

    Function("canPin") {
      context?.let { AppWidgetManager.getInstance(it)?.isRequestPinAppWidgetSupported } ?: false
    }

    AsyncFunction("pin") { kind: String ->
      val context = context ?: return@AsyncFunction false
      val provider = Kind.of(kind)?.provider ?: return@AsyncFunction false
      AppWidgetManager.getInstance(context)
        .requestPinAppWidget(ComponentName(context, provider), null, null)
    }
  }

  private fun previews(context: Context) = File(context.cacheDir, "widgets")

  private fun at(files: Map<String, String>): Map<String, File> =
    files.mapValues { File(checkNotNull(Uri.parse(it.value).path)) }

  private fun publish(context: Context, json: String?) {
    WidgetStore.write(context, json)
    Widgets.drawAll(context)
  }
}

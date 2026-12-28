package expo.modules.ketewidgets

import android.content.Context
import org.json.JSONObject

const val DAY_MS = 86_400_000L

/** One vehicle on one day, with the colours to draw it in. */
class Page(
  val vehicleId: String,
  val face: String,
  val day: JSONObject,
  private val document: JSONObject,
) {
  val nothingDue: String get() = document.getString("nothingDue")

  fun card(night: Boolean) = Colors(document.getJSONObject("colors").getJSONObject(scheme(night)))

  fun face(night: Boolean) =
    Colors(document.getJSONObject("faces").getJSONObject(face).getJSONObject(scheme(night)))

  private fun scheme(night: Boolean) = if (night) "dark" else "light"
}

class Colors(private val all: JSONObject) {
  /** `#AARRGGBB`, which is how Android spells it too. */
  operator fun get(name: String): Int = android.graphics.Color.parseColor(all.getString(name))
}

class Choice(val id: String, val name: String, val plate: String)

/**
 * What the app last published: `WidgetSnapshot` in packages/shared/src/widget.ts.
 * A widget runs in the app's own process, so this is an ordinary preferences file.
 */
object WidgetStore {
  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences("kete_widgets", Context.MODE_PRIVATE)

  fun write(context: Context, json: String?) {
    prefs(context).edit().putString("snapshot", json).apply()
  }

  private fun document(context: Context): JSONObject? =
    prefs(context).getString("snapshot", null)
      ?.let { runCatching { JSONObject(it) }.getOrNull() }
      ?.takeIf { it.optInt("version") == 1 }

  private fun vehicles(document: JSONObject): List<JSONObject> =
    document.getJSONArray("vehicles").let { all -> List(all.length()) { all.getJSONObject(it) } }

  /** Today's page, or null when there is none and the widget should ask to be opened. */
  fun page(context: Context, widgetId: Int, now: Long = System.currentTimeMillis()): Page? =
    runCatching {
      val document = document(context) ?: return null
      val all = vehicles(document)
      val chosen = chosen(context, widgetId)
      val current = document.optString("current")
      val vehicle = all.find { it.getString("id") == chosen }
        ?: all.find { it.getString("id") == current }
        ?: all.firstOrNull()
        ?: return null
      val days = vehicle.getJSONArray("days").let { d -> List(d.length()) { d.getJSONObject(it) } }
      val day = days.lastOrNull { it.getLong("from") <= now } ?: days.first()
      // Past the last page the figures are too old to stand by.
      if (now >= day.getLong("from") + DAY_MS) return null
      Page(vehicle.getString("id"), vehicle.getString("face"), day, document)
    }.getOrNull()

  fun choices(context: Context): List<Choice> = runCatching {
    vehicles(document(context) ?: return emptyList())
      .map { Choice(it.getString("id"), it.getString("name"), it.getString("plate")) }
  }.getOrDefault(emptyList())

  /** The vehicle picked in this widget's settings. Null follows the app. */
  fun chosen(context: Context, widgetId: Int): String? =
    prefs(context).getString("vehicle:$widgetId", null)

  fun choose(context: Context, widgetId: Int, vehicleId: String?) {
    prefs(context).edit().putString("vehicle:$widgetId", vehicleId).apply()
  }
}

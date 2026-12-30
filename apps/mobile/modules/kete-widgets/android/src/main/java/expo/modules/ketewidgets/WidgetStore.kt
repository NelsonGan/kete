package expo.modules.ketewidgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

const val DAY_MS = 86_400_000L

/** `WIDGETS` in packages/shared/src/widget-prefs.ts. */
enum class Kind(val provider: Class<out KeteWidgetProvider>) {
  DIAL(DialWidgetProvider::class.java),
  NEXT(NextWidgetProvider::class.java),
  MONTH(MonthWidgetProvider::class.java),
  CAR(CarWidgetProvider::class.java),
  TANK(TankWidgetProvider::class.java),
  ODOMETER(OdometerWidgetProvider::class.java),
  PRICES(PricesWidgetProvider::class.java),
  PARKED(ParkedWidgetProvider::class.java),
  LOG(LogWidgetProvider::class.java);

  val key = name.lowercase()

  companion object {
    fun of(key: String): Kind? = entries.find { it.key == key }
  }
}

/** Null where it is missing or JSON's own null, which `optString` spells out as a word. */
fun JSONObject.text(name: String): String? = if (isNull(name)) null else optString(name)
fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }

/** One vehicle on one day, with what it takes to draw it. */
class Page(
  val kind: Kind,
  val at: Long,
  val vehicle: JSONObject,
  val day: JSONObject,
  val document: JSONObject,
  /** Where a picture is, by its name. */
  private val file: (String) -> File?,
) {
  val vehicleId: String get() = vehicle.getString("id")
  val nothingDue: String get() = document.getString("nothingDue")
  private val look: JSONObject? get() = document.optJSONObject("looks")?.optJSONObject(kind.key)
  val receipt: Boolean get() = look?.optBoolean("receipt") ?: false
  val locked: Boolean
    get() = document.optJSONArray("locked")?.let { all ->
      (0 until all.length()).any { all.getString(it) == kind.key }
    } ?: false
  /** Where this one was left, or null when it is not parked. */
  val parked: JSONObject?
    get() = document.optJSONObject("parked")?.takeIf { it.getString("vehicle") == vehicleId }

  fun icon(name: String): String? = document.optJSONObject("icons")?.text(name)

  fun skin(night: Boolean): Skin {
    val ground = look?.text("ground") ?: if (kind == Kind.DIAL) "vehicle" else "card"
    val name = if (ground == "vehicle") vehicle.getString("face") else ground
    val scheme = if (night) "dark" else "light"
    val card = Colors(document.getJSONObject("colors").getJSONObject(scheme))
    val face = document.getJSONObject("faces").optJSONObject(name)?.getJSONObject(scheme)
    return Skin(card, face?.let { Colors(it) }, name == "card")
  }

  /** The view an app left of the vehicle: `side`, `turned` or `top`. */
  fun picture(view: String): Bitmap? = vehicle.optJSONObject("pictures")?.text(view)
    ?.let(file)?.takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }
}

class Colors(private val all: JSONObject) {
  /** `#AARRGGBB`, which is how Android spells it too. */
  operator fun get(name: String): Int = android.graphics.Color.parseColor(all.getString(name))
}

/** The colours one widget is drawn in: a card, or one of the dial's faces. */
class Skin(
  val card: Colors,
  face: Colors?,
  /** The categories in their own colours, which only a plain card leaves readable. */
  val colorful: Boolean,
) {
  val panel = face?.get("panel") ?: card["card"]
  val ink = face?.get("ink") ?: card["ink"]
  val ink2 = face?.get("ink2") ?: card["ink2"]
  val on = face?.get("on") ?: card["tick"]
  val off = face?.get("off") ?: card["off"]
  val quiet = fade(ink, 0.12f)

  fun group(name: String, index: Int): Int =
    if (colorful) card[name] else fade(on, (1 - index * 0.22f).coerceAtLeast(0.3f))

  companion object {
    fun fade(color: Int, by: Float): Int =
      (color and 0xFFFFFF) or (((color ushr 24) * by).toInt() shl 24)
  }
}

class Choice(val id: String, val name: String, val plate: String)

/**
 * What the app last published: `WidgetSnapshot` in packages/shared/src/widget.ts.
 * A widget runs in the app's own process, so this is an ordinary preferences file.
 */
object WidgetStore {
  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences("kete_widgets", Context.MODE_PRIVATE)

  private fun pictures(context: Context) = File(context.filesDir, "widget-vehicles")

  fun write(context: Context, json: String) {
    prefs(context).edit().putString("snapshot", json).apply()
  }

  /** Everything, with the vehicle each widget was set to: the next account has its own. */
  fun clear(context: Context) {
    prefs(context).edit().clear().apply()
    pictures(context).deleteRecursively()
  }

  /** Copies in the pictures that are not there yet, and drops the ones no vehicle wears now. */
  fun keep(context: Context, wanted: Map<String, File>) {
    val folder = pictures(context).apply { mkdirs() }
    folder.listFiles()?.filter { it.name !in wanted }?.forEach { it.delete() }
    for ((name, from) in wanted) {
      val to = File(folder, name)
      // One that is gone costs its vehicle a picture, and not every widget its figures.
      if (!to.exists()) runCatching { from.copyTo(to) }
    }
  }

  private fun document(json: String?): JSONObject? =
    json?.let { runCatching { JSONObject(it) }.getOrNull() }?.takeIf { it.optInt("version") == 1 }

  private fun kept(context: Context) = document(prefs(context).getString("snapshot", null))

  /** Today's page, or null when there is none and the widget should ask to be opened. */
  fun page(context: Context, widgetId: Int, kind: Kind): Page? =
    page(kept(context), kind, chosen(context, widgetId)) { File(pictures(context), it) }

  /** The same from a document that need not be the one on the home screen. */
  fun preview(json: String, kind: Kind, files: Map<String, File>): Page? =
    page(document(json), kind, null) { files[it] }

  private fun page(
    document: JSONObject?,
    kind: Kind,
    chosen: String?,
    file: (String) -> File?,
  ): Page? = runCatching {
    val now = System.currentTimeMillis()
    val all = document!!.getJSONArray("vehicles").objects()
    val vehicle = listOf(
      chosen,
      document.optJSONObject("looks")?.optJSONObject(kind.key)?.text("vehicle"),
      if (kind == Kind.PARKED) document.optJSONObject("parked")?.text("vehicle") else null,
      document.text("current"),
    ).firstNotNullOfOrNull { id -> all.find { id != null && it.getString("id") == id } }
      ?: all.firstOrNull()
      ?: return null
    val days = vehicle.getJSONArray("days").objects()
    val day = days.lastOrNull { it.getLong("from") <= now } ?: days.first()
    // What an app from before Pro widgets left cannot say who may see one.
    if (!document.has("locked") && kind != Kind.DIAL && kind != Kind.NEXT) return null
    // Past the last page the figures are too old to stand by.
    if (now >= day.getLong("from") + DAY_MS) return null
    Page(kind, now, vehicle, day, document, file)
  }.getOrNull()

  /** When what was paid for runs out, if it has not yet. */
  fun parkedUntil(context: Context): Long? = kept(context)?.optJSONObject("parked")
    ?.takeIf { !it.isNull("until") }?.getLong("until")
    ?.takeIf { it > System.currentTimeMillis() }

  fun choices(context: Context): List<Choice> = runCatching {
    (kept(context) ?: return emptyList()).getJSONArray("vehicles").objects()
      .map { Choice(it.getString("id"), it.getString("name"), it.getString("plate")) }
  }.getOrDefault(emptyList())

  /** The vehicle picked in this widget's settings. Null follows the app. */
  fun chosen(context: Context, widgetId: Int): String? =
    prefs(context).getString("vehicle:$widgetId", null)

  fun choose(context: Context, widgetId: Int, vehicleId: String?) {
    prefs(context).edit().putString("vehicle:$widgetId", vehicleId).apply()
  }
}

package expo.modules.ketewidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews

abstract class KeteWidgetProvider(private val kind: Kind) : AppWidgetProvider() {
  /** Also what a restart of the phone and an update of the app bring. */
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) Widgets.draw(context, manager, kind, id)
    Widgets.wakeNext(context)
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    id: Int,
    options: Bundle,
  ) = Widgets.draw(context, manager, kind, id)

  override fun onDeleted(context: Context, ids: IntArray) {
    for (id in ids) WidgetStore.choose(context, id, null)
  }
}

class DialWidgetProvider : KeteWidgetProvider(Kind.DIAL)
class NextWidgetProvider : KeteWidgetProvider(Kind.NEXT)
class MonthWidgetProvider : KeteWidgetProvider(Kind.MONTH)
class CarWidgetProvider : KeteWidgetProvider(Kind.CAR)
class TankWidgetProvider : KeteWidgetProvider(Kind.TANK)
class OdometerWidgetProvider : KeteWidgetProvider(Kind.ODOMETER)
class PricesWidgetProvider : KeteWidgetProvider(Kind.PRICES)
class ParkedWidgetProvider : KeteWidgetProvider(Kind.PARKED)
class LogWidgetProvider : KeteWidgetProvider(Kind.LOG)

/** Turns the page. A widget already drawn does not look at the clock. */
class MidnightReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = Widgets.drawAll(context)
}

object Widgets {
  private const val MALAYSIA_MS = 8 * 3_600_000L
  private val BUTTONS = intArrayOf(
    R.id.kete_widget_button_1, R.id.kete_widget_button_2, R.id.kete_widget_button_3,
    R.id.kete_widget_button_4)

  private fun ids(context: Context, manager: AppWidgetManager, kind: Kind): IntArray =
    manager.getAppWidgetIds(ComponentName(context, kind.provider))

  fun drawAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    for (kind in Kind.entries) {
      for (id in ids(context, manager, kind)) draw(context, manager, kind, id)
    }
    wakeNext(context)
  }

  fun draw(context: Context, manager: AppWidgetManager, kind: Kind, id: Int) {
    val page = WidgetStore.page(context, id, kind)
    val size = size(manager.getAppWidgetOptions(id), kind)
    // Only since Android 12 can a widget say where its clock goes.
    val live = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    val drawing = WidgetDrawing(context, kind, page, size.width, size.height, live)
    val views = RemoteViews(context.packageName, R.layout.kete_widget)
    views.setImageViewBitmap(R.id.kete_widget_day, drawing.bitmap(night = false))
    views.setImageViewBitmap(R.id.kete_widget_night, drawing.bitmap(night = true))
    views.setContentDescription(R.id.kete_widget, drawing.spoken())
    views.setOnClickPendingIntent(R.id.kete_widget, open(context, path(kind, page)))
    // Said each time: a launcher keeps what it was told last, so a countdown would outlive
    // the parking, and the buttons would outlive Pro.
    val clock = drawing.clock
    val buttons = kind == Kind.LOG && page != null && !page.locked
    views.setViewVisibility(R.id.kete_widget_clock, if (clock != null) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.kete_widget_buttons, if (buttons) View.VISIBLE else View.GONE)
    if (live && page != null && clock != null) clock(views, page, clock)
    if (buttons && page != null) {
      val actions = page.vehicle.optJSONArray("actions")?.objects() ?: emptyList()
      for ((button, action) in BUTTONS.zip(actions)) {
        val to = "${action.getString("path")}?vehicle=${page.vehicleId}"
        views.setOnClickPendingIntent(button, open(context, to))
        views.setContentDescription(button, action.getString("label"))
      }
    }
    manager.updateAppWidget(id, views)
  }

  /** The one thing on a widget that moves by itself: the system counts it down. */
  @androidx.annotation.RequiresApi(Build.VERSION_CODES.S)
  private fun clock(views: RemoteViews, page: Page, at: ClockPlace) {
    val left = at.until - System.currentTimeMillis()
    val clock = R.id.kete_widget_clock
    val dp = TypedValue.COMPLEX_UNIT_DIP
    views.setChronometerCountDown(clock, true)
    views.setChronometer(clock, SystemClock.elapsedRealtime() + left, null, true)
    views.setTextViewTextSize(clock, dp, at.size)
    views.setColorInt(clock, "setTextColor", page.skin(false).ink, page.skin(true).ink)
    views.setViewLayoutMargin(clock, RemoteViews.MARGIN_START, at.x, dp)
    views.setViewLayoutMargin(clock, RemoteViews.MARGIN_BOTTOM, at.fromBottom, dp)
  }

  /** Held upright, a widget is as narrow and as tall as the launcher says it can be. */
  private fun size(options: Bundle, kind: Kind): SizeF {
    val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
    val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
    val wide = kind == Kind.MONTH || kind == Kind.CAR || kind == Kind.LOG
    return SizeF(
      (if (width > 0) width else if (wide) 330 else 160).coerceIn(90, 700).toFloat(),
      (if (height > 0) height else 160).coerceIn(90, 700).toFloat(),
    )
  }

  private fun path(kind: Kind, page: Page?): String {
    if (page == null) return ""
    if (page.locked) return "settings/pro"
    val vehicle = "?vehicle=${page.vehicleId}"
    return when (kind) {
      Kind.DIAL -> ""
      Kind.NEXT ->
        if (page.day.optJSONObject("next")?.getString("kind") == "cover") "cover$vehicle"
        else "care$vehicle"
      Kind.MONTH -> "month$vehicle"
      Kind.CAR -> "vehicle/${page.vehicleId}"
      Kind.TANK -> "use$vehicle"
      Kind.ODOMETER -> "log/odometer$vehicle"
      Kind.PRICES -> "prices"
      Kind.PARKED -> "park"
      Kind.LOG -> "add"
    }
  }

  private fun open(context: Context, path: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("kete:///$path"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /**
   * Books the next midnight in Malaysia, or the end of the parking before it, or nothing
   * with no widget placed. Not exact, which would need a permission: Android may hold it
   * until the phone is picked up.
   */
  fun wakeNext(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    val pending = PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, MidnightReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    if (Kind.entries.all { ids(context, manager, it).isEmpty() }) return alarms.cancel(pending)
    val today = (System.currentTimeMillis() + MALAYSIA_MS) / DAY_MS
    val midnight = (today + 1) * DAY_MS - MALAYSIA_MS
    val parked = if (ids(context, manager, Kind.PARKED).isEmpty()) null
      else WidgetStore.parkedUntil(context)
    alarms.set(AlarmManager.RTC, minOf(midnight, parked ?: midnight) + 1_000, pending)
  }
}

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
import android.os.Bundle
import android.util.SizeF
import android.widget.RemoteViews

enum class Kind(val provider: Class<out KeteWidgetProvider>) {
  DIAL(DialWidgetProvider::class.java),
  NEXT(NextWidgetProvider::class.java),
  MONTH(MonthWidgetProvider::class.java),
}

abstract class KeteWidgetProvider(private val kind: Kind) : AppWidgetProvider() {
  /** Also what a restart of the phone and an update of the app bring. */
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) Widgets.draw(context, manager, kind, id)
    Widgets.wakeAtMidnight(context)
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

/** Turns the page. A widget already drawn does not look at the clock. */
class MidnightReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = Widgets.drawAll(context)
}

object Widgets {
  private const val MALAYSIA_MS = 8 * 3_600_000L

  private fun ids(context: Context, manager: AppWidgetManager, kind: Kind): IntArray =
    manager.getAppWidgetIds(ComponentName(context, kind.provider))

  fun drawAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context) ?: return
    for (kind in Kind.entries) {
      for (id in ids(context, manager, kind)) draw(context, manager, kind, id)
    }
    wakeAtMidnight(context)
  }

  fun draw(context: Context, manager: AppWidgetManager, kind: Kind, id: Int) {
    val page = WidgetStore.page(context, id)
    val size = size(manager.getAppWidgetOptions(id), kind)
    val drawing = WidgetDrawing(context, kind, page, size.width, size.height)
    val views = RemoteViews(context.packageName, R.layout.kete_widget)
    views.setImageViewBitmap(R.id.kete_widget_day, drawing.bitmap(night = false))
    views.setImageViewBitmap(R.id.kete_widget_night, drawing.bitmap(night = true))
    views.setContentDescription(R.id.kete_widget, drawing.spoken())
    views.setOnClickPendingIntent(R.id.kete_widget, open(context, kind, page))
    manager.updateAppWidget(id, views)
  }

  /** Held upright, a widget is as narrow and as tall as the launcher says it can be. */
  private fun size(options: Bundle, kind: Kind): SizeF {
    val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
    val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
    return SizeF(
      (if (width > 0) width else if (kind == Kind.MONTH) 330 else 160).coerceIn(90, 700).toFloat(),
      (if (height > 0) height else 160).coerceIn(90, 700).toFloat(),
    )
  }

  private fun open(context: Context, kind: Kind, page: Page?): PendingIntent {
    val path = when {
      page == null || kind == Kind.DIAL -> ""
      kind == Kind.MONTH -> "month?vehicle=${page.vehicleId}"
      page.day.optJSONObject("next")?.getString("kind") == "cover" ->
        "cover?vehicle=${page.vehicleId}"
      else -> "care?vehicle=${page.vehicleId}"
    }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("kete:///$path"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /**
   * Books the next midnight in Malaysia, or nothing with no widget placed. Not exact,
   * which would need a permission: Android may hold it until the phone is picked up.
   */
  fun wakeAtMidnight(context: Context) {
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
    alarms.set(AlarmManager.RTC, (today + 1) * DAY_MS - MALAYSIA_MS + 1_000, pending)
  }
}

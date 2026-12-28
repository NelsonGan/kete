package expo.modules.ketewidgets

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle

/** A widget's own settings: which vehicle, asked only of somebody with more than one. */
class ChooseVehicleActivity : Activity() {
  private val widgetId by lazy {
    intent.getIntExtra(
      AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()
    val vehicles = WidgetStore.choices(this)
    if (vehicles.size < 2) return done()

    val names = listOf(getString(R.string.kete_widget_following)) +
      vehicles.map { "${it.name}, ${it.plate}" }
    val ids = listOf(null) + vehicles.map { it.id }
    val chosen = ids.indexOf(WidgetStore.chosen(this, widgetId)).coerceAtLeast(0)
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
      Configuration.UI_MODE_NIGHT_YES
    val theme = if (night) android.R.style.Theme_DeviceDefault_Dialog_Alert
      else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
    AlertDialog.Builder(this, theme)
      .setTitle(R.string.kete_widget_vehicle)
      .setSingleChoiceItems(names.toTypedArray(), chosen) { dialog, i ->
        WidgetStore.choose(this, widgetId, ids[i])
        dialog.dismiss()
        done()
      }
      .setOnCancelListener { done() }
      .show()
  }

  /** Leaving without choosing keeps the widget, which then follows the app. */
  private fun done() {
    Widgets.drawAll(this)
    setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    finish()
  }
}

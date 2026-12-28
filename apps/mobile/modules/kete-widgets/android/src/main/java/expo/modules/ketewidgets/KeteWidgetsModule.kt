package expo.modules.ketewidgets

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app's end of the store. */
class KeteWidgetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KeteWidgets")

    Function("setSnapshot") { json: String -> publish(json) }

    Function("clearSnapshot") { publish(null) }
  }

  private fun publish(json: String?) {
    val context = appContext.reactContext ?: return
    WidgetStore.write(context, json)
    Widgets.drawAll(context)
  }
}

import ExpoModulesCore
import WidgetKit

/** The app's end of the App Group. */
public class KeteWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KeteWidgets")

    Function("setSnapshot") { (json: String) in
      KeteWidgetStore.write(json)
      WidgetCenter.shared.reloadAllTimelines()
      if #available(iOS 17.0, *) {
        // The names in the widget's own list of vehicles.
        WidgetCenter.shared.invalidateConfigurationRecommendations()
      }
    }

    Function("clearSnapshot") {
      KeteWidgetStore.write(nil)
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}

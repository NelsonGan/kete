import Foundation

/**
 The one file the app and the widgets both compile (`plugins/withWidgets.js`
 copies it into the extension). They are separate processes, and an App Group is
 the only place both can read. An extension cannot link Expo, so nothing here
 imports it.
 */
public enum KeteWidgetStore {
  private static let key = "snapshot"

  /// The plugin writes the group into both Info.plists, beside the entitlement it has to match.
  private static var defaults: UserDefaults? {
    (Bundle.main.object(forInfoDictionaryKey: "KeteAppGroup") as? String)
      .flatMap { UserDefaults(suiteName: $0) }
  }

  public static func read() -> String? {
    defaults?.string(forKey: key)
  }

  public static func write(_ json: String?) {
    defaults?.set(json, forKey: key)
  }
}

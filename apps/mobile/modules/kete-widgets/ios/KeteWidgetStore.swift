import CoreGraphics
import Foundation
import ImageIO

/**
 What the app leaves for the widgets. They are separate processes, and an App
 Group is the only place both can read. An extension cannot link Expo, so nothing
 here or in `drawing` imports it: `plugins/withWidgets.js` copies both into the
 extension, and the app compiles them too, to preview a widget as it will look.
 */
public enum KeteWidgetStore {
  private static let key = "snapshot"

  /// The plugin writes the group into both Info.plists, beside the entitlement it has to match.
  private static var group: String? {
    Bundle.main.object(forInfoDictionaryKey: "KeteAppGroup") as? String
  }

  private static var defaults: UserDefaults? { group.flatMap { UserDefaults(suiteName: $0) } }

  /// The vehicles, drawn by the app: a widget has no 3D of its own.
  static var pictures: URL? = group
    .flatMap { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) }?
    .appendingPathComponent("vehicles", isDirectory: true)

  public static func read() -> String? {
    defaults?.string(forKey: key)
  }

  public static func write(_ json: String?) {
    defaults?.set(json, forKey: key)
  }

  /// Copies in the pictures that are not there yet, and drops the ones no vehicle wears now.
  public static func keep(_ wanted: [String: URL]) throws {
    guard let pictures else { return }
    let files = FileManager.default
    try files.createDirectory(at: pictures, withIntermediateDirectories: true)
    for name in try files.contentsOfDirectory(atPath: pictures.path) where wanted[name] == nil {
      try? files.removeItem(at: pictures.appendingPathComponent(name))
    }
    for (name, from) in wanted {
      let to = pictures.appendingPathComponent(name)
      // One that is gone costs its vehicle a picture, and not every widget its figures.
      if !files.fileExists(atPath: to.path) { try? files.copyItem(at: from, to: to) }
    }
  }

  /// Pictures the app is only trying on, while it previews a widget.
  @MainActor static var borrowed: [String: URL] = [:]

  @MainActor static func picture(_ name: String?) -> CGImage? {
    guard let name,
      let file = borrowed[name] ?? pictures?.appendingPathComponent(name),
      let source = CGImageSourceCreateWithURL(file as CFURL, nil)
    else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
  }
}

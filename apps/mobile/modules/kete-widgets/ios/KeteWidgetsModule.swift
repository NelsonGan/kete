import CryptoKit
import ExpoModulesCore
import SwiftUI
import WidgetKit

/** What the app wants drawn, to show a widget before it is on the home screen. */
struct PreviewOptions: Record {
  @Field var kind = "dial"
  @Field var size = "small"
  @Field var width = 170.0
  @Field var height = 170.0
  @Field var dark = false
}

/** The app's end of the App Group. */
public class KeteWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KeteWidgets")

    AsyncFunction("setSnapshot") { (json: String, files: [String: URL]) in
      try KeteWidgetStore.keep(files)
      KeteWidgetStore.write(json)
      WidgetCenter.shared.reloadAllTimelines()
      if #available(iOS 17.0, *) {
        // The names in the widget's own list of vehicles.
        WidgetCenter.shared.invalidateConfigurationRecommendations()
      }
    }

    AsyncFunction("clearSnapshot") {
      KeteWidgetStore.write(nil)
      try KeteWidgetStore.keep([:])
      // They have a plate on them too.
      try? FileManager.default.removeItem(at: previews)
      WidgetCenter.shared.reloadAllTimelines()
    }

    // Drawn by the widget's own code, from a document that need not be on the home screen.
    AsyncFunction("preview") { (json: String, files: [String: URL], options: PreviewOptions) in
      try await preview(json, files, options)
    }

    // The home screen is the only place iOS lets one be added from.
    Function("canPin") { false }
    AsyncFunction("pin") { (_: String) in false }
  }
}

private let previews = FileManager.default.temporaryDirectory
  .appendingPathComponent("widgets", isDirectory: true)

@MainActor
private func preview(
  _ json: String, _ pictures: [String: URL], _ options: PreviewOptions
) throws -> String? {
  guard let kind = Kind(rawValue: options.kind), let size = Size(rawValue: options.size)
  else { return nil }
  let view = KeteWidgetView(
    kind: kind, page: .at(Date(), Snapshot.load(json), kind, nil), size: size
  )
  .frame(width: options.width, height: options.height)
  .environment(\.inApp, true)
  .environment(\.colorScheme, options.dark ? .dark : .light)
  KeteWidgetStore.borrowed = pictures
  defer { KeteWidgetStore.borrowed = [:] }
  let renderer = ImageRenderer(content: view)
  renderer.scale = 3
  guard let png = renderer.uiImage?.pngData() else { return nil }
  // Named after what is in it, so a changed one is a new picture to the image view.
  let files = FileManager.default
  try files.createDirectory(at: previews, withIntermediateDirectories: true)
  let digest = SHA256.hash(data: png).prefix(8).map { String(format: "%02x", $0) }.joined()
  let file = previews.appendingPathComponent("\(options.kind)-\(digest).png")
  if !files.fileExists(atPath: file.path) { try png.write(to: file) }
  return file.absoluteString
}

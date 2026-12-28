import AppIntents
import SwiftUI
import WidgetKit

/// One day's page for one vehicle, or nothing to show.
struct Page: TimelineEntry {
  let date: Date
  var snapshot: Snapshot?
  var vehicle: Snapshot.Vehicle?
  var day: Snapshot.Day?

  /**
   Today's page now, and each of the others at its own midnight. After the last one
   the figures are too old to stand by, so the widget asks to be opened. The app
   reloads all of this whenever something changes.
   */
  static func timeline(_ chosen: String?) -> Timeline<Page> {
    let now = Date()
    guard let snapshot = Snapshot.load(), let vehicle = snapshot.vehicle(chosen),
      let last = vehicle.days.last
    else { return Timeline(entries: [Page(date: now)], policy: .never) }
    let end = last.start.addingTimeInterval(86_400)
    let past = vehicle.days.lastIndex { $0.start <= now } ?? 0
    var pages: [Page] = []
    if now < end {
      pages = vehicle.days[past...].map {
        Page(date: max(now, $0.start), snapshot: snapshot, vehicle: vehicle, day: $0)
      }
    }
    pages.append(Page(date: max(now, end)))
    return Timeline(entries: pages, policy: .never)
  }

  static func now(_ chosen: String?) -> Page {
    timeline(chosen).entries[0]
  }
}

/// iOS 16 has no settings for these widgets, so they follow the app.
struct FollowingProvider: TimelineProvider {
  func placeholder(in context: Context) -> Page { Page(date: Date()) }

  func getSnapshot(in context: Context, completion: @escaping (Page) -> Void) {
    completion(.now(nil))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Page>) -> Void) {
    completion(Page.timeline(nil))
  }
}

@available(iOS 17.0, *)
struct ChoosingProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> Page { Page(date: Date()) }

  func snapshot(for intent: ChooseVehicleIntent, in context: Context) async -> Page {
    .now(intent.vehicle?.id)
  }

  func timeline(for intent: ChooseVehicleIntent, in context: Context) async -> Timeline<Page> {
    Page.timeline(intent.vehicle?.id)
  }
}

/// The widget's own settings. Left alone, it shows whichever vehicle the app shows.
@available(iOS 17.0, *)
struct ChooseVehicleIntent: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Vehicle"

  @Parameter(title: "Vehicle")
  var vehicle: VehicleEntity?
}

@available(iOS 17.0, *)
struct VehicleEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Vehicle"
  static let defaultQuery = VehicleQuery()

  let id: String
  let name: String
  let plate: String

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(plate)")
  }
}

@available(iOS 17.0, *)
struct VehicleQuery: EntityQuery {
  func suggestedEntities() async throws -> [VehicleEntity] {
    (Snapshot.load()?.vehicles ?? []).map {
      VehicleEntity(id: $0.id, name: $0.name, plate: $0.plate)
    }
  }

  func entities(for identifiers: [String]) async throws -> [VehicleEntity] {
    try await suggestedEntities().filter { identifiers.contains($0.id) }
  }
}

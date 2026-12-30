import AppIntents
import SwiftUI
import WidgetKit

struct Entry: TimelineEntry {
  let page: Page
  var date: Date { page.date }

  /**
   Today's page now, and each of the others at its own midnight. After the last one
   the figures are too old to stand by, so the widget asks to be opened. The app
   reloads all of this whenever something changes.
   */
  static func timeline(_ kind: Kind, _ chosen: String?) -> Timeline<Entry> {
    let now = Date()
    let snapshot = Snapshot.load()
    guard let snapshot, let days = snapshot.vehicle(kind, chosen)?.days, let last = days.last
    else { return Timeline(entries: [Entry(page: Page(date: now))], policy: .never) }
    var turns = days.map(\.start) + [last.start.addingTimeInterval(86_400)]
    // Parking runs out in the middle of a day.
    if kind == .parked, let end = snapshot.parked?.end { turns.append(end) }
    let moments = [now] + turns.filter { $0 > now }.sorted()
    return Timeline(
      entries: moments.map { Entry(page: .at($0, snapshot, kind, chosen)) }, policy: .never)
  }

  /// The gallery shows a Pro widget as it would be. Only one on the home screen is covered.
  static func now(_ kind: Kind, _ chosen: String?, inGallery: Bool) -> Entry {
    var snapshot = Snapshot.load()
    if inGallery { snapshot?.locked = [] }
    return Entry(page: .at(Date(), snapshot, kind, chosen))
  }
}

/// iOS 16 has no settings for these widgets, so they follow the app.
struct FollowingProvider: TimelineProvider {
  let kind: Kind

  func placeholder(in context: Context) -> Entry { Entry(page: Page(date: Date())) }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(.now(kind, nil, inGallery: context.isPreview))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    completion(Entry.timeline(kind, nil))
  }
}

@available(iOS 17.0, *)
struct ChoosingProvider: AppIntentTimelineProvider {
  let kind: Kind

  func placeholder(in context: Context) -> Entry { Entry(page: Page(date: Date())) }

  func snapshot(for intent: ChooseVehicleIntent, in context: Context) async -> Entry {
    .now(kind, intent.vehicle?.id, inGallery: context.isPreview)
  }

  func timeline(for intent: ChooseVehicleIntent, in context: Context) async -> Timeline<Entry> {
    Entry.timeline(kind, intent.vehicle?.id)
  }
}

/// The widget's own settings. Left alone, it shows the one chosen in the app.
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

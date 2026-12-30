import SwiftUI

/**
 The app's `WidgetSnapshot` (packages/shared/src/widget.ts) with its colours, icons
 and choices (src/features/widgets/document.ts). Decoding fails as a whole, so a field
 renamed on one side shows "Open Kete" and never a wrong number. What came after the
 first version is optional: an app that was updated and not opened yet left none of it.
 */
struct Snapshot: Decodable {
  let version: Int
  let current: String?
  let nothingDue: String
  let vehicles: [Vehicle]
  let colors: DayAndNight<CardColors>
  let faces: [String: DayAndNight<FaceColors>]
  let icons: [String: String]?
  let looks: [String: Look]?
  /// The widgets this driver has not paid for.
  let locked: [String]?
  let parked: Parked?
  let notParked: Lines?

  struct Look: Decodable {
    let ground: String
    let vehicle: String?
    var receipt: Bool?
  }

  struct Lines: Decodable {
    let title: String
    let line: String
  }

  struct Vehicle: Decodable {
    let id: String
    let name: String
    let plate: String
    let evPlate: Bool?
    let cycle: Bool?
    let electric: Bool?
    let face: String
    let actions: [Action]?
    /// `side`, `turned` and `top`: files the app left beside this.
    let pictures: [String: String]?
    let days: [Day]
  }

  struct Action: Decodable {
    let action: String
    let label: String
    let group: String?
    let path: String
  }

  struct Parked: Decodable {
    let vehicle: String
    let at: Double
    let until: Double?
    let title: String
    let `where`: String?
    let since: String
    let untilLine: String?
    let over: String

    var end: Date? { until.map { Date(timeIntervalSince1970: $0 / 1000) } }
  }

  struct Day: Decodable {
    /// Milliseconds: midnight in Malaysia, when this page takes over.
    let from: Double
    let dial: Dial
    let next: Next?
    let month: Month
    let car: Figure?
    let tank: Tank?
    let odometer: Odometer?
    let prices: Prices?
    /// Beside the dial on the largest size.
    let facts: [Fact]?

    var start: Date { Date(timeIntervalSince1970: from / 1000) }
  }

  struct Figure: Decodable {
    let label: String
    let value: String
    let unit: String
  }

  struct Fact: Decodable {
    let label: String
    let value: String
  }

  struct Dial: Decodable {
    let label: String
    let value: String
    let unit: String
    let fraction: Double
    let line: String
    let longLine: String
    let detail: String?
  }

  struct Next: Decodable {
    let kind: String
    let title: String
    let left: String
    let tone: String
    let ticks: Int
    let total: Int
  }

  struct Month: Decodable {
    let title: String
    let rm: String
    let sen: String
    let perKm: String?
    let total: Int
    let groups: [Group]
    /// The same in two and in three lines, the last of them taking in the rest.
    let short: [[Fact]]?

    struct Group: Decodable {
      let group: String
      let label: String
      let ticks: Int
      let amount: String?
    }
  }

  struct Tank: Decodable {
    let label: String
    let value: String
    let unit: String
    let also: String
    let fraction: Double
    let low: Bool
  }

  struct Odometer: Decodable {
    let label: String
    let digits: String?
    let value: String
    let guess: Bool
    let line: String?
  }

  struct Prices: Decodable {
    let title: String
    let main: String
    let rows: [Row]
    let unit: String
    let note: String

    struct Row: Decodable {
      let grade: String
      let name: String
      let price: String
      let change: String?
      let up: Bool
    }
  }

  static func load(_ json: String? = KeteWidgetStore.read()) -> Snapshot? {
    guard let data = json?.data(using: .utf8),
      let snapshot = try? JSONDecoder().decode(Snapshot.self, from: data),
      snapshot.version == 1
    else { return nil }
    return snapshot
  }

  /// The one chosen in the widget's settings, then in the app, then the one showing there.
  func vehicle(_ kind: Kind, _ chosen: String?) -> Vehicle? {
    let parked = kind == .parked ? parked?.vehicle : nil
    for id in [chosen, looks?[kind.rawValue]?.vehicle, parked, current] {
      if let id, let found = vehicles.first(where: { $0.id == id }) { return found }
    }
    return vehicles.first
  }
}

/// `WIDGETS` in packages/shared/src/widget-prefs.ts.
enum Kind: String, CaseIterable {
  case dial, next, month, car, tank, odometer, prices, parked, log
}

/// One day's page for one vehicle, or nothing to show.
struct Page {
  let date: Date
  var snapshot: Snapshot?
  var vehicle: Snapshot.Vehicle?
  var day: Snapshot.Day?

  static func at(_ date: Date, _ snapshot: Snapshot?, _ kind: Kind, _ chosen: String?) -> Page {
    guard let snapshot, let vehicle = snapshot.vehicle(kind, chosen),
      let day = vehicle.days.last(where: { $0.start <= date }) ?? vehicle.days.first,
      date < day.start.addingTimeInterval(86_400)
    else { return Page(date: date) }
    return Page(date: date, snapshot: snapshot, vehicle: vehicle, day: day)
  }
}

struct DayAndNight<Colors: Decodable>: Decodable {
  let light: Colors
  let dark: Colors

  func at(_ scheme: ColorScheme) -> Colors { scheme == .dark ? dark : light }
}

/// `#AARRGGBB`.
struct Hex: Decodable {
  let color: Color

  init(_ text: String) {
    let bits = UInt32(text.dropFirst(), radix: 16) ?? 0
    let part = { (shift: UInt32) in Double((bits >> shift) & 0xFF) / 255 }
    color = Color(.sRGB, red: part(16), green: part(8), blue: part(0), opacity: part(24))
  }

  init(from decoder: Decoder) throws {
    self.init(try decoder.singleValueContainer().decode(String.self))
  }
}

struct FaceColors: Decodable {
  let panel: Hex
  let ink: Hex
  let ink2: Hex
  let on: Hex
  let off: Hex
}

struct CardColors: Decodable {
  private let all: [String: Hex]

  init(from decoder: Decoder) throws {
    all = try decoder.singleValueContainer().decode([String: Hex].self)
  }

  subscript(_ name: String) -> Color { all[name]?.color ?? .primary }
}

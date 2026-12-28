import SwiftUI

/**
 The app's `WidgetSnapshot` (packages/shared/src/widget.ts) with its colours
 (src/features/widgets/publish.ts). Decoding fails as a whole, so a field renamed
 on one side shows "Open Kete" and never a wrong number.
 */
struct Snapshot: Decodable {
  let version: Int
  let current: String?
  let nothingDue: String
  let vehicles: [Vehicle]
  let colors: DayAndNight<CardColors>
  let faces: [String: DayAndNight<FaceColors>]

  struct Vehicle: Decodable {
    let id: String
    let name: String
    let plate: String
    let face: String
    let days: [Day]
  }

  struct Day: Decodable {
    /// Milliseconds: midnight in Malaysia, when this page takes over.
    let from: Double
    let dial: Dial
    let next: Next?
    let month: Month

    var start: Date { Date(timeIntervalSince1970: from / 1000) }
  }

  struct Dial: Decodable {
    let label: String
    let value: String
    let unit: String
    let fraction: Double
    let line: String
    let longLine: String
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

    struct Group: Decodable {
      let group: String
      let label: String
      let ticks: Int
    }
  }

  static func load() -> Snapshot? {
    guard let data = KeteWidgetStore.read()?.data(using: .utf8),
      let snapshot = try? JSONDecoder().decode(Snapshot.self, from: data),
      snapshot.version == 1
    else { return nil }
    return snapshot
  }

  /// The one chosen in the widget's settings, or the one showing in the app.
  func vehicle(_ chosen: String?) -> Vehicle? {
    vehicles.first { $0.id == chosen } ?? vehicles.first { $0.id == current } ?? vehicles.first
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

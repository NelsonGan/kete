import SwiftUI
import WidgetKit

/// Any of the widgets at any size: what the home screen shows, and what the app previews.
struct KeteWidgetView: View {
  let kind: Kind
  let page: Page
  let size: Size
  @Environment(\.colorScheme) private var scheme
  @Environment(\.widgetRenderingMode) private var mode

  var body: some View {
    // What an app from before Pro widgets left cannot say who may see one.
    if let snapshot = page.snapshot, let vehicle = page.vehicle, let day = page.day,
      snapshot.locked != nil || kind == .dial || kind == .next
    {
      let skin = Skin(page, kind, scheme, mode)
      if snapshot.locked?.contains(kind.rawValue) ?? false {
        Locked(page: page, size: size, skin: skin)
      } else {
        drawn(snapshot, vehicle, day, skin).panel(skin.panel, size)
      }
    } else {
      OpenKete(size: size)
    }
  }

  /// A page left before this widget existed has nothing for it, and says to open the app.
  @ViewBuilder
  private func drawn(
    _ snapshot: Snapshot, _ vehicle: Snapshot.Vehicle, _ day: Snapshot.Day, _ skin: Skin
  ) -> some View {
    switch kind {
    case .dial:
      DialView(dial: day.dial, vehicle: vehicle, size: size, skin: skin)
    case .next:
      NextView(next: day.next, page: page, size: size, skin: skin)
    case .month:
      MonthView(month: day.month, page: page, size: size, skin: skin)
    case .car:
      CarView(page: page, day: day, vehicle: vehicle, size: size, skin: skin)
    case .tank:
      if let tank = day.tank {
        TankView(tank: tank, vehicle: vehicle, size: size, skin: skin)
      } else {
        OpenKete(size: size)
      }
    case .odometer:
      if let odometer = day.odometer {
        OdometerView(odometer: odometer, vehicle: vehicle, size: size, skin: skin)
      } else {
        OpenKete(size: size)
      }
    case .prices:
      if let prices = day.prices {
        PricesView(prices: prices, size: size, skin: skin)
      } else {
        OpenKete(size: size)
      }
    case .parked:
      ParkedView(page: page, vehicle: vehicle, size: size, skin: skin)
    case .log:
      LogView(page: page, vehicle: vehicle, size: size, skin: skin)
    }
  }
}

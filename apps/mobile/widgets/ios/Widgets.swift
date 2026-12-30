import SwiftUI
import WidgetKit

// What each one is called in the gallery, and the sizes it comes in. All of them are
// drawn by `KeteWidgetView`, which the app compiles too.

struct DialWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteDial", .dial)
      .configurationDisplayName("Dial")
      .description("What runs out first: BUDI95, battery or range.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryInline])
  }
}

struct NextWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteNext", .next)
      .configurationDisplayName("Next up")
      .description("The next service, job or road tax.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

struct MonthWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteMonth", .month)
      .configurationDisplayName("This month")
      .description("What the month has cost so far.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

struct CarWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteCar", .car)
      .configurationDisplayName("My vehicle")
      .description("Your vehicle in its own paint and plate.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
  }
}

struct TankWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteTank", .tank)
      .configurationDisplayName("Tank")
      .description("Its paint runs out as the tank or battery does.")
      .supportedFamilies([.systemSmall, .systemMedium])
  }
}

struct OdometerWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteOdometer", .odometer)
      .configurationDisplayName("Odometer")
      .description("How far it has gone.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline])
  }
}

struct PricesWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KetePrices", .prices)
      .configurationDisplayName("Pump prices")
      .description("This week’s prices, and what changed.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

struct ParkedWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteParked", .parked)
      .configurationDisplayName("Parked")
      .description("Where you parked, and the time left.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

struct LogWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteLog", .log)
      .configurationDisplayName("Quick log")
      .description("Four things to log, one tap each.")
      .supportedFamilies([.systemMedium])
  }
}

/// With a vehicle to choose where the system can ask. Before that it follows the app.
private func configuration(_ name: String, _ kind: Kind) -> some WidgetConfiguration {
  if #available(iOS 17.0, *) {
    return AppIntentConfiguration(
      kind: name, intent: ChooseVehicleIntent.self, provider: ChoosingProvider(kind: kind)
    ) { WidgetView(kind: kind, entry: $0) }
    // A road and a parking bay run to the edge, so every widget keeps its own margin.
    .contentMarginsDisabled()
  } else {
    return StaticConfiguration(kind: name, provider: FollowingProvider(kind: kind)) {
      WidgetView(kind: kind, entry: $0)
    }
  }
}

private struct WidgetView: View {
  let kind: Kind
  let entry: Entry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    KeteWidgetView(kind: kind, page: entry.page, size: size)
  }

  private var size: Size {
    switch family {
    case .systemMedium: .medium
    case .systemLarge, .systemExtraLarge: .large
    case .accessoryCircular: .circular
    case .accessoryRectangular: .rectangular
    case .accessoryInline: .inline
    default: .small
    }
  }
}

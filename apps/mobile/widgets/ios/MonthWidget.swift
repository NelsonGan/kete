import SwiftUI
import WidgetKit

/// What the month came to, and what it was made of.
struct MonthWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteMonth") { MonthView(page: $0) }
      .configurationDisplayName("This month")
      .description("What the month has cost so far.")
      .supportedFamilies([.systemMedium])
  }
}

private struct MonthView: View {
  let page: Page
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    if let month = page.day?.month, let snapshot = page.snapshot {
      let colors = snapshot.colors.at(scheme)
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .firstTextBaseline) {
          Text(month.title).font(Face.bold(16)).foregroundStyle(colors["ink"])
          Spacer()
          if let perKm = month.perKm {
            Text(perKm).font(Face.text(14)).foregroundStyle(colors["ink2"])
          }
        }
        .lineLimit(1)
        amount(month, colors)
        Spacer(minLength: 4)
        RowTicks(
          runs: month.groups.enumerated().map { i, g in
            .init(count: g.ticks, color: color(g, i, colors))
          },
          total: month.total, off: colors["off"]
        )
        .frame(height: 24)
        Spacer(minLength: 6)
        HStack(spacing: 12) {
          ForEach(Array(month.groups.enumerated()), id: \.offset) { i, group in
            HStack(spacing: 5) {
              Capsule().fill(color(group, i, colors)).frame(width: 3.5, height: 12)
              Text(group.label).font(Face.text(13)).foregroundStyle(colors["ink"])
            }
          }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(height: 16)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      .panel(colors["card"])
      .widgetURL(link("month", page.vehicle))
    } else {
      OpenKete()
    }
  }

  private func amount(_ month: Snapshot.Month, _ colors: CardColors) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 1) {
      Text("RM").font(Face.wide(21)).foregroundStyle(colors["ink2"])
      Text(month.rm).font(Face.wide(36)).tracking(-1.6).foregroundStyle(colors["ink"])
      Text(".\(month.sen)").font(Face.wide(21)).tracking(-0.7).foregroundStyle(colors["ink2"])
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("RM\(month.rm).\(month.sen)")
  }

  /// A tinted home screen has one colour, so there the categories step down in strength.
  private func color(_ group: Snapshot.Month.Group, _ index: Int, _ colors: CardColors) -> Color {
    mode == .fullColor
      ? colors[group.group] : .primary.opacity(max(0.3, 1 - Double(index) * 0.2))
  }
}

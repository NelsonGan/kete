import SwiftUI
import WidgetKit

/// The most pressing job or paper.
struct NextWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteNext") { NextView(page: $0) }
      .configurationDisplayName("Next up")
      .description("The next service, job or road tax.")
      .supportedFamilies([.systemSmall, .accessoryRectangular])
  }
}

private struct NextView: View {
  let page: Page
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    if let day = page.day, let snapshot = page.snapshot {
      let colors = snapshot.colors.at(scheme)
      Group {
        if family == .accessoryRectangular {
          lines(day.next, snapshot.nothingDue)
        } else if let next = day.next {
          small(next, colors)
        } else {
          Text(snapshot.nothingDue)
            .font(Face.bold(16))
            .foregroundStyle(colors["ink2"])
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        }
      }
      .accessibilityElement(children: .combine)
      .panel(colors["card"])
      .widgetURL(link(day.next?.kind == "cover" ? "cover" : "care", page.vehicle))
    } else {
      OpenKete()
    }
  }

  private func small(_ next: Snapshot.Next, _ colors: CardColors) -> some View {
    // Tinted and clear home screens keep only how opaque a thing is, so a tile there hides its icon.
    let full = mode == .fullColor
    return VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .center, spacing: 6) {
        Image(next.kind)
          .resizable()
          .frame(width: 20, height: 20)
          .foregroundStyle(full ? colors["\(next.kind)Ink"] : .primary)
          .frame(width: 38, height: 38)
          .background(full ? colors["\(next.kind)Tile"] : .primary.opacity(0.15))
          .clipShape(RoundedRectangle(cornerRadius: 12.5, style: .continuous))
          .accessibilityHidden(true)
        Spacer(minLength: 0)
        Text(next.left)
          .font(Face.bold(13.5))
          .foregroundStyle(colors[next.tone])
          .lineLimit(1)
          .minimumScaleFactor(0.65)
          .padding(.horizontal, 10)
          .frame(height: 28)
          .background(full ? colors["\(next.tone)Tint"] : .primary.opacity(0.15))
          .clipShape(Capsule())
      }
      Spacer(minLength: 4)
      // A little smaller on one line reads better than "60,000" and "km service" on two.
      ViewThatFits(in: .horizontal) {
        Text(next.title).font(Face.bold(16)).lineLimit(1)
        Text(next.title).font(Face.bold(14.5)).lineLimit(1)
        Text(next.title).font(Face.bold(16)).lineLimit(2).minimumScaleFactor(0.8)
      }
      .tracking(-0.3)
      .foregroundStyle(colors["ink"])
      RowTicks(
        runs: [.init(count: next.ticks, color: colors["tick"])], total: next.total,
        off: colors["off"]
      )
      .frame(height: 15)
      .padding(.top, 9)
      .widgetAccentable()
    }
  }

  private func lines(_ next: Snapshot.Next?, _ nothingDue: String) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(next?.title ?? nothingDue).font(Face.bold(16)).minimumScaleFactor(0.75)
        .lineLimit(next == nil ? 2 : 1)
        .widgetAccentable()
      if let next {
        Text(next.left).font(Face.text(14.5)).lineLimit(1)
        RowTicks(
          runs: [.init(count: next.ticks, color: .primary)], total: next.total,
          off: .primary.opacity(0.35), width: 2.2
        )
        .frame(height: 10)
        .padding(.top, 5)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

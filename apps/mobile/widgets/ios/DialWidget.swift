import SwiftUI
import WidgetKit

/// Whatever this vehicle runs out of first.
struct DialWidget: Widget {
  var body: some WidgetConfiguration {
    configuration("KeteDial") { DialView(page: $0) }
      .configurationDisplayName("Dial")
      .description("What runs out first: BUDI95, battery or range.")
      .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryInline])
  }
}

private struct DialView: View {
  let page: Page
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    if let dial = page.day?.dial, let vehicle = page.vehicle,
      let face = page.snapshot?.faces[vehicle.face]?.at(scheme)
    {
      Group {
        switch family {
        case .accessoryInline:
          ViewThatFits {
            Text(dial.longLine)
            Text(dial.line)
          }
        case .accessoryCircular:
          round(dial)
        default:
          small(dial, face)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(dial.longLine)
      .panel(face.panel.color)
      .widgetURL(link(""))
    } else {
      OpenKete()
    }
  }

  private func small(_ dial: Snapshot.Dial, _ face: FaceColors) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(dial.label)
        .font(Face.bold(13))
        .foregroundStyle(face.ink2.color)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        Text(dial.value).font(Face.wide(38)).tracking(-1.9).foregroundStyle(face.ink.color)
        Text(dial.unit).font(Face.wide(17)).foregroundStyle(face.ink2.color)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .padding(.vertical, -3)
      HalfDial(fraction: dial.fraction, on: face.on.color, off: face.off.color)
        .padding(.top, 4)
        .widgetAccentable()
    }
  }

  private func round(_ dial: Snapshot.Dial) -> some View {
    ZStack {
      AccessoryWidgetBackground()
      GeometryReader { box in
        let radius = min(box.size.width, box.size.height) / 2 - 3
        let centre = CGPoint(x: box.size.width / 2, y: box.size.height / 2)
        let lit = litTicks(dial.fraction, 30)
        let stroke = StrokeStyle(lineWidth: 1.8, lineCap: .round)
        ring(lit, 31, radius, centre).stroke(.primary.opacity(0.35), style: stroke)
        ring(0, lit, radius, centre).stroke(.primary, style: stroke).widgetAccentable()
      }
      VStack(spacing: -2) {
        Text(dial.value).font(Face.wide(17)).tracking(-0.8).minimumScaleFactor(0.6)
        Text(dial.unit).font(Face.bold(10))
      }
      .lineLimit(1)
      .padding(.horizontal, 12)
    }
  }

  private func ring(_ from: Int, _ to: Int, _ radius: CGFloat, _ centre: CGPoint) -> ArcTicks {
    ArcTicks(
      from: from, to: to, ticks: 30, start: 135, sweep: 270, radius: radius, centre: centre,
      short: 0.2)
  }
}

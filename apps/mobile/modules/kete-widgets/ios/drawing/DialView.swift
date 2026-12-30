import SwiftUI
import WidgetKit

/// Whatever this vehicle runs out of first.
struct DialView: View {
  let dial: Snapshot.Dial
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      switch size {
      case .inline:
        ViewThatFits {
          Text(dial.longLine)
          Text(dial.line)
        }
      case .circular:
        round
      case .medium:
        medium
      default:
        small
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(dial.longLine)
    .widgetURL(link(""))
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      Line(dial.label, Face.bold(13), skin.ink2, least: 0.7)
      Figure(value: dial.value, unit: dial.unit, size: 38, skin: skin)
      HalfDial(fraction: dial.fraction, on: skin.on, off: skin.off)
        .padding(.top, 4)
        .widgetAccentable()
    }
    .padding(16)
  }

  /// The dash, in one widget: the dial with the vehicle parked in front of it.
  private var medium: some View {
    HStack(spacing: 8) {
      VStack(alignment: .leading, spacing: 0) {
        Line(dial.label, Face.bold(14), skin.ink2, least: 0.7)
        Figure(value: dial.value, unit: dial.unit, size: 42, skin: skin)
          .padding(.top, 2)
        if let detail = dial.detail {
          Line(detail, Face.text(13.5), skin.ink2).padding(.top, 3)
        }
        Spacer(minLength: 6)
        PlateBadge(vehicle: vehicle, height: 23, skin: skin)
      }
      .frame(maxWidth: 122, alignment: .leading)
      .padding(.vertical, 16)
      GeometryReader { box in
        let radius = min(box.size.width / 2, box.size.height - 26)
        ZStack(alignment: .bottom) {
          Scale(fraction: dial.fraction, skin: skin, radius: radius)
            .frame(width: radius * 2, height: radius + 4)
            .padding(.bottom, 10)
            .widgetAccentable()
          Picture(vehicle, "side")?.frame(width: radius * 1.62)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
      }
      .padding(.top, 14)
      .padding(.bottom, 14)
    }
    .padding(.horizontal, 16)
  }

  private var round: some View {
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

/// The dash's own dial: a needle that ends behind whatever is parked on its baseline.
struct Scale: View {
  let fraction: Double
  let skin: Skin
  let radius: CGFloat
  var ticks = 60

  var body: some View {
    GeometryReader { box in
      let centre = CGPoint(x: box.size.width / 2, y: box.size.height - 2)
      let lit = litTicks(fraction, ticks)
      let stroke = StrokeStyle(lineWidth: max(1.6, radius * 0.019), lineCap: .round)
      let r = radius - 2
      arc(lit, ticks + 1, r, centre).stroke(skin.off, style: stroke)
      arc(0, min(lit, ticks + 1), r, centre).stroke(skin.on, style: stroke)
      Path { path in
        path.move(to: CGPoint(x: -r * 0.42, y: -1.7))
        path.addLine(to: CGPoint(x: -r * 0.8, y: -0.8))
        path.addLine(to: CGPoint(x: -r * 0.8, y: 0.8))
        path.addLine(to: CGPoint(x: -r * 0.42, y: 1.7))
        path.closeSubpath()
      }
      .applying(
        CGAffineTransform(translationX: centre.x, y: centre.y).rotated(by: fraction * .pi)
      )
      .fill(skin.on)
    }
  }

  private func arc(_ from: Int, _ to: Int, _ r: CGFloat, _ centre: CGPoint) -> ArcTicks {
    ArcTicks(
      from: from, to: to, ticks: ticks, start: 180, sweep: 180, radius: r, centre: centre,
      short: 0.076, tall: 0.132, every: ticks / 2)
  }
}

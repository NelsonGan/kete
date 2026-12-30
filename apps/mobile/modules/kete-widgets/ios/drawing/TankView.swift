import SwiftUI
import WidgetKit

/// The vehicle is the gauge: its paint runs out as the tank or the battery does.
struct TankView: View {
  let tank: Snapshot.Tank
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      if size == .medium { medium } else { small }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(tank.label), \(tank.value) \(tank.unit), \(tank.also)")
    .widgetURL(link("use", vehicle))
  }

  private var ink: Color { tank.low && skin.colorful ? skin.colors["late"] : skin.ink }

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      Line(tank.label, Face.bold(13), skin.ink2)
      Figure(value: tank.value, unit: tank.unit, size: 30, skin: skin, ink: ink)
      Spacer(minLength: 2)
      gauge
      scale(25, 9).padding(.top, 7)
    }
    .padding(16)
  }

  private var medium: some View {
    HStack(alignment: .bottom, spacing: 18) {
      VStack(alignment: .leading, spacing: 0) {
        Line(tank.label, Face.bold(14), skin.ink2)
        Figure(value: tank.value, unit: tank.unit, size: 38, skin: skin, ink: ink)
          .padding(.top, 2)
        Line(tank.also, Face.text(13.5), skin.ink2).padding(.top, 3)
        Spacer(minLength: 0)
        PlateBadge(vehicle: vehicle, height: 23, skin: skin)
      }
      .frame(width: 106, alignment: .leading)
      VStack(spacing: 0) {
        Spacer(minLength: 0)
        gauge
        scale(37, 11).padding(.top, 9)
      }
    }
    .padding(16)
  }

  /// Full from the tail to where the level stands. Past it only its shape is left.
  private var gauge: some View {
    Group {
      if let picture = Picture(vehicle, "side") {
        ZStack {
          picture.grayscale(1).opacity(0.24)
          picture.mask(alignment: .leading) {
            GeometryReader { box in
              Rectangle().frame(width: box.size.width * tank.fraction)
            }
          }
        }
      }
    }
  }

  private func scale(_ ticks: Int, _ height: CGFloat) -> some View {
    HStack(spacing: 6) {
      Text("E").font(Face.badge(11)).foregroundStyle(tank.low ? ink : skin.ink2)
      RowTicks(
        runs: [
          .init(
            count: min(ticks, litTicks(tank.fraction, ticks - 1)), color: tank.low ? ink : skin.on)
        ],
        total: ticks, off: skin.off, width: 2
      )
      .frame(height: height)
      .widgetAccentable()
      Text("F").font(Face.badge(11)).foregroundStyle(skin.ink2)
    }
  }
}

import SwiftUI
import WidgetKit

/// The vehicle itself, in its own paint and plate, from the side its driver turned it to.
struct CarView: View {
  let page: Page
  let day: Snapshot.Day
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      switch size {
      case .rectangular: lines
      case .large: large
      case .medium: medium
      default: small
      }
    }
    .accessibilityElement(children: .combine)
    .widgetURL(link("vehicle/\(vehicle.id)"))
  }

  private var small: some View {
    ZStack(alignment: .topLeading) {
      parked(Picture(vehicle, "turned"), 1.08, 12)
      VStack(alignment: .leading, spacing: 1) {
        Line(day.car == nil ? vehicle.name : day.car!.label, Face.bold(13), skin.ink2)
        if let car = day.car {
          Figure(value: car.value, unit: car.unit, size: 29, skin: skin)
        }
      }
      .padding(16)
    }
  }

  private var medium: some View {
    GeometryReader { box in
      // Whatever its width leaves, which from the front is more.
      let picture = Picture(vehicle, "turned")
      let aspect = picture?.aspect ?? 2
      let room = box.size.width - min(box.size.width * 0.64, box.size.height * 0.78 * aspect) - 20
      ZStack(alignment: .topLeading) {
        parked(picture, 0.64, 12, 4)
        about.frame(width: max(116, room), alignment: .leading).padding(16)
      }
    }
  }

  private var about: some View {
      VStack(alignment: .leading, spacing: 1) {
        Line(vehicle.name, Face.bold(16), skin.ink)
        if let car = day.car {
          Line(car.label, Face.text(13.5), skin.ink2)
          Figure(value: car.value, unit: car.unit, size: 34, skin: skin).padding(.top, 5)
        }
        Spacer(minLength: 0)
        PlateBadge(vehicle: vehicle, height: 23, skin: skin)
      }
  }

  /// The whole dash: the dial, the vehicle, and the three things asked most.
  private var large: some View {
    VStack(spacing: 0) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 1) {
          Line(day.dial.label, Face.bold(14), skin.ink2)
          Figure(value: day.dial.value, unit: day.dial.unit, size: 42, skin: skin)
        }
        Spacer(minLength: 8)
        PlateBadge(vehicle: vehicle, height: 25, skin: skin)
      }
      .padding(.horizontal, 18)
      .padding(.top, 17)
      GeometryReader { box in
        let radius = min(box.size.width / 2 - 18, box.size.height - 12)
        ZStack(alignment: .bottom) {
          Scale(fraction: day.dial.fraction, skin: skin, radius: radius)
            .frame(width: radius * 2, height: radius + 4)
            .padding(.bottom, 14)
            .widgetAccentable()
          Picture(vehicle, "turned")?
            .frame(maxWidth: radius * 1.56, maxHeight: radius * 0.86, alignment: .bottom)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
      }
      .padding(.top, -20)
      HStack(alignment: .top, spacing: 12) {
        ForEach(Array((day.facts ?? []).enumerated()), id: \.offset) { _, it in
          fact(it.label, it.value)
        }
      }
      .padding(.horizontal, 18)
      .padding(.top, 12)
      .padding(.bottom, 17)
    }
  }

  private func fact(_ label: String, _ value: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Line(value, Face.bold(15), skin.ink)
      ViewThatFits(in: .horizontal) {
        Text(label).font(Face.text(12)).lineLimit(1)
        Text(label).font(Face.text(11)).lineLimit(1)
        Text(label).font(Face.text(11)).lineLimit(2).minimumScaleFactor(0.8)
      }
      .foregroundStyle(skin.ink2)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// On the floor of the widget, and a little off its edge when it is larger than it.
  private func parked(
    _ picture: Picture?, _ share: CGFloat, _ floor: CGFloat, _ edge: CGFloat = 0
  ) -> some View {
    GeometryReader { box in
      if let picture {
        // From the front it is as tall as it is wide, and keeps under the words.
        let tall = box.size.height * (size == .small ? 0.49 : 0.78)
        let width = min(box.size.width * share, tall * picture.aspect)
        let over = max(0, width - box.size.width)
        picture.frame(width: width)
          .offset(x: size == .small && over == 0 ? 0 : -edge + over / 2)
          .frame(
            width: box.size.width, height: box.size.height - floor,
            alignment: size == .small ? .bottom : .bottomTrailing)
      }
    }
  }

  private var lines: some View {
    HStack(spacing: 8) {
      Picture(vehicle, "side")?.frame(maxWidth: 74)
      VStack(alignment: .leading, spacing: 0) {
        Text(vehicle.name).font(Face.bold(14))
        if let car = day.car { Text("\(car.value) \(car.unit)").font(Face.wide(16)) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      Spacer(minLength: 0)
    }
  }
}

import SwiftUI
import WidgetKit

/// The drums behind the glass, with the vehicle they belong to standing on them.
struct OdometerView: View {
  let odometer: Snapshot.Odometer
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      if size == .inline {
        Text("\(odometer.label) \(odometer.value)")
      } else if size == .medium {
        medium
      } else {
        small
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      [odometer.label, odometer.value, odometer.line].compactMap { $0 }.joined(separator: ", "))
    .widgetURL(link("log/odometer", vehicle))
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      Line(odometer.label, Face.bold(13), skin.ink2)
      Spacer(minLength: 0)
      Picture(vehicle, "side")?.frame(maxWidth: 96, maxHeight: 46, alignment: .bottom)
        .frame(maxWidth: .infinity)
        .padding(.bottom, -3)
        .zIndex(1)
      Drums(odometer: odometer, skin: skin).frame(height: 34)
      Line(odometer.line ?? " ", Face.text(12.5), skin.ink2).padding(.top, 8)
    }
    .padding(.horizontal, 13)
    .padding(.vertical, 15)
  }

  private var medium: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .bottom, spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          Line(odometer.label, Face.bold(16), skin.ink)
          Line(odometer.line ?? " ", Face.text(13.5), skin.ink2)
          Spacer(minLength: 0)
        }
        Spacer(minLength: 0)
        Picture(vehicle, "side")?.frame(maxWidth: 158, maxHeight: 68, alignment: .bottom)
          .padding(.trailing, 6)
          .padding(.bottom, -4)
      }
      .zIndex(1)
      Drums(odometer: odometer, skin: skin).frame(height: 58)
    }
    .padding(16)
  }
}

struct Drums: View {
  let odometer: Snapshot.Odometer
  let skin: Skin

  var body: some View {
    let digits = Array(odometer.digits ?? "------")
    let first = digits.firstIndex { $0 != "0" } ?? digits.count - 1
    HStack(spacing: 2) {
      ForEach(Array(digits.enumerated()), id: \.offset) { i, digit in
        Drum(
          digit: digit, last: i == digits.count - 1, faint: i < first,
          rolled: odometer.guess && odometer.digits != nil, skin: skin)
      }
    }
    .padding(2)
    .background(skin.full ? Hex("#FF07080A").color : .primary.opacity(0.12))
    .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: 7, style: .continuous)
        .strokeBorder(.white.opacity(skin.full ? 0.14 : 0), lineWidth: 1))
  }
}

/// One drum. The last is the yellow one, and between two numbers while they are a guess.
private struct Drum: View {
  let digit: Character
  let last: Bool
  let faint: Bool
  let rolled: Bool
  let skin: Skin

  var body: some View {
    GeometryReader { box in
      let h = box.size.height
      let yellow = last && skin.full
      let ink = yellow ? Hex("#FF15181D").color : skin.full ? .white : .primary
      let turn = last && rolled ? 0.24 : 0
      let base = yellow ? Hex("#FFFFCB05").color : skin.full ? Hex("#FF23272E").color : .clear
      ZStack {
        base
        VStack(spacing: 0) {
          number(before, h, ink)
          number(digit, h, ink)
          number(after, h, ink)
        }
        .offset(y: -h * turn)
        .opacity(faint ? 0.32 : 1)
        // Round, so it darkens towards the slot it turns in.
        if skin.full {
          LinearGradient(
            stops: [
              .init(color: .black.opacity(0.62), location: 0),
              .init(color: .black.opacity(0), location: 0.34),
              .init(color: .white.opacity(0.07), location: 0.46),
              .init(color: .black.opacity(0), location: 0.62),
              .init(color: .black.opacity(0.62), location: 1),
            ], startPoint: .top, endPoint: .bottom)
        }
      }
      .frame(width: box.size.width, height: h)
      .clipped()
    }
    .clipShape(RoundedRectangle(cornerRadius: 3.5, style: .continuous))
  }

  private var before: Character { step(-1) }
  private var after: Character { step(1) }
  private func step(_ by: Int) -> Character {
    digit.wholeNumberValue.map { Character(String(($0 + by + 10) % 10)) } ?? " "
  }

  private func number(_ digit: Character, _ h: CGFloat, _ ink: Color) -> some View {
    Text(String(digit)).font(Face.wide(h * 0.62)).foregroundStyle(ink)
      .frame(maxWidth: .infinity).frame(height: h * 0.74)
  }
}

import SwiftUI
import WidgetKit

/// This week's price in a pump's own digits (src/ui/Pump.tsx).
struct PricesView: View {
  let prices: Snapshot.Prices
  let size: Size
  let skin: Skin

  private var main: Snapshot.Prices.Row {
    prices.rows.first { $0.grade == prices.main } ?? prices.rows[0]
  }

  var body: some View {
    Group {
      switch size {
      case .inline: Text("\(main.name) RM\(main.price)")
      case .rectangular: lines
      case .medium: medium
      default: small
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      (size == .small || size == .inline ? [main] : prices.rows)
        .map { "\($0.name) RM\($0.price)" }.joined(separator: ", ") + ", \(prices.note)")
    .widgetURL(link("prices"))
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 7) {
        Nozzle(grade: main.grade, size: 30, skin: skin)
        Line(main.name, Face.bold(14), skin.ink)
        Spacer(minLength: 0)
      }
      Spacer(minLength: 0)
      Display(text: main.price, skin: skin).frame(height: 44)
      Spacer(minLength: 0)
      if main.change != nil {
        moved(main)
      } else {
        Line(prices.unit, Face.text(13), skin.ink2)
      }
      Line(prices.note, Face.text(12.5), skin.ink2).padding(.top, 2)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
  }

  private var medium: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .firstTextBaseline) {
        Line(prices.title, Face.bold(16), skin.ink)
        Spacer(minLength: 8)
        Line(prices.note, Face.text(13), skin.ink2)
      }
      Spacer(minLength: 0)
      HStack(alignment: .top, spacing: 14) {
        ForEach(prices.rows, id: \.grade) { row in
          VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
              Nozzle(grade: row.grade, size: 24, skin: skin)
              Line(row.name, Face.bold(12.5), skin.ink)
            }
            Display(text: row.price, skin: skin).frame(height: 33).padding(.top, 11)
            moved(row).padding(.top, 8)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .padding(16)
  }

  private func moved(_ row: Snapshot.Prices.Row) -> some View {
    HStack(spacing: 5) {
      if let change = row.change {
        Triangle().fill(skin.ink).frame(width: 8, height: 7).rotationEffect(
          .degrees(row.up ? 0 : 180))
        Line(change, Face.bold(12.5), skin.ink)
      } else {
        Capsule().fill(skin.off).frame(width: 10, height: 2.5)
      }
    }
    .frame(height: 15)
  }

  private var lines: some View {
    VStack(alignment: .leading, spacing: 1) {
      ForEach(prices.rows, id: \.grade) { row in
        HStack {
          Text(row.name).font(Face.text(13.5))
          Spacer(minLength: 4)
          Text(row.price).font(Face.wide(13.5))
        }
        .lineLimit(1)
      }
    }
  }
}

private struct Triangle: Shape {
  func path(in rect: CGRect) -> Path {
    Path { path in
      path.move(to: CGPoint(x: rect.midX, y: rect.minY))
      path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
      path.closeSubpath()
    }
  }
}

/// Round, in the colour of the pump's handle: `Grade` in src/ui/marks.tsx.
private struct Nozzle: View {
  let grade: String
  let size: CGFloat
  let skin: Skin

  var body: some View {
    let look: (String, Color, Color) =
      switch grade {
      case "95": ("95", Hex("#FFFFCB05").color, Hex("#FF15181D").color)
      case "97": ("97", Hex("#FF008055").color, .white)
      default: ("D", Hex("#FF15181D").color, .white)
      }
    Text(look.0).font(Face.badge(size * 0.42)).foregroundStyle(skin.full ? look.2 : .primary)
      .frame(width: size, height: size)
      .background(Circle().fill(skin.full ? look.1 : .primary.opacity(0.2)))
      .overlay(Circle().strokeBorder(.white.opacity(grade == "95" ? 0 : 0.3), lineWidth: 1.4))
  }
}

/// Seven segments a digit, the unlit ones just showing.
private struct Display: View {
  let text: String
  let skin: Skin

  var body: some View {
    let digits = Segments(text: text, lit: true)
    ZStack {
      Segments(text: text, lit: false).fill(skin.ink.opacity(0.07))
      digits.fill(skin.ink).widgetAccentable()
    }
    .aspectRatio(digits.width / 36, contentMode: .fit)
  }
}

private struct Segments: Shape {
  let text: String
  let lit: Bool

  private static let on: [Character: String] = [
    "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd",
    "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
  ]
  private static let at: [Character: (CGFloat, CGFloat, Bool)] = [
    "a": (2.65, 2.1, true), "b": (17.9, 2.65, false), "c": (17.9, 20.65, false),
    "d": (2.65, 33.9, true), "e": (2.1, 20.65, false), "f": (2.1, 2.65, false),
    "g": (2.65, 18, true),
  ]

  var width: CGFloat { text.reduce(4) { $0 + ($1 == "." ? 7 : 26) } }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    var x: CGFloat = 0
    for digit in text {
      if digit == "." {
        if lit { path.addRect(CGRect(x: x - 3.4, y: 32.2, width: 3.4, height: 3.4)) }
        x += 7
        continue
      }
      for name in lit ? Self.on[digit] ?? "" : "abcdefg" {
        let (left, top, flat) = Self.at[name]!
        // Along it, and across it.
        let along: [(CGFloat, CGFloat)] = [
          (0, 0), (1.55, -1.55), (13.15, -1.55), (14.7, 0), (13.15, 1.55), (1.55, 1.55),
        ]
        path.addLines(
          along.map { flat
            ? CGPoint(x: x + left + $0.0, y: top + $0.1)
            : CGPoint(x: x + left + $0.1, y: top + $0.0 * 12.7 / 14.7)
          })
        path.closeSubpath()
      }
      x += 26
    }
    let scale = rect.height / 36
    return path.applying(
      CGAffineTransform(a: 1, b: 0, c: -0.105, d: 1, tx: 4, ty: 0)
        .concatenating(CGAffineTransform(scaleX: scale, y: scale))
        .concatenating(CGAffineTransform(translationX: rect.minX, y: rect.minY)))
  }
}

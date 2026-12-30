import SwiftUI

/**
 An icon from its SVG path, which the app sends along (src/ui/icons.generated.ts), so
 there is no second set of them to keep. Every one is drawn on a 256 square.
 */
struct Icon: Shape {
  let path: String?

  func path(in rect: CGRect) -> Path {
    guard let path else { return Path() }
    let scale = min(rect.width, rect.height) / 256
    return SvgPath(path).path.applying(
      CGAffineTransform(translationX: rect.minX, y: rect.minY).scaledBy(x: scale, y: scale))
  }
}

/// The commands our icons are written in: M L H V C S Q A Z, and the same relative.
struct SvgPath {
  private(set) var path = Path()
  private var tokens: [Substring] = []
  private var index = 0

  init(_ text: String) {
    tokens = SvgPath.split(text)
    read()
  }

  /// `1.5-2.3.4` is three numbers, and an arc's flags may touch what follows them.
  private static func split(_ text: String) -> [Substring] {
    var out: [Substring] = []
    var at = text.startIndex
    var arc = false
    var argument = 0
    while at < text.endIndex {
      let c = text[at]
      if c.isLetter {
        out.append(text[at...at])
        arc = c == "a" || c == "A"
        argument = 0
        at = text.index(after: at)
      } else if c == "," || c.isWhitespace {
        at = text.index(after: at)
      } else {
        let start = at
        let flag = arc && (argument % 7 == 3 || argument % 7 == 4)
        var point = c == "."
        at = text.index(after: at)
        while !flag, at < text.endIndex {
          let next = text[at]
          if next.isNumber || (next == "." && !point) {
            if next == "." { point = true }
            at = text.index(after: at)
          } else {
            break
          }
        }
        out.append(text[start..<at])
        argument += 1
      }
    }
    return out
  }

  private var more: Bool { index < tokens.count && !(tokens[index].first?.isLetter ?? true) }

  private mutating func number() -> CGFloat {
    guard index < tokens.count, let value = Double(tokens[index]) else {
      index += 1
      return 0
    }
    index += 1
    return CGFloat(value)
  }

  private mutating func point(_ from: CGPoint) -> CGPoint {
    let x = number()
    return CGPoint(x: from.x + x, y: from.y + number())
  }

  private mutating func read() {
    var at = CGPoint.zero
    var start = CGPoint.zero
    var handle: CGPoint?
    while index < tokens.count {
      guard let letter = tokens[index].first, letter.isLetter else { return }
      index += 1
      var first = true
      while first || more {
        let base = letter.isLowercase ? at : .zero
        var next: CGPoint?
        switch Character(letter.lowercased()) {
        case "m":
          at = point(base)
          if first {
            path.move(to: at)
            start = at
          } else {
            path.addLine(to: at)
          }
        case "l":
          at = point(base)
          path.addLine(to: at)
        case "h":
          at.x = base.x + number()
          path.addLine(to: at)
        case "v":
          at.y = base.y + number()
          path.addLine(to: at)
        case "c", "s":
          var one = handle.map { CGPoint(x: 2 * at.x - $0.x, y: 2 * at.y - $0.y) } ?? at
          if letter == "c" || letter == "C" { one = point(base) }
          let two = point(base)
          at = point(base)
          path.addCurve(to: at, control1: one, control2: two)
          next = two
        case "q":
          let one = point(base)
          at = point(base)
          path.addQuadCurve(to: at, control: one)
        case "a":
          let radii = point(.zero)
          _ = number()
          let large = number() != 0
          let sweep = number() != 0
          let to = point(base)
          arc(from: at, to: to, rx: radii.x, ry: radii.y, large: large, sweep: sweep)
          at = to
        default:
          path.closeSubpath()
          at = start
        }
        handle = next
        first = false
      }
    }
  }

  /// From end points to a centre, as SVG's appendix has it. No icon has a tilted ellipse.
  private mutating func arc(
    from: CGPoint, to: CGPoint, rx: CGFloat, ry: CGFloat, large: Bool, sweep: Bool
  ) {
    guard rx > 0, ry > 0, from != to else { return path.addLine(to: to) }
    let x = (from.x - to.x) / 2
    let y = (from.y - to.y) / 2
    let grow = max(1, sqrt(x * x / (rx * rx) + y * y / (ry * ry)))
    let (a, b) = (rx * grow, ry * grow)
    let under = a * a * y * y + b * b * x * x
    let over = max(0, a * a * b * b - under)
    let k = sqrt(over / under) * (large == sweep ? -1 : 1)
    let c = CGPoint(x: k * a * y / b, y: -k * b * x / a)
    let centre = CGPoint(x: c.x + (from.x + to.x) / 2, y: c.y + (from.y + to.y) / 2)
    let begin = atan2((y - c.y) / b, (x - c.x) / a)
    var turn = atan2((-y - c.y) / b, (-x - c.x) / a) - begin
    if sweep, turn < 0 { turn += 2 * .pi }
    if !sweep, turn > 0 { turn -= 2 * .pi }
    let steps = max(1, Int(ceil(abs(turn) / (.pi / 2) - 0.001)))
    let step = turn / CGFloat(steps)
    let pull = 4 / 3 * tan(step / 4)
    for i in 0..<steps {
      let (s, e) = (begin + CGFloat(i) * step, begin + CGFloat(i + 1) * step)
      let on = { (t: CGFloat, dx: CGFloat, dy: CGFloat) in
        CGPoint(x: centre.x + a * (cos(t) + dx), y: centre.y + b * (sin(t) + dy))
      }
      path.addCurve(
        to: on(e, 0, 0), control1: on(s, -pull * sin(s), pull * cos(s)),
        control2: on(e, pull * sin(e), -pull * cos(e)))
    }
  }
}

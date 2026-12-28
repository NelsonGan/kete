import SwiftUI
import WidgetKit

/// The app's faces (src/ui/Text.tsx), copied into the extension by the plugin.
enum Face {
  static func wide(_ size: CGFloat) -> Font { .custom("KeteWide-SemiBold", fixedSize: size) }
  static func bold(_ size: CGFloat) -> Font { .custom("KeteText-SemiBold", fixedSize: size) }
  static func text(_ size: CGFloat) -> Font { .custom("KeteText-Regular", fixedSize: size) }
}

/// Where a tap goes. A widget set to one vehicle opens that vehicle's screen.
func link(_ path: String, _ vehicle: Snapshot.Vehicle? = nil) -> URL {
  URL(string: "kete:///\(path)" + (vehicle.map { "?vehicle=\($0.id)" } ?? ""))!
}

/// Ticks `from` up to, not including, `to`, around a circle. After `arc` in src/ui/Dial.tsx.
struct ArcTicks: Shape {
  var from: Int
  var to: Int
  let ticks: Int
  let start: Double
  let sweep: Double
  let radius: CGFloat
  let centre: CGPoint
  /// How much of the radius a tick takes, and every how many a long one does.
  var short = 0.14
  var tall = 0.23
  var every = 0

  func path(in rect: CGRect) -> Path {
    var path = Path()
    for i in from..<max(from, to) {
      let angle = (start + Double(i) / Double(ticks) * sweep) * .pi / 180
      let long = every > 0 && i % every == 0
      let inner = radius * (1 - (long ? tall : short))
      let along = CGPoint(x: cos(angle), y: sin(angle))
      path.move(to: CGPoint(x: centre.x + radius * along.x, y: centre.y + radius * along.y))
      path.addLine(to: CGPoint(x: centre.x + inner * along.x, y: centre.y + inner * along.y))
    }
    return path
  }
}

/// How many are lit, counted as the app's dial counts them.
func litTicks(_ fraction: Double, _ ticks: Int) -> Int {
  fraction > 0 ? Int(fraction * Double(ticks) + 0.001) + 1 : 0
}

/// Half a turn of ticks and the needle, as large as the space lets it be.
struct HalfDial: View {
  let fraction: Double
  let on: Color
  let off: Color

  private let ticks = 40

  var body: some View {
    GeometryReader { box in
      let stroke = StrokeStyle(lineWidth: 2.4, lineCap: .round)
      let radius = max(1, min(box.size.width / 2 - 1.2, (box.size.height - 1.2) / 1.1))
      let hub = radius * 0.1
      let centre = CGPoint(x: box.size.width / 2, y: box.size.height - hub)
      let lit = litTicks(fraction, ticks)
      arc(lit, ticks + 1, radius, centre).stroke(off, style: stroke)
      arc(0, lit, radius, centre).stroke(on, style: stroke)
      Needle(fraction: fraction, centre: centre, reach: radius * 0.7, hub: hub)
        .fill(on, style: FillStyle(eoFill: true))
    }
  }

  private func arc(_ from: Int, _ to: Int, _ radius: CGFloat, _ centre: CGPoint) -> ArcTicks {
    ArcTicks(
      from: from, to: to, ticks: ticks, start: 180, sweep: 180, radius: radius, centre: centre,
      every: ticks / 2)
  }
}

/// Starts at the edge of its hub, whose middle is left open for the panel to show through.
private struct Needle: Shape {
  let fraction: Double
  let centre: CGPoint
  let reach: CGFloat
  let hub: CGFloat

  func path(in rect: CGRect) -> Path {
    var needle = Path()
    let root = hub * 0.94
    needle.move(to: CGPoint(x: -root, y: -hub * 0.36))
    needle.addLine(to: CGPoint(x: -reach, y: -0.9))
    needle.addLine(to: CGPoint(x: -reach, y: 0.9))
    needle.addLine(to: CGPoint(x: -root, y: hub * 0.36))
    needle.closeSubpath()
    let turn = CGAffineTransform(translationX: centre.x, y: centre.y)
      .rotated(by: fraction * .pi)
    var path = Path()
    path.addEllipse(in: CGRect(x: -hub, y: -hub, width: hub * 2, height: hub * 2))
    let hole = hub * 0.36
    path.addEllipse(in: CGRect(x: -hole, y: -hole, width: hole * 2, height: hole * 2))
    path.addPath(needle)
    return path.applying(turn)
  }
}

/// Upright ticks in a row, a colour for each stretch from the left.
struct RowTicks: View {
  struct Run {
    let count: Int
    let color: Color
  }
  let runs: [Run]
  let total: Int
  let off: Color
  var width: CGFloat = 2.6

  var body: some View {
    let colors = runs.flatMap { Array(repeating: $0.color, count: $0.count) }
    HStack(spacing: 0) {
      ForEach(0..<total, id: \.self) { i in
        Capsule().fill(i < colors.count ? colors[i] : off).frame(width: width)
        if i < total - 1 { Spacer(minLength: 0) }
      }
    }
    .accessibilityHidden(true)
  }
}

/// Signed out, no vehicle, or not opened for over a week.
struct OpenKete: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let ink = scheme == .dark ? Hex("#FFA9B1BB").color : Hex("#FF565E68").color
    let off = scheme == .dark ? Hex("#FF3C434D").color : Hex("#FFCBD0D7").color
    Group {
      switch family {
      case .accessoryInline:
        Text("Open Kete")
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          Text("Kete").font(Face.bold(13))
        }
      case .accessoryRectangular:
        Text("Open Kete").font(Face.bold(16)).frame(maxWidth: .infinity, alignment: .leading)
      default:
        VStack(spacing: 14) {
          HalfDial(fraction: 0, on: off, off: off).frame(maxWidth: 130, maxHeight: 72)
          Text("Open Kete").font(Face.bold(15)).foregroundStyle(ink)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .panel(scheme == .dark ? Hex("#FF1B1F25").color : .white)
    .widgetURL(link(""))
  }
}

extension View {
  /// The widget's own background and margin, which the system took over in iOS 17.
  @ViewBuilder
  func panel(_ color: Color) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      modifier(OldPanel(color: color))
    }
  }
}

private struct OldPanel: ViewModifier {
  @Environment(\.widgetFamily) private var family
  let color: Color

  func body(content: Content) -> some View {
    switch family {
    case .systemSmall, .systemMedium:
      content.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(color)
    default:
      content
    }
  }
}

/// A widget with a vehicle to choose where the system can ask, and one that follows the app before.
func configuration<Content: View>(
  _ kind: String, @ViewBuilder content: @escaping (Page) -> Content
) -> some WidgetConfiguration {
  if #available(iOS 17.0, *) {
    return AppIntentConfiguration(
      kind: kind, intent: ChooseVehicleIntent.self, provider: ChoosingProvider(), content: content)
  } else {
    return StaticConfiguration(kind: kind, provider: FollowingProvider(), content: content)
  }
}

import SwiftUI
import WidgetKit

private struct InAppKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
  /// Drawn for the app to preview, where there is no home screen to draw the background.
  var inApp: Bool {
    get { self[InAppKey.self] }
    set { self[InAppKey.self] = newValue }
  }
}

/// The app's faces (src/ui/Text.tsx), copied into the extension by the plugin.
enum Face {
  static func wide(_ size: CGFloat) -> Font { .custom("KeteWide-SemiBold", fixedSize: size) }
  static func bold(_ size: CGFloat) -> Font { .custom("KeteText-SemiBold", fixedSize: size) }
  static func text(_ size: CGFloat) -> Font { .custom("KeteText-Regular", fixedSize: size) }
  static func narrow(_ size: CGFloat) -> Font { .custom("KeteNarrow-Medium", fixedSize: size) }
  static func narrowBold(_ size: CGFloat) -> Font {
    .custom("KeteNarrow-SemiBold", fixedSize: size)
  }
  static func badge(_ size: CGFloat) -> Font { .custom("KetePlate-Bold", fixedSize: size) }
  static func plate(_ size: CGFloat, electric: Bool) -> Font {
    .custom(electric ? "KetePlate-Electric" : "KetePlate-Road", fixedSize: size)
  }
}

/// How large it is drawn. The app has no `widgetFamily` to ask, so it says.
enum Size: String {
  case small, medium, large, circular, rectangular, inline

  var onHome: Bool { self == .small || self == .medium || self == .large }
}

/// The colours one widget is drawn in: a card, or one of the dial's faces.
struct Skin {
  let panel: Color
  let ink: Color
  let ink2: Color
  let on: Color
  let off: Color
  let colors: CardColors
  /// The categories in their own colours, which only a plain card leaves readable.
  let colorful: Bool
  /// False on tinted and clear home screens, which keep only how opaque a thing is.
  let full: Bool

  init(_ page: Page, _ kind: Kind, _ scheme: ColorScheme, _ mode: WidgetRenderingMode) {
    let snapshot = page.snapshot!
    let ground = snapshot.looks?[kind.rawValue]?.ground ?? (kind == .dial ? "vehicle" : "card")
    let name = ground == "vehicle" ? page.vehicle!.face : ground
    colors = snapshot.colors.at(scheme)
    full = mode == .fullColor
    colorful = full && name == "card"
    if full, let face = snapshot.faces[name]?.at(scheme) {
      (panel, ink, ink2) = (face.panel.color, face.ink.color, face.ink2.color)
      (on, off) = (face.on.color, face.off.color)
    } else {
      panel = full ? colors["card"] : .clear
      ink = full ? colors["ink"] : .primary
      ink2 = full ? colors["ink2"] : .primary.opacity(0.7)
      on = full ? colors["tick"] : .primary
      off = full ? colors["off"] : .primary.opacity(0.25)
    }
  }

  /// A quiet fill for a tile or a pill.
  var quiet: Color { ink.opacity(0.12) }
  /// A category's colour, or steps of the ink where colours would not read.
  func group(_ name: String, _ index: Int) -> Color {
    colorful ? colors[name] : on.opacity(max(0.3, 1 - Double(index) * 0.22))
  }
}

/// One line of text that gets smaller before it is cut.
struct Line: View {
  let text: String
  let font: Font
  let color: Color
  var tracking: CGFloat = 0
  var least: CGFloat = 0.65

  init(_ text: String, _ font: Font, _ color: Color, tracking: CGFloat = 0, least: CGFloat = 0.65) {
    self.text = text
    self.font = font
    self.color = color
    self.tracking = tracking
    self.least = least
  }

  var body: some View {
    Text(text).font(font).tracking(tracking).foregroundStyle(color).lineLimit(1)
      .minimumScaleFactor(least)
  }
}

/// A figure with its unit beside it, the way the dash says one.
struct Figure: View {
  let value: String
  let unit: String
  let size: CGFloat
  let skin: Skin
  var ink: Color?

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: size * 0.08) {
      Text(value).font(Face.wide(size)).tracking(-size * 0.05).foregroundStyle(ink ?? skin.ink)
      Text(unit).font(Face.wide(size * 0.45)).foregroundStyle(skin.ink2)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.6)
    .padding(.vertical, -size * 0.08)
  }
}

/// A picture the app left, in its own colours on any home screen.
struct Picture: View {
  let image: CGImage

  init?(_ vehicle: Snapshot.Vehicle?, _ which: String) {
    guard let image = KeteWidgetStore.picture(vehicle?.pictures?[which]) else { return nil }
    self.image = image
  }

  var aspect: CGFloat { CGFloat(image.width) / CGFloat(max(1, image.height)) }

  var body: some View {
    colored.aspectRatio(contentMode: .fit).accessibilityHidden(true)
  }

  @ViewBuilder private var colored: some View {
    let picture = Image(decorative: image, scale: 1).resizable()
    #if os(iOS)
      if #available(iOS 18.0, *) {
        picture.widgetAccentedRenderingMode(.fullColor)
      } else {
        picture
      }
    #else
      picture
    #endif
  }
}

/// The plate off the vehicle (src/ui/Plate.tsx), without the flag, which is too small here.
struct PlateBadge: View {
  let vehicle: Snapshot.Vehicle
  var height: CGFloat = 20
  let skin: Skin

  var body: some View {
    let electric = vehicle.evPlate ?? false
    let black = Hex("#FF0B0C0E").color
    let blank = skin.full ? (electric ? Color.white : black) : Color.primary.opacity(0.15)
    let ink = skin.full ? (electric ? black : Color.white) : Color.primary
    HStack(spacing: 0) {
      if electric {
        Rectangle().fill(skin.full ? Hex("#FF8DBF22").color : .primary.opacity(0.4))
          .frame(width: height * 0.36)
      }
      Text(vehicle.plate).font(Face.plate(height * 0.8, electric: electric))
        .foregroundStyle(ink).lineLimit(1).minimumScaleFactor(0.6)
        .padding(.horizontal, height * 0.3)
    }
    .frame(height: height)
    .background(blank)
    .clipShape(RoundedRectangle(cornerRadius: height * 0.19, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: height * 0.19, style: .continuous)
        .strokeBorder(electric ? black : Color.white.opacity(0.2), lineWidth: electric ? 1.2 : 0.8))
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// A rounded square with an icon on it: `Tile` in src/ui/marks.tsx.
struct Tile: View {
  let icon: String?
  let group: String?
  let skin: Skin
  var size: CGFloat = 38

  var body: some View {
    let colored = group != nil && skin.colorful
    Icon(path: icon)
      .fill(colored ? skin.colors["\(group!)Ink"] : skin.ink)
      .frame(width: size * 0.53, height: size * 0.53)
      .frame(width: size, height: size)
      .background(colored ? skin.colors["\(group!)Tile"] : skin.quiet)
      .clipShape(RoundedRectangle(cornerRadius: size * 0.33, style: .continuous))
      .accessibilityHidden(true)
  }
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
  var ticks = 40
  var width: CGFloat = 2.4

  var body: some View {
    GeometryReader { box in
      let stroke = StrokeStyle(lineWidth: width, lineCap: .round)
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
  let size: Size
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let ink = scheme == .dark ? Hex("#FFA9B1BB").color : Hex("#FF565E68").color
    let off = scheme == .dark ? Hex("#FF3C434D").color : Hex("#FFCBD0D7").color
    Group {
      switch size {
      case .inline:
        Text("Open Kete")
      case .circular:
        ZStack {
          AccessoryWidgetBackground()
          Text("Kete").font(Face.bold(13))
        }
      case .rectangular:
        Text("Open Kete").font(Face.bold(16)).frame(maxWidth: .infinity, alignment: .leading)
      default:
        VStack(spacing: 14) {
          HalfDial(fraction: 0, on: off, off: off).frame(maxWidth: 130, maxHeight: 72)
          Text("Open Kete").font(Face.bold(15)).foregroundStyle(ink)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .panel(scheme == .dark ? Hex("#FF1B1F25").color : .white, size)
    .widgetURL(link(""))
  }
}

/// A Pro widget on the phone of somebody without it: their vehicle under a cover.
struct Locked: View {
  let page: Page
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      switch size {
      case .inline:
        Text("Kete Pro")
      case .circular:
        ZStack {
          AccessoryWidgetBackground()
          Icon(path: page.snapshot?.icons?["lock"]).fill(.primary).frame(width: 24, height: 24)
        }
      case .rectangular:
        Label { Text("Kete Pro").font(Face.bold(16)) } icon: {
          Icon(path: page.snapshot?.icons?["lock"]).fill(.primary).frame(width: 18, height: 18)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      default:
        ZStack(alignment: .topLeading) {
          Picture(page.vehicle, "side")?.grayscale(1).opacity(0.22)
            .frame(maxWidth: 230)
            .padding(.horizontal, 12)
            .padding(.bottom, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
          VStack(alignment: .leading, spacing: 8) {
            Tile(icon: page.snapshot?.icons?["lock"], group: nil, skin: skin, size: 34)
            Line("Kete Pro", Face.bold(16), skin.ink)
          }
          .padding(16)
        }
      }
    }
    .panel(skin.panel, size)
    .widgetURL(link("settings/pro"))
  }
}

extension View {
  /// The widget's own background, which the system took over in iOS 17.
  @ViewBuilder
  func panel(_ color: Color, _ size: Size) -> some View {
    modifier(Panel(color: color, size: size))
  }
}

private struct Panel: ViewModifier {
  let color: Color
  let size: Size
  @Environment(\.inApp) private var inApp

  func body(content: Content) -> some View {
    if !inApp, #available(iOS 17.0, macOS 14.0, *) {
      content.containerBackground(color, for: .widget)
    } else if size.onHome {
      content.frame(maxWidth: .infinity, maxHeight: .infinity).background(color)
    } else {
      content
    }
  }
}

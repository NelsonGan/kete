import SwiftUI
import WidgetKit

/// The most pressing job or paper.
struct NextView: View {
  let next: Snapshot.Next?
  let page: Page
  let size: Size
  let skin: Skin

  private var nothingDue: String { page.snapshot?.nothingDue ?? "" }

  var body: some View {
    Group {
      if size == .rectangular {
        lines
      } else if let next {
        if size == .medium { road(next) } else { small(next) }
      } else {
        clear
      }
    }
    .accessibilityElement(children: .combine)
    .widgetURL(link(next?.kind == "cover" ? "cover" : "care", page.vehicle))
  }

  private var clear: some View {
    ZStack(alignment: .bottomTrailing) {
      Picture(page.vehicle, "side")?.frame(maxWidth: size == .medium ? 190 : 126)
        .padding(12)
      Text(nothingDue).font(Face.bold(16)).foregroundStyle(skin.ink2).padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
  }

  private func pill(_ next: Snapshot.Next) -> some View {
    Line(next.left, Face.bold(13.5), skin.colorful ? skin.colors[next.tone] : skin.ink)
      .padding(.horizontal, 10)
      .frame(height: 28)
      .background(skin.colorful ? skin.colors["\(next.tone)Tint"] : skin.quiet)
      .clipShape(Capsule())
  }

  private func small(_ next: Snapshot.Next) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .center, spacing: 6) {
        Tile(icon: page.snapshot?.icons?[next.kind], group: next.kind, skin: skin)
        Spacer(minLength: 0)
        pill(next)
      }
      Spacer(minLength: 4)
      // A little smaller on one line reads better than "60,000" and "km service" on two.
      ViewThatFits(in: .horizontal) {
        Text(next.title).font(Face.bold(16)).lineLimit(1)
        Text(next.title).font(Face.bold(14.5)).lineLimit(1)
        Text(next.title).font(Face.bold(16)).lineLimit(2).minimumScaleFactor(0.8)
      }
      .tracking(-0.3)
      .foregroundStyle(skin.ink)
      RowTicks(
        runs: [.init(count: next.ticks, color: skin.on)], total: next.total, off: skin.off
      )
      .frame(height: 15)
      .padding(.top, 9)
      .widgetAccentable()
    }
    .padding(16)
  }

  /// The way there, with the vehicle as far along it as it has come.
  private func road(_ next: Snapshot.Next) -> some View {
    GeometryReader { box in
      let width = box.size.width
      let car = width * 0.36
      let done = Double(next.ticks) / Double(max(1, next.total))
      let post = CGFloat(31)
      ZStack(alignment: .topLeading) {
        HStack(alignment: .center, spacing: 10) {
          Tile(icon: page.snapshot?.icons?[next.kind], group: next.kind, skin: skin, size: 34)
          Line(next.title, Face.bold(17), skin.ink, tracking: -0.3)
          Spacer(minLength: 0)
          pill(next).fixedSize()
        }
        .padding(.horizontal, 16)
        .padding(.top, 15)
        ZStack(alignment: .bottomLeading) {
          Road(skin: skin).frame(height: 30)
          Milestone(icon: page.snapshot?.icons?[next.kind], skin: skin)
            .frame(width: post, height: 40)
            .offset(x: width - post - 14, y: -24)
          Picture(page.vehicle, "side")?.frame(width: car)
            .offset(x: 10 + (width - car - post - 30) * done, y: -13)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
      }
    }
  }

  private var lines: some View {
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

/// Asphalt from edge to edge, with the line down its middle.
struct Road: View {
  let skin: Skin

  var body: some View {
    GeometryReader { box in
      let middle = box.size.height * 0.62
      Rectangle().fill(skin.full ? Hex("#FF343A43").color : .primary.opacity(0.15))
      Path { path in
        path.move(to: CGPoint(x: -6, y: middle))
        path.addLine(to: CGPoint(x: box.size.width, y: middle))
      }
      .stroke(
        skin.full ? .white.opacity(0.75) : .primary.opacity(0.6),
        style: StrokeStyle(lineWidth: 2.2, dash: [15, 11]))
    }
    .accessibilityHidden(true)
  }
}

/// The stone at the roadside: a round top, painted yellow, and white under it.
struct Milestone: View {
  let icon: String?
  let skin: Skin

  var body: some View {
    GeometryReader { box in
      let (w, h) = (box.size.width, box.size.height)
      let stone = Path { path in
        path.move(to: CGPoint(x: 0, y: h))
        path.addLine(to: CGPoint(x: 0, y: w / 2))
        path.addArc(
          center: CGPoint(x: w / 2, y: w / 2), radius: w / 2, startAngle: .degrees(180),
          endAngle: .degrees(0), clockwise: false)
        path.addLine(to: CGPoint(x: w, y: h))
        path.closeSubpath()
      }
      stone.fill(skin.full ? Hex("#FFFFCB05").color : .primary.opacity(0.25))
      Rectangle().fill(skin.full ? .white : .primary.opacity(0.15))
        .frame(height: h - w * 0.86).offset(y: w * 0.86)
      stone.stroke(skin.full ? Hex("#FF15181D").color.opacity(0.14) : .clear, lineWidth: 1)
      Icon(path: icon).fill(skin.full ? Hex("#FF15181D").color : .primary)
        .frame(width: w * 0.56, height: w * 0.56)
        .offset(x: w * 0.22, y: w * 0.18)
    }
    .accessibilityHidden(true)
  }
}

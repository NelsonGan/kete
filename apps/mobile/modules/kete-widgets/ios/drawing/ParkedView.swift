import SwiftUI
import WidgetKit

/// Where it was left, seen from above in its bay, and how long there is.
struct ParkedView: View {
  let page: Page
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin

  private var parked: Snapshot.Parked? {
    page.snapshot?.parked.flatMap { $0.vehicle == vehicle.id ? $0 : nil }
  }
  private var over: Bool { parked?.end.map { $0 <= page.date } ?? false }

  var body: some View {
    Group {
      if size == .rectangular {
        lines
      } else {
        HStack(spacing: 0) {
          words.padding(.leading, 16).padding(.vertical, 16)
          Spacer(minLength: 6)
          Bays(vehicle: vehicle, here: parked != nil, count: size == .medium ? 3 : 1, skin: skin)
            .frame(width: size == .medium ? 186 : 66)
        }
      }
    }
    .accessibilityElement(children: .combine)
    .widgetURL(link("park"))
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 1) {
      Line(parked?.title ?? page.snapshot?.notParked?.title ?? "", Face.bold(13), skin.ink2)
      if let parked {
        if let place = parked.where {
          Text(place).font(Face.wide(size == .medium ? 24 : 21)).tracking(-0.8)
            .foregroundStyle(skin.ink).lineLimit(2).minimumScaleFactor(0.55)
        }
        Spacer(minLength: 2)
        if let end = parked.end {
          if over {
            Text(parked.over).font(Face.bold(15)).foregroundStyle(late).lineLimit(2)
              .minimumScaleFactor(0.7)
          } else {
            clock(end).font(Face.wide(17)).monospacedDigit().foregroundStyle(skin.ink)
              .lineLimit(1).minimumScaleFactor(0.6)
          }
          Text(parked.untilLine ?? "").font(Face.text(12.5)).foregroundStyle(skin.ink2)
            .lineLimit(2).minimumScaleFactor(0.8)
        } else {
          Text(parked.since).font(Face.text(13)).foregroundStyle(skin.ink2).lineLimit(2)
            .minimumScaleFactor(0.8)
        }
      } else {
        Spacer(minLength: 2)
        Text(page.snapshot?.notParked?.line ?? "").font(Face.bold(15)).foregroundStyle(skin.ink)
          .lineLimit(2).minimumScaleFactor(0.75)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  private var late: Color { skin.colorful ? skin.colors["late"] : skin.ink }

  /// The system counts it down by itself, with no new page each minute.
  private func clock(_ end: Date) -> Text {
    Text(timerInterval: min(page.date, end)...end, countsDown: true)
  }

  private var lines: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(parked.map { $0.where ?? $0.title } ?? page.snapshot?.notParked?.title ?? "")
        .font(Face.bold(16)).widgetAccentable()
      if let parked {
        if let end = parked.end, !over { clock(end).font(Face.wide(17)).monospacedDigit() }
        Text(over ? parked.over : parked.untilLine ?? parked.since).font(Face.text(13.5))
      } else {
        Text(page.snapshot?.notParked?.line ?? "").font(Face.text(13.5))
      }
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A row of bays, with this vehicle in the middle one or an empty one waiting.
private struct Bays: View {
  let vehicle: Snapshot.Vehicle
  let here: Bool
  let count: Int
  let skin: Skin

  var body: some View {
    GeometryReader { box in
      let (w, h) = (box.size.width, box.size.height)
      let bay = w / CGFloat(count)
      let white = skin.full ? Color.white.opacity(0.85) : .primary.opacity(0.5)
      Rectangle().fill(skin.full ? Hex("#FF343A43").color : .primary.opacity(0.12))
      Path { path in
        for i in 0...count {
          // The outer two are half off the edge.
          let x = CGFloat(i) * bay + (count == 1 ? (i == 0 ? 5 : -5) : 0)
          path.move(to: CGPoint(x: x, y: 12))
          path.addLine(to: CGPoint(x: x, y: h))
        }
      }
      .stroke(white, lineWidth: 2.6)
      Group {
        if here, vehicle.cycle ?? false {
          Picture(vehicle, "side")?.rotationEffect(.degrees(-90))
            .frame(width: h * 0.62).frame(width: bay, height: h)
        } else if here {
          Picture(vehicle, "top")?.padding(.horizontal, bay * 0.11)
            .frame(width: bay, height: h * 0.9)
        } else {
          Text("P").font(Face.wide(bay * 0.62)).foregroundStyle(white.opacity(0.4))
            .frame(width: bay, height: h)
        }
      }
      .offset(x: bay * CGFloat(count / 2), y: here ? 7 : 4)
    }
    .accessibilityHidden(true)
  }
}

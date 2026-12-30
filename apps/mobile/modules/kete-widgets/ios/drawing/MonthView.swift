import SwiftUI
import WidgetKit

/// What the month came to, and what it was made of.
struct MonthView: View {
  let month: Snapshot.Month
  let page: Page
  let size: Size
  let skin: Skin

  var body: some View {
    Group {
      if page.snapshot?.looks?["month"]?.receipt ?? false {
        Receipt(month: month, page: page, size: size, skin: skin)
      } else {
        switch size {
        case .small: small
        case .large: large
        default: medium
        }
      }
    }
    .accessibilityElement(children: .combine)
    .widgetURL(link("month", page.vehicle))
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      Line(month.title, Face.bold(14), skin.ink2)
      amount(29).padding(.top, 2)
      Spacer(minLength: 4)
      ticks(30).frame(height: 26)
      if let perKm = month.perKm {
        Line(perKm, Face.text(13), skin.ink2).padding(.top, 8)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
  }

  private var medium: some View {
    VStack(alignment: .leading, spacing: 0) {
      head
      amount(36)
      Spacer(minLength: 4)
      ticks(month.total).frame(height: 24)
      Spacer(minLength: 6)
      HStack(spacing: 12) {
        ForEach(Array(month.groups.enumerated()), id: \.offset) { i, group in
          HStack(spacing: 5) {
            Capsule().fill(skin.group(group.group, i)).frame(width: 3.5, height: 12)
            Text(group.label).font(Face.text(13)).foregroundStyle(skin.ink)
          }
        }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .frame(height: 16)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
  }

  private var large: some View {
    VStack(alignment: .leading, spacing: 0) {
      head
      amount(44).padding(.top, 4)
      ticks(month.total).frame(height: 32).padding(.top, 14)
      Spacer(minLength: 10)
      VStack(spacing: 0) {
        ForEach(Array(month.groups.prefix(5).enumerated()), id: \.offset) { i, group in
          HStack(spacing: 10) {
            Tile(
              icon: page.snapshot?.icons?[
                group.group == "fuel" && page.vehicle?.electric ?? false ? "charge" : group.group],
              group: group.group, skin: skin, size: 32)
            Line(group.label, Face.bold(15), skin.ink)
            Spacer(minLength: 8)
            Line(group.amount ?? "", Face.bold(15), skin.ink)
          }
          .frame(maxHeight: 50)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(18)
  }

  private var head: some View {
    HStack(alignment: .firstTextBaseline) {
      Text(month.title).font(Face.bold(16)).foregroundStyle(skin.ink)
      Spacer()
      if let perKm = month.perKm {
        Text(perKm).font(Face.text(14)).foregroundStyle(skin.ink2)
      }
    }
    .lineLimit(1)
  }

  private func amount(_ size: CGFloat) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 1) {
      Text("RM").font(Face.wide(size * 0.58)).foregroundStyle(skin.ink2)
      Text(month.rm).font(Face.wide(size)).tracking(-size * 0.045).foregroundStyle(skin.ink)
      Text(".\(month.sen)").font(Face.wide(size * 0.58)).tracking(-0.7)
        .foregroundStyle(skin.ink2)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.6)
    .padding(.vertical, -size * 0.06)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("RM\(month.rm).\(month.sen)")
  }

  /// In half as many where it is half as wide. Something spent always keeps a tick.
  private func ticks(_ total: Int) -> some View {
    let share = Double(total) / Double(max(1, month.total))
    return RowTicks(
      runs: month.groups.enumerated().map { i, g in
        .init(
          count: g.ticks == 0 ? 0 : max(1, Int((Double(g.ticks) * share).rounded())),
          color: skin.group(g.group, i))
      },
      total: total, off: skin.off)
  }
}

/// The month as the app prints it (src/ui/Receipt.tsx), feeding out of the top.
private struct Receipt: View {
  let month: Snapshot.Month
  let page: Page
  let size: Size
  let skin: Skin

  var body: some View {
    let ink = skin.full ? skin.colors["paperInk"] : .primary
    let faint = skin.full ? skin.colors["paperInk2"] : .primary.opacity(0.7)
    let short = month.short.map { $0[size == .small ? 0 : 1] }
    let rows = size == .large ? nil : short
    let all = month.groups.map { ($0.label, $0.amount ?? "") }
    let lines = rows.map { $0.map { ($0.label, $0.value) } } ?? all
    let text = CGFloat(size == .large ? 17 : 14)
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline) {
        Line(month.title.uppercased(), Face.narrowBold(text), ink)
        Spacer(minLength: 4)
        if size != .small {
          Line(page.vehicle?.plate ?? "", Face.narrow(text), faint)
        }
      }
      dashes(faint)
      ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
        HStack(alignment: .firstTextBaseline) {
          Line(line.0, Face.narrow(text), ink)
          Spacer(minLength: 4)
          Line(line.1, Face.narrow(text), ink)
        }
        .padding(.vertical, size == .large ? 6 : 0)
      }
      Spacer(minLength: 0)
      dashes(faint)
      HStack(alignment: .firstTextBaseline) {
        if size != .small, let perKm = month.perKm {
          Line(perKm, Face.narrow(text), faint)
        }
        Spacer(minLength: 4)
        Line("RM\(month.rm).\(month.sen)", Face.narrowBold(size == .large ? 32 : 23), ink)
      }
      if size == .large {
        Bars(seed: page.vehicle?.id ?? "kete").fill(ink).frame(height: 34).padding(.top, 8)
      }
    }
    .padding(.horizontal, 14)
    .padding(.top, 14)
    .padding(.bottom, 16)
    .background(Torn().fill(skin.full ? skin.colors["paper"] : .primary.opacity(0.1)))
    .padding(.horizontal, size == .small ? 10 : 22)
    .padding(.bottom, 12)
    .overlay(alignment: .top) {
      Rectangle().fill(.black.opacity(skin.full ? 0.16 : 0)).frame(height: 5)
    }
  }

  private func dashes(_ color: Color) -> some View {
    Path { path in
      path.move(to: CGPoint(x: 0, y: 0.75))
      path.addLine(to: CGPoint(x: 1_000, y: 0.75))
    }
    .stroke(color.opacity(0.5), style: StrokeStyle(lineWidth: 1.2, dash: [4, 4]))
    .frame(height: 1.5)
    .clipped()
    .padding(.vertical, size == .large ? 9 : 5)
  }
}

private struct Torn: Shape {
  func path(in rect: CGRect) -> Path {
    let teeth = max(1, Int(rect.width / 12))
    let step = rect.width / CGFloat(teeth) / 2
    let floor = rect.maxY - 6
    var path = Path()
    path.move(to: CGPoint(x: rect.maxX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.minX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.minX, y: floor))
    for i in 0..<teeth {
      let x = rect.minX + CGFloat(i * 2) * step
      path.addLine(to: CGPoint(x: x + step, y: rect.maxY))
      path.addLine(to: CGPoint(x: x + 2 * step, y: floor))
    }
    path.closeSubpath()
    return path
  }
}

/// Bars from an id. Decoration: nothing reads it.
private struct Bars: Shape {
  let seed: String

  func path(in rect: CGRect) -> Path {
    let codes = Array(seed.utf8).map(Int.init)
    var bars: [(Int, Int)] = []
    var x = 0
    for i in 0..<64 {
      let code = codes[i % codes.count] + i * 7
      let thick = 1 + code % 3
      bars.append((x, thick))
      x += thick + 1 + (code >> 2) % 3
    }
    let unit = rect.width / CGFloat(x)
    var path = Path()
    for (at, thick) in bars {
      path.addRect(
        CGRect(
          x: rect.minX + CGFloat(at) * unit, y: rect.minY, width: CGFloat(thick) * unit,
          height: rect.height))
    }
    return path
  }
}

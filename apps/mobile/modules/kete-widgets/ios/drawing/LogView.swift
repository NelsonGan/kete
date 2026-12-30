import SwiftUI
import WidgetKit

/// One tap from the home screen to the form for whatever was just paid.
struct LogView: View {
  let page: Page
  let vehicle: Snapshot.Vehicle
  let size: Size
  let skin: Skin
  @Environment(\.inApp) private var inApp

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .bottom) {
        PlateBadge(vehicle: vehicle, height: 25, skin: skin).padding(.bottom, 10)
        Spacer(minLength: 10)
        Picture(vehicle, "side")?.frame(maxWidth: 136, maxHeight: 58, alignment: .bottom)
          .padding(.trailing, 6)
      }
      .frame(maxHeight: .infinity, alignment: .bottom)
      .overlay(alignment: .bottom) {
        Capsule().fill(skin.off).frame(height: 2).offset(y: -1)
      }
      HStack(alignment: .top, spacing: 8) {
        ForEach(vehicle.actions ?? [], id: \.action) { action in
          // A picture of it, which the app previews, cannot hold a link.
          if inApp {
            button(action)
          } else {
            Link(destination: link(action.path, vehicle)) { button(action) }
              .accessibilityLabel(action.label)
          }
        }
      }
      .padding(.top, 10)
    }
    .padding(.horizontal, 14)
    .padding(.top, 10)
    .padding(.bottom, 13)
    .widgetURL(link("add"))
  }

  private func button(_ action: Snapshot.Action) -> some View {
    VStack(spacing: 5) {
      tile(action)
      Line(action.label, Face.bold(12), skin.ink)
    }
    .frame(maxWidth: .infinity)
  }

  private func tile(_ action: Snapshot.Action) -> some View {
    let colored = action.group != nil && skin.colorful
    return Icon(path: page.snapshot?.icons?[action.path == "log/charge" ? "charge" : action.action])
      .fill(colored ? skin.colors["\(action.group!)Ink"] : skin.ink)
      .frame(width: 21, height: 21)
      .frame(maxWidth: .infinity)
      .frame(height: 40)
      .background(colored ? skin.colors["\(action.group!)Tile"] : skin.quiet)
      .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
  }
}

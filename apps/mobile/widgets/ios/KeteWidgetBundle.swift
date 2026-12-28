import SwiftUI
import WidgetKit

@main
struct KeteWidgetBundle: WidgetBundle {
  var body: some Widget {
    DialWidget()
    NextWidget()
    MonthWidget()
  }
}

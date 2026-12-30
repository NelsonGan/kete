import SwiftUI
import WidgetKit

/// In the order of the gallery, which is the order of the app's own list.
@main
struct KeteWidgetBundle: WidgetBundle {
  var body: some Widget {
    DialWidget()
    NextWidget()
    MonthWidget()
    CarWidget()
    TankWidget()
    OdometerWidget()
    PricesWidget()
    ParkedWidget()
    LogWidget()
  }
}

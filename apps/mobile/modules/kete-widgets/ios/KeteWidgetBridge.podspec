Pod::Spec.new do |s|
  # Not KeteWidgets: that is the extension's product, and both land in one folder.
  s.name           = 'KeteWidgetBridge'
  s.version        = '1.0.0'
  s.summary        = 'Leaves what the widgets draw where they can read it.'
  s.description    = 'Writes the widget snapshot into the App Group and asks WidgetKit to redraw.'
  s.author         = 'Kete'
  s.homepage       = 'https://github.com/NelsonGan/kete'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end

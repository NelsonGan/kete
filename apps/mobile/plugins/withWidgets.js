const fs = require('node:fs')
const path = require('node:path')
const {
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins')

/**
 * Puts the widget extension into the generated Xcode project, after RiceCal's.
 *
 * `ios/` is build output, so everything Xcode needs is made at prebuild time from
 * `widgets/ios`, the store and the drawings in `modules/kete-widgets/ios` that the app
 * compiles too, and the app's own fonts. Android needs none of this: its widgets are
 * ordinary library code inside the module.
 *
 * Files are copied on every prebuild. The target is made once, so a new Swift file
 * needs `expo prebuild --clean`.
 */
const TARGET = 'KeteWidgets'
const FONTS = [
  'KeteText-Regular.ttf',
  'KeteText-SemiBold.ttf',
  'KeteWide-SemiBold.ttf',
  'KeteNarrow-Medium.ttf',
  'KeteNarrow-SemiBold.ttf',
  'KetePlate-Bold.ttf',
  'KetePlate-Road.ttf',
  'KetePlate-Electric.ttf',
]
const LANGUAGES = ['en', 'ms', 'zh-Hans']
const PRIVACY = 'PrivacyInfo.xcprivacy'
const RESOURCES = [...FONTS, PRIVACY, ...LANGUAGES.map((l) => `${l}.lproj`)]
const GROUPS_KEY = 'com.apple.security.application-groups'

const appGroupFor = (bundleId) => `group.${bundleId}`
const widgetBundleId = (bundleId) => `${bundleId}.widgets`

module.exports = function withWidgets(config) {
  const bundleId = config.ios?.bundleIdentifier
  if (!bundleId) throw new Error('withWidgets: ios.bundleIdentifier is not set.')
  const appGroup = appGroupFor(bundleId)

  let next = withFiles(config, appGroup)
  next = withEntitlementsPlist(next, (cfg) => {
    cfg.modResults[GROUPS_KEY] = [...new Set([...(cfg.modResults[GROUPS_KEY] ?? []), appGroup])]
    return cfg
  })
  next = withInfoPlist(next, (cfg) => {
    cfg.modResults.KeteAppGroup = appGroup
    return cfg
  })
  return withTarget(next, bundleId)
}

function withFiles(config, appGroup) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest
      const target = path.join(platformProjectRoot, TARGET)
      fs.cpSync(path.join(projectRoot, 'widgets/ios'), target, { recursive: true })
      const shared = path.join(projectRoot, 'modules/kete-widgets/ios')
      fs.copyFileSync(
        path.join(shared, 'KeteWidgetStore.swift'),
        path.join(target, 'KeteWidgetStore.swift'),
      )
      fs.cpSync(path.join(shared, 'drawing'), target, { recursive: true })
      for (const font of FONTS) {
        fs.copyFileSync(path.join(projectRoot, 'assets/fonts', font), path.join(target, font))
      }
      fs.writeFileSync(path.join(target, 'Info.plist'), infoPlist(cfg, appGroup))
      fs.writeFileSync(
        path.join(target, `${TARGET}.entitlements`),
        plist(`  <key>${GROUPS_KEY}</key>\n${array([appGroup])}`),
      )
      fs.writeFileSync(path.join(target, PRIVACY), privacyManifest({ UserDefaults: '1C8F.1' }))
      return cfg
    },
  ])
}

function withTarget(config, bundleId) {
  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults
    // Prebuild without --clean runs over the project already there.
    if (project.pbxTargetByName(TARGET)) return cfg

    const sources = fs
      .readdirSync(path.join(cfg.modRequest.platformProjectRoot, TARGET))
      .filter((name) => name.endsWith('.swift'))
    const group = project.addPbxGroup([...sources, ...RESOURCES], TARGET, TARGET)
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup)

    const target = project.addTarget(TARGET, 'app_extension', TARGET, widgetBundleId(bundleId))
    const inTarget = (names) => names.map((name) => `${TARGET}/${name}`)
    project.addBuildPhase(inTarget(sources), 'PBXSourcesBuildPhase', 'Sources', target.uuid)
    project.addBuildPhase(inTarget(RESOURCES), 'PBXResourcesBuildPhase', 'Resources', target.uuid)
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid)

    // A language is copied as the folder it is. Xcode's own way, a variant group for
    // each .strings file, is a lot of project to generate for the same result.
    for (const file of Object.values(project.pbxFileReferenceSection())) {
      if (typeof file === 'object' && /\.lproj"?$/.test(file.path ?? '')) {
        file.lastKnownFileType = 'folder'
        delete file.explicitFileType
      }
    }

    const { buildConfigurationList } = project.pbxNativeTargetSection()[target.uuid]
    const list = project.pbxXCConfigurationList()[buildConfigurationList]
    for (const { value } of list.buildConfigurations) {
      Object.assign(project.pbxXCBuildConfigurationSection()[value].buildSettings, {
        PRODUCT_BUNDLE_IDENTIFIER: `"${widgetBundleId(bundleId)}"`,
        PRODUCT_NAME: `"${TARGET}"`,
        INFOPLIST_FILE: `"${TARGET}/Info.plist"`,
        // Left on, Xcode writes its own and the extension never reaches the gallery.
        GENERATE_INFOPLIST_FILE: 'NO',
        CODE_SIGN_ENTITLEMENTS: `"${TARGET}/${TARGET}.entitlements"`,
        CODE_SIGN_STYLE: 'Automatic',
        IPHONEOS_DEPLOYMENT_TARGET: '16.4',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        SKIP_INSTALL: 'YES',
        CURRENT_PROJECT_VERSION: '1',
        MARKETING_VERSION: cfg.version ?? '1.0.0',
      })
    }
    return cfg
  })
}

const array = (items) =>
  `  <array>\n${items.map((item) => `    <string>${item}</string>`).join('\n')}\n  </array>`

const plist = (body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${body}
</dict>
</plist>
`

function infoPlist(config, appGroup) {
  const strings = {
    CFBundleDevelopmentRegion: 'en',
    CFBundleDisplayName: config.name,
    CFBundleExecutable: '$(EXECUTABLE_NAME)',
    CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
    CFBundleInfoDictionaryVersion: '6.0',
    CFBundleName: '$(PRODUCT_NAME)',
    CFBundlePackageType: '$(PRODUCT_BUNDLE_PACKAGE_TYPE)',
    // Both have to match the app's, or App Store Connect refuses the upload.
    CFBundleShortVersionString: config.version ?? '1.0.0',
    CFBundleVersion: config.ios?.buildNumber ?? '1',
    KeteAppGroup: appGroup,
  }
  return plist(
    [
      ...Object.entries(strings).map(([k, v]) => `  <key>${k}</key>\n  <string>${v}</string>`),
      `  <key>CFBundleLocalizations</key>\n${array(LANGUAGES)}`,
      `  <key>UIAppFonts</key>\n${array(FONTS)}`,
      `  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>`,
    ].join('\n'),
  )
}

/** A privacy manifest for an extension that collects nothing: only which guarded APIs it uses, and why. */
const privacyManifest = (apis) =>
  plist(`  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
${Object.entries(apis)
  .map(
    ([api, reason]) => `    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategory${api}</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>${reason}</string>
      </array>
    </dict>`,
  )
  .join('\n')}
  </array>`)
module.exports.privacyManifest = privacyManifest

/** For `app.config.ts`: EAS signs the extension before the Xcode project exists. */
module.exports.easExtension = (bundleId) => ({
  targetName: TARGET,
  bundleIdentifier: widgetBundleId(bundleId),
  entitlements: { [GROUPS_KEY]: [appGroupFor(bundleId)] },
})

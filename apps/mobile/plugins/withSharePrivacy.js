const fs = require('node:fs')
const path = require('node:path')
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins')
const { privacyManifest } = require('./withWidgets')

/**
 * Gives expo-sharing's share extension the privacy manifest it comes without. It leaves
 * what was shared in the App Group for the app, which Apple wants a reason for.
 *
 * Listed before `expo-sharing` in app.json: the plugin listed last runs first, and the
 * extension has to be there already.
 */
const TARGET = 'expo-sharing-extension'
const FILE = 'PrivacyInfo.xcprivacy'
/** The App Group's own settings, and the dates of the files it left there, to clear old ones. */
const APIS = { UserDefaults: '1C8F.1', FileTimestamp: 'C617.1' }

module.exports = function withSharePrivacy(config) {
  const next = withDangerousMod(config, [
    'ios',
    (cfg) => {
      const folder = path.join(cfg.modRequest.platformProjectRoot, TARGET)
      fs.mkdirSync(folder, { recursive: true })
      fs.writeFileSync(path.join(folder, FILE), privacyManifest(APIS))
      return cfg
    },
  ])
  return withXcodeProject(next, (cfg) => {
    const project = cfg.modResults
    const target = project.findTargetKey(TARGET) ?? project.findTargetKey(`"${TARGET}"`)
    if (!target) throw new Error(`withSharePrivacy: there is no ${TARGET} target yet.`)
    const file = `${TARGET}/${FILE}`
    // Prebuild without --clean runs over the project already there.
    if (project.hasFile(file)) return cfg
    // By hand: `addResourceFile` finds a phase by its name, and finds the app's own.
    const { buildPhases } = project.pbxNativeTargetSection()[target]
    const phases = project.hash.project.objects.PBXResourcesBuildPhase
    const phase = buildPhases.map(({ value }) => phases[value]).find(Boolean)
    if (!phase) throw new Error(`withSharePrivacy: ${TARGET} has no resources.`)
    const { mainGroup } = project.getFirstProject().firstProject
    const added = project.addFile(file, mainGroup)
    added.uuid = project.generateUuid()
    added.target = target
    project.addToPbxBuildFileSection(added)
    phase.files.push({ value: added.uuid, comment: `${FILE} in Resources` })
    return cfg
  })
}

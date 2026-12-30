import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WIDGETS } from '@kete/shared'

// What a build does not check: a widget missing one of these is only found on a phone.
const app = join(__dirname, '../../../..')
const read = (path: string) => readFileSync(join(app, path), 'utf8')
const res = 'modules/kete-widgets/android/src/main/res'

/** The views a launcher agrees to make for another app. One more and no widget loads at all. */
const ALLOWED = ['FrameLayout', 'LinearLayout', 'RelativeLayout', 'ImageView', 'TextView']

test.each(['layout', 'layout-night'])('%s holds only what a widget may', (folder) => {
  const views = [...read(`${res}/${folder}/kete_widget.xml`).matchAll(/<([A-Z]\w+)/g)]
  expect(views.length).toBeGreaterThan(2)
  for (const [, view] of views) expect([...ALLOWED, 'Chronometer']).toContain(view)
})

test('day and night differ only in which picture is hidden', () => {
  const ids = (folder: string) =>
    [...read(`${res}/${folder}/kete_widget.xml`).matchAll(/@\+id\/(\w+)/g)].map((m) => m[1])
  expect(ids('layout-night')).toEqual(ids('layout'))
})

test.each(WIDGETS)('%s is in both galleries, in every language', (kind) => {
  const name = `${kind[0]?.toUpperCase()}${kind.slice(1)}`
  const info = read(`${res}/xml/kete_widget_${kind}.xml`)
  expect(info).toContain(`@drawable/kete_widget_${kind}_preview`)
  expect(
    ['drawable/%.xml', 'drawable-nodpi/%.webp'].some((path) =>
      existsSync(join(app, res, path.replace('%', `kete_widget_${kind}_preview`))),
    ),
  ).toBe(true)
  expect(read('modules/kete-widgets/android/src/main/AndroidManifest.xml')).toContain(
    `.${name}WidgetProvider`,
  )
  for (const folder of ['values', 'values-ms', 'values-zh'])
    for (const id of [`kete_widget_${kind}`, `kete_widget_${kind}_detail`])
      expect(read(`${res}/${folder}/strings.xml`)).toContain(`name="${id}"`)

  expect(read('widgets/ios/KeteWidgetBundle.swift')).toContain(`${name}Widget()`)
  const widget = read('widgets/ios/Widgets.swift')
    .split(/^struct /m)
    .find((part) => part.startsWith(`${name}Widget:`))
  const said = [...(widget ?? '').matchAll(/(?:DisplayName|description)\("([^"]+)"\)/g)]
  expect(said).toHaveLength(2)
  for (const language of ['en', 'ms', 'zh-Hans'])
    for (const [, words] of said)
      expect(read(`widgets/ios/${language}.lproj/Localizable.strings`)).toContain(`"${words}" = `)
})

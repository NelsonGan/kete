import { startOfDate, type Vehicle } from '@kete/shared'
import { defineTask } from 'expo-task-manager'
import { act } from 'react'
import { createRoot } from 'test-renderer'
import { chooseLanguage, i18next } from '@/i18n'
import { notifyAt } from '@/lib/notify'
import { fillMessage, saveFillContexts } from '../insights/fill'
import { FillAdviceNotice } from '../insights/Insights'
import '../reminders/prices'

jest.mock('expo-localization', () => ({ getLocales: () => [] }))
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: jest.fn(), set: jest.fn() }),
}))
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 'success', Failed: 'failed' },
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
jest.mock('expo-router', () => ({}))
jest.mock('@/lib/notify', () => ({ notifyAt: jest.fn(), notifyState: async () => 'allowed' }))
jest.mock('@/lib/errors', () => ({
  reportError: (error: Error) => {
    throw error
  },
}))
jest.mock('../reminders/choices', () => ({ getChoices: () => ({ prices: true }) }))
jest.mock('@/ui', () => ({ Notice: 'Notice' }))
jest.mock('@/data/api', () => ({ api: async () => ({ prices: mockPrices }) }))
jest.mock('@/data', () => ({
  useReference: () => ({ prices: mockPrices }),
  useSummary: () => ({ level: { leftMl: 6000 } }),
  useDriver: () => null,
  useQuota: () => ({ leftMl: 0, resetsOn: '2027-01-01', nextQuotaMl: 300000 }),
}))

const week = {
  date: '2026-12-24',
  ron95: 337,
  ron95_budi: 199,
  ron97: 370,
  diesel: 422,
  diesel_budi: 210,
  diesel_east: 422,
}
const mockPrices = [week, { ...week, date: '2027-01-01', ron95: 350 }]
const car = {
  id: 'v',
  tank_ml: 36000,
  grade: '95',
  region: 'peninsular',
  power: 'petrol',
} as Vehicle

const task = jest.mocked(defineTask).mock.calls[0]?.[1] as () => Promise<unknown>

afterEach(() => {
  jest.restoreAllMocks()
  chooseLanguage('en')
})

test('the evening alert explains why waiting saves money even when RON95 goes up', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(startOfDate('2026-12-31'))
  saveFillContexts([
    {
      vehicleId: car.id,
      region: car.region,
      grade: '95',
      roomMl: 30000,
      budiLeftMl: 0,
      resetsOn: '2027-01-01',
      nextQuotaMl: 300000,
    },
  ])
  await task()
  expect(notifyAt).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'Your quota resets tomorrow',
      body: 'Waiting saves about RM41.40 on a full tank',
    }),
  )
})

test('the general price alert still shows both prices without personal advice', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(startOfDate('2026-12-31'))
  saveFillContexts([])
  await task()
  expect(notifyAt).toHaveBeenLastCalledWith(
    expect.objectContaining({
      title: 'RON95 goes up 13 sen at midnight',
      body: 'From RM3.37 to RM3.50 a litre.',
    }),
  )
})

test.each([
  ['en', 'Your quota resets today', 'Your quota resets tomorrow', 'Your quota resets on 1 Jan'],
  [
    'ms',
    'Kuota bermula semula hari ini',
    'Kuota bermula semula esok',
    'Kuota bermula semula pada 1 Jan',
  ],
  ['zh', '配额今天重新计算', '配额明天重新计算', '配额1月1日重新计算'],
] as const)(
  'the %s quota notice handles today, tomorrow and a date',
  async (lang, today, tomorrow, date) => {
    chooseLanguage(lang)
    const reset = '2027-01-01'
    const message = fillMessage(
      i18next.t,
      { reset, from: reset, when: 'wait', bySen: 138, savesSen: 4140 },
      '95',
      reset,
    )
    expect(message.title).toBe(today)
    const now = jest.spyOn(Date, 'now')
    for (const [day, title] of [
      ['2026-12-31', tomorrow],
      ['2026-12-25', date],
    ] as const) {
      now.mockReturnValue(startOfDate(day))
      const root = createRoot()
      await act(async () => root.render(<FillAdviceNotice vehicle={car} />))
      const shown = root.container.queryAll((n) => n.type === 'Notice')[0]?.props.title
      await act(async () => root.unmount())
      expect(shown).toBe(title)
    }
  },
)

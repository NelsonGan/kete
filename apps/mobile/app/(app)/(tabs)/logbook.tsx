import {
  bestTank,
  type CostGroup,
  costWord,
  type Entry,
  entryOdometer,
  formatLitres,
  formatRm,
  groupOf,
  type MonthString,
  monthOf,
  type Vehicle,
  yearRange,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SectionList, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCurrentVehicle, useEntries, usePro, useSummary } from '@/data'
import { entriesCsv } from '@/features/logbook/csv'
import { EntryRow } from '@/features/logbook/EntryRow'
import { useWords } from '@/features/words'
import { monthName, today } from '@/lib/dates'
import { shareText } from '@/lib/share'
import { useTheme } from '@/theme'
import {
  BigTitle,
  Chip,
  ChipScroll,
  Column,
  Empty,
  Field,
  Plate,
  RoundButton,
  Screen,
  Text,
  useStatusBar,
} from '@/ui'

const GROUPS: readonly CostGroup[] = ['fuel', 'care', 'wash', 'toll', 'cover', 'other']

export default function Logbook() {
  const { t } = useTranslation()
  const router = useRouter()
  const [vehicle] = useCurrentVehicle()
  if (vehicle) return <Book key={vehicle.id} vehicle={vehicle} />
  return (
    <Screen tabs bar={<BigTitle>{t('tabs.logbook')}</BigTitle>}>
      <Empty icon="receipt-fill" title={t('logbook.empty')}>
        <Chip title={t('garage.addFirst')} onPress={() => router.push('/vehicle/add')} />
      </Empty>
    </Screen>
  )
}

function Book({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { scheme } = useTheme()
  useStatusBar(scheme === 'dark')
  const words = useWords()
  const pro = usePro()
  const entries = useEntries(vehicle.id)
  const summary = useSummary(vehicle)
  const [group, setGroup] = useState<CostGroup | null>(null)
  const [query, setQuery] = useState<string | null>(null)

  const year = +today().slice(0, 4)
  const { best, tanks } = useMemo(() => {
    const [from] = yearRange(year)
    const inYear = summary.tanks.filter((x) => x.at >= from)
    return {
      // A record means nothing until there is something to have beaten.
      best:
        inYear.filter((x) => !x.suspect).length >= 3 ? (bestTank(inYear)?.entryId ?? null) : null,
      tanks: new Map(summary.tanks.map((x) => [x.entryId, x])),
    }
  }, [summary.tanks, year])

  const sections = useMemo(() => {
    const typed = query?.trim().toLowerCase() ?? ''
    const shown = entries.filter((e) => {
      if (group && groupOf(e.kind) !== group) return false
      if (!typed) return true
      const { title, detail } = words.entry(e)
      const items =
        e.kind === 'care' ? e.detail.items.map((i) => words.job(i.id, i.name)).join(' ') : ''
      return `${title} ${detail ?? ''} ${items} ${e.note ?? ''} ${e.place_name ?? ''}`
        .toLowerCase()
        .includes(typed)
    })
    const months = new Map<MonthString, Entry[]>()
    for (const entry of shown) {
      const month = monthOf(entry.at)
      const list = months.get(month)
      if (list) list.push(entry)
      else months.set(month, [entry])
    }
    return [...months.entries()].map(([month, data]) => ({
      month,
      data,
      sen: data.reduce((sum, e) => sum + e.amount_sen, 0),
    }))
  }, [entries, group, query, words])

  const odometer = useMemo(
    () => entryOdometer(vehicle, summary.readings),
    [vehicle, summary.readings],
  )
  const used = useMemo(() => new Set(entries.map((e) => groupOf(e.kind))), [entries])
  const open = useCallback(
    (entry: Entry) => router.push({ pathname: '/entry/[id]', params: { id: entry.id } }),
    [router],
  )
  const noteFor = (entry: Entry): { note: string | null; tone: 'ink2' | 'ok' | 'yellow-text' } => {
    if (entry.kind === 'charge') {
      const energy = `${(entry.detail.energy_wh / 1000).toFixed(1)} kWh`
      // Without the name of a place, the row is already called "Home" or "Fast".
      return {
        note: entry.place_name ? `${energy}, ${t(`places.${entry.detail.place}`)}` : energy,
        tone: 'ink2',
      }
    }
    if (entry.kind !== 'fuel') return { note: null, tone: 'ink2' }
    const tank = tanks.get(entry.id)
    if (tank?.suspect === 'missed_fill') return { note: t('logbook.missing'), tone: 'yellow-text' }
    if (entry.id === best) return { note: t('logbook.bestTank'), tone: 'ok' }
    const litres = `${formatLitres(entry.detail.litres_ml)} L`
    return {
      note: tank && !tank.suspect ? `${litres}, ${tank.kmPerL.toFixed(1)} km/L` : litres,
      tone: 'ink2',
    }
  }
  const share = () => {
    if (!pro) {
      router.push('/settings/pro')
      return
    }
    const csv = entriesCsv(
      entries,
      new Map([[vehicle.id, vehicle]]),
      (e) => words.entry(e).title,
      (key) => t(`csv.${key}`),
    )
    void shareText(`${vehicle.plate.replace(/\s+/g, '-')}.csv`, csv, 'text/csv')
  }
  return (
    <View className="flex-1 bg-canvas">
      <Column className="px-[18px]">
        <View style={{ height: insets.top + 4 }} />
        <BigTitle
          end={
            <>
              <RoundButton
                icon={query === null ? 'magnifying-glass-bold' : 'x-bold'}
                label={query === null ? t('search') : t('close')}
                onPress={() => setQuery(query === null ? '' : null)}
              />
              {entries.length ? (
                <RoundButton icon="export-bold" label={t('logbook.export')} onPress={share} />
              ) : null}
            </>
          }
        >
          {t('tabs.logbook')}
        </BigTitle>
      </Column>
      <Column className="px-gutter pt-3 pb-3">
        {query === null ? (
          // Never hidden while one is chosen, or there is no way back to everything.
          used.size < 2 && group === null ? null : (
            <ChipScroll>
              <Chip
                title={t('logbook.everything')}
                on={group === null}
                onPress={() => setGroup(null)}
              />
              {GROUPS.filter((g) => used.has(g)).map((g) => (
                <Chip
                  key={g}
                  title={t(`groups.${costWord(g, vehicle)}`)}
                  on={group === g}
                  onPress={() => setGroup(g === group ? null : g)}
                />
              ))}
            </ChipScroll>
          )
        ) : (
          <Field
            autoFocus
            label={t('search')}
            placeholder={t('logbook.searchPlaceholder')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
        )}
      </Column>
      <SectionList
        className="flex-1"
        sections={sections}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={{
          paddingBottom: 118 + insets.bottom,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        initialNumToRender={12}
        renderSectionHeader={({ section }) => (
          <View
            className="flex-row items-end justify-between pt-3 pr-5 pb-1"
            style={{ paddingLeft: 88 }}
          >
            <Text variant="fact" accessibilityRole="header">
              {monthName(section.month)}
            </Text>
            <Text variant="label" tone="ink2">
              {formatRm(section.sen)}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const { note, tone } = noteFor(item)
          return (
            <EntryRow
              entry={item}
              km={odometer(item)}
              guessed={item.odo_km === null || item.odo_source === 'guess'}
              note={note}
              noteTone={tone}
              onPress={open}
            />
          )
        }}
        ListEmptyComponent={
          <View>
            <Empty
              icon="receipt-fill"
              title={entries.length ? t('logbook.noMatch') : t('logbook.empty')}
            />
            {entries.length ? null : (
              <View className="items-center">
                <Plate plate={vehicle.plate} ev={vehicle.ev_plate} />
              </View>
            )}
          </View>
        }
      />
    </View>
  )
}

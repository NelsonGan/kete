import {
  type CostGroup,
  costWord,
  type Entry,
  entryOdometer,
  fillUse,
  formatRm,
  groupOf,
  levelAfter,
  type MonthString,
  monthOf,
  type Vehicle,
  yearOf,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SectionList, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCurrentVehicle, useEntries, usePro, useSummary } from '@/data'
import { useNow } from '@/data/summary'
import { entriesCsv } from '@/features/logbook/csv'
import { EntryRow } from '@/features/logbook/EntryRow'
import { GroupCard } from '@/features/logbook/GroupCard'
import { useWords } from '@/features/words'
import { monthName, today } from '@/lib/dates'
import { proScreen } from '@/lib/pro'
import { shareText } from '@/lib/share'
import { useTheme } from '@/theme'
import {
  BigTitle,
  Chip,
  ChipScroll,
  Column,
  Empty,
  Field,
  GROUP_ICON,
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
  const now = useNow()
  const [picked, setPicked] = useState<CostGroup | null>(null)
  const [query, setQuery] = useState<string | null>(null)

  const used = useMemo(() => new Set(entries.map((e) => groupOf(e.kind))), [entries])
  // With one kind of entry there is nothing to choose, and it gets its own page anyway.
  const group = picked ?? (used.size === 1 ? ([...used][0] ?? null) : null)
  const year = +today().slice(0, 4)
  const use = useMemo(
    () => fillUse(vehicle, entries, summary, year),
    [vehicle, entries, summary, year],
  )
  const figures = useMemo(() => new Map(use.figures.map((f) => [f.entryId, f])), [use])
  /** Fills left out of the average, and what looks wrong with each. */
  const suspects = useMemo(
    () =>
      new Map(
        [...summary.tanks, ...summary.estimates].flatMap((x) =>
          x.suspect ? [[x.entryId, x.suspect]] : [],
        ),
      ),
    [summary.tanks, summary.estimates],
  )
  // Saved a minute ago still counts, so the clock is read again when the entries change.
  const spent = useMemo(
    () => (group ? yearOf(entries, group, Math.max(now, Date.now())) : null),
    [entries, group, now],
  )

  const typed = query?.trim().toLowerCase() ?? ''
  const sections = useMemo(() => {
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
  }, [entries, group, typed, words])

  const odometer = useMemo(
    () => entryOdometer(vehicle, summary.readings),
    [vehicle, summary.readings],
  )
  const groups = GROUPS.filter((g) => used.has(g) || g === picked)
  const open = useCallback(
    (entry: Entry) => router.push({ pathname: '/entry/[id]', params: { id: entry.id } }),
    [router],
  )
  const short = useMemo(() => new Set(summary.short), [summary.short])
  // Kept between renders, or each one would work out every row on screen again.
  const row = useCallback(
    ({ item }: { item: Entry }) => {
      /** Why a fill has no figure, where the driver can do something about it. */
      const noteFor = (entry: Entry): string | null => {
        // A plug-in hybrid goes by its petrol, so its charges are not missing anything.
        const counts = entry.kind === (vehicle.power === 'ev' ? 'charge' : 'fuel')
        if (!counts || figures.has(entry.id)) return null
        const suspect = suspects.get(entry.id)
        if (suspect)
          return t(suspect === 'missed_fill' ? 'logbook.missing' : 'logbook.checkOdometer')
        if (entry.kind === 'fuel' && levelAfter(entry) === null) return t('logbook.notFull')
        if (entry.odo_km === null || entry.odo_source === 'guess') return t('logbook.noOdometer')
        return short.has(entry.id) ? t('logbook.tooShort') : null
      }
      return (
        <EntryRow
          entry={item}
          km={odometer(item)}
          guessed={item.odo_km === null || item.odo_source === 'guess'}
          figure={figures.get(item.id) ?? null}
          unit={use.unit}
          note={noteFor(item)}
          warn={suspects.has(item.id)}
          fills={group === 'fuel'}
          onPress={open}
        />
      )
    },
    [vehicle.power, figures, suspects, short, odometer, use.unit, group, open, t],
  )
  const share = () => {
    if (!pro) {
      router.push(proScreen('logbook'))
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
      <Column className="gap-3 px-gutter pt-3 pb-3">
        {query === null ? null : (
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
        {/* Never hidden while one is chosen, or there is no way back to everything. */}
        {used.size < 2 && picked === null ? null : (
          <ChipScroll at={picked === null ? 0 : groups.indexOf(picked) + 1}>
            <Chip
              title={t('logbook.everything')}
              on={picked === null}
              onPress={() => setPicked(null)}
            />
            {groups.map((g) => (
              <Chip
                key={g}
                title={t(`groups.${costWord(g, vehicle)}`)}
                icon={g === 'fuel' && vehicle.power === 'ev' ? 'lightning-fill' : GROUP_ICON[g]}
                on={picked === g}
                onPress={() => setPicked(g === picked ? null : g)}
              />
            ))}
          </ChipScroll>
        )}
      </Column>
      <SectionList
        // Another filter is another list, and starts at its own top.
        key={group ?? 'all'}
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
        ListHeaderComponent={
          group && spent && query === null && sections.length ? (
            <View className="px-[18px] pb-1">
              <GroupCard group={group} vehicle={vehicle} use={use} year={spent} />
            </View>
          ) : undefined
        }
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
        renderItem={row}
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

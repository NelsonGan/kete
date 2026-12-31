import { FREE, FREE_WIDGETS, formatKm, GARAGE_SEATS, PRO, WIDGETS } from '@kete/shared'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { INK, useTheme, YELLOW } from '@/theme'
import { Card, Divider, Icon, Text } from '@/ui'

/** A few words, or whether it is there at all. */
type Cell = string | boolean
/** Wide enough for "10 a month" on one line. */
const COLUMN = 84

/**
 * What is free and what Pro adds, side by side. What everybody has comes first, so that
 * nobody has to wonder whether they are about to lose it.
 */
export function PlanTable() {
  const { t } = useTranslation()
  const { color } = useTheme()
  const rows: { title: string; free: Cell; pro: Cell }[] = [
    { title: t('pro.table.log'), free: true, pro: true },
    { title: t('pro.table.tools'), free: true, pro: true },
    {
      title: t('pro.table.scans'),
      free: t('pro.table.aMonth', { n: FREE.scansPerMonth }),
      pro: t('pro.table.unlimited'),
    },
    { title: t('pro.table.vehicles'), free: String(FREE.vehicles), pro: String(PRO.vehicles) },
    { title: t('pro.table.studio'), free: t('pro.table.preview'), pro: true },
    { title: t('pro.table.family'), free: false, pro: t('pro.table.people', { n: GARAGE_SEATS }) },
    {
      title: t('pro.table.widgets'),
      free: String(FREE_WIDGETS.length),
      pro: String(WIDGETS.length),
    },
    { title: t('pro.table.export'), free: false, pro: true },
  ]
  const spoken = (cell: Cell) =>
    typeof cell === 'string' ? cell : t(cell ? 'pro.table.yes' : 'pro.table.no')
  return (
    <View className="gap-2">
      <Card className="overflow-hidden p-0">
        {/* One band behind the whole column, and not a piece in every row. */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: 0,
            width: COLUMN + 8,
            backgroundColor: color['yellow-tint'],
          }}
        />
        <View className="flex-row items-center pr-1 pl-[18px]" accessible={false}>
          <View className="flex-1" />
          <Heading title={t('pro.table.free')} />
          <Heading title="Pro" sold />
        </View>
        {rows.map(({ title, free, pro }) => (
          <Fragment key={title}>
            <Divider />
            <View
              className="min-h-[52px] flex-row items-center py-2 pr-1 pl-[18px]"
              accessible
              accessibilityLabel={`${title}. ${t('pro.table.free')}: ${spoken(free)}. Pro: ${spoken(pro)}`}
            >
              <Text variant="small" style={{ flex: 1, paddingRight: 8 }}>
                {title}
              </Text>
              <Value of={free} />
              <Value of={pro} sold />
            </View>
          </Fragment>
        ))}
      </Card>
      <Text variant="caption" tone="ink3" center>
        {t('pro.table.fairUse', { n: formatKm(PRO.scansPerMonth) })}
      </Text>
    </View>
  )
}

function Heading({ title, sold }: { title: string; sold?: boolean }) {
  return (
    <View className="items-center justify-center" style={{ width: COLUMN, height: 48 }}>
      {sold ? (
        <View
          className="flex-row items-center gap-1 rounded-full px-2.5"
          style={{ height: 28, backgroundColor: YELLOW }}
        >
          <Icon name="crown-simple-fill" size={14} color={INK} />
          <Text variant="small" color={INK} maxFontSizeMultiplier={1.15}>
            {title}
          </Text>
        </View>
      ) : (
        <Text variant="small" tone="ink2" maxFontSizeMultiplier={1.15}>
          {title}
        </Text>
      )}
    </View>
  )
}

function Value({ of, sold }: { of: Cell; sold?: boolean }) {
  return (
    <View className="items-center justify-center px-1" style={{ width: COLUMN }}>
      {typeof of === 'string' ? (
        <Text
          variant={sold ? 'small' : 'caption'}
          tone={sold ? 'ink' : 'ink2'}
          center
          maxFontSizeMultiplier={1.15}
        >
          {of}
        </Text>
      ) : of ? (
        <Icon name="check-bold" size={18} tone={sold ? 'ink' : 'ink2'} />
      ) : (
        <Text variant="small" tone="ink3">
          –
        </Text>
      )}
    </View>
  )
}

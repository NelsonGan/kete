import {
  balanceAfter,
  formatRm,
  formatRmShort,
  loan,
  type RateKind,
  shareTicks,
} from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useReference } from '@/data'
import { PaidCard } from '@/features/log/Paid'
import { longDate } from '@/lib/dates'
import { joinPhrases } from '@/lib/phrases'
import { useTheme } from '@/theme'
import {
  Card,
  Chip,
  ChipScroll,
  Money,
  Notice,
  Row,
  Rows,
  Ruler,
  Screen,
  Section,
  Segmented,
  Text,
  Ticks,
  TopBar,
} from '@/ui'

export default function Loan() {
  const { t } = useTranslation()
  const { color } = useTheme()
  const { reference } = useReference()
  const rules = reference.loan
  const [price, setPrice] = useState(6_000_000)
  const [deposit, setDeposit] = useState<number | null>(null)
  const [kind, setKind] = useState<RateKind>('effective')
  const [rate, setRate] = useState(rules.typicalNew)
  const [years, setYears] = useState(7)
  const down = Math.min(
    price,
    deposit ?? Math.round((price * rules.minDepositPercent) / 100 / 100) * 100,
  )
  const result = loan({ priceSen: price, depositSen: down, rate, kind, months: years * 12 })
  const [paidFor = 0] = shareTicks([result.borrowedSen, result.interestSen], 60)
  const flat = result.flatRate.toFixed(2)
  const effective = result.effectiveRate.toFixed(2)
  const after = [1, 3, 5, 7].filter((y) => y < years)
  return (
    <Screen
      face="jalan"
      bar={<TopBar title={t('loan.title')} />}
      hero={
        <View className="gap-2 px-[22px] pt-3 pb-9">
          <View className="flex-row items-end gap-2">
            <View style={{ flexShrink: 1 }}>
              <Money sen={result.monthlySen} variant="hero" />
            </View>
          </View>
          <Text variant="label" tone="ink2">
            {t('loan.monthly')}
          </Text>
          <Ticks
            total={60}
            height={34}
            runs={[
              { count: paidFor, color: '#FFFFFF' },
              { count: 60 - paidFor, color: '#FFCB05' },
            ]}
          />
          <View className="flex-row justify-between pt-1">
            <Text variant="small">{`${t('loan.car')} ${formatRmShort(result.borrowedSen)}`}</Text>
            <Text variant="small">{`${t('loan.interest')} ${formatRm(result.interestSen)}`}</Text>
          </View>
        </View>
      }
    >
      <PaidCard
        title={t('loan.price')}
        value={price}
        onChange={setPrice}
        max={300_000}
        major={10_000}
        step={500}
      />
      <PaidCard
        title={joinPhrases(
          t('loan.deposit'),
          t('loan.depositPercent', { percent: price ? Math.round((down / price) * 100) : 0 }),
        )}
        value={down}
        onChange={setDeposit}
        max={Math.max(1_000, Math.round(price / 100))}
        major={2_000}
        step={100}
        usual={[10, 20, 30].map((p) => Math.round((price * p) / 100 / 100) * 100)}
      />
      <Card className="gap-3 pb-4">
        <View className="flex-row items-center justify-between">
          <Text variant="label">{t('loan.rate')}</Text>
          <Text variant="heading">{`${rate.toFixed(1)}%`}</Text>
        </View>
        <Segmented
          size="sm"
          value={kind}
          onChange={(next) => {
            // Keeps the loan the same and says it the other way, so nobody compares two different loans.
            setRate(next === 'flat' ? result.flatRate : result.effectiveRate)
            setKind(next)
          }}
          options={[
            { value: 'effective', title: t('loan.reducing') },
            { value: 'flat', title: t('loan.flat') },
          ]}
        />
        <Ruler
          label={t('loan.rate')}
          value={Math.round(rate * 10)}
          min={0}
          max={Math.max(150, Math.round(rate * 10))}
          onChange={(v) => setRate(v / 10)}
          format={(v) => `${v / 10}%`}
        />
      </Card>
      <Section title={t('loan.years')}>
        <ChipScroll>
          {Array.from({ length: rules.maxYears }, (_, i) => i + 1).map((y) => (
            <Chip key={y} title={String(y)} on={y === years} onPress={() => setYears(y)} />
          ))}
        </ChipScroll>
      </Section>
      <Notice
        icon="percent-fill"
        title={t(kind === 'flat' ? 'loan.really' : 'loan.same', { flat, effective })}
        detail={kind === 'flat' ? t('loan.flatEnds', { date: longDate(rules.flatEndsOn) }) : null}
      />
      <Card className="py-1">
        <Rows>
          <Row
            title={t('loan.borrowed')}
            end={<Text variant="label">{formatRm(result.borrowedSen)}</Text>}
          />
          <Row
            title={t('loan.interest')}
            end={<Text variant="label">{formatRm(result.interestSen)}</Text>}
          />
          <Row
            title={t('loan.total')}
            end={<Text variant="label">{formatRm(result.totalSen + down)}</Text>}
          />
        </Rows>
      </Card>
      {after.length ? (
        <Section title={t('loan.settle')}>
          <Card className="gap-1 py-2">
            {after.map((y) => {
              const owed = balanceAfter(result, y * 12)
              return (
                <View key={y} className="gap-1.5 py-2">
                  <View className="flex-row justify-between">
                    <Text variant="support" tone="ink2">
                      {t('loan.after', { years: t('loan.yearsCount', { count: y }) })}
                    </Text>
                    <Text variant="small">{formatRm(owed)}</Text>
                  </View>
                  <Ticks
                    total={50}
                    height={16}
                    runs={[
                      {
                        count: Math.max(1, Math.round((owed / result.borrowedSen) * 50)),
                        color: color.tick,
                      },
                    ]}
                  />
                </View>
              )
            })}
          </Card>
        </Section>
      ) : null}
      <Text variant="caption" tone="ink3" center>
        {t('loan.estimate')}
      </Text>
    </Screen>
  )
}

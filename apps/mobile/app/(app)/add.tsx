import type { CostGroup, Vehicle } from '@kete/shared'
import { formatRmShort, isCharge, isFill, parseSpoken } from '@kete/shared'
import { useRouter } from 'expo-router'
import { type ComponentRef, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCurrentVehicle, useEntries, useSummary } from '@/data'
import { useMarkDone } from '@/features/care/useMarkDone'
import { draftFromSpoken, FORM, leaveDraft } from '@/features/log/draft'
import { useSpeech } from '@/features/log/useSpeech'
import { useWords } from '@/features/words'
import { fonts, groupTile, useTheme } from '@/theme'
import {
  Chip,
  ChipWrap,
  Column,
  Icon,
  type IconName,
  Notice,
  Press,
  RoundButton,
  Text,
  useStatusBar,
} from '@/ui'

export default function QuickAdd() {
  const [vehicle] = useCurrentVehicle()
  return vehicle ? <Choices vehicle={vehicle} /> : null
}

/** The four things logged most, and the rest one line below. They follow the vehicle. */
function Choices({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { color, scheme } = useTheme()
  useStatusBar(scheme === 'dark')
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  // Only while typing: opened on a short phone, it starts from the top.
  const toEnd = () => {
    if (TextInput.State.currentlyFocusedInput()) scroll.current?.scrollToEnd({ animated: false })
  }
  const entries = useEntries(vehicle.id)
  const summary = useSummary(vehicle)
  const markDone = useMarkDone()
  const words = useWords()
  const ev = vehicle.power === 'ev'
  const last = ev ? entries.find(isCharge) : entries.find(isFill)
  const chain = summary.care.some((c) => c.reminder.item === 'chain_lube')
  const go = (
    path:
      | '/log/fuel'
      | '/log/charge'
      | '/log/wash'
      | '/log/care'
      | '/log/toll'
      | '/log/other'
      | '/log/odometer'
      | '/log/cover'
      | '/log/work'
      | '/scan',
  ) => router.replace({ pathname: path, params: { vehicle: vehicle.id } })
  const detail = last
    ? t('quick.likeLast', { amount: formatRmShort(last.amount_sen) })
    : ev
      ? t('quick.chargeDetail')
      : t(`grades.${vehicle.grade ?? '95'}`)
  return (
    <View className="flex-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('close')}
        onPress={() => router.back()}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: scheme === 'dark' ? 'rgba(13,15,18,0.93)' : 'rgba(237,239,242,0.94)',
        }}
      />
      <KeyboardAvoidingView
        behavior="padding"
        pointerEvents="box-none"
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        {/* Shorter than its content once the keyboard is up, so it scrolls under the clock
            and not over it. What is being typed is at the end. */}
        <ScrollView
          ref={scroll}
          onLayout={toEnd}
          onContentSizeChange={toEnd}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
          style={{ flexGrow: 0, flexShrink: 1, marginTop: insets.top }}
          contentContainerStyle={{ paddingBottom: Math.max(14, insets.bottom - 6) }}
        >
          {/* The gaps between the choices close it too, like the rest of the page behind. */}
          <Pressable accessible={false} onPress={() => router.back()}>
            <Column className="gap-3 px-4">
              <Text
                variant="title"
                accessibilityRole="header"
                style={{ paddingHorizontal: 4, paddingBottom: 4 }}
              >
                {t('quick.title')}
              </Text>
              <View className="flex-row gap-3">
                {ev ? (
                  <Choice
                    group="fuel"
                    icon="lightning-fill"
                    title={t('quick.charge')}
                    detail={detail}
                    onPress={() => go('/log/charge')}
                  />
                ) : (
                  <Choice
                    group="fuel"
                    title={t('quick.fill')}
                    detail={detail}
                    onPress={() => go('/log/fuel')}
                  />
                )}
                {chain ? (
                  <Choice
                    group="other"
                    icon="link-bold"
                    title={t('quick.chain')}
                    detail={t('quick.chainDetail')}
                    onPress={() => {
                      router.back()
                      markDone(vehicle, 'chain_lube')
                    }}
                  />
                ) : (
                  <Choice
                    group="toll"
                    title={t('quick.toll')}
                    detail={t('quick.tollDetail')}
                    onPress={() => go('/log/toll')}
                  />
                )}
              </View>
              <View className="flex-row gap-3">
                <Choice
                  group="care"
                  title={t('quick.care')}
                  detail={t('quick.careDetail')}
                  onPress={() => go('/log/care')}
                />
                <Choice
                  group={null}
                  icon="gauge-fill"
                  title={t('log.odometerTitle')}
                  detail={words.odometer(vehicle, summary) ?? t('dash.never')}
                  onPress={() => go('/log/odometer')}
                />
              </View>
              <ChipWrap>
                {vehicle.power === 'phev' ? (
                  <Chip
                    title={t('quick.charge')}
                    icon="lightning-fill"
                    onPress={() => go('/log/charge')}
                  />
                ) : null}
                {chain ? (
                  <Chip
                    title={t('groups.toll')}
                    icon="road-horizon-fill"
                    onPress={() => go('/log/toll')}
                  />
                ) : null}
                <Chip title={t('quick.wash')} icon="drop-fill" onPress={() => go('/log/wash')} />
                <Chip
                  title={t('park.here')}
                  icon="map-pin-fill"
                  onPress={() => router.replace('/park')}
                />
                <Chip
                  title={t('kinds.cover')}
                  icon="shield-check-fill"
                  onPress={() => go('/log/cover')}
                />
                <Chip
                  title={t('kinds.work')}
                  icon="briefcase-fill"
                  onPress={() => go('/log/work')}
                />
                <Chip title={t('groups.other')} icon="tag-fill" onPress={() => go('/log/other')} />
              </ChipWrap>
              <SayIt onScan={() => go('/scan')} vehicle={vehicle} />
              <View className="flex-row justify-end pt-1">
                <Press
                  onPress={() => router.back()}
                  accessibilityLabel={t('close')}
                  className="h-[66px] w-[66px] items-center justify-center rounded-full"
                  style={{ backgroundColor: color.cta }}
                >
                  <Icon name="x-bold" size={26} color={color['on-cta']} />
                </Press>
              </View>
            </Column>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

function Choice({
  group,
  icon,
  title,
  detail,
  onPress,
}: {
  /** Null for something that costs nothing. */
  group: CostGroup | null
  icon?: IconName
  title: string
  detail: string
  onPress: () => void
}) {
  const { color } = useTheme()
  const look = group ? groupTile[group] : { background: color.cta, ink: color['on-cta'] }
  const icons: Record<CostGroup, IconName> = {
    fuel: 'gas-pump-fill',
    wash: 'drop-fill',
    care: 'wrench-fill',
    toll: 'road-horizon-fill',
    cover: 'shield-check-fill',
    other: 'tag-fill',
  }
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={`${title}. ${detail}`}
      className="min-h-[136px] flex-1 justify-between gap-2 rounded-[30px] p-[18px]"
      style={{ backgroundColor: look.background }}
    >
      <Icon name={icon ?? icons[group ?? 'other']} size={34} color={look.ink} />
      <View className="gap-0.5">
        <Text variant="heading" color={look.ink} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="support" color={look.ink} numberOfLines={2}>
          {detail}
        </Text>
      </View>
    </Press>
  )
}

/** Type it or say it. What it makes of the sentence opens the ordinary form, filled in. */
function SayIt({ onScan, vehicle }: { onScan: () => void; vehicle: Vehicle }): ReactNode {
  const { t } = useTranslation()
  const router = useRouter()
  const { color, scheme } = useTheme()
  const [words, setWords] = useState('')
  // Said here and not in a toast, which would be behind this screen.
  const [problem, setProblem] = useState<string | null>(null)
  const understand = (text: string) => {
    const said = parseSpoken(text)
    if (!said) {
      setProblem(t('quick.notUnderstood'))
      return
    }
    // "Full tank" said beside an EV means the battery.
    const draft = { ...draftFromSpoken(said), vehicle_id: vehicle.id }
    const kind =
      draft.kind === 'fuel' && vehicle.power === 'ev' ? 'charge' : (draft.kind ?? 'other')
    leaveDraft({ ...draft, kind })
    router.replace(FORM[kind] as '/log/fuel')
  }
  const speech = useSpeech(
    (text, final) => {
      setWords(text)
      if (final) understand(text)
    },
    () => setProblem(t('somethingWrong')),
  )
  const speak = async () => {
    setProblem(null)
    if (speech.listening) speech.stop()
    else if (!(await speech.start())) setProblem(t('quick.noMic'))
  }
  return (
    // Beside the field is still the field: a finger that misses it does not close the menu.
    <View className="gap-3" onStartShouldSetResponder={() => true}>
      {problem ? <Notice look="warn" icon="warning-fill" title={problem} /> : null}
      <View
        className="flex-row items-center gap-2 rounded-full py-2 pr-2 pl-5"
        style={{ backgroundColor: color.card }}
      >
        <TextInput
          value={words}
          onChangeText={(text) => {
            setWords(text)
            setProblem(null)
          }}
          placeholder={speech.listening ? t('quick.listening') : t('quick.say')}
          accessibilityLabel={t('quick.say')}
          placeholderTextColor={color.ink3}
          selectionColor={color.ink}
          cursorColor={color.ink}
          keyboardAppearance={scheme}
          returnKeyType="go"
          submitBehavior="submit"
          onSubmitEditing={() => words.trim() && understand(words)}
          maxFontSizeMultiplier={1.2}
          style={{
            flex: 1,
            minHeight: 46,
            padding: 0,
            fontFamily: fonts.text,
            fontSize: 16,
            color: color.ink,
          }}
        />
        <RoundButton
          look="quiet"
          icon="camera-fill"
          label={t('quick.scan')}
          onPress={onScan}
          size={46}
        />
        <RoundButton
          look={speech.listening ? 'yellow' : 'quiet'}
          icon="microphone-fill"
          label={t('quick.speak')}
          onPress={() => void speak()}
          size={46}
        />
      </View>
    </View>
  )
}

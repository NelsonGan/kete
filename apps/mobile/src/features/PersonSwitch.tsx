import type { Person } from '@kete/shared'
import { View } from 'react-native'
import { useTheme } from '@/theme'
import { Avatar, Press, Text } from '@/ui'

/** Whose figures these are, when more than one person has any. */
export function PersonSwitch({
  people,
  value,
  onChange,
}: {
  people: Person[]
  value: string
  onChange: (id: string) => void
}) {
  const { color } = useTheme()
  if (people.length < 2) return null
  return (
    <View className="flex-row flex-wrap gap-2">
      {people.map((person, i) => {
        const on = person.id === value
        return (
          <Press
            key={person.id}
            feel="tick"
            onPress={() => onChange(person.id)}
            accessibilityState={{ selected: on }}
            accessibilityLabel={person.name}
            className="h-11 flex-row items-center gap-2 rounded-full pr-4 pl-1.5"
            style={{ backgroundColor: on ? color.cta : color.card }}
          >
            <Avatar name={person.name} index={i} size={32} />
            <Text variant="small" color={on ? color['on-cta'] : color.ink}>
              {person.name}
            </Text>
          </Press>
        )
      })}
    </View>
  )
}

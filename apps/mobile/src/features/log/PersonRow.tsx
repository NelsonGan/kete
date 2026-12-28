import type { Person } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Avatar, Card, Icon, Row, Rows, Sheet } from '@/ui'

/** Whose MyKad was used, since the quota belongs to a person and not to the car. */
export function PersonRow({
  people,
  value,
  onChange,
  title,
  nobody,
}: {
  people: Person[]
  value: Person | null
  onChange: (person: Person | null) => void
  title?: string
  /** Words for choosing nobody. Null when it has to be somebody. */
  nobody?: string | null
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const none = nobody === undefined ? t('log.noSubsidy') : nobody
  const indexOf = (p: Person) => people.findIndex((x) => x.id === p.id)
  return (
    <>
      <Row
        start={
          value ? (
            <Avatar name={value.name} index={indexOf(value)} />
          ) : (
            <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
              <Icon name="identification-card-fill" size={21} />
            </View>
          )
        }
        title={value?.name ?? none ?? t('optional')}
        detail={title ?? t('log.mykad')}
        chevron
        onPress={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={title ?? t('log.mykad')}>
        <Card className="py-1">
          <Rows>
            {people.map((person, i) => (
              <Row
                key={person.id}
                start={<Avatar name={person.name} index={i} />}
                title={person.name}
                end={value?.id === person.id ? <Icon name="check-circle-fill" size={24} /> : null}
                onPress={() => {
                  onChange(person)
                  setOpen(false)
                }}
              />
            ))}
            {none === null ? null : (
              <Row
                start={
                  <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
                    <Icon name="x-bold" size={19} />
                  </View>
                }
                title={none}
                end={value === null ? <Icon name="check-circle-fill" size={24} /> : null}
                onPress={() => {
                  onChange(null)
                  setOpen(false)
                }}
              />
            )}
          </Rows>
        </Card>
      </Sheet>
    </>
  )
}

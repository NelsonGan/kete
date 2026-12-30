import { newId, type Person } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useActions, useOwnGarage, usePeople, useSession } from '@/data'
import { Avatar, Button, Card, Field, Row, Rows, Screen, Sheet, Text, Toggle, TopBar } from '@/ui'

export default function Drivers() {
  const { t } = useTranslation()
  const garage = useOwnGarage()
  const { user } = useSession()
  const people = usePeople()
  const { write, saveDriver } = useActions()
  const [editing, setEditing] = useState<Person | null>(null)
  const isNew = editing !== null && !people.some((p) => p.id === editing.id)
  const add = () =>
    garage &&
    setEditing({
      id: newId(),
      garage_id: garage.id,
      user_id: null,
      name: '',
      budi: true,
      quota_ml: null,
      balance_ml: null,
      balance_at: null,
      sort: people.length,
    })
  const save = () => {
    if (!editing?.name.trim()) return
    const next = { ...editing, name: editing.name.trim() }
    const was = people.find((p) => p.id === editing.id)
    if (!was) write({ table: 'person', put: next })
    else
      saveDriver(was, {
        ...(next.name === was.name ? {} : { name: next.name }),
        ...(next.budi === was.budi ? {} : { budi: next.budi }),
      })
    setEditing(null)
  }
  return (
    <Screen
      bar={<TopBar title={t('drivers.title')} />}
      footer={
        garage ? <Button title={t('drivers.add')} icon="plus-bold" onPress={add} /> : undefined
      }
    >
      <Text tone="ink2" style={{ paddingHorizontal: 4 }}>
        {t('drivers.detail')}
      </Text>
      <Card className="py-1">
        <Rows>
          {people.map((person, i) => (
            <Row
              key={person.id}
              start={<Avatar name={person.name} index={i} size={44} />}
              title={person.name}
              detail={
                person.user_id === user?.id ? t('drivers.you') : person.budi ? 'BUDI95' : null
              }
              chevron
              onPress={() => setEditing(person)}
            />
          ))}
        </Rows>
      </Card>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={t(isNew ? 'drivers.add' : 'edit')}
        footer={<Button title={t('save')} disabled={!editing?.name.trim()} onPress={save} />}
      >
        {editing ? (
          <>
            <Field
              label={t('drivers.name')}
              value={editing.name}
              onChangeText={(name) => setEditing({ ...editing, name })}
              maxLength={60}
              autoFocus={isNew}
              returnKeyType="done"
            />
            <Card className="py-1">
              <Row
                title={t('drivers.budi')}
                detail={t('drivers.budiDetail')}
                end={
                  <Toggle
                    label={t('drivers.budi')}
                    on={editing.budi}
                    onChange={(budi) => setEditing({ ...editing, budi })}
                  />
                }
              />
            </Card>
            {!isNew && editing.user_id === null ? (
              <Button
                look="quiet"
                size="md"
                title={t('drivers.remove', { name: editing.name })}
                onPress={() => {
                  write({ table: 'person', del: { id: editing.id, garage_id: editing.garage_id } })
                  setEditing(null)
                }}
              />
            ) : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  )
}

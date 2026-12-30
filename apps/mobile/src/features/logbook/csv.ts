import { clockOf, dateOf, type Entry, figuresOf, tripClaim, type Vehicle } from '@kete/shared'

const cell = (value: string | number | null | undefined): string => {
  let text = String(value ?? '')
  // A leading =, +, - or @ is run as a formula by a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text) && typeof value !== 'number') text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** The columns, in order. Their names are in the copy under `csv`. */
const COLUMNS = [
  'date',
  'time',
  'plate',
  'type',
  'what',
  'amount',
  'litres',
  'energy',
  'odometer',
  'guessed',
  'place',
  'note',
  'workKm',
  'workClaim',
  'kmPerL',
  'kmPerKwh',
  'estimated',
] as const

type CsvWord = (typeof COLUMNS)[number] | 'yes'

/** Every entry as rows a spreadsheet can add up, oldest first. */
export function entriesCsv(
  entries: readonly Entry[],
  vehicles: ReadonlyMap<string, Vehicle>,
  nameOf: (entry: Entry) => string,
  word: (key: CsvWord) => string,
): string {
  const garage = new Map<string, Entry[]>()
  for (const entry of entries) {
    const own = garage.get(entry.vehicle_id)
    if (own) own.push(entry)
    else garage.set(entry.vehicle_id, [entry])
  }
  const figures = new Map(
    [...garage].flatMap(([id, own]) => {
      const vehicle = vehicles.get(id)
      return vehicle ? figuresOf(vehicle, own).map((f) => [f.entryId, f] as const) : []
    }),
  )
  const rows = [...entries]
    .sort((a, b) => a.at - b.at)
    .map((e) => {
      const { hour, minute } = clockOf(e.at)
      const figure = figures.get(e.id)
      const far = figure?.value.toFixed(1)
      return [
        dateOf(e.at),
        `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        vehicles.get(e.vehicle_id)?.plate,
        e.kind,
        nameOf(e),
        (e.amount_sen / 100).toFixed(2),
        e.kind === 'fuel' ? (e.detail.litres_ml / 1000).toFixed(2) : '',
        e.kind === 'charge' ? (e.detail.energy_wh / 1000).toFixed(2) : '',
        e.odo_km,
        e.odo_source === 'guess' ? word('yes') : '',
        e.place_name,
        e.note,
        e.kind === 'work' ? e.detail.km : '',
        e.kind === 'work' ? (tripClaim(e).totalSen / 100).toFixed(2) : '',
        e.kind === 'fuel' ? far : '',
        e.kind === 'charge' ? far : '',
        figure?.estimated ? word('yes') : '',
      ]
        .map(cell)
        .join(',')
    })
  // The mark at the front tells Excel it is UTF-8.
  return `\uFEFF${[COLUMNS.map((key) => cell(word(key))).join(','), ...rows].join('\r\n')}\r\n`
}

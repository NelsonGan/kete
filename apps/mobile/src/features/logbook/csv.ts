import { clockOf, dateOf, type Entry, tripClaim, type Vehicle } from '@kete/shared'

const cell = (value: string | number | null | undefined): string => {
  let text = String(value ?? '')
  // A leading =, +, - or @ is run as a formula by a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text) && typeof value !== 'number') text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const HEAD = [
  'Date',
  'Time',
  'Plate',
  'Type',
  'What',
  'RM',
  'Litres',
  'kWh',
  'Odometer km',
  'Odometer guessed',
  'Place',
  'Note',
  'Work km',
  'Work claim RM',
]

/** Every entry as rows a spreadsheet can add up, oldest first. */
export function entriesCsv(
  entries: readonly Entry[],
  vehicles: ReadonlyMap<string, Vehicle>,
  nameOf: (entry: Entry) => string,
): string {
  const rows = [...entries]
    .sort((a, b) => a.at - b.at)
    .map((e) => {
      const { hour, minute } = clockOf(e.at)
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
        e.odo_source === 'guess' ? 'yes' : '',
        e.place_name,
        e.note,
        e.kind === 'work' ? e.detail.km : '',
        e.kind === 'work' ? (tripClaim(e).totalSen / 100).toFixed(2) : '',
      ]
        .map(cell)
        .join(',')
    })
  // The mark at the front tells Excel it is UTF-8.
  return `\uFEFF${[HEAD.join(','), ...rows].join('\r\n')}\r\n`
}

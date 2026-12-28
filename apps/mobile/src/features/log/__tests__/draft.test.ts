import { type DocumentType, EMPTY_SCAN } from '@kete/shared'
import { draftFromScan, formFor } from '../draft'

const opens = (document_type: DocumentType | null, insurer: string | null = null) => {
  const draft = draftFromScan(
    { ...EMPTY_SCAN, kind: 'document', document_type, insurer, until: '2027-03-08' },
    'file:///photo.jpg',
  )
  return [formFor(draft), draft.paper ?? draft.cover_type, draft.until, draft.photo]
}

test('only insurance and road tax are renewals', () => {
  const rest = ['2027-03-08', 'file:///photo.jpg']
  expect(opens('insurance')).toEqual(['/log/cover', 'insurance', ...rest])
  expect(opens(null, 'Etiqa')).toEqual(['/log/cover', 'insurance', ...rest])
  expect(opens('road_tax', 'Etiqa')).toEqual(['/log/cover', 'road_tax', ...rest])
  for (const type of ['licence', 'grant', 'warranty'] as const) {
    expect(opens(type, 'Etiqa')).toEqual(['/glovebox/new', type, ...rest])
  }
  expect(opens(null)).toEqual(['/glovebox/new', 'other', ...rest])
})

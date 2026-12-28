import { claimHtml, historyHtml } from '../html'

test('what a workshop is called cannot become markup', () => {
  const html = historyHtml({
    plate: 'VJY 4827',
    vehicle: 'Perodua Myvi 2023',
    facts: [['Odometer', '62,044 km']],
    services: [
      {
        date: '14 July 2026',
        km: '50,118 km',
        what: 'Engine oil',
        where: '<img src=x onerror=1> & Sons',
      },
    ],
    heads: { date: 'Date', km: 'Odometer', what: 'Done', where: 'Where' },
    foot: 'Recorded by its owner in Kete.',
  })
  expect(html).toContain('VJY 4827')
  expect(html).not.toContain('<img')
  expect(html).toContain('&#38; Sons')
})

test('a claim lists every trip with its total, and the purpose cannot become markup', () => {
  const html = claimHtml({
    plate: 'VJY 4827',
    title: 'Mileage claim, December 2026',
    facts: [['Total', 'RM38.20']],
    heads: ['Date', 'Trip', 'km', 'RM a km', 'Toll', 'Total'],
    rows: [{ cells: ['3 Dec', 'Bangsar', '42', '0.80', '4.60', '38.20'], under: '<b>Audit</b>' }],
    total: ['Total', 'RM38.20'],
    sign: ['Claimed by', 'Approved by'],
  })
  expect(html).toContain('Bangsar<br><span>&#60;b&#62;Audit')
  expect(html).toContain('colspan="5"')
})

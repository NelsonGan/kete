import { AppState } from 'react-native'
import { soon } from '../publish'

let leave: (state: string) => void = () => {}
const remove = jest.fn()
beforeEach(() => {
  jest.useFakeTimers()
  remove.mockClear()
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    leave = listener as typeof leave
    return { remove } as never
  })
})
afterEach(() => jest.useRealTimers())

test('waits for things to stop changing', () => {
  const publish = jest.fn()
  soon(publish)
  jest.advanceTimersByTime(2_900)
  expect(publish).not.toHaveBeenCalled()
  jest.advanceTimersByTime(200)
  expect(publish).toHaveBeenCalledTimes(1)
  expect(remove).toHaveBeenCalled()
})

test('leaving the app does not wait, and does not publish twice', () => {
  const publish = jest.fn()
  soon(publish)
  leave('active')
  expect(publish).not.toHaveBeenCalled()
  leave('background')
  jest.advanceTimersByTime(10_000)
  expect(publish).toHaveBeenCalledTimes(1)
})

test('something newer stops the one before it', () => {
  const publish = jest.fn()
  soon(publish)()
  jest.advanceTimersByTime(10_000)
  expect(publish).not.toHaveBeenCalled()
  expect(remove).toHaveBeenCalled()
})

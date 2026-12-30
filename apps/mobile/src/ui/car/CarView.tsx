import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  cancelAnimation,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { reportError } from '@/lib/errors'
import type { Plate } from './plate'
import { create, type Model } from './renderer'

/** Long enough without moving to say it has stopped. */
const REST = 200

type Props = {
  model: Model
  paint: string
  /** Worn front and back. */
  plate?: Plate | null
  style?: StyleProp<ViewStyle>
  /** The first frame is on screen, so whatever stood in for it can go. */
  onReady?: () => void
  /** Where it starts, and where it comes to rest, in degrees. */
  turn?: number
  onTurn?: (degrees: number) => void
}
export function CarView({ model, paint, plate, style, onReady, turn: from = 0, onTurn }: Props) {
  const [gl, setGL] = useState<ExpoWebGLRenderingContext>()
  const renderer = useRef<ReturnType<typeof create> | null>(null)
  const yaw = useSharedValue((from * Math.PI) / 180)
  const start = useSharedValue(0)
  const width = useSharedValue(300)
  const reduced = useReducedMotion()
  const render = useCallback(
    (angle: number) => {
      if (!gl || !renderer.current) return
      // A resize gives the view a new buffer and leaves the old one selected, so
      // every frame says which it is for.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      renderer.current.draw({
        yaw: angle,
        pitch: 0,
        paint,
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        shadow: true,
      })
      gl.endFrameEXP()
      // Waits for the frame. Without it a slow phone queues every angle of a drag
      // and shows them long after the finger has stopped.
      gl.getError()
    },
    [gl, paint],
  )
  useEffect(() => {
    if (!gl) return
    let car: ReturnType<typeof create>
    try {
      car = create(gl, model)
    } catch (error) {
      // The phone took the context back. The still picture stays where it is.
      reportError(error, { where: 'car view' })
      return
    }
    renderer.current = car
    return () => {
      renderer.current = null
      car.dispose()
    }
  }, [gl, model])
  const text = plate?.text ?? ''
  const ev = plate?.ev ?? false
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new car is undressed.
  useEffect(() => {
    renderer.current?.wear(text ? { text, ev } : null)
    if (renderer.current) render(yaw.value)
  }, [text, ev, gl, model])
  useEffect(() => {
    if (!gl || !renderer.current) return
    render(yaw.value)
    // One frame later it has reached the screen.
    const frame = requestAnimationFrame(() => onReady?.())
    return () => cancelAnimationFrame(frame)
  }, [gl, render, yaw, onReady])
  // Only the newest angle is drawn. The ones passed on the way are skipped.
  const latest = useRef({ angle: 0, asked: false, render, onTurn })
  latest.current.render = render
  latest.current.onTurn = onTurn
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(rest.current), [])
  const turn = useCallback((angle: number) => {
    const now = latest.current
    now.angle = angle
    clearTimeout(rest.current)
    if (now.onTurn) rest.current = setTimeout(() => now.onTurn?.((now.angle * 180) / Math.PI), REST)
    if (now.asked) return
    now.asked = true
    requestAnimationFrame(() => {
      now.asked = false
      now.render(now.angle)
    })
  }, [])
  useAnimatedReaction(
    () => yaw.value,
    (next, prev) => {
      if (prev !== null && next !== prev) scheduleOnRN(turn, next)
    },
  )
  const pan = Gesture.Pan()
    .activeOffsetX([-5, 5])
    .failOffsetY([-12, 12])
    .onStart(() => {
      cancelAnimation(yaw)
      start.value = yaw.value
    })
    .onUpdate((event) => {
      yaw.value = start.value - (event.translationX * Math.PI) / width.value
    })
    .onEnd((event) => {
      if (!reduced)
        yaw.value = withDecay({
          velocity: (-event.velocityX * Math.PI) / width.value,
          deceleration: 0.989,
        })
    })
  const tap = Gesture.Tap().onEnd((_, ok) => {
    if (!ok) return
    const side = Math.round(yaw.value / (2 * Math.PI)) * 2 * Math.PI
    yaw.value = reduced ? side : withTiming(side, { duration: 280 })
  })
  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <GLView
        style={style}
        msaaSamples={4}
        onContextCreate={setGL}
        onLayout={(event: LayoutChangeEvent) => {
          width.value = Math.max(1, event.nativeEvent.layout.width)
          render(yaw.value)
        }}
      />
    </GestureDetector>
  )
}

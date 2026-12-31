import type { Custom } from '@kete/shared'
import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { reportError } from '@/lib/errors'
import * as shop from './custom'
import type { Plate } from './plate'
import { create, type Model } from './renderer'

/** A place to look at it from. Angles in degrees. */
export interface Shot {
  turn: number
  /** From above. */
  pitch?: number
  /** Nearer than whole, with this place on the vehicle, in mm, in the middle. */
  zoom?: number
  at?: readonly [number, number, number]
}
const RAD = Math.PI / 180
const MOVE = { duration: 620, easing: Easing.inOut(Easing.cubic) }

/** Long enough without moving to say it has stopped. */
const REST = 200

type Props = {
  model: Model
  paint: string
  custom?: Custom | null
  /** Worn front and back. */
  plate?: Plate | null
  style?: StyleProp<ViewStyle>
  /** The first frame is on screen, so whatever stood in for it can go. */
  onReady?: () => void
  /** This phone cannot draw it, now or at all. */
  onFail?: () => void
  /** Where it starts, and where it comes to rest, in degrees. */
  turn?: number
  onTurn?: (degrees: number) => void
  /** Moves there whenever it is another one. A finger still turns it from there. */
  shot?: Shot | null
}
export function CarView({
  model,
  paint,
  custom,
  plate,
  style,
  onReady,
  onFail,
  turn: from = 0,
  onTurn,
  shot,
}: Props) {
  const [gl, setGL] = useState<ExpoWebGLRenderingContext>()
  const renderer = useRef<ReturnType<typeof create> | null>(null)
  const failed = useRef(onFail)
  failed.current = onFail
  const yaw = useSharedValue((shot?.turn ?? from) * RAD)
  const pitch = useSharedValue((shot?.pitch ?? 0) * RAD)
  const zoom = useSharedValue(shot?.zoom ?? 1)
  const at = useRef(shot?.at)
  /** Where a tap turns it back to. */
  const home = useSharedValue((shot?.turn ?? 0) * RAD)
  const start = useSharedValue(0)
  const width = useSharedValue(300)
  const reduced = useReducedMotion()
  /** This phone cannot draw it. The still picture stays where it is. */
  const giveUp = useCallback((error: unknown) => {
    renderer.current?.dispose()
    renderer.current = null
    reportError(error, { where: 'car drawing' })
    failed.current?.()
  }, [])
  const render = useCallback(
    (angle: number, tilt = pitch.value, near = zoom.value) => {
      if (!gl || !renderer.current) return false
      // A resize gives the view a new buffer and leaves the old one selected, so
      // every frame says which it is for.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      try {
        renderer.current.draw({
          yaw: angle,
          pitch: tilt,
          zoom: near,
          at: at.current,
          paint,
          custom,
          width: gl.drawingBufferWidth,
          height: gl.drawingBufferHeight,
          shadow: true,
        })
      } catch (error) {
        giveUp(error)
        return false
      }
      gl.endFrameEXP()
      // Waits for the frame. Without it a slow phone queues every angle of a drag
      // and shows them long after the finger has stopped.
      gl.getError()
      return true
    },
    [gl, paint, custom, pitch, zoom, giveUp],
  )
  useEffect(() => {
    if (!gl) return
    let car: ReturnType<typeof create>
    try {
      car = create(gl, model, shop)
    } catch (error) {
      // The phone took the context back. The still picture stays where it is.
      reportError(error, { where: 'car view' })
      failed.current?.()
      return
    }
    renderer.current = car
    return () => {
      // Null when it was let go of already, for a drawing that failed.
      if (renderer.current === car) car.dispose()
      renderer.current = null
    }
  }, [gl, model])
  const text = plate?.text ?? ''
  const ev = plate?.ev ?? false
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new car is undressed.
  useEffect(() => {
    try {
      renderer.current?.wear(text ? { text, ev } : null)
    } catch (error) {
      giveUp(error)
    }
    if (renderer.current) render(yaw.value)
  }, [text, ev, gl, model])
  useEffect(() => {
    if (!render(yaw.value)) return
    // One frame later it has reached the screen.
    const frame = requestAnimationFrame(() => onReady?.())
    return () => cancelAnimationFrame(frame)
  }, [render, yaw, onReady])
  // Only the newest angle is drawn. The ones passed on the way are skipped.
  const latest = useRef({ angle: 0, pitch: 0, zoom: 1, asked: false, render, onTurn })
  latest.current.render = render
  latest.current.onTurn = onTurn
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(rest.current), [])
  const turn = useCallback((angle: number, tilt: number, near: number) => {
    const now = latest.current
    now.angle = angle
    now.pitch = tilt
    now.zoom = near
    clearTimeout(rest.current)
    if (now.onTurn) rest.current = setTimeout(() => now.onTurn?.((now.angle * 180) / Math.PI), REST)
    if (now.asked) return
    now.asked = true
    requestAnimationFrame(() => {
      now.asked = false
      now.render(now.angle, now.pitch, now.zoom)
    })
  }, [])
  useAnimatedReaction(
    () => [yaw.value, pitch.value, zoom.value] as const,
    (next, prev) => {
      if (prev !== null && next.some((value, i) => value !== prev[i])) scheduleOnRN(turn, ...next)
    },
  )
  const seen = useRef(shot)
  useEffect(() => {
    if (!shot || shot === seen.current) return
    seen.current = shot
    home.value = shot.turn * RAD
    // What it was close to stays in the middle on the way out.
    if (shot.at) at.current = shot.at
    // The short way round, however often a finger has turned it.
    const full = 2 * Math.PI
    const away = (((shot.turn * RAD - yaw.value) % full) + full) % full
    const to = yaw.value + (away > Math.PI ? away - full : away)
    const go = (value: number) => (reduced ? value : withTiming(value, MOVE))
    yaw.value = go(to)
    pitch.value = go((shot.pitch ?? 0) * RAD)
    zoom.value = go(shot.zoom ?? 1)
  }, [shot, reduced, yaw, pitch, zoom, home])
  const pan = Gesture.Pan()
    .activeOffsetX([-5, 5])
    .failOffsetY([-12, 12])
    .onStart(() => {
      cancelAnimation(yaw)
      // Close up there is nothing to turn. It steps back to be seen whole.
      if (zoom.value > 1) zoom.value = withTiming(1, { duration: 260 })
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
    const full = 2 * Math.PI
    const side = home.value + Math.round((yaw.value - home.value) / full) * full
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

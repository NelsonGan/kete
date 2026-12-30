import { forwardRef } from 'react';
import { DISPLAY_FONT, DeviceScreen, SceneCanvas } from './sceneParts';
import { TickArc } from './ticks';
import { TriptychBackground } from './triptych';
import { useFitText } from './useFitText';
import type { Gallery, SceneConfig } from '../scenes/sceneData';
import { dimsFor } from '../utils/export';

/** Each gallery's canvas is laid out from its own size, so a new device is one row here. */
const LAYOUT: Record<Gallery, {
  /** The capture's own size, which the frame never crops. */
  shot: [number, number];
  /** Of the canvas width, how much the screen takes. */
  screen: number;
  top: number;
  headline: number;
  headlineTop: number;
  radius: number;
  bezel: number;
}> = {
  phone: { shot: [1320, 2868], screen: 0.8, top: 520, headline: 112, headlineTop: 150, radius: 150, bezel: 22 },
  android: { shot: [1080, 2424], screen: 0.74, top: 352, headline: 88, headlineTop: 100, radius: 84, bezel: 18 },
  ipad: { shot: [2064, 2752], screen: 0.78, top: 520, headline: 142, headlineTop: 128, radius: 46, bezel: 40 },
  duo: { shot: [2853, 2007], screen: 0.74, top: 470, headline: 132, headlineTop: 104, radius: 64, bezel: 26 },
};

interface Props {
  scene: SceneConfig;
  gallery?: Gallery;
  previewScale?: number;
}

/** A headline and a device, and nothing else. The device runs off the bottom edge. */
export const ScreenshotScene = forwardRef<HTMLDivElement, Props>(
  ({ scene, gallery = 'phone', previewScale = 0.22 }, ref) => {
    const { width: W, height: H } = dimsFor(gallery);
    const l = LAYOUT[gallery];
    const screenW = Math.round(W * l.screen);
    const screenH = Math.round(screenW * (l.shot[1] / l.shot[0]));
    const headlineRef = useFitText<HTMLHeadingElement>(l.headline);

    return (
      <SceneCanvas ref={ref} width={W} height={H} previewScale={previewScale} background={scene.background}>
        {gallery === 'phone' && scene.panorama !== undefined ? (
          <TriptychBackground panel={scene.panorama} />
        ) : scene.panel ? null : (
          <TickArc cx={W / 2} cy={H * 0.94} radius={Math.max(W, H * 0.62) * 0.84} width={W} height={H}
            color={scene.tickColor} lit={0.62} long={W * 0.09} short={W * 0.05} stroke={W * 0.011} opacity={0.16} />
        )}

        {scene.panel ? (
          <div style={{
            position: 'absolute', left: '50%', top: 0, width: 1290, height: 2796, zIndex: 3,
            transformOrigin: 'top center', transform: `translateX(-50%) scale(${Math.min(W / 1290, H / 2796)})`,
          }}>{scene.panel}</div>
        ) : (
          <>
            <h1 ref={headlineRef} style={{
              position: 'absolute', top: l.headlineTop, left: W * 0.06, right: W * 0.06, zIndex: 7, margin: 0,
              fontFamily: DISPLAY_FONT, fontSize: l.headline, fontWeight: 600, color: scene.textColor,
              lineHeight: 1.12, letterSpacing: '-0.03em', whiteSpace: 'pre-line', textAlign: 'center',
            }}>{scene.headline}</h1>
            <div style={{
              position: 'absolute', top: l.top, left: '50%', transform: 'translateX(-50%)', zIndex: 3,
              padding: l.bezel, borderRadius: l.radius + l.bezel, background: '#0A0C10',
              boxShadow: `0 0 0 ${Math.round(l.bezel / 4)}px #4A4F57, 0 ${W * 0.03}px ${W * 0.08}px rgba(10,12,16,0.35)`,
            }}>
              <DeviceScreen screenshot={scene.screenshot} width={screenW} height={screenH} borderRadius={l.radius} />
            </div>
          </>
        )}
      </SceneCanvas>
    );
  },
);
ScreenshotScene.displayName = 'ScreenshotScene';

import { forwardRef } from 'react';
import { DISPLAY_FONT, DeviceScreen, SceneCanvas } from './sceneParts';
import { TickArc } from './ticks';
import { C } from './tokens';
import { useFitText } from './useFitText';
import { FEATURE_COPY } from '../scenes/locales';
import { FEATURE_EXPORT_HEIGHT as H, FEATURE_EXPORT_WIDTH as W } from '../utils/export';

/** Play's banner. Its edges can be cropped, so what is read stays well inside them. */
export const FeatureGraphic = forwardRef<HTMLDivElement, { locale: string; previewScale?: number }>(
  ({ locale, previewScale = 0.75 }, ref) => {
    const copy = FEATURE_COPY[locale] ?? FEATURE_COPY.en;
    const titleRef = useFitText<HTMLHeadingElement>(62);
    const screen = 296;
    return (
      <SceneCanvas ref={ref} width={W} height={H} previewScale={previewScale} background={C.yellow} previewRadius={8}>
        <TickArc cx={770} cy={470} radius={272} width={W} height={H} color={C.ink} lit={0.62} long={52} short={30} stroke={6} opacity={0.6} />
        <div style={{ position: 'absolute', left: 64, top: 58, display: 'flex', alignItems: 'center', gap: 16 }}>
          <img src="/assets/icons/play_store_512.png" alt="" crossOrigin="anonymous" style={{ width: 66, height: 66, borderRadius: 16 }} />
          <span style={{ fontFamily: DISPLAY_FONT, fontSize: 40, fontWeight: 600, color: C.ink, letterSpacing: '-0.04em' }}>Kete</span>
        </div>
        <h2 ref={titleRef} style={{
          position: 'absolute', left: 64, top: 190, width: 500, margin: 0, fontFamily: DISPLAY_FONT, fontSize: 62, fontWeight: 600,
          color: C.ink, lineHeight: 1.12, letterSpacing: '-0.04em', whiteSpace: 'pre-line',
        }}>{copy.title}</h2>
        <div style={{ position: 'absolute', left: 770 - screen / 2 - 9, top: 118, padding: 9, borderRadius: 40, background: '#0A0C10', boxShadow: '0 18px 48px rgba(10,12,16,.35)' }}>
          <DeviceScreen screenshot={`/assets/screenshots-android/${locale in FEATURE_COPY ? locale : 'en'}/4-ev.png`} width={screen} height={Math.round((screen * 2424) / 1080)} borderRadius={31} />
        </div>
      </SceneCanvas>
    );
  },
);
FeatureGraphic.displayName = 'FeatureGraphic';

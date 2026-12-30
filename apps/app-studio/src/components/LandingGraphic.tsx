import { forwardRef } from 'react';
import { DeviceFrame } from './DeviceFrame';
import { BODY_FONT, DISPLAY_FONT, SceneCanvas } from './sceneParts';
import { TickArc } from './ticks';
import { C, R } from './tokens';
import { useFitLines } from './useFitText';
import { LANDING_COPY } from '../scenes/locales';
import { LANDING_EXPORT_HEIGHT as H, LANDING_EXPORT_WIDTH as W } from '../utils/export';

/** A square card for the website and social: one sentence, one phone, and where to find it. */
export const LandingGraphic = forwardRef<HTMLDivElement, { locale: string; previewScale?: number }>(
  ({ locale, previewScale = 0.6 }, ref) => {
    const copy = LANDING_COPY[locale] ?? LANDING_COPY.en;
    const titleRef = useFitLines<HTMLHeadingElement>(76, 2);
    const subRef = useFitLines<HTMLParagraphElement>(34, 2);
    return (
      <SceneCanvas ref={ref} width={W} height={H} previewScale={previewScale} background={C.yellow}>
        <TickArc cx={W / 2} cy={1130} radius={560} width={W} height={H} color={C.ink} lit={0.62} long={78} short={46} stroke={9} opacity={0.8} />
        <div style={{ position: 'absolute', left: 72, right: 72, top: 60, textAlign: 'center' }}>
          <h1 ref={titleRef} style={{ margin: 0, fontFamily: DISPLAY_FONT, fontSize: 76, fontWeight: 600, color: C.ink, lineHeight: 1.1, letterSpacing: '-0.04em', textWrap: 'balance' }}>{copy.title}</h1>
          <p ref={subRef} style={{ margin: '24px auto 0', maxWidth: 860, fontFamily: BODY_FONT, fontSize: 34, color: 'rgba(21,24,29,.78)', lineHeight: 1.35, textWrap: 'balance' }}>{copy.subtitle}</p>
        </div>
        <div style={{ position: 'absolute', left: '50%', top: 430, transform: 'translateX(-50%)' }}>
          <DeviceFrame screenshot={`/assets/screenshots-iphone/${locale in LANDING_COPY ? locale : 'en'}/1-dash.png`} scale={1.4} />
        </div>
        <div style={{ position: 'absolute', right: 48, bottom: 48, padding: '16px 30px', borderRadius: R.full, background: C.ink, color: '#fff', fontFamily: DISPLAY_FONT, fontSize: 32, fontWeight: 600, letterSpacing: '-0.03em' }}>kete.my</div>
      </SceneCanvas>
    );
  },
);
LandingGraphic.displayName = 'LandingGraphic';

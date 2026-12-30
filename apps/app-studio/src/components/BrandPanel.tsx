/** The second phone frame, and the one without a phone: what Kete keeps, a card each. */
import type { ReactNode } from 'react';
import { DISPLAY_FONT } from './sceneParts';
import { C, R } from './tokens';
import { useFitText } from './useFitText';
import type { PanelCopy } from '../scenes/locales';

/** Drawn on a 24 grid with one line weight, in the manner of the app's own icons. */
const MARKS: Record<string, ReactNode> = {
  fuel: <path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4v4H7zM14 11h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V9l-3-3" />,
  charge: <path d="M13 2 5 14h6l-1 8 8-12h-6z" />,
  care: <path d="M20 6.5a5 5 0 0 1-6.6 6L7 19a2.1 2.1 0 0 1-3-3l6.5-6.4A5 5 0 0 1 16.5 3l-3 3 .5 3.5L17.5 10z" />,
  cover: <path d="M12 2.5 20 5.5v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-5" />,
  other: <path d="M4 21 8 3M20 21 16 3M12 4v3M12 10.5v3M12 17v3" />,
};

function Row({ mark, color, title, body }: { mark: string; color: string; title: string; body: string }) {
  const titleRef = useFitText<HTMLDivElement>(62, 0.6);
  const bodyRef = useFitText<HTMLDivElement>(42, 0.6);
  const tile = 216;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 44, background: C.surface, borderRadius: R.card, padding: 52 }}>
      <div style={{ width: tile, height: tile, borderRadius: 52, background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <svg width={tile * 0.56} height={tile * 0.56} viewBox="0 0 24 24" fill="none" stroke={color === C.fuel ? C.ink : '#fff'}
          strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{MARKS[mark]}</svg>
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div ref={titleRef} style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, color: C.ink, letterSpacing: '-0.03em', lineHeight: 1.2 }}>{title}</div>
        <div ref={bodyRef} style={{ color: C.body, marginTop: 10, lineHeight: 1.3 }}>{body}</div>
      </div>
    </div>
  );
}

/** Laid out on the iPhone canvas. `ScreenshotScene` scales it to a shorter one. */
export function BrandPanel({ t }: { t: PanelCopy }) {
  const headlineRef = useFitText<HTMLHeadingElement>(112);
  const rows = [
    { mark: 'fuel', color: C.fuel, ...t.fuel },
    { mark: 'care', color: C.care, ...t.care },
    { mark: 'charge', color: C.wash, ...t.charge },
    { mark: 'cover', color: C.cover, ...t.cover },
    { mark: 'other', color: C.toll, ...t.other },
  ];
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1290, padding: '150px 84px 0', boxSizing: 'border-box' }}>
      {/* As tall as the headline of the frames beside it, so the cards start where their phones do. */}
      <div style={{ height: 410 }}>
        <h1 ref={headlineRef} style={{ width: '100%', margin: 0, textAlign: 'center', fontFamily: DISPLAY_FONT, fontWeight: 600, color: C.ink, lineHeight: 1.12, letterSpacing: '-0.03em', whiteSpace: 'pre-line' }}>{t.title}</h1>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
        {rows.map((row) => <Row key={row.mark} mark={row.mark} color={row.color} title={row.t} body={row.b} />)}
      </div>
      <img src="/assets/icons/play_store_512.png" alt="" crossOrigin="anonymous" style={{ width: 280, height: 280, borderRadius: 64, display: 'block', margin: '64px auto 0' }} />
    </div>
  );
}

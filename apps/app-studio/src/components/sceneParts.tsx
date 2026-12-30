import { forwardRef } from 'react';
import type { ReactNode } from 'react';
import { C } from './tokens';

/**
 * Pieces shared by the iPhone and iPad screenshot scenes. The two lay their
 * device and headline out differently, so only the genuinely common chrome
 * lives here.
 *
 * Fonts match the app: Kete Wide for headings and Kete Text for everything else.
 */

const DISPLAY_FONT = "'Kete Wide', 'PingFang SC', 'Noto Sans SC', system-ui, sans-serif";
const BODY_FONT = "'Kete Text', 'PingFang SC', 'Noto Sans SC', system-ui, sans-serif";

export { DISPLAY_FONT, BODY_FONT };

/** Renders `headline` with the first `highlight` in the accent colour, where it has one. */
export function renderHeadline(headline: string, highlight: string | undefined, accent: string): ReactNode {
  if (!highlight || !headline.includes(highlight)) return headline;
  const at = headline.indexOf(highlight);
  return (
    <>
      {headline.slice(0, at)}
      <span style={{ color: accent }}>{highlight}</span>
      {headline.slice(at + highlight.length)}
    </>
  );
}

interface SceneCanvasProps {
  width: number;
  height: number;
  previewScale: number;
  background: string;
  previewRadius?: number;
  viewport?: { x: number; y: number; width: number; height: number };
  children: ReactNode;
}

/**
 * Full-resolution export surface shown scaled down for preview. The outer div
 * is the preview-sized viewport; the inner div is the real export target and
 * receives the forwarded ref, so rasterization always captures full size.
 * An optional viewport crops only the preview, keeping export coordinates intact.
 */
export const SceneCanvas = forwardRef<HTMLDivElement, SceneCanvasProps>(
  ({ width, height, previewScale, background, previewRadius = 12, viewport, children }, ref) => (
    <div
      style={{
        width: (viewport?.width ?? width) * previewScale,
        height: (viewport?.height ?? height) * previewScale,
        overflow: 'hidden',
        borderRadius: previewRadius,
        flexShrink: 0,
        position: 'relative',
      }}
    >
      <div
        ref={ref}
        style={{
          width,
          height,
          transform: viewport
            ? `translate(${-viewport.x * previewScale}px, ${-viewport.y * previewScale}px) scale(${previewScale})`
            : `scale(${previewScale})`,
          transformOrigin: 'top left',
          position: 'absolute',
          top: 0,
          left: 0,
          background,
          fontFamily: BODY_FONT,
          fontSize: 16,
          // Store preview typography must not change the authored export layout.
          lineHeight: 1.5,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  ),
);
SceneCanvas.displayName = 'SceneCanvas';

interface DeviceScreenProps {
  screenshot: string;
  width: number;
  height: number;
  borderRadius: number;
}

/** The screen itself: a clipped, cover-fitted screenshot. */
export function DeviceScreen({ screenshot, width, height, borderRadius }: DeviceScreenProps) {
  return (
    <div style={{ width, height, borderRadius, overflow: 'hidden', background: C.canvas }}>
      <img
        src={screenshot}
        alt=""
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        crossOrigin="anonymous"
      />
    </div>
  );
}

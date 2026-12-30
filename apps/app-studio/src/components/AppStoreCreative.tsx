'use client';

import { forwardRef, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { TickArc } from './ticks';
import { SceneCanvas, DISPLAY_FONT } from './sceneParts';
import { C } from './tokens';
import { APP_STORE_ASSETS, type AppStorePlacement } from '../data/appStoreAssets';
import { AppStorePhonePreview, STORE_PREVIEW } from './AppStorePhonePreview';

interface Props {
  placement: AppStorePlacement;
  previewScale?: number;
  showSafeArea?: boolean;
  cropToSafeArea?: boolean;
}

function ProductPageHeader() {
  const { safe, width, height } = APP_STORE_ASSETS.header;
  const vehicle = { position: 'absolute', bottom: height - 1470, height: 'auto' } as const;
  return (
    <>
      {/* The dial runs off the canvas, so nothing of it needs Apple's safe area. */}
      <TickArc cx={width / 2} cy={1500} radius={1420} width={width} height={height} color={C.ink}
        lit={0.68} count={80} long={190} short={110} stroke={20} opacity={0.9} />
      <img src="/assets/vehicles/hatch.webp" alt="" crossOrigin="anonymous" style={{ ...vehicle, left: 70, width: 1010 }} />
      <img src="/assets/vehicles/kapcai.webp" alt="" crossOrigin="anonymous" style={{ ...vehicle, right: 110, width: 820 }} />
      <div data-creative-essential style={{
        position: 'absolute', left: safe.x, top: safe.y, width: safe.width, height: safe.height,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <h1 data-creative-title style={{
          fontFamily: DISPLAY_FONT, fontSize: 500, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.05em', color: C.ink, margin: 0,
        }}>Kete</h1>
      </div>
    </>
  );
}

/** The name on the dashboard. It has no words in it, so it is the same in every language. */
export const AppStoreCreative = forwardRef<HTMLDivElement, Props>(
  ({ placement, previewScale = 0.22, showSafeArea = false, cropToSafeArea = false }, ref) => {
    const spec = APP_STORE_ASSETS[placement];
    const { width, height } = spec;
    const viewport = cropToSafeArea ? spec.safe : { x: 0, y: 0, width, height };

    return (
      <div style={{ position: 'relative', width: viewport.width * previewScale,
        height: viewport.height * previewScale, flexShrink: 0 }}>
        <SceneCanvas ref={ref} width={width} height={height} previewScale={previewScale}
          viewport={viewport} background={C.yellow} previewRadius={0}>
          <ProductPageHeader />
        </SceneCanvas>
        {showSafeArea && !cropToSafeArea && <ArtSafeArea placement={placement} scale={previewScale} />}
      </div>
    );
  },
);
AppStoreCreative.displayName = 'AppStoreCreative';

/** A sibling of the export canvas, so guides can never be baked into a file. */
function ArtSafeArea({ placement, scale }: { placement: AppStorePlacement; scale: number }) {
  const { safe } = APP_STORE_ASSETS[placement];
  return <div aria-hidden="true" style={{
    position: 'absolute', left: safe.x * scale, top: safe.y * scale,
    width: safe.width * scale, height: safe.height * scale,
    border: '1px dashed #23846A', pointerEvents: 'none', boxSizing: 'border-box',
  }}><span style={{ position: 'absolute', top: -22, left: 0, font: '10px system-ui',
    background: '#23846A', color: '#fff', borderRadius: 3, padding: '3px 6px' }}>Apple art safe area</span></div>;
}

export function AppStoreCreativeView({ placement, locale, creativeRef, exporting = false }: {
  placement: AppStorePlacement; locale: string; creativeRef: RefObject<HTMLDivElement | null>; exporting?: boolean;
}) {
  const [showSafeArea, setShowSafeArea] = useState(true);
  const [previewMode, setPreviewMode] = useState<'store' | 'full' | 'safe'>('store');
  const [availableWidth, setAvailableWidth] = useState(880);
  const containerRef = useRef<HTMLDivElement>(null);
  const spec = APP_STORE_ASSETS[placement];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const cropToSafeArea = previewMode === 'safe';
  const showStorePreview = previewMode === 'store';
  const previewWidth = cropToSafeArea ? spec.safe.width : spec.width;
  const scale = showStorePreview
    ? STORE_PREVIEW.screenWidth / spec.width
    : Math.min(availableWidth / previewWidth,
      cropToSafeArea ? 0.42 : 0.26);
  const previewOptions = [
    { mode: 'store' as const, label: 'App Store preview' },
    { mode: 'full' as const, label: 'Full image' },
    { mode: 'safe' as const, label: 'Safe area crop' },
  ];
  const creative = <AppStoreCreative placement={placement} ref={creativeRef} previewScale={scale}
    showSafeArea={showSafeArea && !showStorePreview} cropToSafeArea={cropToSafeArea} />;

  return (
    <div ref={containerRef} className="max-w-[1000px] mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#FFCB05] font-semibold mb-2">App Store creative</p>
          <h2 className="text-[22px] tracking-tight font-semibold">The name, on the dashboard.</h2>
          <p className="text-[13px] text-white/40 mt-2">The wordmark inside the dial, with a car and a motorcycle either side.</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg bg-white/[0.05] p-1" role="group" aria-label="Preview framing">
          {previewOptions.map(({ mode, label }) => (
            <button key={mode} type="button" onClick={() => setPreviewMode(mode)} aria-pressed={previewMode === mode} disabled={exporting}
              className={`text-[12px] px-3 py-2 rounded-md cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${previewMode === mode
                ? 'bg-white/[0.10] text-white' : 'text-white/40 hover:text-white/75'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {showStorePreview ? (
        <AppStorePhonePreview locale={locale} availableWidth={availableWidth}>
          {creative}
        </AppStorePhonePreview>
      ) : (
        <div style={{ width: previewWidth * scale }} className="mx-auto flex justify-center overflow-hidden rounded-2xl ring-1 ring-white/[0.08] bg-[#FFCB05] shadow-2xl">
          {creative}
        </div>
      )}
      <div className="flex flex-wrap justify-between items-center gap-3 text-[12px] text-white/40">
        {!showStorePreview && <label className={`flex items-center gap-2 ${cropToSafeArea || exporting ? 'text-white/25' : 'cursor-pointer'}`}>
          <input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)}
            disabled={cropToSafeArea || exporting} className="accent-[#FFCB05]" />
          Show Apple safe area
        </label>}
        <p>{showStorePreview ? 'iPhone preview based on your App Store Connect examples.'
          : 'Exports contain the full image, without guides.'}</p>
      </div>
      <div className="rounded-xl border border-white/[0.07] p-4 text-[12px] leading-relaxed text-white/40">
        {`Export JPEG saves an opaque ${spec.width} × ${spec.height} image. Upload to Store assigns it to the Header field.`}
        {' '}The phone preview is an approximation. Use Apple’s Preview to check final placement.
      </div>
    </div>
  );
}

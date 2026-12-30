'use client';

import { forwardRef, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { PumpCameraPreview } from './PumpCameraPreview';
import { TickArc } from './ticks';
import { SceneCanvas, DISPLAY_FONT } from './sceneParts';
import { useFitText } from './useFitText';
import { C } from './tokens';
import { SEARCH_COPY } from '../scenes/locales';
import { APP_STORE_ASSETS, type AppStorePlacement } from '../data/appStoreAssets';
import { AppStorePhonePreview, STORE_PREVIEW } from './AppStorePhonePreview';

interface Props {
  locale: string;
  placement: AppStorePlacement;
  previewScale?: number;
  showSafeArea?: boolean;
  cropToSafeArea?: boolean;
  animateScan?: boolean;
}

/** Both lines keep their break, whatever size the language needs. */
function CreativeTitle({ text, size }: { text: string; size: number }) {
  const ref = useFitText<HTMLHeadingElement>(size, 0.42);
  return (
    <h1 ref={ref} data-creative-title style={{
      fontFamily: DISPLAY_FONT, fontSize: size, fontWeight: 600, color: C.ink, lineHeight: 1.1,
      letterSpacing: '-0.04em', margin: 0, whiteSpace: 'pre-line', width: '100%', minWidth: 0,
    }}>{text}</h1>
  );
}

/** The dial, drawn off the canvas so nothing of it needs Apple's safe area. */
function CreativeBackground({ header }: { header: boolean }) {
  const { width, height } = APP_STORE_ASSETS[header ? 'header' : 'search'];
  return header
    ? <TickArc cx={width / 2} cy={1500} radius={1420} width={width} height={height} color={C.ink}
        lit={0.68} count={80} long={190} short={110} stroke={20} opacity={0.9} />
    : <TickArc cx={3010} cy={1980} radius={770} width={width} height={height} color={C.ink}
        lit={0.62} long={150} short={86} stroke={17} opacity={0.6} />;
}

function ProductPageHeader() {
  const { safe, height } = APP_STORE_ASSETS.header;
  const vehicle = { position: 'absolute', bottom: height - 1470, height: 'auto' } as const;
  return (
    <>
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

/** Search shows Kete reading a pump. The header is the name on the dashboard. */
export const AppStoreCreative = forwardRef<HTMLDivElement, Props>(
  ({ locale, placement, previewScale = 0.22, showSafeArea = false, cropToSafeArea = false,
    animateScan = false }, ref) => {
    const spec = APP_STORE_ASSETS[placement];
    const { width, height } = spec;
    const viewport = cropToSafeArea ? spec.safe : { x: 0, y: 0, width, height };
    const copy = SEARCH_COPY[locale] ?? SEARCH_COPY.en;
    const header = placement === 'header';

    return (
      <div style={{ position: 'relative', width: viewport.width * previewScale,
        height: viewport.height * previewScale, flexShrink: 0 }}>
        <SceneCanvas ref={ref} width={width} height={height} previewScale={previewScale}
          viewport={viewport} background={C.yellow} previewRadius={0}>
          <CreativeBackground header={header} />
          {header ? <ProductPageHeader /> : (
            <>
              <div data-search-phone data-search-locale={locale} style={{ position: 'absolute', left: 2500, top: 208 }}>
                <PumpCameraPreview copy={copy} scale={3} animated={animateScan} />
              </div>
              <div data-creative-essential style={{ position: 'absolute', left: 560, top: 650, width: 1660,
                height: 1160, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 100 }}>
                <CreativeTitle text={copy.headline} size={250} />
              </div>
            </>
          )}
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
  const [previewMode, setPreviewMode] = useState<'store' | 'full' | 'safe' | 'card'>('store');
  const [availableWidth, setAvailableWidth] = useState(880);
  const [animateScan, setAnimateScan] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const spec = APP_STORE_ASSETS[placement];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const activeMode = (placement === 'header' && previewMode === 'card')
    || (placement === 'search' && previewMode === 'safe') ? 'full' : previewMode;
  const cropToSafeArea = activeMode === 'safe';
  const showStorePreview = activeMode === 'store';
  const previewWidth = cropToSafeArea ? spec.safe.width : spec.width;
  const scale = showStorePreview
    ? (placement === 'header' ? STORE_PREVIEW.screenWidth : STORE_PREVIEW.searchCardWidth) / spec.width
    : Math.min(availableWidth / previewWidth,
      activeMode === 'card' ? STORE_PREVIEW.searchCardWidth / spec.width : cropToSafeArea ? 0.42 : 0.26);
  const previewOptions = [
    { mode: 'store' as const, label: 'App Store preview' },
    { mode: 'full' as const, label: 'Full image' },
    ...(placement === 'header' ? [{ mode: 'safe' as const, label: 'Safe area crop' }] : []),
    ...(placement === 'search' ? [{ mode: 'card' as const, label: 'Search card' }] : []),
  ];
  const creative = <AppStoreCreative placement={placement} locale={locale} ref={creativeRef} previewScale={scale}
    animateScan={animateScan}
    showSafeArea={placement === 'header' && showSafeArea && !showStorePreview} cropToSafeArea={cropToSafeArea} />;

  return (
    <div ref={containerRef} className="max-w-[1000px] mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#FFCB05] font-semibold mb-2">App Store creative</p>
          <h2 className="text-[22px] tracking-tight font-semibold">{placement === 'header'
            ? 'The name, on the dashboard.' : 'Kete reads the pump.'}</h2>
          <p className="text-[13px] text-white/40 mt-2">{placement === 'header'
            ? 'The wordmark inside the dial, with a car and a motorcycle either side.'
            : 'Photo reading, in the selected language.'}</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg bg-white/[0.05] p-1" role="group" aria-label="Preview framing">
          {previewOptions.map(({ mode, label }) => (
            <button key={mode} type="button" onClick={() => setPreviewMode(mode)} aria-pressed={activeMode === mode} disabled={exporting}
              className={`text-[12px] px-3 py-2 rounded-md cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${activeMode === mode
                ? 'bg-white/[0.10] text-white' : 'text-white/40 hover:text-white/75'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {showStorePreview ? (
        <AppStorePhonePreview placement={placement} locale={locale} availableWidth={availableWidth}>
          {creative}
        </AppStorePhonePreview>
      ) : (
        <div style={{ width: previewWidth * scale }} className="mx-auto flex justify-center overflow-hidden rounded-2xl ring-1 ring-white/[0.08] bg-[#FFCB05] shadow-2xl">
          {creative}
        </div>
      )}
      <div className="flex flex-wrap justify-between items-center gap-3 text-[12px] text-white/40">
        {placement === 'search' && <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={animateScan} onChange={event => setAnimateScan(event.target.checked)}
            disabled={exporting} className="accent-[#FFCB05]" />Animate camera preview
        </label>}
        {placement === 'header' && !showStorePreview && <label className={`flex items-center gap-2 ${cropToSafeArea || exporting ? 'text-white/25' : 'cursor-pointer'}`}>
          <input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)}
            disabled={cropToSafeArea || exporting} className="accent-[#FFCB05]" />
          Show Apple safe area
        </label>}
        <p>{showStorePreview ? 'iPhone preview based on your App Store Connect examples.'
          : `${activeMode === 'card' ? '353 × 235 card preview. ' : ''}Exports contain the full image, without guides.`}</p>
      </div>
      <div className="rounded-xl border border-white/[0.07] p-4 text-[12px] leading-relaxed text-white/40">
        {placement === 'search'
          ? 'Export MP4 and Upload to Store use the same 7.2-second camera scan, at 1920 × 1280 and 30 fps.'
          : `Export JPEG saves an opaque ${spec.width} × ${spec.height} image. Upload to Store assigns it to the Header field.`}
        {' '}The phone preview is an approximation. Use Apple’s Preview to check final placement.
      </div>
    </div>
  );
}

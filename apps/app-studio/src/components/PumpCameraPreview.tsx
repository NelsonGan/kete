import type { CSSProperties } from 'react';
import { DeviceFrame } from './DeviceFrame';
import { BODY_FONT } from './sceneParts';
import scan from '../data/searchAnimation.json';
import type { SearchCopy } from '../scenes/locales';
import styles from './PumpCameraPreview.module.css';
import { useFitText } from './useFitText';

/** Which of the seven bars each digit lights: top, two right, bottom, two left, middle. */
const LIT: Record<string, string> = { 0: '1111110', 1: '0110000', 2: '1101101', 3: '1111001', 4: '0110011', 5: '1011011', 6: '1011111', 7: '1110000', 8: '1111111', 9: '1111011' };
const BARS = ['M5 2h14l-3 4H8z', 'M21 4v15l-2 2-3-3V8z', 'M21 25v15l-5-4V28l3-3z', 'M5 42h14l-3-4H8z', 'M3 25v15l5-4V28l-3-3z', 'M3 4v15l2 2 3-3V8z', 'M6 22l2-2h8l2 2-2 2H8z'];

function Digits({ value, height, blanks }: { value: string; height: number; blanks: number }) {
  const cells: { digit: string; dot: boolean }[] = [];
  for (const c of value) {
    const last = cells.at(-1);
    if (c === '.' && last) last.dot = true;
    else cells.push({ digit: c, dot: false });
  }
  const all = [...Array.from({ length: blanks }, () => ({ digit: '', dot: false })), ...cells];
  return (
    <div style={{ display: 'flex', gap: height * 0.09 }}>
      {all.map((cell, i) => (
        <svg key={i} aria-hidden="true" height={height} width={height * 0.66} viewBox="0 0 29 44">
          {BARS.map((d, bar) => <path key={d} d={d} fill="#fff" opacity={LIT[cell.digit]?.[bar] === '1' ? 1 : 0.08} />)}
          {cell.dot && <circle cx="26" cy="40" r="2.6" fill="#fff" />}
        </svg>
      ))}
    </div>
  );
}

/** A pump's display, drawn rather than photographed. The figures add up: 30.30 L at RM1.99 is RM60.30. */
function Pump() {
  const row = (label: string, value: string, height: number, blanks: number) => (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.7, paddingBottom: 2 }}>{label}</span>
      <Digits value={value} height={height} blanks={blanks} />
    </div>
  );
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(105deg, #E9B800, #FFCB05 38%, #F2C000 70%, #D9A900)' }}>
      <div style={{ position: 'absolute', left: 26, right: 26, top: 92, height: 224, borderRadius: 16, background: '#0E1115', border: '6px solid #2A2F36', boxShadow: '0 10px 26px rgba(0,0,0,.35)', color: '#fff', padding: '18px 16px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        {row('RM', '60.30', 66, 0)}
        {row('Litre', '30.30', 52, 0)}
        {row('RM/litre', '1.99', 32, 0)}
      </div>
      <div style={{ position: 'absolute', left: 26, right: 26, top: 338, display: 'flex', gap: 14 }}>
        {[['95', '#15181D', '#FFCB05'], ['97', '#00875A', '#fff']].map(([grade, bg, ink]) => (
          <div key={grade} style={{ flex: 1, height: 58, borderRadius: 14, background: bg, color: ink, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 700 }}>{grade}</div>
        ))}
      </div>
    </div>
  );
}

/** Kete's camera reading a pump. The beam moves on its own layer, so the video encoder can move it too. */
export function PumpCameraPreview({ copy, scale = 3, animated = true }: { copy: SearchCopy; scale?: number; animated?: boolean }) {
  const scanningRef = useFitText<HTMLSpanElement>(13, 0.7);
  const cameraRef = useFitText<HTMLDivElement>(11, 0.6);
  const keyframes = Array.from({ length: 101 }, (_, i) => {
    const top = (scan.minTop + (scan.maxTop - scan.minTop) * (1 - Math.cos((i / 100) * Math.PI * 2)) / 2) * 100;
    return `${i}% { top: ${top}%; }`;
  }).join('\n');
  return (
    <DeviceFrame scale={scale}>
      <div data-camera data-camera-animated={animated} role="img" aria-label={copy.camera}
        style={{ position: 'relative', width: 320, height: 695, background: '#0E1115', color: '#fff', transform: `scale(${scale})`, transformOrigin: 'top left', fontFamily: BODY_FONT }}>
        <div aria-hidden="true" style={{ position: 'absolute', top: 17, left: 30, fontSize: 12, fontWeight: 600 }}>9:41</div>
        <div aria-hidden="true" style={{ position: 'absolute', top: 10, left: 115, width: 90, height: 25, borderRadius: 30, background: '#000' }} />
        <svg aria-hidden="true" viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" style={{ position: 'absolute', left: 24, top: 64 }}><path d="m5 5 14 14M19 5 5 19" /></svg>
        <svg aria-hidden="true" viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="white" strokeWidth={1.8} strokeLinejoin="round" style={{ position: 'absolute', right: 24, top: 64 }}><path d="M13 2 5 14h6l-1 8 8-12h-6z" /></svg>
        <style>{`@keyframes kete-scan { ${keyframes} }`}</style>
        <div data-camera-viewport style={{ position: 'absolute', left: 0, right: 0, top: 112, height: 418, overflow: 'hidden' }}>
          <Pump />
          <div style={{ position: 'absolute', left: 32, right: 32, top: 22, display: 'flex', justifyContent: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: 24, background: '#15181DEE', padding: '9px 15px', whiteSpace: 'nowrap', fontWeight: 600 }}>
              <span className={styles.statusDot} /><span ref={scanningRef} style={{ display: 'block', width: 150, textAlign: 'center' }}>{copy.scanning}</span>
            </span>
          </div>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} aria-hidden="true" style={{
              position: 'absolute', width: 28, height: 28, borderColor: '#15181D', borderStyle: 'solid',
              ...(i < 2 ? { top: 74 } : { bottom: 84 }), ...(i % 2 ? { right: 12 } : { left: 12 }),
              borderWidth: `${i < 2 ? 4 : 0}px ${i % 2 ? 4 : 0}px ${i > 1 ? 4 : 0}px ${i % 2 ? 0 : 4}px`,
              borderRadius: ['10px 0 0 0', '0 10px 0 0', '0 0 0 10px', '0 0 10px 0'][i],
            }} />
          ))}
          <img data-camera-scanline aria-hidden="true" alt="" src={scan.beamImage} className={styles.scanline}
            style={{ height: scan.beamHeight, transform: `translateY(-${scan.beamLineY}px)`, '--scan-period': `${scan.period}s`, '--scan-name': 'kete-scan' } as CSSProperties} />
        </div>
        <div ref={cameraRef} style={{ position: 'absolute', top: 546, left: 24, right: 24, textAlign: 'center', color: '#FFCB05', fontWeight: 600, letterSpacing: '1px' }}>{copy.camera}</div>
        <div aria-hidden="true" style={{ position: 'absolute', left: 124, top: 578, width: 72, height: 72, border: '4px solid white', borderRadius: '50%', padding: 5, boxSizing: 'border-box' }}>
          <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#fff' }} />
        </div>
        <div aria-hidden="true" style={{ position: 'absolute', bottom: 12, left: 109, width: 102, height: 4, background: '#fff', borderRadius: 10 }} />
      </div>
    </DeviceFrame>
  );
}

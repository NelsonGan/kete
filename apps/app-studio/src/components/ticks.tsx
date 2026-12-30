/** The scale round Kete's dashboard, which is the app's one ornament. */
interface TickArcProps {
  cx: number;
  cy: number;
  radius: number;
  width: number;
  height: number;
  color: string;
  /** How far along the scale the ticks are drawn at full strength, 0 to 1. */
  lit?: number;
  count?: number;
  long?: number;
  short?: number;
  stroke?: number;
  opacity?: number;
}

export function TickArc({ cx, cy, radius, width, height, color, lit = 1, count = 60, long = 120, short = 70, stroke = 14, opacity = 1 }: TickArcProps) {
  return (
    <svg aria-hidden="true" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      style={{ position: 'absolute', left: 0, top: 0, opacity, pointerEvents: 'none' }}>
      {Array.from({ length: count + 1 }, (_, i) => {
        const angle = Math.PI + (i / count) * Math.PI;
        const inner = radius - (i % (count / 4) === 0 ? long : short);
        const at = (r: number) => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
        const [x1, y1] = at(radius);
        const [x2, y2] = at(inner);
        return <line key={i} x1={x1.toFixed(1)} y1={y1.toFixed(1)} x2={x2.toFixed(1)} y2={y2.toFixed(1)}
          stroke={color} strokeWidth={stroke} strokeLinecap="round" opacity={i / count <= lit ? 1 : 0.28} />;
      })}
    </svg>
  );
}

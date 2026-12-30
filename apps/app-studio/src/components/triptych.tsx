/**
 * The first three frames share one 3870 × 2796 picture cut into three: a single dial
 * whose ticks run on across the gaps when they sit side by side in a store gallery.
 * Its crest is behind the cards of the second, never behind the words over them.
 */
import { TickArc } from './ticks';
import { C } from './tokens';
import { EXPORT_WIDTH, EXPORT_HEIGHT } from '../utils/export';

const PANO_W = EXPORT_WIDTH * 3;

export function TriptychBackground({ panel }: { panel: number }) {
  return (
    <div style={{ position: 'absolute', top: 0, left: -panel * EXPORT_WIDTH, width: PANO_W, height: EXPORT_HEIGHT, zIndex: 1 }}>
      <TickArc cx={PANO_W / 2} cy={2660} radius={2060} width={PANO_W} height={EXPORT_HEIGHT}
        color={C.ink} lit={0.68} count={96} long={210} short={120} stroke={20} opacity={0.16} />
    </div>
  );
}

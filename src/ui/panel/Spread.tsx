import type { ChannelStats } from '../../shared/analytics';
import { compactNumber } from '../../shared/format';
import type { VideoMeta } from '../../shared/types';

const W = 320;
const H = 74;
const AXIS = 56;

/** Every video as one dot on a log scale, so the gap between ordinary and viral stays readable. */
export function Spread({ videos, stats }: { videos: VideoMeta[]; stats: ChannelStats }) {
  const points = videos.flatMap((v) => {
    const value = v.stats[stats.metric];
    return value ? [{ v, value }] : [];
  });
  if (points.length < 3) return null;
  const logs = points.map((p) => Math.log10(p.value));
  const [min, max] = [Math.min(...logs), Math.max(...logs)];
  const x = (value: number) => 6 + ((Math.log10(value) - min) / (max - min || 1)) * (W - 12);
  // Ids end in effectively random digits, which gives each dot a stable height.
  const y = (id: string) => 8 + (Number(id.slice(-3)) % 100) * 0.4;
  const avg = x(stats.average);
  const label = stats.metric === 'views' ? 'lượt xem' : 'lượt thích';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block w-full" role="img" aria-label={`Phân bố ${label} của ${points.length} video, trung bình ${compactNumber(stats.average)}`}>
      <line x1="0" x2={W} y1={AXIS} y2={AXIS} stroke="var(--line)" />
      {points.map(({ v, value }) => {
        const hot = stats.outliers.has(v.id);
        return (
          <a key={v.id} href={v.url} target="_blank" rel="noreferrer" tabIndex={-1}>
            <circle cx={x(value)} cy={y(v.id)} r={hot ? 4 : 3} fill={hot ? 'var(--hot)' : 'var(--muted)'} fillOpacity={hot ? 1 : 0.55}>
              <title>{`${compactNumber(value)} ${label}\n${v.caption.slice(0, 80)}`}</title>
            </circle>
          </a>
        );
      })}
      <line x1={avg} x2={avg} y1="2" y2={AXIS} stroke="var(--accent)" strokeWidth="1.5" />
      <g fontSize="11" fill="var(--muted)">
        <text x="0" y={H - 4}>{compactNumber(10 ** min)}</text>
        <text x={W} y={H - 4} textAnchor="end">{compactNumber(10 ** max)}</text>
        {avg > 80 && avg < W - 80 && <text x={avg} y={H - 4} textAnchor="middle" fill="var(--accent)">trung bình</text>}
      </g>
    </svg>
  );
}

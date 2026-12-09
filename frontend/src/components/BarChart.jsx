import { formatPrice } from '../utils/format';

/** Dependency-free SVG bar chart for a daily revenue series. */
const BarChart = ({ data, height = 220 }) => {
  const width = 720;
  const pad = { top: 12, right: 8, bottom: 26, left: 56 };
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const bw = innerW / data.length;
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <svg
      className='bar-chart'
      viewBox={`0 0 ${width} ${height}`}
      role='img'
      aria-label={`Daily revenue for the last ${data.length} days, peaking at ${formatPrice(max)}`}
    >
      {ticks.map((t) => {
        const y = pad.top + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line
              className='gridline'
              x1={pad.left}
              x2={width - pad.right}
              y1={y}
              y2={y}
            />
            <text className='axis' x={pad.left - 6} y={y + 3} textAnchor='end'>
              {formatPrice(t).replace('.00', '')}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.revenue / max) * innerH;
        const x = pad.left + i * bw;
        return (
          <g key={d.date}>
            <rect
              className='bar'
              x={x + bw * 0.15}
              y={pad.top + innerH - h}
              width={bw * 0.7}
              height={Math.max(h, d.revenue ? 2 : 0)}
              rx='2'
            >
              <title>
                {d.date}: {formatPrice(d.revenue)} · {d.orders} orders
              </title>
            </rect>
            {i % labelEvery === 0 && (
              <text
                className='axis'
                x={x + bw / 2}
                y={height - 8}
                textAnchor='middle'
              >
                {d.date.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export default BarChart;

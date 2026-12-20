import { useState } from 'react';
import { fmtTSh, getMonthlyTotals } from '../data/store';
import type { Member } from '../types';

interface ContributionsChartProps {
  members: Member[];
}

export function ContributionsChart({ members }: ContributionsChartProps) {
  const [mode, setMode] = useState<'amount' | 'count'>('amount');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const stats = getMonthlyTotals(members);
  const isAmt = mode === 'amount';
  const memberCount = members.length;
  const maxCount = Math.max(1, memberCount);
  const monthlyTarget = memberCount * 2000;
  const maxVal = isAmt ? Math.max(...stats.map((s) => s.total), monthlyTarget) : maxCount;
  const targetVal = isAmt ? monthlyTarget : memberCount;

  const width = 760;
  const height = 260;
  const padL = 56;
  const padR = 20;
  const padT = 36;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slot = plotW / stats.length;
  const barW = slot * 0.56;
  const targetY = padT + plotH - (targetVal / maxVal) * plotH;

  const hoveredItem = stats.find((s) => s.key === hoveredKey);

  // Horizontal guide lines
  const gridSteps = 4;
  const gridLines = Array.from({ length: gridSteps + 1 }, (_, i) => {
    const val = (maxVal / gridSteps) * i;
    const y = padT + plotH - (val / maxVal) * plotH;
    return { val, y };
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-navy-900">
            Mwenendo wa Michango (Miezi 8–4)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {hoveredItem ? (
              <span className="text-navy-900 font-medium">
                {hoveredItem.fullLabel}:{' '}
                <strong className="font-mono tabular-nums">{fmtTSh(hoveredItem.total)}</strong> ·{' '}
                <strong className="font-mono tabular-nums">
                  {hoveredItem.count}/{memberCount}
                </strong>{' '}
                wanachama
              </span>
            ) : (
              'Gusa au pitisha kipanya juu ya mwezi kuona maelezo kamili.'
            )}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setMode('amount')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              isAmt
                ? 'bg-white text-navy-900 shadow-xs'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Kiasi (TSh)
          </button>
          <button
            type="button"
            onClick={() => setMode('count')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              !isAmt
                ? 'bg-white text-navy-900 shadow-xs'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Wachangiaji (/{memberCount})
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[560px] h-auto select-none"
          role="img"
          aria-label="Chati ya Michango ya Mwezi 8 hadi Mwezi 4"
        >
          {/* Subtle gridlines */}
          {gridLines.map((line, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                y1={line.y}
                x2={width - padR}
                y2={line.y}
                stroke={idx === 0 ? '#cbd5e1' : '#f1f5f9'}
                strokeWidth={idx === 0 ? 1.5 : 1}
              />
              <text
                x={padL - 8}
                y={line.y + 3}
                textAnchor="end"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="#64748b"
              >
                {isAmt ? `${Math.round(line.val / 1000)}k` : Math.round(line.val)}
              </text>
            </g>
          ))}

          {/* Target dashed line */}
          <line
            x1={padL}
            y1={targetY}
            x2={width - padR}
            y2={targetY}
            stroke="#be123c"
            strokeWidth="1.5"
            strokeDasharray="5,4"
          />

          {/* Bars */}
          {stats.map((s, i) => {
            const val = isAmt ? s.total : s.count;
            const barH = Math.max(val > 0 ? 5 : 0, (val / maxVal) * plotH);
            const x = padL + i * slot + (slot - barW) / 2;
            const y = padT + plotH - barH;
            const isHovered = hoveredKey === s.key;
            const fill = i === 0 && isAmt ? '#d4a017' : isHovered ? '#173968' : '#0b1f3a';

            return (
              <g
                key={s.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredKey(s.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => setHoveredKey(isHovered ? null : s.key)}
              >
                {/* Invisible hit zone */}
                <rect
                  x={padL + i * slot}
                  y={padT}
                  width={slot}
                  height={plotH + padB}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="5"
                  fill={fill}
                  opacity={hoveredKey && !isHovered ? 0.45 : 1}
                  style={{ transition: 'opacity 150ms ease, fill 150ms ease' }}
                />
                <text
                  x={x + barW / 2}
                  y={y - 15}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#0b1f3a"
                >
                  {isAmt ? `${Math.round(s.total / 1000)}k` : `${s.count}/${memberCount}`}
                </text>
                <text
                  x={x + barW / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#64748b"
                >
                  {isAmt ? `${s.count}/${memberCount}` : `${Math.round(s.total / 1000)}k`}
                </text>
                <text
                  x={x + barW / 2}
                  y={height - 14}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHovered ? '700' : '600'}
                  fontFamily="Public Sans, sans-serif"
                  fill={isHovered ? '#0b1f3a' : '#475569'}
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 pt-1 border-t border-slate-100">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-gold-500 inline-block" />
          Mwezi 8 (Kiingilio / TSh 10,000)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-xs bg-navy-900 inline-block" />
          Miezi 9–4 (TSh 2,000)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-rose-700 inline-block" />
          Lengo la Mwezi:{' '}
          <strong className="font-mono tabular-nums text-rose-700">
            {isAmt ? fmtTSh(monthlyTarget) : `${memberCount}/${memberCount} Wanachama`}
          </strong>
        </span>
      </div>
    </div>
  );
}

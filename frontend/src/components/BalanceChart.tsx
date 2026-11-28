import { useId, useState } from 'react'
import type { PointerEvent } from 'react'
import { compactMoney, money } from '../model'
import type { DollarBasis } from '../model'

export function BalanceChart({
  years,
  basis,
}: {
  years: {
    age: number
    year: number
    total: Pick<Record<DollarBasis, number>, DollarBasis>
  }[]
  basis: DollarBasis
}) {
  const sliderId = useId()
  const [selected, setSelected] = useState(years.length - 1)
  const left = 110,
    right = 700,
    top = 24,
    bottom = 240
  const max = Math.max(1, ...years.map((year) => year.total[basis])) * 1.1
  const x = (index: number) =>
    years.length === 1
      ? (left + right) / 2
      : left + (index / (years.length - 1)) * (right - left)
  const y = (value: number) => bottom - (value / max) * (bottom - top)
  const line = years
    .map(
      (year, index) =>
        `${index === 0 ? 'M' : 'L'} ${x(index)} ${y(year.total[basis])}`,
    )
    .join(' ')
  const point = years[selected]
  function inspect(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const position =
      (((event.clientX - bounds.left) / bounds.width) * 720 - left) /
      (right - left)
    setSelected(
      Math.max(
        0,
        Math.min(years.length - 1, Math.round(position * (years.length - 1))),
      ),
    )
  }
  return (
    <div className="mt-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-stone-50 px-4 py-3 text-sm"
        aria-live="polite"
      >
        <span className="text-slate-600">
          Age <strong className="text-slate-900">{point.age}</strong> ·{' '}
          {point.year === 0 ? 'Starting balance' : `Year ${point.year}`}
        </span>
        <strong className="tabular-nums text-emerald-900">
          {money.format(point.total[basis])}{' '}
          <span className="font-normal">
            {basis === 'futureDollarBalance'
              ? 'future dollars'
              : "in today's dollars"}
          </span>
        </strong>
      </div>
      <svg
        viewBox="0 0 720 285"
        role="img"
        aria-label={`Savings balance by age in ${basis === 'futureDollarBalance' ? 'future dollars' : "today's dollars"}. ${years.length > 1 ? 'Use the year slider below for exact values.' : 'Initial balance only; no contribution periods.'}`}
        onPointerMove={inspect}
        onPointerDown={inspect}
        className="mt-3 w-full touch-pan-y"
      >
        {[0, 1, 2, 3, 4].map((tick) => {
          const value = (max * tick) / 4
          return (
            <g key={tick}>
              <line
                x1={left}
                x2={right}
                y1={y(value)}
                y2={y(value)}
                stroke="#e7e5e4"
              />
              <text
                x={left - 10}
                y={y(value) + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="12"
                className="text-[24px] sm:text-[12px]"
              >
                {compactMoney.format(value)}
              </text>
            </g>
          )
        })}
        {years.length > 1 && (
          <path
            d={`${line} L ${x(years.length - 1)} ${bottom} L ${x(0)} ${bottom} Z`}
            fill="#ecfdf5"
          />
        )}
        <path
          d={line}
          fill="none"
          stroke="#065f46"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <line
          x1={x(selected)}
          x2={x(selected)}
          y1={top}
          y2={bottom}
          stroke="#6b8f82"
          strokeDasharray="4 4"
        />
        <circle
          cx={x(selected)}
          cy={y(point.total[basis])}
          r="5"
          fill="#065f46"
          stroke="white"
          strokeWidth="2"
        />
        <text
          x={x(0)}
          y="270"
          textAnchor="middle"
          fill="#64748b"
          fontSize="12"
          className="text-[24px] sm:text-[12px]"
        >
          Age {years[0].age}
        </text>
        {years.length > 1 && (
          <text
            x={x(years.length - 1)}
            y="270"
            textAnchor="end"
            fill="#64748b"
            fontSize="12"
            className="text-[24px] sm:text-[12px]"
          >
            Age {years[years.length - 1].age}
          </text>
        )}
      </svg>
      {years.length > 1 && (
        <div className="px-1">
          <label
            htmlFor={sliderId}
            className="text-xs font-medium text-slate-600"
          >
            Inspect a year · drag the slider or use the arrow keys
          </label>
          <input
            id={sliderId}
            type="range"
            min="0"
            max={years.length - 1}
            step="1"
            value={selected}
            onChange={(event) => setSelected(Number(event.target.value))}
            aria-valuetext={`Age ${point.age}: ${money.format(point.total[basis])}`}
            className="mt-2 block min-h-8 w-full accent-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          />
        </div>
      )}
    </div>
  )
}

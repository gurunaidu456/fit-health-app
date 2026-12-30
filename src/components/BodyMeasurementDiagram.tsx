import { useState } from 'react';
import type { BodyMeasurement } from '../types/fit';

interface BodyMeasurementDiagramProps {
  heightCm: number;
  weightKg: number;
  latest?: BodyMeasurement;
  compact?: boolean;
}

type ZoneKey = 'chest' | 'waist' | 'hip' | 'arms' | 'thighs' | 'height';

interface ZoneSpec {
  key: ZoneKey;
  label: string;
  value: string;
  tip: string;
  y: number;
  x1: number;
  x2: number;
  labelX: number;
  align: 'start' | 'end';
}

export function BodyMeasurementDiagram({
  heightCm,
  weightKg,
  latest,
  compact = false,
}: BodyMeasurementDiagramProps) {
  const [activeZone, setActiveZone] = useState<ZoneKey>('waist');

  const zones: ZoneSpec[] = [
    {
      key: 'chest',
      label: 'Chest',
      value: latest?.chestCm ? `${latest.chestCm} cm` : '—',
      tip: 'Measure horizontally around the fullest part of your chest with shoulders relaxed.',
      y: 92,
      x1: 112,
      x2: 148,
      labelX: 204,
      align: 'end',
    },
    {
      key: 'arms',
      label: 'Arms',
      value: latest?.armsCm ? `${latest.armsCm} cm` : '—',
      tip: 'Wrap the tape around the mid-upper arm while standing comfortably relaxed.',
      y: 112,
      x1: 86,
      x2: 102,
      labelX: 16,
      align: 'start',
    },
    {
      key: 'waist',
      label: 'Waist',
      value: latest?.waistCm ? `${latest.waistCm} cm` : '—',
      tip: 'Measure around your natural narrowest waistline after a normal exhale.',
      y: 132,
      x1: 116,
      x2: 144,
      labelX: 204,
      align: 'end',
    },
    {
      key: 'hip',
      label: 'Hip',
      value: latest?.hipCm ? `${latest.hipCm} cm` : '—',
      tip: 'Measure around the widest part of your hips with feet together.',
      y: 162,
      x1: 109,
      x2: 151,
      labelX: 16,
      align: 'start',
    },
    {
      key: 'thighs',
      label: 'Thighs',
      value: latest?.thighsCm ? `${latest.thighsCm} cm` : '—',
      tip: 'Measure around the fullest part of the upper thigh while standing evenly.',
      y: 200,
      x1: 110,
      x2: 129,
      labelX: 204,
      align: 'end',
    },
  ];

  const activeSpec =
    zones.find((z) => z.key === activeZone) || {
      key: 'height' as ZoneKey,
      label: 'Height',
      value: `${heightCm} cm`,
      tip: 'Stand barefoot against a straight wall looking directly ahead.',
    };

  return (
    <div className={`fit-card-body p-5 flex flex-col gap-4 ${compact ? '' : 'h-full'}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#DC2626]">
            Tape Guide &middot; Manual Accuracy
          </p>
          <h3 className="font-display text-lg font-bold text-red-950 mt-0.5">
            Body Measurement Map
          </h3>
        </div>
        <span className="text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
          {heightCm} cm &middot; {weightKg} kg
        </span>
      </div>

      {/* Interactive SVG Silhouette */}
      <div className="relative rounded-2xl bg-[#FEF2F2]/75 border border-red-100 p-3 flex items-center justify-center">
        <svg
          viewBox="0 0 220 278"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`w-full ${compact ? 'max-w-[230px]' : 'max-w-[260px]'} h-auto select-none`}
          role="img"
          aria-label="Anatomical body measurement diagram showing chest, waist, hip, arms, and thighs"
        >
          {/* Subtle calibration grid lines */}
          <line x1="130" y1="16" x2="130" y2="262" stroke="#FECACA" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="56" y1="262" x2="204" y2="262" stroke="#FECACA" strokeWidth="1.5" strokeLinecap="round" />

          {/* Vertical height ruler line on far left */}
          <g className="cursor-pointer" onClick={() => setActiveZone('height')}>
            <line x1="62" y1="22" x2="62" y2="260" stroke={activeZone === 'height' ? '#DC2626' : '#FCA5A5'} strokeWidth="1.5" />
            <line x1="57" y1="22" x2="67" y2="22" stroke={activeZone === 'height' ? '#DC2626' : '#FCA5A5'} strokeWidth="1.5" />
            <line x1="57" y1="260" x2="67" y2="260" stroke={activeZone === 'height' ? '#DC2626' : '#FCA5A5'} strokeWidth="1.5" />
          </g>

          {/* Clean athletic human silhouette */}
          {/* Head */}
          <ellipse cx="130" cy="39" rx="14" ry="17" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
          {/* Neck */}
          <path d="M123 55V64H137V55" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
          {/* Torso + Arms + Legs */}
          <path
            d="M123 64
               C110 66, 98 70, 93 80
               L82 136
               C81 141, 86 144, 90 140
               L103 98
               L108 130
               C110 142, 108 153, 106 165
               L106 254
               C106 259, 118 260, 120 254
               L126 177
               C127 171, 133 171, 134 177
               L140 254
               C142 260, 154 259, 154 254
               L154 165
               C152 153, 150 142, 152 130
               L157 98
               L170 140
               C174 144, 179 141, 178 136
               L167 80
               C162 70, 150 66, 137 64 Z"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Subtle anatomical shading */}
          <path
            d="M112 76C124 81, 136 81, 148 76"
            stroke="#CBD5E1"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M117 118C125 121, 135 121, 143 118"
            stroke="#CBD5E1"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Interactive tape measurement lines */}
          {zones.map((z) => {
            const isActive = activeZone === z.key;
            const anchorX = z.align === 'end' ? z.x2 : z.x1;
            const leaderEnd = z.align === 'end' ? 196 : 24;
            return (
              <g
                key={z.key}
                className="cursor-pointer"
                onClick={() => setActiveZone(z.key)}
              >
                {/* Band across body */}
                <line
                  x1={z.x1}
                  y1={z.y}
                  x2={z.x2}
                  y2={z.y}
                  stroke={isActive ? '#DC2626' : '#F87171'}
                  strokeWidth={isActive ? 3.5 : 2}
                  strokeLinecap="round"
                  strokeDasharray={isActive ? undefined : '3 2.5'}
                />
                {/* Callout dot */}
                <circle
                  cx={anchorX}
                  cy={z.y}
                  r={isActive ? 4.5 : 3}
                  fill={isActive ? '#DC2626' : '#FFFFFF'}
                  stroke="#DC2626"
                  strokeWidth="1.8"
                />
                {/* Leader line */}
                <line
                  x1={anchorX}
                  y1={z.y}
                  x2={leaderEnd}
                  y2={z.y}
                  stroke={isActive ? '#DC2626' : '#FCA5A5'}
                  strokeWidth={isActive ? 1.5 : 1}
                />
                {/* Text Label */}
                <text
                  x={z.labelX}
                  y={z.y - 4}
                  textAnchor={z.align}
                  fontSize="9.5"
                  fontWeight={isActive ? '700' : '600'}
                  fill={isActive ? '#7F1D1D' : '#475569'}
                >
                  {z.label}
                </text>
                <text
                  x={z.labelX}
                  y={z.y + 8}
                  textAnchor={z.align}
                  fontSize="9.5"
                  fontWeight="700"
                  fill={isActive ? '#DC2626' : '#0F172A'}
                >
                  {z.value}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Quick-Select Zone Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {(['chest', 'waist', 'hip', 'arms', 'thighs', 'height'] as ZoneKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveZone(key)}
            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold capitalize transition fit-btn-press ${
              activeZone === key
                ? 'bg-[#DC2626] text-white'
                : 'bg-[#FEF2F2] text-red-900 border border-red-200/80 hover:bg-red-100/70'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {/* Active Zone Guidance */}
      <div className="rounded-xl bg-[#FEF2F2] border border-red-100 px-3.5 py-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-red-950">
            {activeSpec.label} placement
          </p>
          <p className="text-xs text-red-800/85 mt-0.5 leading-relaxed">
            {activeSpec.tip}
          </p>
        </div>
        <span className="font-display text-lg font-bold text-[#DC2626] tabular-nums shrink-0">
          {activeSpec.value}
        </span>
      </div>
    </div>
  );
}

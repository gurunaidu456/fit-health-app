import { useState } from 'react';
import { getExerciseDemoImage } from '../data/assets';
import type { IllustrationKey } from '../types/fit';
import { SmartImage } from './SmartImage';

interface ExerciseIllustrationProps {
  illustrationKey: IllustrationKey;
  exerciseName: string;
  className?: string;
}

/**
 * Displays studio exercise demonstration photography (with a clean toggle to
 * crisp anatomical red-and-charcoal vector diagrams) for consistent,
 * professional workout guidance cards.
 */
export function ExerciseIllustration({
  illustrationKey,
  exerciseName,
  className = 'w-full h-48',
}: ExerciseIllustrationProps) {
  const demoPhoto = getExerciseDemoImage(illustrationKey);
  const [view, setView] = useState<'photo' | 'diagram'>(demoPhoto ? 'photo' : 'diagram');

  return (
    <div className={`relative overflow-hidden rounded-2xl bg-[#FEF2F2]/60 border border-red-100 ${className}`}>
      {/* Clean Photo / Diagram switcher when studio photo exists */}
      {demoPhoto && (
        <div
          className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-0.5 rounded-lg bg-white/95 backdrop-blur-sm border border-red-100 p-0.5 shadow-sm"
          role="group"
          aria-label="Exercise visual view"
        >
          <button
            type="button"
            onClick={() => setView('photo')}
            className={`min-h-[26px] rounded-md px-2 text-[11px] font-semibold transition ${
              view === 'photo'
                ? 'bg-[#DC2626] text-white'
                : 'text-slate-600 hover:text-red-900'
            }`}
          >
            Demo
          </button>
          <button
            type="button"
            onClick={() => setView('diagram')}
            className={`min-h-[26px] rounded-md px-2 text-[11px] font-semibold transition ${
              view === 'diagram'
                ? 'bg-[#DC2626] text-white'
                : 'text-slate-600 hover:text-red-900'
            }`}
          >
            Diagram
          </button>
        </div>
      )}

      {demoPhoto && view === 'photo' ? (
        <div className="h-full w-full relative overflow-hidden">
          <SmartImage
            src={demoPhoto}
            alt={`${exerciseName} studio form demonstration`}
            tone="workout"
            className={`h-full w-full transition-transform duration-500 group-hover:scale-[1.03] ${
              illustrationKey === 'plank' ? 'object-contain bg-white p-2' : 'object-cover object-top'
            }`}
          />
          {illustrationKey !== 'plank' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-red-950/55 via-red-950/15 to-transparent" />
          )}
        </div>
      ) : (
        <div
          className="flex h-full w-full items-center justify-center bg-gradient-to-b from-white to-[#FEF2F2]/70 p-4"
          role="img"
          aria-label={`${exerciseName} anatomical form diagram`}
        >
          <svg
            viewBox="0 0 240 150"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-full w-full max-w-[260px]"
          >
            {/* Subtle studio calibration grid */}
            <line x1="20" y1="36" x2="220" y2="36" stroke="#FEE2E2" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="20" y1="80" x2="220" y2="80" stroke="#FEE2E2" strokeWidth="1" strokeDasharray="3 4" />
            <line x1="18" y1="128" x2="222" y2="128" stroke="#FECACA" strokeWidth="2.5" strokeLinecap="round" />

            {illustrationKey === 'squat' && (
              <g>
                <ellipse cx="116" cy="128" rx="42" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="102" cy="28" r="11.5" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M104 40L92 80" stroke="#0F172A" strokeWidth="9" strokeLinecap="round" />
                <path d="M103 48L150 51" stroke="#334155" strokeWidth="6.5" strokeLinecap="round" />
                <path d="M92 80L130 89" stroke="#DC2626" strokeWidth="12" strokeLinecap="round" />
                <circle cx="88" cy="82" r="7.5" fill="#DC2626" opacity="0.9" />
                <path d="M130 89L121 124H137" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
                {/* Angle cue */}
                <path d="M114 85 A16 16 0 0 1 126 101" stroke="#DC2626" strokeWidth="1.8" strokeDasharray="2 2" />
                <path d="M178 44V90M170 82L178 90L186 82" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
                <text x="178" y="34" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">DESCEND</text>
              </g>
            )}

            {illustrationKey === 'pushup' && (
              <g>
                <ellipse cx="116" cy="128" rx="68" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="168" cy="54" r="10.5" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M156 64L134 72" stroke="#DC2626" strokeWidth="11" strokeLinecap="round" />
                <path d="M134 72L56 108" stroke="#0F172A" strokeWidth="8" strokeLinecap="round" />
                <path d="M150 67L146 96L156 124" stroke="#DC2626" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M56 108L50 124" stroke="#0F172A" strokeWidth="6.5" strokeLinecap="round" />
                <path d="M196 56V98M189 91L196 98L203 91" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
                <text x="196" y="46" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">LOWER</text>
              </g>
            )}

            {illustrationKey === 'lunge' && (
              <g>
                <ellipse cx="116" cy="128" rx="58" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="116" cy="24" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M116 36L114 75" stroke="#0F172A" strokeWidth="8.5" strokeLinecap="round" />
                <path d="M115 47L128 66" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
                <path d="M114 75L152 80L152 124H166" stroke="#DC2626" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M114 75L84 96L62 124" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="112" cy="77" r="6.5" fill="#DC2626" opacity="0.9" />
                <text x="188" y="88" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">90° KNEE</text>
              </g>
            )}

            {illustrationKey === 'row' && (
              <g>
                <ellipse cx="112" cy="128" rx="44" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="154" cy="40" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M144 50L90 74" stroke="#DC2626" strokeWidth="11" strokeLinecap="round" />
                <path d="M90 74L100 100L94 124" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M135 53L118 75L128 96" stroke="#334155" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="119" y="94" width="18" height="8" rx="3.5" fill="#0F172A" />
                <path d="M174 82V50M167 57L174 50L181 57" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
                <text x="174" y="96" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">PULL UP</text>
              </g>
            )}

            {illustrationKey === 'deadlift' && (
              <g>
                <ellipse cx="112" cy="128" rx="42" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="150" cy="44" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M140 53L90 75" stroke="#0F172A" strokeWidth="9" strokeLinecap="round" />
                <path d="M90 75L104 100L100 124" stroke="#DC2626" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="86" cy="77" r="7.5" fill="#DC2626" opacity="0.9" />
                <path d="M134 57L132 108" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
                <circle cx="132" cy="112" r="10" fill="#0F172A" />
                <circle cx="132" cy="112" r="3.5" fill="#DC2626" />
                <text x="64" y="64" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">HINGE</text>
              </g>
            )}

            {illustrationKey === 'shoulder' && (
              <g>
                <ellipse cx="120" cy="128" rx="34" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="120" cy="40" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M120 52V90" stroke="#0F172A" strokeWidth="9.5" strokeLinecap="round" />
                <path d="M113 90L107 124M127 90L133 124" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" />
                <circle cx="102" cy="56" r="6.5" fill="#DC2626" />
                <circle cx="138" cy="56" r="6.5" fill="#DC2626" />
                <path d="M102 56L92 38L94 20M138 56L148 38L146 20" stroke="#DC2626" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="85" y="15" width="18" height="6.5" rx="3" fill="#0F172A" />
                <rect x="137" y="15" width="18" height="6.5" rx="3" fill="#0F172A" />
              </g>
            )}

            {illustrationKey === 'arm' && (
              <g>
                <ellipse cx="118" cy="128" rx="34" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="116" cy="28" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M116 40V88" stroke="#0F172A" strokeWidth="9.5" strokeLinecap="round" />
                <path d="M109 88L105 124M123 88L127 124" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" />
                <path d="M125 50L138 74L154 56" stroke="#DC2626" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="148" y="47" width="16" height="6.5" rx="3" fill="#0F172A" />
                <path d="M107 50L98 82" stroke="#334155" strokeWidth="6.5" strokeLinecap="round" />
                <path d="M166 78 A22 22 0 0 0 162 46" stroke="#DC2626" strokeWidth="2" strokeDasharray="3 2" />
              </g>
            )}

            {illustrationKey === 'cardio' && (
              <g>
                <ellipse cx="120" cy="128" rx="40" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="120" cy="26" r="11" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M120 38V80" stroke="#DC2626" strokeWidth="9.5" strokeLinecap="round" />
                <path d="M120 48L84 26M120 48L156 26" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
                <path d="M116 80L90 124M124 80L150 124" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" />
                <path d="M68 62Q120 42 172 62" stroke="#DC2626" strokeWidth="2" strokeDasharray="4 4" opacity="0.7" />
              </g>
            )}

            {(illustrationKey === 'core' || illustrationKey === 'plank') && (
              <g>
                <ellipse cx="120" cy="128" rx="68" ry="3.5" fill="#DC2626" opacity="0.1" />
                <circle cx="72" cy="88" r="10.5" stroke="#0F172A" strokeWidth="2.8" fill="#FFFFFF" />
                <path d="M84 98L134 98" stroke="#DC2626" strokeWidth="11.5" strokeLinecap="round" />
                <path d="M134 98L158 78L178 120" stroke="#0F172A" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M94 96L100 60" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
                <path d="M122 72L144 50" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
                <text x="110" y="118" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#991B1B">BRACE CORE</text>
              </g>
            )}
          </svg>
        </div>
      )}
    </div>
  );
}

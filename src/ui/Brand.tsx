export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <svg className={inverse ? 'ui-logo ui-logo-inverse' : 'ui-logo'} role="img" aria-label="ClinScribe"
      viewBox="0 0 196 38" width="196" height="38">
      <path className="ui-logo-stroke" d="M2 25c7 4 20-4 21-14 1-7-5-7-7 2-3 10 2 17 10 13 5-2 11-8 11-13 0-3-4-3-6 2-3 7 0 12 6 10l8-4h19"
        fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="70" y="29" fill="currentColor" fontSize="26" fontWeight="600" letterSpacing="-1">ClinScribe</text>
    </svg>
  )
}

/** A decorative pen stroke. Recording state and elapsed time are supplied by the recorder. */
export function InkWave({ active = false }: { active?: boolean }) {
  return (
    <svg className={active ? 'ui-wave ui-wave-active' : 'ui-wave'} viewBox="0 0 480 72"
      preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M2 49c11 1 12-4 20-2 14 4 26-13 37-31 10-17 16-15 15 4l-1 27c-1 19 5 22 13 6 7-14 12-21 19-11 4 6 8 6 14 6 7 0 9 7 17 5 16-5 24-48 38-48 11 0-1 50 11 49 7 0 12-23 21-17 7 6 6 13 19 10 17-7 16 4 33 2 18-2 19-1 34 0 22 1 46-1 68 0h118"
        fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

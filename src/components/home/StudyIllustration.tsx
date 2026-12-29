// Line drawing for the monochrome dashboard. Illustrated themes keep their own artwork.
export function StudyIllustration() {
  return (
    <svg className="study-illustration" viewBox="0 0 228 156" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g opacity=".32" strokeWidth="1">
        <ellipse cx="112" cy="84" rx="109" ry="32" transform="rotate(-25 112 84)" strokeDasharray="3 6" />
        <circle cx="74" cy="30" r="2.5" /><circle cx="194" cy="99" r="3" />
      </g>
      <g transform="rotate(-8 110 100)">
        <path fill="#191b22" d="M21 66 96 77l28 2 69-18v64q-52-1-83 15-30-16-89-11Z" />
        <path d="M26 63v61q52 0 83 13 39-15 79-16V57" />
        <path fill="#363840" d="M32 51q48 0 77 23 27-22 73-25v67q-46 0-73 17-28-17-77-15Z" />
        <path d="M109 74v59M39 55q44 3 69 22m5-2q22-17 62-22" />
        <g opacity=".74">
          <path d="M45 69q31 2 51 15M45 78q31 2 51 15M45 87q31 2 51 15M45 96q18 2 30 7M124 105q14-7 30-8M124 115q21-9 44-10" />
        </g>
        <path d="M55 119v22l8-6 8 9v-23" fill="currentColor" />
      </g>
      <g transform="rotate(39 157 54)">
        <path d="M150 18v60l7 17 7-17V18Z" fill="#1b1c22" />
        <path d="M150 29h14M150 35h14m-14 41h14m-10 10h6m-6-46v31"/>
        <rect x="150" y="10" width="14" height="16" rx="4" fill="currentColor" />
      </g>
      <path fill="currentColor" stroke="none" d="M100 8q1 16 14 17-13 1-14 17-1-16-14-17 13-1 14-17Zm101 26q1 11 10 12-9 1-10 12-1-11-10-12 9-1 10-12ZM26 34q0 8 8 9-8 1-8 9-1-8-8-9 7-1 8-9Z" />
    </svg>
  )
}

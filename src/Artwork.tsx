export function Logo(){
  return <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
    <path className="logo-pages" fill="#98d6ed" d="M2 8Q2 5 5 5H15L23 9V37L13 33H6Q2 33 2 29Z"/>
    <path className="logo-cover" fill="#0087bc" d="M5 4Q5 1 8 2L18 5Q20 5 20 8Q21 5 24 5L34 2Q38 1 38 5V28Q38 31 35 32L24 35Q21 36 20 38L17 35L8 32Q5 31 5 28Z"/>
    <path className="logo-spine" fill="#006b9e" d="M20 8Q21 5 24 5L34 2Q38 1 38 5V28Q38 31 35 32L24 35Q21 36 20 38Z"/>
    <path d="m12 18 6 6 12-13" fill="none" className="logo-mark" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
export function Books(){
  return <svg className="books" viewBox="0 0 204 163" aria-hidden="true">
    <defs>
      <linearGradient id="cover" x1="0" y1="1" x2="1" y2="0">
        <stop stopColor="#2862dd"/><stop offset="1" stopColor="#6899ff"/>
      </linearGradient>
      <linearGradient id="paper"><stop stopColor="#d2e2ff"/><stop offset=".88" stopColor="#fafcff"/></linearGradient>
    </defs>
    <ellipse cx="112" cy="139" rx="76" ry="12" fill="#c0d5fe" opacity=".48"/>
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 105Q-1 54 76 28T188 66" stroke="#86abfc" fill="none" strokeDasharray="4 6"/>
      <path d="m45 98 81-25 63 30-81 43-66-27q-8-12 3-21" fill="#244cc1"/>
      <path d="m102 127 83-36q-4 7-1 14l-78 37" fill="url(#paper)"/>
      <path d="m42 98 83-32 64 26-84 39z" fill="#82adff"/>
      <path d="m104 130 2 15-63-26q-11-10-1-21z" fill="#2e60de"/>
      <path d="m49 108 28 13m-27-8 15 7" stroke="#b3d6ff" strokeWidth="2"/>
      <path d="m32 86 76-28 61 28-77 36-59-24q-4-6-1-12" fill="#86b0ff"/>
      <path d="m35 85 59 20-2 14-56-23q-4-6-1-11" fill="white"/>
      <path d="m38 90 49 20m-41-13 40 17" stroke="#ccdcf8"/>
      <path d="m90 105 79-32q5 6 0 14l-78 35q-4-8-1-17" fill="#5087f2"/>
      <path d="m163 76-60 26" stroke="#bcd4ff" strokeWidth="2"/>
      <path d="m65 98 11 5-3 19-5-7-7 2z" fill="#ffa64d"/>
      <path d="m22 75 68 28 87-38-69-22z" fill="#1c49b7"/>
      <path d="m21 64 69 19 85-31q-2 6 2 11L90 99 22 74Z" fill="url(#paper)"/>
      <path d="m21 62 68-31 85 19-84 37z" fill="#abcaff"/>
      <path d="m21 56 87-32 66 22-84 38z" fill="url(#cover)"/>
      <path d="M21 56q-8 8 1 20l68 27q-5-9 0-19z" fill="#2c65dc"/>
      <path d="m32 59 85-31m-84 37 32 13" fill="none" stroke="#90b6ff" strokeWidth="3"/>
      <path d="m98 88 72-31m-69 36 54-23" stroke="#b1cbf9"/>
      <path d="m54 59 46-18 28 9-46 19z" fill="#fff"/>
      <path d="m69 58 31-12m-22 15 23-9" stroke="#80abff" strokeWidth="2.6"/>
      <path d="m124 69 12-5 3 19-8-2-5 8z" fill="#f9ad41"/>
      <g transform="translate(128 58) rotate(-53)">
        <path d="M0 0 13-5H66V6H13Z" fill="#ffbb48"/><path d="M13 2H66V6H13Z" fill="#fc8a31"/>
        <path d="M0 0 13-5V6Z" fill="#ffdea8"/><path d="M0 0 6-2V3Z" fill="#233875"/>
        <path d="M64-5H74Q78-5 78 0T74 6H64Z" fill="#5279ec"/><path d="M63-5H68V6H63Z" fill="#e3efff"/>
      </g>
      <path fill="#f7ae30" d="M46 17Q47 26 55 27Q47 28 46 37Q44 28 36 27Q44 26 46 17Z"/>
      <path stroke="#669dff" strokeWidth="2" d="M15 40v9m-4-4h8m164 34v9m-4-4h8"/>
    </g>
  </svg>
}

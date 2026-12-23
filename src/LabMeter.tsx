import { Orbit } from 'lucide-react'

export function LabMeter({ day }: { day: boolean }) {
  return (
    <div className="lab-meter" role="img" aria-label="世界线变动率 1.048596">
      <div className="lab-tubes" aria-hidden="true">
        {Array.from('1.048596', (n, i) => (
          <span key={i} className={n === '.' ? 'separator' : ''}>
            {n}
          </span>
        ))}
      </div>
      <div className="lab-badge" aria-hidden="true">
        <b>
          <Orbit size={14} />
          STEINS;GATE
        </b>
        <span>{day ? 'LAB LOG' : 'DIVERGENCE'} / 004</span>
      </div>
    </div>
  )
}

export function WorldLines() {
  return (
    <svg className="world-lines" viewBox="0 0 420 270" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <path d="M0 156H82L175 63H250L292 21H420M0 162H89L137 114H316L370 60H420M0 180H83L139 236H309L343 270" />
        <path
          d="M0 152H76L178 50H420M0 166H93L125 134H303L413 244M0 174H98L143 219H420"
          strokeDasharray="4 6"
        />
        <path d="M0 170H98L186 82H312L357 37H420" stroke="var(--accent)" strokeWidth="2" />
        <circle cx="241" cy="143" r="109" strokeDasharray="2 9" strokeWidth="6" />
        <circle cx="241" cy="143" r="97" />
        <circle cx="241" cy="143" r="91" strokeDasharray="58 14" />
      </g>
      <g fill="var(--accent)">
        <circle cx="98" cy="170" r="4" />
        <circle cx="186" cy="82" r="5" />
        <circle cx="357" cy="37" r="4" />
      </g>
    </svg>
  )
}

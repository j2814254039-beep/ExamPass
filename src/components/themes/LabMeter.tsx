import { Orbit } from 'lucide-react'

// Single-stroke numerals evoke the curved wire cathodes in a Nixie tube,
// instead of the rectangular segments of an LCD.
const cathodes: Record<string,string> = {
  '0':'M15 5 C6 5 5 14 5 23 V32 C5 44 8 49 15 49 C23 49 26 43 26 32 V22 C26 11 23 5 15 5 Z',
  '1':'M8 14 L15 5 V48 M7 48 H24',
  '2':'M5 15 C5 2 26 2 26 16 C26 26 5 33 5 48 H26',
  '3':'M5 9 C11 3 25 2 26 15 C26 24 20 26 13 26 C21 26 26 30 26 38 C26 51 10 52 5 45',
  '4':'M23 6 L4 33 H27 M23 6 V49',
  '5':'M26 7 H7 L5 27 C13 19 26 23 26 36 C26 50 12 53 5 45',
  '6':'M25 10 C8 -1 5 16 5 30 V36 C5 53 26 54 26 36 C26 23 12 20 5 31',
  '7':'M4 7 H26 L11 49',
  '8':'M15 5 C1 5 1 25 15 26 C28 26 30 48 15 49 C0 48 0 27 15 26 C29 25 29 5 15 5 Z',
  '9':'M26 24 C19 35 5 32 5 18 C5 1 26 1 26 19 V31 C26 44 20 54 7 46',
}

export function LabMeter({ day }: { day: boolean }) {
  const number='1.048596'
  return (
    <div className="lab-meter" role="img" aria-label="世界线变动率 1.048596">
      <div className="lab-tubes" aria-hidden="true">
        <svg className="nixie-display" viewBox="0 0 307 88" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="nixie-glass" x1="0" x2="1" y1="0" y2=".4">
              <stop stopColor="#423e29"/><stop offset=".19" stopColor="#180e0b"/><stop offset=".72" stopColor="#30180e"/><stop offset="1" stopColor="#453b2b"/>
            </linearGradient>
            <linearGradient id="nixie-base" x2="0" y2="1">
              <stop stopColor="#545146"/><stop offset=".35" stopColor="#151815"/><stop offset="1" stopColor="#363029"/>
            </linearGradient>
            <radialGradient id="nixie-halo"><stop stopColor="#fe7b17" stopOpacity=".52"/><stop offset="1" stopColor="#f60" stopOpacity="0"/></radialGradient>
            <pattern id="nixie-mesh" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0L4 4M4 0L0 4" stroke="#f5c481" strokeWidth=".3" opacity=".25"/></pattern>
            <filter id="nixie-glow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="2.4"/></filter>
          </defs>
          <rect x="1" y="1" width="305" height="86" rx="9" fill="#221e19" stroke="#726450" strokeWidth="1"/>
          <rect x="5" y="5" width="297" height="78" rx="6" fill="#101411" stroke="#423b31"/>
          {[7,300].flatMap(x=>[7,81].map(y=><g key={x+':'+y}><circle cx={x} cy={y} r="2.3" fill="#655f4f"/><path d={`M${x-1.2} ${y+1.2}l2.4 -2.4`} stroke="#171a16" strokeWidth=".65"/></g>))}
          {Array.from(number, (n,i)=>{
            const x=n==='.'?49: i===0?10:64+(i-2)*39
            if(n==='.')return <g key={i} data-decimal="true" transform={`translate(${x},6)`}><rect x="1" y="49" width="12" height="20" rx="6" fill="url(#nixie-glass)" stroke="#725139"/><rect x="1" y="68" width="12" height="6" rx="2" fill="url(#nixie-base)" stroke="#605a4a" strokeWidth=".7"/><circle cx="7" cy="59" r="5" fill="#f50" opacity=".7" filter="url(#nixie-glow)"/><circle cx="7" cy="59" r="2.2" fill="#ffcc7c"/></g>
            return <g key={i} transform={`translate(${x},6)`}>
              <path d="M2 64V20C2 8 10 1 19 1S36 8 36 20V64Z" fill="url(#nixie-glass)" stroke="#846c4f" strokeWidth=".75"/>
              <path d="M5 60V20C5 9 11 5 19 5S33 9 33 20V60Z" fill="url(#nixie-mesh)"/>
              <ellipse cx="19" cy="35" rx="16" ry="29" fill="url(#nixie-halo)"/>
              <g transform="translate(7,13) scale(.79,.88)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d={cathodes['8']} stroke="#b68b67" strokeWidth=".6" opacity=".18"/>
                <path d={cathodes[n]} stroke="#ff4100" strokeWidth="5" opacity=".72" filter="url(#nixie-glow)"/>
                <path d={cathodes[n]} stroke="#ff9a35" strokeWidth="2.6"/>
                <path d={cathodes[n]} stroke="#ffe6a6" strokeWidth="1.05"/>
              </g>
              <path d="M8 53V17Q8 8 15 7M29 12Q33 18 33 27" stroke="#fff8d2" strokeOpacity=".37" strokeWidth="1" fill="none" strokeLinecap="round"/>
              <rect x="1" y="62" width="36" height="12" rx="2" fill="url(#nixie-base)" stroke="#605a4a" strokeWidth=".7"/>
              <path d="M6 68H32M13 73V77M25 73V77" stroke="#a7834e" strokeOpacity=".8" fill="none"/>
            </g>
          })}
        </svg>
      </div>
      <div className="lab-badge" aria-hidden="true">
        <b><Orbit size={14}/> STEINS;GATE</b>
        <span>{day ? 'LAB LOG' : 'DIVERGENCE'} / 004</span>
        <span className="lab-status"><i/> WORLD LINE · STABLE</span>
      </div>
    </div>
  )
}

const terminalLines = [
  'LAB_MEM[004] :: ONLINE',
  '0x01  read_divergence();',
  '0x02  verify(world_line);',
  '0x03  sync(memory_state);',
  '0x04  if (stable) commit();',
  '> EL PSY KONGROO_',
]

/** Static decorative terminal text; no simulated background workload. */
export function LabTerminal({variant='hero'}:{variant?:'hero'|'rail'|'shift'}){
  const lines=variant==='shift' ? [
    '> INIT WORLD_LINE_SHIFT',
    '0x01  lock_observer();',
    '0x02  divergence.scan();',
    '0x03  redirect(1.048596);',
    '0x04  verify_causality();',
    '> READING STEINER_',
  ] : terminalLines
  return <div className={'lab-terminal lab-terminal--'+variant} aria-hidden="true">
    <span className="lab-terminal-title">FGL / TERMINAL<span>● ● ●</span></span>
    {lines.map(line=><span key={line}>{line}</span>)}
  </div>
}

export function WorldLines() {
  return (
    <>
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
    <LabTerminal/>
    </>
  )
}

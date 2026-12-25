import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Logo } from './Artwork.tsx'
import { LabTerminal } from './LabMeter.tsx'

/** Decorative and non-blocking. The associated button or card keeps its status text. */
export function CharacterLoader({size=24,className=''}:{size?:number;className?:string}){
  return <span className={'character-loader '+className} style={{'--loader-size':size+'px'} as CSSProperties} aria-hidden="true">
    <span className="loader-character"/><span className="loader-dots"><i/><i/><i/></span>
  </span>
}

export function LaunchMotion({logo}:{logo:string}){
  return createPortal(<div className="launch-motion" aria-hidden="true">
    <div className="launch-emblem"><Logo src={logo}/><strong>ExamPass</strong><small>YOUR STUDY SPACE</small><span className="launch-progress"/></div>
  </div>, document.body)
}

export function WorldlineMotion(){
  return createPortal(<div className="worldline-motion" aria-hidden="true">
    <span className="worldline-scan"/>
    <LabTerminal variant="shift"/>
    <span className="worldline-terminal-footer">FGL::004 &nbsp; | &nbsp; DIVERGENCE CHECKSUM &nbsp; [ OK ]</span>
    <div className="worldline-center">
      <small>FUTURE GADGET LABORATORY</small>
      <div className="worldline-digits">
        <span className="worldline-old">0.571046</span>
        <span className="worldline-new">1.048596</span>
      </div>
      <i className="worldline-rule"/>
      <strong>WORLD LINE SHIFT</strong>
      <small>EL PSY KONGROO</small>
    </div>
  </div>, document.body)
}

import CFB from 'cfb'
import { equationTex } from './equation.ts'

import { unreadable } from '../../shared/formula.ts'

// Read the stored equation only. Do not launch OLE objects or load linked files.
export function embeddedEquation(bytes: Uint8Array) {
  if (bytes.length < 512 || bytes.length > 1024 * 1024 || bytes[0] !== 0xd0 || bytes[1] !== 0xcf)
    return unreadable
  try {
    const raw = CFB.find(CFB.parse(bytes), '/Equation Native')?.content
    if (!raw || raw.length < 28 || raw.length > 131072) throw Error()
    const stream = Uint8Array.from(raw)
    const header = new DataView(stream.buffer)
    const offset = header.getUint16(0, true),
      length = header.getUint32(8, true)
    if (offset < 28 || offset + length > stream.length) throw Error()
    const tex = equationTex(stream.subarray(offset, offset + length))
    return tex ? '\\(' + tex + '\\)' : ''
  } catch {
    return unreadable
  }
}

// StyleTextPropAtom carries the baseline shift separately from the text.
// Only apply a run when both paragraph and character lengths match the source.
export function styledPptText(value: string, style: Uint8Array) {
  const view = new DataView(style.buffer, style.byteOffset, style.length)
  let pos = 0
  function uint() {
    const n = view.getUint32(pos, true)
    pos += 4
    return n
  }
  try {
    let count = 0
    while (count <= value.length) {
      const length = uint()
      count += length
      pos += 2
      const mask = uint()
      if (!length || mask & ~0x2ffdff) return value
      if (mask & 15) pos += 2
      for (const flag of [16, 64, 128, 256, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 0xe0000, 0x200000])
        if (mask & flag) pos += 2
      if (mask & 32) pos += 4
    }
    if (count !== value.length + 1) return value
    let from = 0,
      result = ''
    while (from < count) {
      const length = uint(),
        mask = uint()
      if (!length || mask & ~0xffffff) return value
      if (mask & 0xffff) pos += 2
      for (const flag of [0x10000, 0x200000, 0x400000, 0x800000, 0x20000]) if (mask & flag) pos += 2
      if (mask & 0x40000) pos += 4
      const shift = mask & 0x80000 ? view.getInt16(pos, true) : 0
      if (mask & 0x80000) pos += 2
      const run = value.slice(from, from + length)
      if (shift && /^[a-zA-Z0-9+\-]+$/.test(run.trim())) {
        const base = result.match(/[A-Za-z0-9]$/)?.[0]
        if (base)
          result =
            result.slice(0, -1) +
            '\\(' +
            base +
            (shift > 0 ? '^' : '_') +
            '{' +
            run.trim() +
            '}\\)' +
            run.slice(run.trimEnd().length)
        else result += run
      } else result += run
      from += length
    }
    return from === count && pos === style.length ? result : value
  } catch {
    return value
  }
}

import { createCanvas, Image } from '@napi-rs/canvas'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const mark = readFileSync('src/art/mark.svg', 'utf8')
// Keep the gold nib and stars. Tint the paper and shaft using the same paths as the launcher.
const palettes = {
  anime: {
    sky: ['#058cc7', '#01448a'],
    feather: ['#ffffff', '#f2fdff', '#b7f2ff'],
    shaft: ['#6bf5ef', '#05b4eb', '#0061bc'],
  },
  sakura: {
    sky: ['#eb7390', '#962349'],
    feather: ['#ffffff', '#fff8f4', '#ffd3cb'],
    shaft: ['#ffc8b3', '#ff87a1', '#bd244f'],
  },
  night: { sky: ['#342da3', '#100d36'] },
  manga: {
    sky: ['#393040', '#140f19'],
    feather: ['#fffefa', '#fff6ce', '#ffda59'],
    shaft: ['#ffdf45', '#ffb300', '#f07319'],
  },
  'minimal-light': {
    sky: ['#27272a', '#111113'],
    feather: ['#ffffff', '#f4f4f5', '#d4d4d8'],
    shaft: ['#e4e4e7', '#a1a1aa', '#71717a'],
  },
  'minimal-dark': {
    sky: ['#18181b', '#09090b'],
    feather: ['#fafafa', '#e4e4e7', '#a1a1aa'],
    shaft: ['#d4d4d8', '#71717a', '#3f3f46'],
  },
  'steins-gate': {
    sky: ['#1f140d', '#090b0f'],
    feather: ['#fff3e0', '#ffc98b', '#ff8c38'],
    shaft: ['#ff9d42', '#ff6a00', '#a63600'],
  },
  'steins-gate-light': {
    sky: ['#d95d0a', '#7c2d08'],
    feather: ['#fffdf8', '#fff3e0', '#ffd8a8'],
    shaft: ['#ffb066', '#e86812', '#9a3408'],
  },
}

function tintedMark(palette) {
  return mark.replace(
    /<linearGradient id="(feather|shaft)"[^>]*>[\s\S]*?<\/linearGradient>/g,
    (gradient, id) => {
      const colors = palette[id]
      if (!colors) return gradient
      let index = 0
      return gradient.replace(/stop-color="#[\da-f]{6}"/gi, () => 'stop-color="' + colors[index++] + '"')
    },
  )
}

// Rasterize the vector at the target size so even a 16 px taskbar icon stays sharp.
export function iconPng(size, adaptive = false, theme = 'night') {
  const palette = palettes[theme]
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  if (!adaptive) {
    const background = ctx.createLinearGradient(0, 0, size * 0.55, size)
    background.addColorStop(0, palette.sky[0])
    background.addColorStop(1, palette.sky[1])
    ctx.fillStyle = background
    ctx.beginPath()
    ctx.roundRect(0, 0, size, size, size * 0.235)
    ctx.fill()
  }
  // Android supplies its own background and mask. Keep the design inside the central 66 dp of a 108 dp layer.
  const inset = adaptive ? size * (21 / 108) : 0
  const image = new Image(size - 2 * inset, size - 2 * inset)
  image.src = Buffer.from(tintedMark(palette))
  ctx.drawImage(image, inset, inset)
  return canvas.toBuffer('image/png')
}

export function windowsIcon(theme = 'night') {
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
  const images = sizes.map((size) => iconPng(size, false, theme))
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach((png, i) => {
    const entry = 6 + i * 16
    header[entry] = header[entry + 1] = sizes[i] % 256 // ICO encodes 256 px as zero.
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...images])
}

if (import.meta.main) {
  mkdirSync('build', { recursive: true })
  writeFileSync('build/logo.png', iconPng(256))
  writeFileSync('build/logo.ico', windowsIcon())
  writeFileSync('build/logo_foreground.png', iconPng(432, true))
}

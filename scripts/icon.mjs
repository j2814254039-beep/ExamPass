import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const brand = readFileSync('src/Artwork.tsx', 'utf8').split('</svg>')[0].split('aria-hidden="true">')[1]
// App launcher assets use the same checkmark and book as the navigation bar.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-7 -7 54 54"><rect x="-7" y="-7" width="54" height="54" rx="12" fill="white"/>${brand}</svg>`
const canvas = createCanvas(256, 256)
canvas.getContext('2d').drawImage(await loadImage(Buffer.from(svg)), 0, 0)
const png = canvas.toBuffer('image/png')
mkdirSync('build', { recursive: true })
writeFileSync('build/logo.png', png)
const header = Buffer.from([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0])
header.writeUInt32LE(png.length, 14)
writeFileSync('build/logo.ico', Buffer.concat([header, png]))

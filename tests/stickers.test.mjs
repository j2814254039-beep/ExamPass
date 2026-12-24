import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'

for (const theme of ['steins-gate', 'steins-gate-light']) {
  test(`${theme} keeps a consistent portrait size and transparent hair outline`, async () => {
    for (const pose of ['main', 'go', 'write', 'books', 'read', 'chat', 'love', 'hint', 'cheer', 'oops']) {
      const image = await loadImage(`src/art/${theme}/${pose}.webp`)
      assert.deepEqual([image.width, image.height], [384, 384], pose)
      const ctx = createCanvas(384, 384).getContext('2d')
      ctx.drawImage(image, 0, 0)
      const pixels = ctx.getImageData(0, 0, 384, 384).data
      // Sample the crown and the sides above the ears, away from props and the white coat.
      const first = (x, y, dx, dy) => {
        while (pixels[(y * 384 + x) * 4 + 3] < 128) {
          x += dx
          y += dy
          assert.ok(x >= 0 && x < 384 && y < 384, pose)
        }
        const i = (y * 384 + x) * 4
        assert.ok(Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 180, pose + ' white fringe')
        return dx ? x : y
      }
      assert.ok(Math.abs(first(192, 0, 0, 1) - 30) <= 5, pose + ' crown')
      const width = first(383, 155, -1, 0) - first(0, 155, 1, 0) + 1
      assert.ok(Math.abs(width - 264) <= 8, pose + ' head width ' + width)
    }
  })
}

// Display the original WebP inside an SVG. Only pale pixels touching the outer
// silhouette are clipped. Pure alpha erosion would cut into the coat and hair.
export function stickerUrl(theme, pose, bytes) {
  const original = 'data:image/webp;base64,' + bytes
  if (!theme.startsWith('steins-gate') || pose === 'scene') return original
  const rim =
    theme === 'steins-gate-light' ? ['love', 'go', 'hint', 'books', 'read', 'oops'] : ['books', 'read']
  if (!rim.includes(pose)) return original
  const radius = pose === 'oops' ? 4 : theme.endsWith('light') ? 8 : 6
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 384 384" width="384" height="384">
    <filter id="edge" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="erode" radius="${radius}" result="core"/>
      <feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 4 4 0 -2.3" result="pale"/>
      <feMorphology in="pale" operator="dilate" radius="1.2" result="matte"/>
      <feComposite in="matte" in2="core" operator="out" result="rim"/>
      <feComposite in="SourceGraphic" in2="rim" operator="out"/>
    </filter>
    <image width="384" height="384" xlink:href="${original}" filter="url(#edge)"/>
  </svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

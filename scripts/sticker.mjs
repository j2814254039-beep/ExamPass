// Each sticker already has a real alpha channel; preserve its own silhouette.
export function stickerUrl(_theme, _pose, bytes) {
  return 'data:image/webp;base64,' + bytes
}

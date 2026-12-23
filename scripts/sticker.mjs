// Silhouettes just inside the printed outlines of the original 384 × 384 stickers.
// A vector clip scales down to the navigation icons without erasing white sleeves.
const day = {
  read: 'M77 129 C77 65 128 18 191 18 C259 18 307 69 307 139 L305 216 C303 281 333 311 333 349 Q332 362 327 368 Q331 345 315 318 Q326 365 310 373 H71 Q61 355 70 315 Q48 348 61 370 Q39 355 74 295 Q99 246 78 180 Z',
  books: 'M79 135 C79 63 132 19 191 19 C255 19 302 67 302 136 L299 207 C299 275 336 305 335 350 Q336 360 327 369 Q333 345 313 313 Q326 344 313 373 H71 Q55 349 73 313 Q47 343 60 370 Q29 353 69 283 C90 238 79 205 79 135 Z',
  hint: 'M85 133 C84 62 130 17 192 17 C257 17 302 64 300 132 C294 212 297 226 318 286 Q337 341 323 375 H319 Q326 344 306 307 Q319 346 310 375 H78 Q66 350 77 316 Q60 348 67 375 H63 Q47 342 71 279 C90 219 87 189 85 133 Z',
  love: 'M82 137 C82 62 128 16 187 16 C251 16 294 62 294 130 Q292 215 317 282 Q337 343 323 374 H54 Q43 344 57 303 Q92 219 82 137 Z M304 39 Q308 27 321 35 Q333 28 341 39 Q343 46 323 62 Q305 52 304 39 Z M45 64 Q48 49 61 60 Q78 48 77 65 Q73 77 60 83 Q44 75 45 64 Z M47 91 Q52 85 58 91 Q65 84 69 92 Q65 102 56 104 Z',
  go: 'M89 131 C89 58 137 19 202 19 C267 19 315 65 315 136 C311 209 311 240 332 294 Q362 349 330 370 Q344 348 324 318 Q332 348 319 369 H96 Q80 357 86 314 Q66 348 81 372 Q45 364 74 281 L60 258 Q48 261 41 250 L33 245 L36 232 L45 218 Q26 195 37 195 L59 219 L80 222 L96 238 Z',
  oops: 'M85 132 C85 58 123 12 182 12 C252 12 282 71 281 131 Q281 214 328 266 Q351 308 332 384 H43 L61 305 L41 287 Q36 279 49 286 L66 294 L51 267 Q50 260 58 264 L74 284 L62 244 Q62 234 71 248 L83 273 L76 244 Q76 234 85 245 L94 257 Q84 197 85 132 Z',
}
const night = {
  books: 'M45 146 C45 70 97 16 166 16 C233 16 281 68 281 140 L280 201 C280 249 321 278 336 328 Q343 349 332 370 Q337 351 328 328 Q323 365 308 374 H84 L89 312 Q78 310 75 292 L80 280 L87 300 L85 265 L68 251 L50 184 L60 238 Q44 205 45 146 Z',
}
export function stickerUrl(theme, pose, bytes) {
  const original = 'data:image/webp;base64,' + bytes
  const path = theme === 'steins-gate-light' ? day[pose] : theme === 'steins-gate' ? night[pose] : null
  if (!path) return original
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 384 384" width="384" height="384">
    <clipPath id="silhouette"><path d="${path}"/></clipPath>
    <image width="384" height="384" xlink:href="${original}" clip-path="url(#silhouette)"/>
  </svg>`
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

// Gera os ícones PNG do PWA sem dependências: anel de história creme sobre tomate.
// Uso: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const TOMATO = [0xc8, 0x43, 0x1f]
const CREAM = [0xff, 0xf6, 0xec]
const MANGO = [0xf2, 0xa5, 0x41]

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

/** scale: raio do anel em fração do lado (menor no maskable, para caber na zona segura). */
function icon(size, scale) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const c = size / 2
  const outer = size * scale
  const ringW = outer * 0.16
  const inner = outer - ringW - outer * 0.12
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      // 4x supersampling para borda lisa
      let acc = [0, 0, 0]
      for (let sy = 0; sy < 2; sy++)
        for (let sx = 0; sx < 2; sx++) {
          const d = Math.hypot(x + (sx + 0.5) / 2 - c, y + (sy + 0.5) / 2 - c)
          const col = d <= inner ? MANGO : d <= outer && d >= outer - ringW ? CREAM : TOMATO
          acc = acc.map((v, i) => v + col[i])
        }
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = acc[0] / 4
      raw[o + 1] = acc[1] / 4
      raw[o + 2] = acc[2] / 4
      raw[o + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

writeFileSync('public/icons/icon-192.png', icon(192, 0.36))
writeFileSync('public/icons/icon-512.png', icon(512, 0.36))
writeFileSync('public/icons/maskable-512.png', icon(512, 0.28))
writeFileSync('public/icons/apple-touch-icon.png', icon(180, 0.34))
console.log('ícones gerados em public/icons')

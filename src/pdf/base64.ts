export function toBase64(bytes: Uint8Array) {
  let binary = ''
  // In pieces, because one call cannot take millions of arguments.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  }
  return btoa(binary)
}

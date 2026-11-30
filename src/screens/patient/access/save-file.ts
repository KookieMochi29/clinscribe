/** Hands the browser a file that arrived as base64, so Patients never get a storage address. */
export function saveBase64File(fileName: string, mimeType: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Some browsers read the file after click() returns, so release it later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

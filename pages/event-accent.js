// Kept shared by the live preview and API so a previewed accent can be saved.
export const brandAccent = '#ffd05b'

export function validAccent(value) {
  if (typeof value !== 'string' || !/^#[a-f0-9]{6}$/i.test(value)) return false
  const [r,g,b] = [1,3,5].map(offset => {
    const channel = parseInt(value.slice(offset,offset+2),16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel+.055)/1.055)**2.4
  })
  // Keep the 4.5:1 contrast floor against navy ink on both light and dark pages.
  return .2126*r + .7152*g + .0722*b >= .42
}

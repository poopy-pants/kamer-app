const OS = /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Linux'
/** Why asking didn't work, in plain words. Not everything that goes wrong is the connection. */
export function whyNot(e: unknown) {
  const t = String(e instanceof Error ? e.message : e)
  if (/platforms? .*found in the response|valid release JSON/i.test(t)) return `A new version is still being prepared for ${OS}. Try again in a few minutes.`
  return 'Kamer couldn’t reach GitHub. Check your connection and try again.'
}

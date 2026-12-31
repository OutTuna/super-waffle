import sealed from './sealed.json'

export type Content = {
  avatar: string
  caption: string
  links: { name: string; handle: string; href: string; copy?: boolean }[]
}

export const idleLimit = 10 * 60 * 1000
const sessionKey = 'vault'

const toBytes = (text: string) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0))
const toText = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))

async function decrypt(key: CryptoKey): Promise<Content> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toBytes(sealed.iv) },
    key,
    toBytes(sealed.data),
  )
  return JSON.parse(new TextDecoder().decode(plain))
}

/** Resolves to null when the passphrase is wrong. */
export async function unlock(phrase: string): Promise<Content | null> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(phrase.trim().normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toBytes(sealed.salt),
      iterations: sealed.iterations,
    },
    base,
    { name: 'AES-GCM', length: 256 },
    true,
    ['decrypt'],
  )
  let content: Content
  try {
    content = await decrypt(key)
  } catch {
    return null
  }
  remember(toText(await crypto.subtle.exportKey('raw', key)))
  return content
}

// The derived key (never the passphrase) stays in this tab, so a reload does
// not ask again. It expires with the idle limit and when the tab closes.
function remember(key: string) {
  try {
    sessionStorage.setItem(sessionKey, JSON.stringify({ key, seen: Date.now() }))
  } catch {
    /* Without storage, a reload simply asks for the passphrase again. */
  }
}

export function touchSession() {
  try {
    const saved = sessionStorage.getItem(sessionKey)
    if (saved) remember(JSON.parse(saved).key)
  } catch {
    /* Nothing to refresh. */
  }
}

export function forget() {
  try {
    sessionStorage.removeItem(sessionKey)
  } catch {
    /* Nothing was stored. */
  }
}

export async function resume(): Promise<Content | null> {
  try {
    const saved = sessionStorage.getItem(sessionKey)
    if (!saved) return null
    const { key, seen } = JSON.parse(saved)
    if (Date.now() - seen < idleLimit) {
      return await decrypt(
        await crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, [
          'decrypt',
        ]),
      )
    }
  } catch {
    /* Stale or damaged: fall through and forget it. */
  }
  forget()
  return null
}

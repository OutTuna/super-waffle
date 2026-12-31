// Seals vault/content.json into src/sealed.json, or opens it again.
//   npm run seal     encrypt vault/content.json with vault/passphrase.txt
//   npm run unseal   restore vault/content.json from src/sealed.json
// Everything in vault/ is git-ignored. Only the encrypted file is committed.
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { webcrypto as crypto, randomInt } from 'node:crypto'

const contentPath = 'vault/content.json'
const phrasePath = 'vault/passphrase.txt'
const sealedPath = 'src/sealed.json'
const privateStep = 'vault/mark.mjs'
const iterations = 600_000
const minLength = 16

const b64 = (bytes) => Buffer.from(bytes).toString('base64')
const fail = (message) => {
  console.error(message)
  process.exit(1)
}

function readPhrase() {
  if (!existsSync(phrasePath)) return null
  return readFileSync(phrasePath, 'utf8').replace(/^\uFEFF/, '').trim().normalize('NFC')
}

function createPhrase() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  const phrase = Array.from({ length: 5 }, () =>
    Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(''),
  ).join('-')
  writeFileSync(phrasePath, phrase + '\n')
  console.log(`Created a random passphrase in ${phrasePath}`)
  return phrase
}

async function deriveKey(phrase, salt, rounds) {
  const base = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(phrase), 'PBKDF2', false, ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
}

async function open(phrase) {
  const sealed = JSON.parse(readFileSync(sealedPath, 'utf8'))
  const key = await deriveKey(phrase, Buffer.from(sealed.salt, 'base64'), sealed.iterations)
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(sealed.iv, 'base64') },
    key, Buffer.from(sealed.data, 'base64'),
  )
  return JSON.parse(new TextDecoder().decode(plain))
}

mkdirSync('vault', { recursive: true })
const command = process.argv[2]

if (command === 'seal') {
  if (!existsSync(contentPath)) fail(`${contentPath} is missing. Run npm run unseal first.`)
  const content = JSON.parse(readFileSync(contentPath, 'utf8'))
  // The avatar is a file in vault/; it is sealed together with the text.
  if (!content.avatar.startsWith('data:'))
    content.avatar = `data:image/jpeg;base64,${b64(readFileSync(`vault/${content.avatar}`))}`
  const phrase = readPhrase() ?? createPhrase()
  if (phrase.length < minLength)
    fail(`The passphrase needs at least ${minLength} characters: anyone can download the sealed file and guess offline.`)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(phrase, salt, iterations)
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(content)),
  )
  writeFileSync(
    sealedPath,
    JSON.stringify({ iterations, salt: b64(salt), iv: b64(iv), data: b64(data) }) + '\n',
  )
  await open(phrase)
  if (existsSync(privateStep)) (await import('../vault/mark.mjs')).writeMark(phrase)
  else console.warn(`${privateStep} is missing: src/mark.json still belongs to the old passphrase.`)
  console.log(`Sealed ${contentPath} into ${sealedPath}`)
} else if (command === 'unseal') {
  const phrase = readPhrase()
  if (!phrase) fail(`Put the passphrase in ${phrasePath} first.`)
  let content
  try {
    content = await open(phrase)
  } catch {
    fail('That passphrase does not open the sealed file.')
  }
  if (existsSync(contentPath)) {
    copyFileSync(contentPath, contentPath + '.bak')
    console.log(`Kept the previous copy as ${contentPath}.bak`)
  }
  writeFileSync(contentPath, JSON.stringify(content, null, 2) + '\n')
  console.log(`Restored ${contentPath}`)
} else {
  fail('Usage: node scripts/vault.mjs seal|unseal')
}

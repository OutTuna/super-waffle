import { useRef, useState, type FormEvent } from 'react'
import { unlock, type Content } from '../vault'
import { mark } from '../mark.json'

export default function Gate({ onOpen }: { onOpen: (content: Content) => void }) {
  const [phrase, setPhrase] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'wrong'>('idle')
  const input = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!phrase.trim() || state === 'busy') return
    setState('busy')
    const content = await unlock(phrase).catch(() => null)
    if (content) return onOpen(content)
    setPhrase('')
    setState('wrong')
    input.current?.focus()
  }

  return (
    <main className="gate">
      <form className={state} onSubmit={submit}>
        <input
          ref={input}
          id="password"
          type="password"
          aria-label="password"
          aria-invalid={state === 'wrong'}
          placeholder={state === 'wrong' ? 'wrong.' : 'password.'}
          value={phrase}
          readOnly={state === 'busy'}
          onChange={(event) => {
            setPhrase(event.target.value)
            setState('idle')
          }}
          onPointerDown={() => state === 'wrong' && setState('idle')}
          autoComplete="current-password"
          autoCapitalize="none"
          enterKeyHint="go"
        />
        <button type="submit">enter.</button>
        <span className="sr" role="status">
          {state === 'wrong' && 'wrong'}
        </span>
      </form>
      {mark && <p className="mark">{mark}</p>}
    </main>
  )
}

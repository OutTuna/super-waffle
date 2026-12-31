import { useCallback, useEffect, useState } from 'react'
import { forget, idleLimit, resume, touchSession, type Content } from './vault'
import Gate from './components/Gate'
import Inside from './components/Inside'

export default function App() {
  const [content, setContent] = useState<Content | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    resume().then((restored) => {
      if (restored) setContent(restored)
      setChecking(false)
    })
  }, [])

  const lock = useCallback(() => {
    forget()
    setContent(null)
  }, [])

  useEffect(() => {
    if (!content) return
    let seen = Date.now()
    let saved = seen
    const check = () => {
      if (Date.now() - seen >= idleLimit) lock()
    }
    const onActivity = () => {
      check()
      seen = Date.now()
      if (seen - saved > 5000) {
        saved = seen
        touchSession()
      }
    }
    const events = ['pointermove', 'pointerdown', 'keydown', 'scroll'] as const
    events.forEach((name) =>
      window.addEventListener(name, onActivity, { passive: true }),
    )
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 5000)
    return () => {
      events.forEach((name) => window.removeEventListener(name, onActivity))
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [content, lock])

  if (checking) return null
  return content ? <Inside content={content} /> : <Gate onOpen={setContent} />
}

import { useState } from 'react'
import type { Content } from '../vault'

export default function Inside({ content }: { content: Content }) {
  const [copied, setCopied] = useState('')

  // Discord has no public link for a username, so that one is copied while
  // Discord opens.
  async function copy(handle: string) {
    try {
      await navigator.clipboard.writeText(handle)
      setCopied(handle)
      window.setTimeout(() => setCopied(''), 2500)
    } catch {
      /* The handle is still on screen to copy by hand. */
    }
  }

  return (
    <main className="inside">
      <img src={content.avatar} alt="" width={176} height={176} />
      <h1>{content.caption}</h1>
      <ul>
        {content.links.map((link) => (
          <li key={link.name}>
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              onClick={link.copy ? () => copy(link.handle) : undefined}
            >
              <span>{link.name}</span>
              <span aria-live="polite">
                {copied === link.handle ? 'copied' : link.handle}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}

import { useState } from 'react'
import './Header.css'

export default function Header({ user, screen, arriving, onBack, onExit }) {
  const [error, setError] = useState(false)
  const [pending, setPending] = useState(false)

  async function leave() {
    if (!user) {
      onExit()
      return
    }
    setPending(true)
    setError(false)
    try {
      const response = await fetch('/api/v1/auth/logout', { method: 'POST' })
      if (response.ok) onExit()
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <header className="cafe-header" inert={arriving}>
      <strong className="cafe-wordmark">Vinyl Wave</strong>
      {screen !== 'room' && (
        <button type="button" className="button-secondary cafe-back" onClick={onBack}>
          <span aria-hidden="true">‹</span> 감상석
        </button>
      )}
      {user ? (
        <details className="profile-menu">
          <summary>{user.nickname}</summary>
          <div>
            <button type="button" className="button-secondary" disabled={pending} onClick={leave}>로그아웃</button>
            {error && <p className="form-error" role="alert">로그아웃을 다시 시도해 주세요.</p>}
          </div>
        </details>
      ) : (
        <button type="button" className="button-secondary cafe-exit" onClick={leave}>입구로</button>
      )}
    </header>
  )
}

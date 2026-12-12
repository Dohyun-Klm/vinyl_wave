import { useState } from 'react'
import { apiRequest } from '../services/api'
import './CafeNav.css'

export default function CafeNav({ user, screen, arriving, onBack, onExit, onOpenAdmin, onOpenAccount }) {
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
      await apiRequest('/auth/logout', { method: 'POST' })
      onExit()
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <nav className="cafe-nav" aria-label="카페 이동" inert={arriving}>
      {screen !== 'room' && (
        <button type="button" className="button-secondary cafe-back" onClick={onBack}>
          <span aria-hidden="true">‹</span> 감상석
        </button>
      )}
      {user ? (
        <details className="profile-menu">
          <summary>{user.nickname}</summary>
          <div>
            {user.role === 'admin' && screen !== 'admin' &&
              <a className="button-secondary admin-link" href="/admin" onClick={event => {
                if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                event.currentTarget.closest('details').open = false
                onOpenAdmin()
              }}>관리자</a>}
            {screen !== 'account' && <button type="button" className="button-secondary" onClick={event => {
              event.currentTarget.closest('details').open = false
              onOpenAccount()
            }}>계정 설정</button>}
            <button type="button" className="button-secondary" disabled={pending} onClick={leave}>로그아웃</button>
            {error && <p className="form-error" role="alert">로그아웃을 다시 시도해 주세요.</p>}
          </div>
        </details>
      ) : (
        <button type="button" className="button-secondary cafe-exit" onClick={leave}>입구로</button>
      )}
    </nav>
  )
}

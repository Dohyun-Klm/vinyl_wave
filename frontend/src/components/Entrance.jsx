import { useState } from 'react'

const errors = {
  400: '아이디와 비밀번호 형식을 확인해 주세요.',
  401: '아이디 또는 비밀번호가 올바르지 않습니다.',
  429: '로그인 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.',
}

export default function Entrance({ onEnter }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function login(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (response.ok) onEnter(await response.json())
      else setError(errors[response.status] || '로그인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.')
    } catch {
      setError('연결이 끊겼습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="entrance">
      <section className="entrance-ticket" aria-labelledby="entrance-title">
        <svg className="brand-mark" viewBox="0 0 64 32" width="64" height="32" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M2 31a30 30 0 0 1 60 0M7 31a25 25 0 0 1 50 0m-45 0a20 20 0 0 1 40 0m-35 0a15 15 0 0 1 30 0m-25 0a10 10 0 0 1 20 0m-11 0h2" />
        </svg>
        <h1 id="entrance-title" tabIndex={-1}>Vinyl Wave</h1>
        <form onSubmit={login}>
          <label>
            아이디
            <input name="username" autoComplete="username" required maxLength={32} />
          </label>
          <label>
            비밀번호
            <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button-primary" disabled={pending}>{pending ? '확인 중…' : '로그인'}</button>
        </form>
        <button type="button" className="button-secondary" disabled={pending} onClick={() => onEnter(null)}>둘러보기</button>
      </section>
    </main>
  )
}

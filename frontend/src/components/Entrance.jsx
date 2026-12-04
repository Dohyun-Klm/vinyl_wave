import { useState } from 'react'
import { apiErrorMessage, apiRequest } from '../services/api'

const errors = {
  400: '아이디와 비밀번호 형식을 확인해 주세요.',
  401: '아이디 또는 비밀번호가 올바르지 않습니다.',
  409: '이미 사용 중이거나 사용할 수 없는 아이디예요.',
}

export default function Entrance({ onEnter, notice, onBrowse = () => onEnter(null) }) {
  const [registering, setRegistering] = useState(false)
  const [username, setUsername] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError('')
    setFeedback('')
    try {
      const account = await apiRequest(registering ? '/auth/register' : '/auth/login', { method: 'POST', body })
      if (registering) {
        setUsername(account.username)
        setRegistering(false)
        setFeedback('가입이 완료됐어요. 비밀번호를 입력해 로그인해 주세요.')
        requestAnimationFrame(() => document.getElementById('entrance-password')?.focus())
      } else {
        onEnter(account)
      }
    } catch (failure) {
      setError(errors[failure.status] || apiErrorMessage(failure, '연결을 확인하고 다시 시도해 주세요.'))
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
        <h1 id="entrance-title" tabIndex={-1}>{registering ? '회원가입' : 'Vinyl Wave'}</h1>
        {(feedback || notice) && <p role="status">{feedback || notice}</p>}
        <form key={registering ? 'register' : 'login'} onSubmit={submit}>
          <label>
            아이디
            <input name="username" autoComplete="username" required minLength={3} maxLength={32}
              pattern={registering ? '[A-Za-z0-9_\\-]{3,32}' : undefined}
              value={username} onChange={event => setUsername(event.target.value)} />
          </label>
          {registering && <label>닉네임<input name="nickname" autoComplete="nickname" required maxLength={40} /></label>}
          <label>
            비밀번호
            <input id="entrance-password" name="password" type="password"
              autoComplete={registering ? 'new-password' : 'current-password'} required
              minLength={registering ? 12 : undefined} maxLength={128} />
          </label>
          {registering && <p className="muted">아이디는 영문·숫자·밑줄·하이픈으로, 비밀번호는 12자 이상으로 입력해 주세요.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button-primary" disabled={pending}>{pending ? '확인 중…' : registering ? '가입하기' : '로그인'}</button>
        </form>
        <button type="button" className="button-secondary" disabled={pending} onClick={() => {
          setRegistering(value => !value)
          setError('')
          setFeedback('')
          requestAnimationFrame(() => document.getElementById('entrance-title')?.focus())
        }}>{registering ? '로그인으로 돌아가기' : '회원가입'}</button>
        {!registering && <button type="button" className="button-secondary entrance-browse" disabled={pending} onClick={onBrowse}>둘러보기</button>}
      </section>
    </main>
  )
}

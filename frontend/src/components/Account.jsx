import { useState } from 'react'
import { administratorPasswordLength, registrationPasswordLength } from '../../../shared/registration.js'
import { apiRequest } from '../services/api'
import { useWriteAction } from '../services/useWriteAction'

export default function Account({ user, onExit }) {
  const [withdrawing, setWithdrawing] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const change = useWriteAction()
  const withdrawal = useWriteAction()
  const { min, max } = user.role === 'admin' ? administratorPasswordLength : registrationPasswordLength
  const busy = change.pending || withdrawal.pending

  function changePassword(event) {
    event.preventDefault()
    if (busy) return
    const { currentPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(event.currentTarget))
    setMismatch(newPassword !== confirmPassword)
    if (newPassword !== confirmPassword) return
    change.run(async () => {
      await apiRequest('/auth/password', { method: 'PATCH', body: { currentPassword, newPassword } })
      onExit('비밀번호를 변경했어요. 새 비밀번호로 로그인해 주세요.')
    })
  }

  function withdraw(event) {
    event.preventDefault()
    if (busy) return
    const currentPassword = new FormData(event.currentTarget).get('currentPassword')
    withdrawal.run(async () => {
      await apiRequest('/auth/me', { method: 'DELETE', body: { currentPassword } })
      onExit('회원 탈퇴가 완료됐어요.')
    })
  }

  return (
    <section className="account-page" aria-labelledby="account-heading">
      <h1 id="account-heading" tabIndex={-1}>계정 설정</h1>
      <p className="account-username">{user.username}</p>
      <section className="collection-panel account-panel" aria-labelledby="password-heading">
        <h2 id="password-heading">비밀번호 변경</h2>
        <p id="password-length-hint">새 비밀번호는 {min}~{max}자예요. 변경하면 모든 기기에서 로그아웃돼요.</p>
        <form className="account-form" onSubmit={changePassword} onChange={() => setMismatch(false)}>
          <label>현재 비밀번호<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128} /></label>
          <label>새 비밀번호<input type="password" name="newPassword" autoComplete="new-password" required
            minLength={min} maxLength={max} aria-describedby="password-length-hint" /></label>
          <label>새 비밀번호 확인<input type="password" name="confirmPassword" autoComplete="new-password" required
            minLength={min} maxLength={max} aria-invalid={mismatch || undefined} /></label>
          {mismatch ? <p role="alert">새 비밀번호가 서로 다르게 입력됐어요.</p> : change.message && <p role="alert">{change.message.text}</p>}
          <button type="submit" className="button-primary" disabled={busy}>비밀번호 변경</button>
        </form>
      </section>
      {user.role === 'user' && (
        <section className="collection-panel account-panel" aria-labelledby="withdraw-heading">
          <h2 id="withdraw-heading">회원 탈퇴</h2>
          {withdrawing ? (
            <form className="account-form" onSubmit={withdraw}>
              <p id="withdraw-description">탈퇴하면 재생목록, 저장곡, 즐겨찾기와 공용 선반 등록이 삭제돼요. 삭제한 데이터는 복구할 수 없어요.</p>
              <label>현재 비밀번호<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128}
                aria-describedby="withdraw-description" /></label>
              {withdrawal.message && <p role="alert">{withdrawal.message.text}</p>}
              <div className="collection-actions">
                <button type="button" className="button-secondary" disabled={busy} onClick={() => setWithdrawing(false)}>취소</button>
                <button type="submit" className="button-secondary account-danger" disabled={busy}>탈퇴 확인</button>
              </div>
            </form>
          ) : <button type="button" className="button-secondary account-danger" disabled={busy} onClick={() => setWithdrawing(true)}>회원 탈퇴</button>}
        </section>
      )}
    </section>
  )
}

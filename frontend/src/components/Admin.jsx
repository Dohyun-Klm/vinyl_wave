import { useState } from 'react'
import { apiErrorMessage, apiRequest } from '../services/api'
import { useApiResource } from '../services/useApiResource'
import ResourceMessage from './ResourceMessage'

const metrics = [
  ['users', '일반 회원'], ['playlists', '재생목록'], ['tracks', '트랙'], ['favorites', '즐겨찾기'],
]
const pageSize = 25

function Dashboard() {
  const stats = useApiResource('/admin/stats')
  return (
    <>
      <ResourceMessage resource={stats} loading="집계를 불러오는 중…" />
      {stats.data && <dl className="admin-metrics">
        {metrics.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{stats.data[key].toLocaleString('ko-KR')}</dd></div>)}
      </dl>}
    </>
  )
}

function Members() {
  const [page, setPage] = useState(0)
  const [pending, setPending] = useState(false)
  const [target, setTarget] = useState(null)
  const [message, setMessage] = useState(null)
  const users = useApiResource(`/admin/users?limit=${pageSize}&offset=${page * pageSize}`)

  async function changeStatus() {
    if (pending || !target) return
    setPending(true)
    setMessage(null)
    const status = target.status === 'active' ? 'suspended' : 'active'
    try {
      const member = await apiRequest(`/admin/users/${target.id}/status`, { method: 'PATCH', body: { status } })
      setTarget(null)
      setMessage({ text: `${member.username} 계정을 ${status === 'suspended' ? '정지했어요.' : '해제했어요.'}` })
      users.reload()
    } catch (error) {
      setMessage({ error: true, text: apiErrorMessage(error) })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="collection-panel">
      <h2>일반 회원</h2>
      <ResourceMessage resource={users} loading="회원을 불러오는 중…" />
      {target && (
        <div className="collection-confirm" aria-label="회원 상태 변경 확인">
          <p>{target.username} 계정을 {target.status === 'active' ? '정지할까요? 현재 로그인도 종료돼요.' : '해제할까요?'}</p>
          <div className="collection-actions">
            <button type="button" className="button-primary" disabled={pending} onClick={changeStatus}>{target.status === 'active' ? '정지 확인' : '해제 확인'}</button>
            <button type="button" className="button-secondary" disabled={pending} onClick={() => setTarget(null)}>취소</button>
          </div>
        </div>
      )}
      {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {users.data && (users.data.length ? (
        <ul className="collection-list admin-members">
          {users.data.map(member => (
            <li key={member.id}>
              <span><strong>{member.nickname}</strong><small>{member.username}</small></span>
              <span>{member.status === 'active' ? '이용 중' : '정지됨'}</span>
              <button type="button" className="button-secondary" aria-label={`${member.username} ${member.status === 'active' ? '정지' : '해제'}`}
                disabled={pending || users.loading} onClick={() => { setMessage(null); setTarget(member) }}>
                {member.status === 'active' ? '정지' : '해제'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p>이 페이지에 표시할 회원이 없어요.</p>)}
      <div className="collection-actions">
        <button type="button" className="button-secondary" disabled={page === 0 || pending || users.loading}
          onClick={() => { setTarget(null); setPage(page - 1) }}>이전</button>
        <span aria-live="polite">{page + 1}페이지</span>
        <button type="button" className="button-secondary" disabled={users.data?.length !== pageSize || pending || users.loading}
          onClick={() => { setTarget(null); setPage(page + 1) }}>다음</button>
      </div>
    </div>
  )
}

export default function Admin({ permitted }) {
  const [section, setSection] = useState('dashboard')
  return (
    <section className="admin-page" aria-labelledby="admin-heading">
      <h1 id="admin-heading" tabIndex={-1}>관리자</h1>
      {permitted ? (
        <>
          <div className="collection-actions" aria-label="관리 메뉴" role="group">
            <button type="button" className="platform-btn" aria-pressed={section === 'dashboard'} onClick={() => setSection('dashboard')}>Dashboard</button>
            <button type="button" className="platform-btn" aria-pressed={section === 'users'} onClick={() => setSection('users')}>Users</button>
          </div>
          {section === 'dashboard' ? <Dashboard /> : <Members />}
        </>
      ) : <p role="alert">관리자 계정만 이용할 수 있어요.</p>}
    </section>
  )
}

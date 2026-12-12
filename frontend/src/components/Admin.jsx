import { useEffect, useRef, useState } from 'react'
import { apiErrorMessage, apiRequest } from '../services/api'
import { useApiResource } from '../services/useApiResource'
import ResourceMessage from './ResourceMessage'

const metrics = [
  ['users', '일반 회원'], ['playlists', '재생목록'], ['tracks', '트랙'], ['favorites', '저장 항목'],
]
const pageSize = 25
const memberActions = {
  active: { confirm: '해제 확인', question: '해제할까요?', done: '해제했어요.' },
  suspended: { confirm: '정지 확인', question: '정지할까요? 현재 로그인도 종료돼요.', done: '정지했어요.' },
  delete: { confirm: '영구 삭제', question: '영구 삭제할까요?', done: '삭제했어요.' },
}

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
  const confirmCancel = useRef(null)
  const heading = useRef(null)
  const users = useApiResource(`/admin/users?limit=${pageSize}&offset=${page * pageSize}`)
  const deleting = target?.action === 'delete'
  const details = target && memberActions[target.action]

  useEffect(() => {
    if (target) confirmCancel.current?.focus()
  }, [target])

  function pick(member, action) {
    setMessage(null)
    setTarget({ member, action })
  }

  function refreshMembers(removed) {
    if (removed && page > 0 && users.data?.length === 1) setPage(page - 1)
    else users.reload()
  }

  async function confirmAction() {
    if (pending || !target) return
    setPending(true)
    setMessage(null)
    const { member, action } = target
    const path = `/admin/users/${member.id}`
    try {
      if (deleting) await apiRequest(path, { method: 'DELETE' })
      else await apiRequest(`${path}/status`, { method: 'PATCH', body: { status: action } })
      setTarget(null)
      heading.current?.focus()
      setMessage({ text: `${member.username} 계정을 ${memberActions[action].done}` })
      refreshMembers(deleting)
    } catch (error) {
      if (error.status === 404) {
        setTarget(null)
        heading.current?.focus()
        refreshMembers(true)
      }
      setMessage({ error: true, text: apiErrorMessage(error) })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="collection-panel">
      <h2 tabIndex={-1} ref={heading}>일반 회원</h2>
      <ResourceMessage resource={users} loading="회원을 불러오는 중…" />
      {target && (
        <div className="collection-confirm" role="group" aria-labelledby="member-action-confirmation">
          <p id="member-action-confirmation">{target.member.username} 계정을 {details.question}</p>
          {deleting && <p>로그인이 종료되고 재생목록, 저장곡, 즐겨찾기와 공용 선반 등록이 함께 삭제돼요. 삭제한 데이터는 복구할 수 없어요.</p>}
          <div className="collection-actions">
            <button type="button" className="button-secondary" ref={confirmCancel} disabled={pending} onClick={() => {
              setTarget(null)
              heading.current?.focus()
            }}>취소</button>
            <button type="button" className={deleting ? 'button-secondary account-danger' : 'button-primary'}
              disabled={pending} onClick={confirmAction}>{details.confirm}</button>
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
              <div className="collection-actions">
                <button type="button" className="button-secondary" aria-label={`${member.username} ${member.status === 'active' ? '정지' : '해제'}`}
                  disabled={pending || users.loading} onClick={() => pick(member, member.status === 'active' ? 'suspended' : 'active')}>
                  {member.status === 'active' ? '정지' : '해제'}
                </button>
                <button type="button" className="button-secondary account-danger" aria-label={`${member.username} 삭제`}
                  disabled={pending || users.loading} onClick={() => pick(member, 'delete')}>삭제</button>
              </div>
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

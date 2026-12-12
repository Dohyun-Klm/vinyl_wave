export const sessionExpiredEvent = 'vinyl-wave-session-expired'
let sessionGeneration = 0

export function advanceSession() {
  sessionGeneration += 1
}

export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const generation = sessionGeneration
  const response = await fetch(`/api/v1${path}`, {
    method,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const sessionRequired = !path.startsWith('/auth/') || path === '/auth/password' || (path === '/auth/me' && method === 'DELETE')
    if (response.status === 401 && generation === sessionGeneration && !signal?.aborted && sessionRequired) {
      window.dispatchEvent(new Event(sessionExpiredEvent))
    }
    throw Object.assign(new Error(payload?.error?.code ?? 'REQUEST_FAILED'), { status: response.status })
  }
  return response.status === 204 ? null : response.json()
}

const errors = {
  INVALID_MEDIA_URL: '재생할 수 있는 YouTube 또는 SoundCloud 링크를 입력해 주세요.',
  INVALID_INPUT: '입력한 내용을 확인해 주세요.',
  INCORRECT_PASSWORD: '현재 비밀번호가 올바르지 않아요.',
  NOT_FOUND: '항목을 찾을 수 없어요. 목록을 다시 불러와 주세요.',
  PLAYLIST_LIMIT: '재생목록은 50개까지 만들 수 있어요.',
  TRACK_LIMIT: '재생목록 하나에 곡을 100개까지 넣을 수 있어요.',
  FAVORITE_LIMIT: '내 저장곡은 500곡까지 저장할 수 있어요.',
  SHARED_LIMIT: '공용 선반에는 500곡까지 등록할 수 있어요.',
  INVALID_ORDER: '곡 목록이 바뀌었어요. 다시 불러온 뒤 순서를 바꿔 주세요.',
}

export function apiErrorMessage(error, fallback = '요청을 처리하지 못했어요. 다시 시도해 주세요.') {
  if (error.name === 'TimeoutError') return '응답이 늦어지고 있어요. 다시 시도해 주세요.'
  if (error.status === 401) return '로그인 세션이 만료됐어요. 다시 로그인해 주세요.'
  if (error.status === 429) return '요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.'
  return errors[error.message] || fallback
}

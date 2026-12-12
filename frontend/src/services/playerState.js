export const platformNames = { youtube: 'YouTube', soundcloud: 'SoundCloud' }

export const playbackLabels = {
  idle: '음반을 골라 주세요',
  loading: '공식 플레이어를 연결하는 중',
  ready: '재생할 준비가 됐어요',
  waiting: '공식 플레이어가 화면에 보이면 재생해요',
  playing: '재생 중',
  paused: '일시정지',
  buffering: '음원을 불러오는 중',
  blocked: '재생이 시작되지 않았어요. 공식 플레이어에서 재생 버튼을 눌러 주세요.',
  manual: '조작부를 연결하지 못했어요. 공식 플레이어에서 직접 재생해 주세요.',
  stopped: '정지됨',
  ended: '대기열 재생 완료',
  error: '음원을 불러오지 못했어요',
}

export function trackKey(track) {
  return `${track.platform}:${track.externalId}`
}

export function playbackControls({ track, status, ready, seekable, duration }) {
  const terminal = ['error', 'ended', 'stopped'].includes(status)
  return {
    pause: status === 'playing' || (status === 'buffering' && seekable),
    canToggle: Boolean(track) && (status !== 'buffering' || seekable),
    canSeek: seekable && duration > 0 && !terminal,
    canSetVolume: ready && !terminal,
  }
}

export function queueNeighbors(queue, track, removedIndex) {
  const index = track ? queue.findIndex(item => trackKey(item) === trackKey(track)) : -1
  const gap = removedIndex ?? 0
  return { previous: (index === -1 ? gap : index) - 1, next: index === -1 ? gap : index + 1 }
}

export function addToQueue(queue, track) {
  const index = queue.findIndex(item => trackKey(item) === trackKey(track))
  if (index === -1) return [...queue, track]
  if (queue[index].linkOnly && !track.linkOnly) return queue.with(index, track)
  return queue
}

export function queuePlaylist(queue, tracks) {
  const entries = new Map(queue.map(track => [trackKey(track), track]))
  for (const track of tracks) {
    const key = trackKey(track)
    const previous = entries.get(key)
    entries.set(key, !previous || (previous.linkOnly && !track.linkOnly) ? track : previous)
  }
  return [...entries.values()]
}

export function moveQueueItem(queue, index, direction) {
  const destination = index + direction
  if (!direction || !queue[index] || !queue[destination]) return queue
  const reordered = [...queue]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(destination, 0, moved)
  return reordered
}

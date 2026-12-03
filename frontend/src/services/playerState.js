export const platformNames = { youtube: 'YouTube', soundcloud: 'SoundCloud' }

export const playbackLabels = {
  idle: '음반을 골라 주세요',
  ready: '공식 플레이어에서 재생할 수 있어요',
  playing: '재생 중',
  paused: '일시정지',
  buffering: '음원을 불러오는 중',
  stopped: '정지됨',
  error: '음원을 불러오지 못했어요',
}

export function trackKey(track) {
  return `${track.platform}:${track.externalId}`
}

export function addToQueue(queue, track) {
  const index = queue.findIndex(item => trackKey(item) === trackKey(track))
  if (index === -1) return [...queue, track]
  if (queue[index].linkOnly && !track.linkOnly) return queue.with(index, track)
  return queue
}

export function moveQueueItem(queue, index, direction) {
  const destination = index + direction
  if (!queue[index] || !queue[destination]) return queue
  const reordered = [...queue]
  reordered[index] = queue[destination]
  reordered[destination] = queue[index]
  return reordered
}

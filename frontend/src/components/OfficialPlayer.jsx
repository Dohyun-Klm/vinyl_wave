import { useLayoutEffect, useRef } from 'react'
import { getYouTubeEmbedUrl } from '../services/youtubeUrl'
import { getSoundCloudEmbedUrl } from '../services/soundCloudUrl'
import { connectOfficialPlayer } from '../services/playerAdapters'
import { platformNames } from '../services/playerState'
import { getMediaSource } from '../../../shared/mediaUrls.js'

export default function OfficialPlayer({ frame, onEvent }) {
  const host = useRef(null)

  useLayoutEffect(() => {
    const { id, platform, url } = frame
    const embed = platform === 'youtube' ? getYouTubeEmbedUrl(url, window.location.origin) : getSoundCloudEmbedUrl(url)
    if (!embed) {
      onEvent(id, 'error', { message: '재생할 수 있는 주소가 아니에요.', skip: true })
      return
    }

    // The SDK owns the iframe; React owns only its container.
    const iframe = document.createElement('iframe')
    iframe.id = `official-player-${id}`
    iframe.title = `${platformNames[platform]} 플레이어`
    iframe.height = embed.height
    iframe.allow = 'autoplay'
    iframe.allowFullscreen = true
    iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    iframe.src = embed.src
    host.current.append(iframe)

    const hidden = () => onEvent(id, 'hidden', document.hidden)
    document.addEventListener('visibilitychange', hidden)
    hidden()
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.intersectionRatio > .5
      onEvent(id, 'visible', visible)
    }, { threshold: [.51] })
    observer.observe(iframe)

    const timer = setTimeout(() => onEvent(id, 'connection'), 15000)
    const playlist = getMediaSource(url)?.kind === 'playlist'
    const disconnect = connectOfficialPlayer(platform, iframe, playlist, (type, payload) => {
      if (type === 'ready' || type === 'connection' || type === 'error') clearTimeout(timer)
      onEvent(id, type, payload)
    })

    return () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', hidden)
      disconnect()
      iframe.remove()
    }
  }, [frame, onEvent])

  return <div className="official-frame" ref={host} />
}

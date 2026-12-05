import { useEffect, useRef, useState } from 'react';
import { getMediaSource } from '../../../shared/mediaUrls.js';
import { youtubePlaylistTracks } from '../services/youtubePlaylist';
import OfficialPlayer from './OfficialPlayer';
import TrackList from './TrackList';

const linkTypes = {
  YouTube: {
    id: 'youtube',
    hint: 'YouTube 영상 또는 재생목록의 링크를 붙여 넣으세요.',
    placeholder: 'https://www.youtube.com/playlist?list=…',
    error: 'YouTube 영상 또는 재생목록 페이지의 HTTPS 주소를 입력해 주세요.',
  },
  SoundCloud: {
    id: 'soundcloud',
    hint: 'SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.',
    placeholder: 'https://soundcloud.com/…',
    error: '트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.',
  },
};

export default function MediaLinkInput({ platform, onSelect, onEnqueue, onSave, onImportPlaylist }) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const [loading, setLoading] = useState(null);
  const [readError, setReadError] = useState('');
  const [tracks, setTracks] = useState([]);
  const request = useRef(null);
  const link = linkTypes[platform];

  useEffect(() => () => request.current?.controller.abort(), []);

  function cancelImport() {
    request.current?.controller.abort();
    request.current = null;
    setLoading(null);
  }

  async function receivePlaylist(_id, type, payload) {
    const pending = request.current;
    if (!pending) return;
    if (type === 'connection' || type === 'error') {
      cancelImport();
      setReadError(payload?.message ?? 'YouTube 재생목록을 불러오지 못했어요. 링크를 확인하고 다시 시도해 주세요.');
      return;
    }
    if (type !== 'playlist') return;

    const { controller, frame, action } = pending;
    const songs = await youtubePlaylistTracks(payload, frame.url, controller.signal);
    if (controller.signal.aborted) return;
    cancelImport();
    if (!songs.length) {
      setReadError('이 재생목록에서 불러올 수 있는 곡이 없어요.');
      return;
    }
    if (action === 'save') setTracks(songs);
    else {
      onImportPlaylist(songs, action !== 'enqueue');
      if (action === 'enqueue') setAdded(true);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (request.current) return;
    const source = getMediaSource(input);
    const matchesPlatform = source?.platform === link.id;
    setAdded(false);
    setInvalid(!matchesPlatform);
    setReadError('');
    setTracks([]);
    if (!matchesPlatform) return;

    const action = event.nativeEvent.submitter?.value;
    if (source.platform === 'youtube' && source.kind === 'playlist') {
      const frame = { id: 'playlist-import', platform: source.platform, url: source.sourceUrl };
      request.current = { controller: new AbortController(), frame, action };
      setLoading(frame);
      return;
    }

    const slug = source.sourceUrl.split('/').at(-1).replaceAll('-', ' ');
    const type = source.kind === 'playlist' ? '재생목록' : '영상';
    const title = source.platform === 'soundcloud' ? slug : `YouTube ${type} (${source.externalId})`;
    const track = { ...source, title, linkOnly: true };
    if (action === 'enqueue') {
      onEnqueue(track);
      setAdded(true);
    } else if (action === 'save') {
      onSave(track);
    } else {
      onSelect(track);
    }
  }

  return (
    <section className="media-link">
      <p id="media-link-hint">{link.hint}</p>
      <form className="link-form" onSubmit={handleSubmit} noValidate>
        <input
          type="url"
          className="link-input"
          aria-label={`${platform} URL`}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'media-link-hint media-link-error' : 'media-link-hint'}
          placeholder={link.placeholder}
          required
          value={input}
          onChange={(event) => {
            cancelImport();
            setInput(event.target.value);
            setInvalid(false);
            setAdded(false);
            setReadError('');
            setTracks([]);
          }}
        />
        <div className="link-actions">
          <button className="button-primary" type="submit" aria-disabled={Boolean(loading) || undefined}>열기</button>
          <button className="button-secondary" type="submit" value="enqueue" aria-disabled={Boolean(loading) || undefined}>대기열에 추가</button>
          <button className="button-secondary" type="submit" value="save" aria-disabled={Boolean(loading) || undefined}>곡 저장</button>
        </div>
      </form>
      {invalid && (
        <p id="media-link-error" role="alert">
          {link.error}
        </p>
      )}
      {loading && (
        <div className="official-playback playlist-preview">
          <p role="status">YouTube 수록곡을 불러오는 중…</p>
          <OfficialPlayer frame={loading} onEvent={receivePlaylist} readPlaylist />
        </div>
      )}
      {readError && <p role="alert">{readError}</p>}
      {added && <p role="status">대기열에서 곡을 확인할 수 있어요.</p>}
      {tracks.length > 0 && (
        <div className="collection-panel">
          <p role="status">저장할 곡을 선택해 주세요.</p>
          <TrackList tracks={tracks} onSelect={onSelect} onSave={onSave} />
        </div>
      )}
      {platform === 'YouTube' && (
        <a className="media-link-discover" href="https://www.youtube.com/" target="_blank" rel="noopener">
          YouTube에서 찾기
        </a>
      )}
    </section>
  );
}

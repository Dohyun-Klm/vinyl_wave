import { useState } from 'react';
import { getMediaSource } from '../../../shared/mediaUrls.js';

const linkTypes = {
  YouTube: {
    id: 'youtube',
    hint: 'YouTube 영상 또는 재생목록의 링크를 붙여 넣으세요.',
    placeholder: 'https://www.youtube.com/playlist?list=…',
    error: 'YouTube 영상 또는 재생목록 페이지의 HTTPS 주소를 입력해 주세요.',
    discoverUrl: 'https://www.youtube.com/',
    discoverLabel: 'YouTube에서 찾기',
  },
  SoundCloud: {
    id: 'soundcloud',
    hint: 'SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.',
    placeholder: 'https://soundcloud.com/…',
    error: '트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.',
    discoverUrl: 'https://soundcloud.com/',
    discoverLabel: '사운드클라우드에서 찾아보기',
  },
};

export default function MediaLinkInput({ platform, onSelect, onEnqueue, onSave, collectionPending, savePending }) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const [linkTarget, setLinkTarget] = useState('playlist');
  const link = linkTypes[platform];
  const source = getMediaSource(input);
  const playlistSource = link.id === 'youtube' && source?.platform === 'youtube' && source.kind === 'track'
    ? getMediaSource(input, { preferPlaylist: true }) : null;
  const hasBoth = playlistSource?.kind === 'playlist';
  const selected = hasBoth && linkTarget === 'playlist' ? playlistSource : source;

  function handleSubmit(event) {
    event.preventDefault();
    const matchesPlatform = selected?.platform === link.id;
    setAdded(false);
    setInvalid(!matchesPlatform);
    if (!matchesPlatform) return;

    const action = event.nativeEvent.submitter?.value || 'enqueue';
    if (action !== 'save' && collectionPending) return;

    const slug = selected.sourceUrl.split('/').at(-1).replaceAll('-', ' ');
    const type = selected.kind === 'playlist' ? '재생목록' : '영상';
    const title = selected.platform === 'soundcloud' ? slug : `YouTube ${type} (${selected.externalId})`;
    const track = { ...selected, title, linkOnly: true };
    if (action === 'enqueue') {
      onEnqueue(track);
      setAdded(selected.kind !== 'playlist');
    } else if (action === 'save') {
      if (!savePending) onSave(track);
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
            setInput(event.target.value);
            setLinkTarget('playlist');
            setInvalid(false);
            setAdded(false);
          }}
        />
        {hasBoth && <label className="collection-select">가져올 범위
          <select value={linkTarget} onChange={event => {
            setLinkTarget(event.target.value);
            setAdded(false);
          }}>
            <option value="playlist">앨범·재생목록 전체</option>
            <option value="track">이 곡만</option>
          </select>
        </label>}
        <div className="link-actions">
          <button className="button-secondary" type="submit" value="enqueue" disabled={collectionPending}>끝에 추가</button>
          <button className="button-primary" type="submit" value="play" disabled={collectionPending}>새로 재생</button>
          <button className="button-secondary" type="submit" value="save" disabled={savePending}>
            {selected?.kind === 'playlist' ? '앨범·재생목록 저장' : '곡 저장'}
          </button>
        </div>
      </form>
      {invalid && (
        <p id="media-link-error" role="alert">
          {link.error}
        </p>
      )}
      {added && <p role="status">대기열에서 곡을 확인할 수 있어요.</p>}
      <a className="media-link-discover" href={link.discoverUrl} target="_blank" rel="noopener">
        {link.discoverLabel}
      </a>
    </section>
  );
}

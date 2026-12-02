import { useState } from 'react';
import { getSoundCloudEmbedUrl } from '../services/soundCloudUrl';

export default function SoundCloudInput() {
  const [input, setInput] = useState('');
  const [embed, setEmbed] = useState(null);
  const [invalid, setInvalid] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    const nextEmbed = getSoundCloudEmbedUrl(input);
    setInvalid(!nextEmbed);
    if (nextEmbed) setEmbed(nextEmbed);
  }

  return (
    <section className="soundcloud-input">
      <p id="soundcloud-hint">SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.</p>
      <form className="search-area" onSubmit={handleSubmit} noValidate>
        <input
          type="url"
          className="search-input"
          aria-label="SoundCloud URL"
          aria-invalid={invalid}
          aria-describedby={invalid ? 'soundcloud-hint soundcloud-error' : 'soundcloud-hint'}
          placeholder="https://soundcloud.com/…"
          required
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setInvalid(false);
          }}
        />
        <button className="playback-btn" type="submit">열기</button>
      </form>
      {invalid && (
        <p id="soundcloud-error" role="alert">
          트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.
        </p>
      )}
      {embed && (
        <iframe
          className="soundcloud-embed"
          src={embed.src}
          title="SoundCloud 플레이어"
          width="100%"
          height={embed.height}
          allow="autoplay"
        />
      )}
    </section>
  );
}

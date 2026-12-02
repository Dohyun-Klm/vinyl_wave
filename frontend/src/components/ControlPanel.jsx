import { useState } from 'react';
import { usePlatformSearch } from '../hooks/usePlatformSearch';
import SearchResults from './SearchResults';
import SoundCloudInput from './SoundCloudInput';
import './ControlPanel.css';

/**
 * ControlPanel - 검색 및 재생 컨트롤 영역
 * YouTube 검색과 SoundCloud URL 입력
 * @param {Object} props
 * @param {Object|null} props.currentTrack - 현재 선택된 트랙
 * @param {Function} props.onTrackSelect - 트랙 선택 콜백
 */
function ControlPanel({ currentTrack, onTrackSelect }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activePlatform, setActivePlatform] = useState('youtube');

  return (
    <div className="control-panel">
      <div className="playback-controls">
        <button 
          className="playback-btn"
          disabled
          title="재생 (Demo)"
        >
          재생 (Demo)
        </button>
        <button 
          className="skip-btn" 
          disabled
          title="Skip Back (Demo)"
          aria-label="Skip Backward"
        >
          <span className="btn-icon">⏮</span>
        </button>
        <button 
          className="skip-btn" 
          disabled
          title="Skip Forward (Demo)"
          aria-label="Skip Forward"
        >
          <span className="btn-icon">⏭</span>
        </button>
      </div>

      {/* Current track indicator */}
      {currentTrack && (
        <div className="current-track-indicator">
          <span className="indicator-text">
            Now: {currentTrack.title || 'Unknown Track'}
          </span>
          <button 
            className="clear-track-btn"
            onClick={() => onTrackSelect(null)}
            title="Clear track"
          >
            ✕
          </button>
        </div>
      )}

      <div className="platform-selector">
        <h3 className="selector-title">음악 플랫폼</h3>
        <div className="platform-group">
          <button 
            className="platform-btn"
            aria-pressed={activePlatform === 'youtube'}
            onClick={() => setActivePlatform('youtube')}
          >
            YouTube
          </button>
          <button 
            className="platform-btn"
            aria-pressed={activePlatform === 'soundcloud'}
            onClick={() => setActivePlatform('soundcloud')}
          >
            SoundCloud
          </button>
        </div>
      </div>

      {activePlatform === 'soundcloud' ? <SoundCloudInput /> : (
        <YouTubeSearch
          query={searchQuery}
          onQueryChange={setSearchQuery}
          onTrackSelect={onTrackSelect}
        />
      )}
    </div>
  );
}

function YouTubeSearch({ query, onQueryChange, onTrackSelect }) {
  const searchState = usePlatformSearch(query.trim());
  const { results, isLoading, error } = searchState;

  return (
    <>
      <div className="search-area">
        <input
          type="search"
          className="search-input"
          aria-label="음악, 아티스트, 앨범 검색"
          placeholder="음악, 아티스트, 앨범 검색"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button
            className="clear-btn"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
        {isLoading && <span className="badge-badge">검색</span>}
        {!isLoading && results.length > 0 && (
          <span className="badge-badge">{results.length}개</span>
        )}
      </div>

      <SearchResults
        searchState={searchState}
        onTrackSelect={onTrackSelect}
      />

      {/* Playlist area - 검색된 트랙 표시 */}
      <div className="playlist-area">
        <h3 className="playlist-title">Playlist</h3>
        <div className="playlist-placeholder">
          {error && (
            <div className="error-message">
              ⚠️ {error}
            </div>
          )}
          
          {!error && results.length > 0 && results.map((track) => (
            <div 
              key={`${track.platform}:${track.trackId}`}
              className="playlist-track"
              onClick={() => onTrackSelect?.(track)}
            >
              <div className="track-artwork">
                {track.artworkUrl ? (
                  <img src={track.artworkUrl} alt={`${track.title} 아트워크`} />
                ) : (
                  <span className="track-artwork-text">
                    {track.title?.charAt(0)}
                  </span>
                )}
              </div>
              <div className="track-info">
                <strong className="track-title">{track.title || '제목 없음'}</strong>
                <span className="placeholder-text">
                  {track.artist || '아티스트 미정'}
                  {track.duration && ` • ${formatDuration(track.duration)}`}
                  <span className={`track-platform ${track.platform}`}>
                    [{track.platform}]
                  </span>
                </span>
              </div>
            </div>
          ))}
          
          {!error && results.length === 0 && !isLoading && query && (
            <div className="empty-state">
              <h4 className="empty-title">검색된 트랙이 없습니다</h4>
              <p className="empty-description">다른 키워드로 검색해보세요</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * 초 단위를 mm:ss 형식으로 변환
 */
function formatDuration(seconds) {
  if (!seconds || seconds < 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default ControlPanel;

/**
 * YouTube 검색 서비스
 * 
 * 공통 데이터 모델:
 * {
 *   trackId,      // 플랫폼 고유 ID
 *   title,        // 트랙 제목
 *   artist,       // 아티스트명
 *   artworkUrl,   // 앨범아트 URL
 *   platform,     // 'youtube' | 'soundcloud'
 *   playbackId,   // YouTube: videoId, SoundCloud: trackId 문자열
 *   playbackUrl,  // 임베드 URL
 *   duration,     // 초 단위 (없는 경우 null)
 *   isPlayable    // 재생 가능 여부
 * }
 */

// YouTube API 설정
const YOUTUBE_API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY;
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_IFRAME_API = 'https://www.youtube.com/iframe_api';

// ============================================================================
// YouTube Services
// ============================================================================

/**
 * YouTube 데이터 검색
 * @param {string} query - 검색어
 * @param {number} maxResults - 최대 결과 수 (기본 10, 최대 50)
 * @returns {Promise<Array>} 공통 형태의 트랙 배열
 */
export async function searchYouTube(query, maxResults = 10) {
  if (!YOUTUBE_API_KEY) {
    throw new Error('YouTube API Key가 설정되지 않음. .env.example을 참고하세요.');
  }

  const params = new URLSearchParams({
    part: 'snippet',
    q: query,
    maxResults: Math.min(maxResults, 50),
    type: 'video',
    videoEmbeddable: 'true',  // 임베드 가능한 영상만
    videoCategoryId: '10',    // Music 카테고리
  });

  const response = await fetch(
    `${YOUTUBE_API_BASE}/search?${params}`,
    { headers: { 'Accept': 'application/json' } }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`YouTube API 오류: ${response.status} ${error.error?.message || ''}`);
  }

  const data = await response.json();
  
  return data.items.map(item => ({
    trackId: item.id.videoId,
    title: item.snippet.title,
    artist: item.snippet.channelTitle,
    artworkUrl: item.snippet.thumbnails.medium?.url || item.snippet.thumbnails.default?.url,
    platform: 'youtube',
    playbackId: item.id.videoId,
    playbackUrl: `https://www.youtube.com/embed/${item.id.videoId}`,
    duration: null,  // 검색 결과에는 duration이 없음 (별도 요청 필요)
    isPlayable: true,
    rawData: item,  // 원본 데이터 보존
  }));
}

/**
 * YouTube 비디오 상세 정보 조회 (duration 포함)
 * @param {string} videoId - YouTube Video ID
 * @returns {Promise<Object>} 비디오 상세 정보
 */
export async function getYouTubeVideoDetails(videoId) {
  if (!YOUTUBE_API_KEY) {
    throw new Error('YouTube API Key가 설정되지 않음.');
  }

  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    id: videoId,
  });

  const response = await fetch(
    `${YOUTUBE_API_BASE}/videos?${params}`,
    { headers: { 'Accept': 'application/json' } }
  );

  if (!response.ok) {
    throw new Error(`YouTube 비디오 상세 조회 실패: ${response.status}`);
  }

  const data = await response.json();
  const item = data.items?.[0];
  
  if (!item) return null;

  // ISO 8601 duration 파싱 (PT1H2M3S 형식)
  const durationIso = item.contentDetails.duration;
  const durationSeconds = parseISO8601Duration(durationIso);

  return {
    trackId: videoId,
    title: item.snippet.title,
    artist: item.snippet.channelTitle,
    artworkUrl: item.snippet.thumbnails.medium?.url,
    platform: 'youtube',
    playbackId: videoId,
    playbackUrl: `https://www.youtube.com/embed/${videoId}`,
    duration: durationSeconds,
    isPlayable: item.contentDetails.licensedTransfer,
    rawData: item,
  };
}

/**
 * ISO 8601 Duration 파싱 (PT1H2M3S -> 초)
 */
function parseISO8601Duration(isoString) {
  const match = isoString.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || 0, 10);
  const minutes = parseInt(match[2] || 0, 10);
  const seconds = parseInt(match[3] || 0, 10);
  return hours * 3600 + minutes * 60 + seconds;
}

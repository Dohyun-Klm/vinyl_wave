const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const soundCloudHosts = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);
const profileSections = new Set(['albums', 'likes', 'popular-tracks', 'reposts', 'sets', 'tracks']);

export function getMediaSource(input, { preferPlaylist = false } = {}) {
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const path = url.pathname.replace(/\/$/, '');

  if (youtubeHosts.has(url.hostname) || url.hostname === 'youtu.be') {
    const playlistId = url.searchParams.get('list') ?? '';
    const radio = /^RD/i.test(playlistId) || url.searchParams.get('start_radio') === '1';
    const playlist = !radio && /^[\w-]{12,100}$/.test(playlistId) ? {
      platform: 'youtube',
      externalId: playlistId,
      sourceUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
      kind: 'playlist',
    } : null;
    if (youtubeHosts.has(url.hostname) && (path === '/playlist' || path === '/embed/videoseries')) return playlist;
    let videoId;
    if (url.hostname === 'youtu.be') videoId = path.slice(1);
    else if (path === '/watch') videoId = url.searchParams.get('v');
    else videoId = /^\/(?:embed|shorts|live)\/([\w-]+)$/.exec(path)?.[1];
    if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null;
    if (preferPlaylist && playlist) return playlist;
    return {
      platform: 'youtube',
      externalId: videoId,
      sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
      kind: 'track',
    };
  }

  if (!soundCloudHosts.has(url.hostname)) return null;
  const playlist = /^\/[\w-]+\/sets\/[\w-]+$/.test(path);
  const track = /^\/[\w-]+\/[\w-]+$/.test(path) && !profileSections.has(path.split('/')[2]);
  if (!track && !playlist) return null;
  return {
    platform: 'soundcloud',
    externalId: path.toLowerCase(),
    sourceUrl: `https://soundcloud.com${path}`,
    kind: playlist ? 'playlist' : 'track',
  };
}

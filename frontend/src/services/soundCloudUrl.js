const trackPath = /^\/[\w-]+\/[\w-]+\/?$/;
const playlistPath = /^\/[\w-]+\/sets\/[\w-]+\/?$/;
const profileSections = new Set(['albums', 'likes', 'popular-tracks', 'reposts', 'sets', 'tracks']);

export function getSoundCloudEmbedUrl(input) {
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(url.hostname)) {
    return null;
  }

  const isPlaylist = playlistPath.test(url.pathname);
  const isTrack = trackPath.test(url.pathname) && !profileSections.has(url.pathname.split('/')[2]);
  if (!isPlaylist && !isTrack) return null;

  const embedUrl = new URL('https://w.soundcloud.com/player/');
  embedUrl.searchParams.set('url', `https://soundcloud.com${url.pathname}`);
  return { src: embedUrl.href, height: isPlaylist ? 450 : 166 };
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMediaSource } from '../../shared/mediaUrls.js';
import { getYouTubeEmbedUrl } from '../src/services/youtubeUrl.js';

test('supported YouTube video links produce the official embed URL', () => {
  for (const input of [
    ' https://www.youtube.com/watch?v=M7lc1UVf-VE ',
    'https://youtu.be/M7lc1UVf-VE?si=tracking',
    'https://music.youtube.com/watch?v=M7lc1UVf-VE',
    'https://www.youtube.com/shorts/M7lc1UVf-VE',
    'https://www.youtube.com/watch?v=M7lc1UVf-VE&list=PLC77007E23FF423C6',
  ]) {
    const { src, height } = getYouTubeEmbedUrl(input, 'http://127.0.0.1:4186');
    assert.equal(height, 270);
    assert.equal(src, 'https://www.youtube.com/embed/M7lc1UVf-VE?enablejsapi=1&playsinline=1&origin=http%3A%2F%2F127.0.0.1%3A4186');
  }
});

test('YouTube playlist share links produce the official playlist embed URL', () => {
  for (const input of [
    'https://www.youtube.com/playlist?list=PLC77007E23FF423C6&si=tracking',
    'https://music.youtube.com/playlist?list=PLC77007E23FF423C6',
    'https://www.youtube.com/embed/videoseries?list=PLC77007E23FF423C6',
  ]) {
    const { src, height } = getYouTubeEmbedUrl(input, 'http://127.0.0.1:4186');
    assert.equal(height, 270);
    assert.equal(src, 'https://www.youtube.com/embed?listType=playlist&list=PLC77007E23FF423C6&enablejsapi=1&playsinline=1&origin=http%3A%2F%2F127.0.0.1%3A4186');
  }
});

test('watch and short links can select the album while ordinary video parsing stays intact', () => {
  const list = 'OLAK5uy_nr2N3I05eU3p4CnNW-VbD5t2l9Pyo5Uak';
  for (const base of ['https://music.youtube.com/watch?v=M7lc1UVf-VE&', 'https://youtu.be/M7lc1UVf-VE?']) {
    const url = `${base}list=${list}`;
    assert.equal(getMediaSource(url).externalId, 'M7lc1UVf-VE');
    assert.equal(getMediaSource(url, { preferPlaylist: true }).sourceUrl, `https://www.youtube.com/playlist?list=${list}`);
  }
  const invalidList = 'https://www.youtube.com/watch?v=M7lc1UVf-VE&list=123';
  assert.equal(getMediaSource(invalidList, { preferPlaylist: true }).kind, 'track');
});

test('YouTube radio links resolve to one video even when a playlist is preferred', () => {
  for (const [input, id] of [
    ['https://www.youtube.com/watch?v=12s3TIigzeI&list=RD12s3TIigzeI&start_radio=1', '12s3TIigzeI'],
    ['https://www.youtube.com/watch?v=m3kohGqQ3ek&list=RD12s3TIigzeI&index=4', 'm3kohGqQ3ek'],
    ['https://youtu.be/m3kohGqQ3ek?list=RD12s3TIigzeI', 'm3kohGqQ3ek'],
  ]) {
    const source = getMediaSource(input, { preferPlaylist: true });
    assert.equal(source.kind, 'track');
    assert.equal(source.sourceUrl, `https://www.youtube.com/watch?v=${id}`);
  }
  assert.equal(getMediaSource('https://www.youtube.com/playlist?list=RD12s3TIigzeI'), null);
  assert.equal(getMediaSource('https://www.youtube.com/playlist?list=OLAK5uy_nr2N3I05eU3p4CnNW-VbD5t2l9Pyo5Uak').kind, 'playlist');
});

test('malformed and foreign links are rejected', () => {
  for (const input of [
    '재즈',
    'https://www.youtube.com/playlist?list=123',
    'https://www.youtube.com/playlist?list=PLC77007E23FF423C6%26autoplay%3D1',
    'https://youtube.com.example/watch?v=M7lc1UVf-VE',
    'http://youtu.be/M7lc1UVf-VE',
    'https://user@www.youtube.com/watch?v=M7lc1UVf-VE',
    'https://www.youtube.com:444/watch?v=M7lc1UVf-VE',
    'https://youtu.be/M7lc1UVf-VE/extra',
    'https://www.youtube.com/watch?v=too-short',
  ]) {
    assert.equal(getYouTubeEmbedUrl(input), null, input);
  }
});

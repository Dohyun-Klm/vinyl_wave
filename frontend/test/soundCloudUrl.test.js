import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSoundCloudEmbedUrl } from '../src/services/soundCloudUrl.js';

test('SoundCloud track and playlist links retain their official widget format', () => {
  for (const [path, height] of [['/forss/flickermood', 166], ['/forss/sets/soulhack', 450]]) {
    const embed = getSoundCloudEmbedUrl(`https://m.soundcloud.com${path}/?utm_source=example`);
    const player = new URL(embed.src);
    assert.equal(player.origin, 'https://w.soundcloud.com');
    assert.equal(player.searchParams.get('url'), `https://soundcloud.com${path}`);
    assert.equal(embed.height, height);
  }
  assert.equal(getSoundCloudEmbedUrl('https://soundcloud.com/forss/tracks'), null);
  assert.equal(getSoundCloudEmbedUrl('https://youtu.be/M7lc1UVf-VE'), null);
});

import { useState } from 'react';
import MediaLinkInput from './MediaLinkInput';
import './ControlPanel.css';

const platforms = ['YouTube', 'SoundCloud'];

export default function ControlPanel({ onSelect, onEnqueue, onSave, collectionPending, savePending }) {
  const [activePlatform, setActivePlatform] = useState('YouTube');

  return (
    <section className="control-panel" aria-label="음악 연결">
      <div className="platform-selector">
        <h2 className="selector-title">음악 플랫폼</h2>
        <div className="platform-group">
          {platforms.map((platform) => (
            <button
              key={platform}
              type="button"
              className="platform-btn"
              aria-pressed={activePlatform === platform}
              onClick={() => setActivePlatform(platform)}
            >
              {platform}
            </button>
          ))}
        </div>
      </div>

      <MediaLinkInput key={activePlatform} platform={activePlatform} onSelect={onSelect} onEnqueue={onEnqueue} onSave={onSave}
        collectionPending={collectionPending} savePending={savePending} />
    </section>
  );
}

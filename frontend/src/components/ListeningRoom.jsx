import Turntable from './Turntable'

export default function ListeningRoom({
  arriving, track, status, position, duration, hasPlayer, onOpenShelf, onOpenDeck,
}) {
  return (
    <section className="listening-room" data-arriving={arriving} aria-labelledby="room-heading">
      <div className="room-ambience" aria-hidden="true" />
      <h1 className="visually-hidden" id="room-heading" tabIndex={-1}>감상석</h1>
      <button className="room-shelf" type="button" id="shelf-entry" onClick={onOpenShelf}>
        <span className="room-label room-entry-label">음반 선반</span>
      </button>
      <button className="room-deck" type="button" id="deck-entry" onClick={onOpenDeck}>
        <Turntable track={track} status={status} position={position} duration={duration} view="room" />
        <span className="room-label room-entry-label">턴테이블</span>
      </button>
      {track && (
        <a className="room-label room-player-link" href="#official-playback">
          {hasPlayer ? '공식 플레이어' : '현재 곡'}
        </a>
      )}
    </section>
  )
}

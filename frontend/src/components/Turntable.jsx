import Cover from './Cover'
import './Turntable.css'

export default function Turntable({ track, status = 'idle' }) {
  return (
    <span className="turntable" data-skin="oak" data-status={status} aria-hidden="true">
      <span className="platter">
        <span className="lp-record">
          <Cover className="record-label" src={track?.artworkUrl} />
        </span>
        <span className="center-pin" />
      </span>
      <span className="tonearm-pivot">
        <span className="tonearm">
          <span className="cartridge" />
        </span>
      </span>
      <span className="deck-switch" />
      <span className="deck-speed" />
    </span>
  )
}

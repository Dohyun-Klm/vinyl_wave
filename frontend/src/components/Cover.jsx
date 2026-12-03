import { useState } from 'react'

function CoverImage({ src, alt }) {
  const [state, setState] = useState('loading')
  if (state === 'error') return null

  return (
    <img
      alt={alt}
      src={src}
      hidden={state !== 'loaded'}
      onLoad={() => setState('loaded')}
      onError={() => setState('error')}
    />
  )
}

export default function Cover({ src, alt = '', className }) {
  return (
    <span className={className}>
      {src && <CoverImage key={src} src={src} alt={alt} />}
    </span>
  )
}

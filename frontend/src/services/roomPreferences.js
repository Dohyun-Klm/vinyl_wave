const turntableStyles = ['c', 'silver', 'copper']
const legacyTurntableKey = 'vinyl-wave-turntable'

function preferenceKey(userId) {
  return `vinyl-wave-room:${userId ?? 'guest'}`
}

export function turntablePreset(value) {
  return turntableStyles.includes(value) ? value : null
}

export function readRoomPreferences(userId, browser = window) {
  let saved
  try {
    const storage = browser.localStorage
    const entry = storage.getItem(preferenceKey(userId))
    if (entry !== null) saved = JSON.parse(entry)
    else if (userId == null) saved = { turntableStyle: storage.getItem(legacyTurntableKey) }
  } catch { /* The room remains available without browser storage. */ }
  return {
    turntableStyle: turntablePreset(saved?.turntableStyle) ?? 'silver',
    motionPaused: saved?.motionPaused === true,
  }
}

export function saveRoomPreferences(userId, preferences, browser = window) {
  try {
    browser.localStorage.setItem(preferenceKey(userId), JSON.stringify(preferences))
  } catch { /* The choice still applies for this visit. */ }
}

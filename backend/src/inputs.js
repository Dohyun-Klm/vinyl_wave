export class ApiError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
    this.code = code
  }
}

export function fields(value, allowed) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    throw new ApiError(400, 'INVALID_INPUT')
  }
  return value
}

export function requiredText(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new ApiError(400, 'INVALID_INPUT')
  }
  return value.trim()
}

export function integer(value, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const number = typeof value === 'string' && /^\d{1,16}$/.test(value) ? Number(value) : value
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new ApiError(400, 'INVALID_INPUT')
  }
  return number
}

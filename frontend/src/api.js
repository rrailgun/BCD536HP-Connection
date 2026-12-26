export const apiBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''
export const streamUrl = `${apiBase}/api/v1/audio/stream`

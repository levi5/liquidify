export function storedPreference(key: string): string | null {
  try {
    return localStorage.getItem(`liquidify-studio:${key}`)
  } catch {
    return null
  }
}

export function savePreference(key: string, value: string): boolean {
  try {
    localStorage.setItem(`liquidify-studio:${key}`, value)
    return true
  } catch {
    return false
  }
}

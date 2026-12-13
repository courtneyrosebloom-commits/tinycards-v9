/** Subtle haptic feedback via the Vibration API; silently ignored where unsupported. */
export function haptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Haptics are best-effort only.
  }
}

export const HAPTIC_CORRECT = 25;
export const HAPTIC_WRONG = [50, 40, 50];
export const HAPTIC_STREAK = [30, 50, 30, 50, 70];

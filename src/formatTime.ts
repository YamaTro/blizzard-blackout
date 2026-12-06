export function formatTime(time: number) {
  const seconds = Math.floor(time)
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
}

// Plays a short, simple "ping" sound for new message notifications.
// No external audio file needed — it's generated directly in the browser.

export function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime); // pitch
    gain.gain.setValueAtTime(0.15, ctx.currentTime); // volume
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.3);
  } catch (err) {
    // if the browser blocks audio (e.g. no user interaction yet), just ignore it
  }
}

// Shows a browser notification (like WhatsApp's desktop notification).
export function showBrowserNotification(title, body) {
  if (typeof window === "undefined" || !("Notification" in window)) return;

  if (Notification.permission === "granted") {
    new Notification(title, { body });
  }
}

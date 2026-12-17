/** Registers the offline service worker on the website. Not used in the store apps (files are already on the phone) or the preview build. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || import.meta.env.VITE_HASH_ROUTER) return;
  if ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) return;
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

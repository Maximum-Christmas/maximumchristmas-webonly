// Aerodrome (the Airship Games player feedback panel) loads only on the studio
// hostname. The brand domain maximumchristmas.com never loads it; it can only
// link out to the studio subdomain ("Help Build the Game"). Same pattern as
// Dim Sum Defender: the panel's login cookie only works same-site.
const feedbackPanel = (() => {
  const GAME = 'maximum-christmas';
  // Production subdomain: GitHub Pages can't serve a second domain, so the live
  // site (maximumchristmas-webonly) is also deployed to Cloudflare there.
  // Staging subdomain: a custom domain on the Cloudflare staging project.
  const LOADERS = {
    'christmas.airshipgames.com': 'https://aerodrome.airshipgames.com/widget/v1/loader.js',
    'christmas-staging.airshipgames.com': 'https://aerodrome-staging.airshipgames.com/widget/v1/loader.js'
  };
  const BRAND_HOSTS = new Set(['maximumchristmas.com', 'www.maximumchristmas.com']);
  const EVENTS_URL = 'https://aerodrome.airshipgames.com/api/v1/events';
  // Off until Matt enables the game in the Aerodrome editor. Flip to true then.
  const HELP_BUILD_ENABLED = false;
  const HELP_BUILD_URL = 'https://christmas.airshipgames.com/?aerodrome=open';

  let launcherVisible = true;

  function setVisible(visible) {
    launcherVisible = visible;
    try { window.aerodrome?.setVisible?.(visible); } catch { /* never break the game */ }
  }

  function sendBrandClick() {
    try {
      const body = JSON.stringify({ events: [{ name: 'brand_click', game: GAME, hostname: location.hostname }] });
      navigator.sendBeacon?.(EVENTS_URL, new Blob([body], { type: 'text/plain' }));
    } catch { /* analytics must never interrupt the game */ }
  }

  function mount() {
    const host = location.hostname;
    const link = document.getElementById('helpBuild');
    if (link && HELP_BUILD_ENABLED && BRAND_HOSTS.has(host)) {
      link.href = HELP_BUILD_URL;
      link.hidden = false;
      link.addEventListener('click', sendBrandClick);
    }
    const src = LOADERS[host];
    if (!src) return;
    window.addEventListener('aerodrome:ready', () => setVisible(launcherVisible));
    const script = document.createElement('script');
    script.src = src;
    script.defer = true;
    script.dataset.game = GAME;
    if (!launcherVisible) script.dataset.launcher = 'hidden';
    document.body.appendChild(script);
  }

  return { mount, setVisible };
})();
feedbackPanel.mount();

'use strict';
let syncing = false,
  verifiedAt = 0,
  failedCheck = false;
// Mirror SG3's client/src/gpu/start.ts. Release the test device before the game loads.
let gpuState = 'checking',
  gpuRun;
const gpuReport = {
  checking: 'Checking device',
  ready: 'Device available',
  missing: 'No WebGPU API',
  adapter: 'No adapter found',
  late: 'Check timed out',
  device: 'Device unavailable',
};
async function timed(request) {
  let timer;
  try {
    return await Promise.race([
      request,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('late')), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function probeGPU() {
  if (!navigator.gpu) return 'missing';
  let deviceRequest;
  try {
    const adapter = await timed(navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }));
    if (!adapter) return 'adapter';
    const requiredFeatures = adapter.features.has('timestamp-query') ? ['timestamp-query'] : [];
    deviceRequest = adapter.requestDevice({ requiredFeatures });
    const device = await timed(deviceRequest);
    device.destroy();
    return 'ready';
  } catch (err) {
    if (err.message === 'late' && deviceRequest) deviceRequest.then((d) => d.destroy()).catch(() => {});
    return err.message === 'late' ? 'late' : deviceRequest ? 'device' : 'adapter';
  }
}
function checkGraphics() {
  if (gpuRun) return gpuRun;
  gpuState = 'checking';
  online();
  gpuRun = probeGPU().then((state) => {
    gpuState = state;
    gpuRun = null;
    online();
  });
  return gpuRun;
}
function online() {
  const off = !navigator.onLine,
    pending = gpuState === 'checking' && !off;
  const issue = off || gpuState !== 'ready';
  $('#system').classList.toggle('offline', issue);
  $('#system svg').outerHTML = icon(pending ? 'refresh' : issue ? 'alert' : 'checkcircle');
  $('#ready').textContent = off ? 'Offline' : pending ? 'Checking GPU' : issue ? 'Check WebGPU' : 'Ready to play';
  document.dispatchEvent(new Event('launcher-status'));
  $('#edition').textContent = off ? 'Reconnect to play' : issue ? gpuReport[gpuState] : 'Early build  ·  WebGPU';
}
async function refresh(manual = false) {
  if (syncing) return;
  syncing = true;
  document.dispatchEvent(new Event('launcher-status'));
  const b = $('#refresh');
  b.classList.add('spinning');
  b.disabled = true;
  try {
    const res = await fetch('dispatch.json', { cache: 'no-store', signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!validFeed(data)) throw Error();
    if (data.revision > feed.revision) {
      await Promise.all(
        featuresOf(data).map(async (item) => {
          const plate = new Image();
          plate.src = imageSource(item);
          try {
            await plate.decode();
          } catch {
            plate.src = 'art/' + item.image;
            await plate.decode();
          }
        }),
      );
    }
    failedCheck = false;
    verifiedAt = Date.now();
    if (data.revision > feed.revision) {
      feed = data;
      put(CACHE, feed);
      if (view !== 'notes') selectedNote = data.notes[0].id;
      const previous = $('.tile[aria-selected=true]')?.id.slice(4);
      const focus = document.activeElement.id;
      slide = Math.max(
        0,
        featuresOf(feed).findIndex((item) => item.id === previous),
      );
      renderFeatures();
      if (focus && !document.querySelector('dialog[open]') && ['primary', 'extra', 'tab-' + previous].includes(focus))
        document.getElementById(focus)?.focus({ preventScroll: true });
      badgeCount();
      if (view === 'notes') {
        const offset = $('#note').scrollTop;
        renderNotes();
        $('#note').scrollTop = offset;
      }
      if (view === 'archive') renderArchive();
      if (view === 'guides') renderGuides();
      toast('New updates available in Update notes');
    } else if (manual) toast('You have the latest launcher news.');
  } catch {
    failedCheck = true;
    if (manual) toast('Could not check for updates. Saved news is still available.');
  } finally {
    b.classList.remove('spinning');
    b.disabled = false;
    syncing = false;
    online();
  }
}
$('#news').addEventListener('touchcancel', () => {
  gesture = null;
  runClock();
});
window.addEventListener('online', () => {
  if ($('.toast').dataset.offline) {
    $('.toast').hidden = true;
    delete $('.toast').dataset.offline;
  }
  online();
  refresh();
});
window.addEventListener('offline', online);
const checkVisible = () => {
  if (!document.hidden && Date.now() - verifiedAt > 60000) refresh();
};
document.addEventListener('visibilitychange', checkVisible);
setInterval(checkVisible, 300000);
$('#refresh').onclick = () => refresh(true);
const expand = $('#expand');
if (!document.fullscreenEnabled) expand.hidden = true;
expand.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('Full screen is unavailable in this window.');
  }
};
document.addEventListener('fullscreenchange', () => {
  expand.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand');
  expand.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  expand.setAttribute('aria-label', expand.title);
});
function cleanLaunch() {
  stopAudio();
}
$('#launch').onclick = (e) => {
  if (!navigator.onLine) {
    e.preventDefault();
    toast('Connect to the internet to play Stargrim.');
    $('.toast').dataset.offline = 'true';
    return;
  }
  if (gpuState !== 'ready') {
    e.preventDefault();
    const d = $('#compat');
    const message =
      gpuState === 'checking'
        ? 'The graphics check is still in progress.'
        : 'This window could not start WebGPU. Try the game in a browser with hardware acceleration enabled.';
    d.innerHTML =
      modalHead('compat-title', 'Graphics check') +
      '<div class="article-body"><div class="kicker">' +
      gpuReport[gpuState] +
      '</div><p>' +
      message +
      ' You can also copy the game link to another device.</p><div class="actions"><a class="solid" id="anyway" href="https://stargrim.com/play/" target="_blank" rel="noopener noreferrer">Open game</a><button class="minor" id="copy-game">Copy link</button></div><p class="hint" id="game-link" hidden></p></div>';
    $('#copy-game').onclick = async () => {
      const address = $('#launch').href;
      try {
        await navigator.clipboard.writeText(address);
        $('#copy-game').textContent = 'Link copied';
      } catch {
        const field = $('#game-link');
        field.hidden = false;
        field.textContent = address;
      }
    };
    $('#anyway').onclick = (event) => {
      if (!navigator.onLine) {
        event.preventDefault();
        toast('Reconnect to play Stargrim.');
        return;
      }
      cleanLaunch();
      d.close();
    };
    openPanel(d);
  } else cleanLaunch();
};
applyMotion();
renderFeatures();
checkGraphics();
badgeCount();
openRoute();
refresh();

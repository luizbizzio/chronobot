const install = document.getElementById('install');
const save = document.getElementById('saveOffline');
const status = document.getElementById('offlineStatus');
let promptEvent;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  install.hidden = false;
});
window.addEventListener('appinstalled', () => { install.hidden = true; });
install.hidden = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
install.onclick = async () => {
  if (promptEvent) {
    const event = promptEvent;
    promptEvent = null;
    await event.prompt();
    return;
  }
  document.getElementById('installHelp').hidden = false;
};

function checkMedia(worker,command) {
  const channel = new MessageChannel();
  save.disabled = true;
  channel.port1.onmessage = ({data}) => {
    if (typeof data === 'number') {
      if (command === 'save') status.textContent = 'Saving media · ' + data + '%';
      return;
    }
    channel.port1.close();
    save.disabled = data === 'ready';
    save.textContent = data === 'ready' ? 'Saved offline' : 'Save offline';
    if (data === 'ready') status.textContent = 'Factory and media ready offline.';
    else if (data === 'error') status.textContent = 'Check your connection and free space, then retry.';
    else status.textContent = 'Factory ready offline. Save all media (' + MEDIA_SIZE_MB + ' MB).';
  };
  worker.postMessage(command,[channel.port2]);
}

async function register() {
  if (!('serviceWorker' in navigator)) throw Error('Unsupported browser');
  await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
  const registration = await navigator.serviceWorker.ready;
  save.onclick = () => checkMedia(registration.active,'save');
  checkMedia(registration.active,'status');
}
register().catch(()=>{
  status.textContent = 'Offline storage unavailable in this browser.';
  save.hidden = true;
});


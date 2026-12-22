import './install.js';

const loading = document.getElementById('loading');
const canvas = document.getElementById('world');
if (!canvas.getContext('webgl2', { powerPreference:'high-performance', alpha:true, antialias:false })) {
  loading.textContent = 'This factory needs WebGL 2. Enable hardware acceleration or try a different browser.';
} else {
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    loading.textContent = 'Graphics paused. Waiting for the device…';
    loading.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => { loading.hidden = true; });
  try {
    await import('../public/app.js');
  } catch (error) {
    loading.textContent = 'The factory could not start. Reload the page to try again.';
    console.error(error);
  }
}

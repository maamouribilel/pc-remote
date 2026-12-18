import jsQR from 'jsqr';

export function setupScanner(link: HTMLInputElement) {
  const button = document.querySelector<HTMLButtonElement>('#scan-pair')!;
  const label = document.getElementById('scan-label')!;
  const video = document.querySelector<HTMLVideoElement>('#pair-camera')!;
  const status = document.getElementById('scan-status')!;
  const details = document.querySelector<HTMLDetailsElement>('#connection-details')!;
  const canvas = document.createElement('canvas');
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  let generation = 0;

  function stop(message = '') {
    generation++;
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.srcObject = null;
    video.hidden = true;
    canvas.width = 0;
    label.textContent = 'Scan pairing QR code';
    status.textContent = message;
  }
  button.addEventListener('click', async () => {
    if (!video.hidden) { stop(); return; }
    const current = ++generation;
    video.hidden = false;
    label.textContent = 'Cancel scan';
    status.textContent = 'Point the camera at the pairing code on your computer.';
    const failed = () => {
      if (current === generation) stop('Camera unavailable. Check camera permission or paste the pairing link below.');
    };
    try {
      const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (current !== generation) { camera.getTracks().forEach(track => track.stop()); return; }
      stream = camera;
      camera.getVideoTracks()[0].addEventListener('ended', failed, { once: true });
      video.srcObject = camera;
      await video.play();
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      const deadline = performance.now() + 60000;
      function read() {
        if (current !== generation) return;
        if (performance.now() > deadline) { stop('Scan timed out. Try again or paste the link.'); return; }
        try {
          if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
            const scale = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const frame = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
            if (code) {
              // Accept only the exact companion link. Never navigate to scanned content.
              const prefix = location.origin + '/#pair=';
              const token = code.data.slice(prefix.length);
              if (!code.data.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(token)) {
                stop('Use a pairing QR code from the computer at this address.'); return;
              }
              link.value = token;
              stop('Code scanned. Check your device name and request PC approval.');
              document.getElementById('pair-submit')!.scrollIntoView({ block: 'nearest' });
              return;
            }
          }
          timer = window.setTimeout(read, 160);
        } catch { failed(); }
      }
      read();
    } catch { failed(); }
  });
  document.getElementById('connection-dialog')!.addEventListener('close', () => stop());
  details.addEventListener('toggle', () => { if (!details.open) stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', () => stop());
  return stop;
}

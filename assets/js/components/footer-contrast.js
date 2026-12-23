const LIGHT = 0.22;

const channel = value => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export function matchGround(box, canvas = document.getElementById('home-canvas')) {
  if (!canvas || box.dataset.matched) return;
  box.dataset.matched = '1';
  const probe = document.createElement('canvas');
  probe.width = 12;
  probe.height = 4;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const check = () => {
    const area = canvas.getBoundingClientRect();
    const text = box.getBoundingClientRect();
    if (document.hidden || !area.width || !area.height || !text.height || !canvas.width) return;
    const x = canvas.width / area.width;
    const y = canvas.height / area.height;
    ctx.clearRect(0, 0, probe.width, probe.height);
    ctx.drawImage(canvas, (text.left - area.left) * x, (text.top - area.top) * y, text.width * x, text.height * y, 0, 0, probe.width, probe.height);
    const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
    let total = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      total += 0.2126 * channel(data[i]) + 0.7152 * channel(data[i + 1]) + 0.0722 * channel(data[i + 2]);
      count += 1;
    }
    if (count) box.classList.toggle('on-light', total / count > LIGHT);
  };

  requestAnimationFrame(check);
  setInterval(check, 500);
}

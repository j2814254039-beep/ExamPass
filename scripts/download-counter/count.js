(() => {
  const label = document.querySelector('[data-download-count]');
  if (!label || !/^https?:$/.test(location.protocol)) return;
  let shown = -1n;
  async function refresh(increment = false) {
    try {
      const result = await fetch('./download-count', {
        method: increment ? 'POST' : 'GET',
        headers: increment ? { 'X-ExamPass-Download': '1' } : {},
        cache: 'no-store',
        keepalive: increment,
      });
      if (!result.ok) throw new Error('Counter unavailable');
      const raw = (await result.text()).trim();
      if (!/^\d{1,18}$/.test(raw)) throw new Error('Invalid count');
      const value = BigInt(raw);
      if (value >= shown) {
        shown = value;
        label.textContent = value.toLocaleString('zh-CN');
      }
    } catch {
      if (shown < 0n) label.textContent = '暂不可用';
    }
  }
  document.querySelectorAll('[data-count-download]').forEach(link => {
    link.addEventListener('click', () => { void refresh(true); });
  });
  void refresh();
})();

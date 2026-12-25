(() => {
  const label = document.querySelector('[data-download-count]');
  if (!label || !/^https?:$/.test(location.protocol)) return;
  async function refresh() {
    try {
      const result = await fetch('./downloads.txt', { cache: 'no-store' });
      if (!result.ok) throw new Error('Counter unavailable');
      const raw = (await result.text()).trim();
      if (!/^\d{1,18}$/.test(raw)) throw new Error('Invalid count');
      label.textContent = BigInt(raw).toLocaleString('zh-CN');
    } catch {
      // Keep any previously loaded value; downloads work independently.
    }
  }
  void refresh();
  setInterval(refresh, 60000);
})();

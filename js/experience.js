/* 统计仅使用正式组，分享模块只接收匿名组数。 */
const Experience = (() => {
  function summary(history, today, selected) {
    const dates = new Set(), counts = [];
    for (const days of history.values()) {
      for (const { date, sets } of days) {
        if (!sets.length || date > today) continue;
        dates.add(date);
        if (date === selected) counts.push(sets.length);
      }
    }
    let streak = 0;
    const day = offset => new Date(Date.parse(today) - offset * 86400000).toISOString().slice(0,10);
    const start = dates.has(today) ? 0 : 1;
    while (dates.has(day(start + streak))) streak++;
    return { streak, counts: counts.sort((a,b) => b-a) };
  }

  function draw(canvas, counts) {
    const ctx = canvas.getContext('2d');
    const rect = (x, y, width, height, radius) => {
      if (ctx.roundRect) ctx.roundRect(x, y, width, height, radius);
      else ctx.rect(x, y, width, height);
    };
    const total = counts.reduce((sum, count) => sum + count, 0);
    const square = canvas.height === canvas.width;
    const ink = '#102925', mint = '#88f2bc', paper = '#f4fff9';
    canvas.setAttribute('aria-label', '记录 ' + counts.length + ' 个动作，共 ' + total + ' 组');
    function label(text, x, y, size, color, width, align = 'left') {
      ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(String(text), x, y, width);
    }
    const gradient = ctx.createLinearGradient(0, 0, 1080, canvas.height);
    gradient.addColorStop(0, '#0f1b21');
    gradient.addColorStop(1, '#14423b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, canvas.height);
    ctx.save();
    ctx.transform(1, 0, -.35, 1, 90, 70);
    ctx.fillStyle = mint;
    for (let i = 0; i < 3; i++) ctx.fillRect(32 * i, 0, 21, 46);
    ctx.restore();
    label('FIT STUDIO', 196, 112, 48, paper, 420);
    label('健身焚诀', 1008, 110, 38, mint, 340, 'right');
    ctx.fillStyle = '#ffffff33';
    ctx.fillRect(72, 157, 936, 2);
    label('单日训练记录', 72, square ? 236 : 278, 48, paper, 936);

    const baseline = square ? 450 : 574;
    const size = square ? 218 : 286;
    label(total, 60, baseline, size, mint, 466);
    label(counts.length, 598, baseline, size, paper, 410);
    label('正式组', 78, baseline + 75, 46, paper, 430);
    label('训练动作', 608, baseline + 75, 46, paper, 390);

    const top = square ? 608 : 766;
    ctx.fillStyle = mint;
    ctx.beginPath();
    rect(56, top, 968, canvas.height - top - 56, 48);
    ctx.fill();
    label('每个动作的组数', 110, top + 90, 42, ink, 840);
    const bottom = canvas.height - 114;
    const maxHeight = bottom - top - 180;
    const step = 848 / counts.length;
    const width = Math.min(180, step * .72);
    ctx.fillStyle = '#112d2922';
    for (const part of [0, .5, 1]) ctx.fillRect(116, bottom - part * maxHeight, 848, 2);
    counts.forEach((count, i) => {
      const x = 116 + (i + .5) * step;
      const height = Math.max(4, maxHeight * count / counts[0]);
      ctx.fillStyle = ink;
      ctx.beginPath();
      const radius = Math.min(14, width / 2);
      rect(x - width / 2, bottom - height, width, height, [radius, radius, 0, 0]);
      ctx.fill();
      if (step >= 52) label(count, x, bottom - height - 14, 36, ink, step - 6, 'center');
    });
  }

  function prepareCard(canvas, counts) {
    const key = counts.join(',');
    if ((canvas.dataset.counts || '') === key) return;
    canvas.hidden = !key;
    if (key) {
      draw(canvas, counts);
      canvas.dataset.counts = key;
    } else {
      canvas.width = 1080;
      canvas.removeAttribute('aria-label');
      delete canvas.dataset.counts;
    }
  }

  // A PNG callback from a closed preview must not replace a newer day's file.
  let revision = 0;
  function preview(counts) {
    if (!counts.length) return;
    const el = id => document.getElementById(id);
    const dialog = el('shareDialog'), canvas = el('scoreCard');
    const info = el('shareInfo'), send = el('sendCard'), save = el('saveCard');
    const formats = el('cardFormats').querySelectorAll('button');
    function render(format) {
      const current = ++revision;
      for (const button of formats) button.setAttribute('aria-pressed', String(button === format));
      canvas.height = Number(format.value);
      info.textContent = '本机生成，仅展示动作数与组数。';
      send.hidden = true;
      save.disabled = true;
      send.onclick = save.onclick = null;
      const ready = el('dayCard');
      if (ready.height === canvas.height && ready.dataset.counts === counts.join(',')) {
        canvas.getContext('2d').drawImage(ready, 0, 0);
        canvas.setAttribute('aria-label', ready.getAttribute('aria-label'));
      } else draw(canvas, counts);
      canvas.toBlob(blob => {
        if (!dialog.open || current !== revision) return;
        if (!blob) { info.textContent = '生成图片失败，请截图保存。'; return; }
        save.disabled = false;
        save.onclick = () => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = 'Fit-Studio.png';
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        };
        if (!navigator.canShare || !navigator.share) return;
        const data = { files: [new File([blob], 'Fit-Studio.png', { type: blob.type })] };
        try { send.hidden = !navigator.canShare(data); }
        catch { return; }
        send.onclick = async () => {
          try { await navigator.share(data); }
          catch (error) {
            if (current === revision && error.name !== 'AbortError') info.textContent = '系统分享不可用，请先保存图片。';
          }
        };
      }, 'image/png');
    }
    for (const button of formats) button.onclick = () => render(button);
    el('shareClose').onclick = () => dialog.close();
    dialog.onclose = () => {
      if (dialog.open) return;
      revision++;
      for (const button of formats) button.onclick = null;
      send.onclick = save.onclick = null;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      canvas.removeAttribute('aria-label');
    };
    dialog.showModal();
    render(formats[0]);
  }
  return { summary, prepareCard, preview };
})();

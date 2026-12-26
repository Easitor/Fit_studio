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
    const total = counts.reduce((n,c) => n+c, 0);
    canvas.setAttribute('aria-label', '记录 ' + counts.length + ' 个动作，共 ' + total + ' 组');
    const gradient = ctx.createLinearGradient(0,0,1080,1440);
    gradient.addColorStop(0, '#173e37');
    gradient.addColorStop(.52, '#101e26');
    gradient.addColorStop(1, '#10131b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,1080,1440);
    const green = '#85f6ba', white = '#f7fffa', muted = '#b9cecc';
    function label(text, x, y, size, color = white) {
      ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(text, x, y, size >= 200 ? 680 : 912);
    }
    label('FIT STUDIO    /    健身焚诀', 84, 134, 42, green);
    for (let i=0; i<3; i++) {
      ctx.save();
      ctx.translate(855 + 46*i, 90);
      ctx.transform(1,0,-.36,1,0,0);
      ctx.fillRect(0,0,28,55);
      ctx.restore();
    }
    label('单日训练记录', 84, 325, 52);
    label(String(total), 65, 650, 316, green);
    label('组', Math.min(805, 106 + ctx.measureText(String(total)).width), 645, 96);
    label('记录 ' + counts.length + ' 个动作', 84, 780, 64);
    label('每个动作的组数', 84, 916, 36, muted);
    const step = Math.min(118,912/counts.length);
    counts.forEach((count,i) => {
      const x = 84+i*step, height = 238*count/counts[0];
      ctx.fillStyle = i ? '#42b995' : green;
      ctx.fillRect(x,1230-height,step*.8,height);
      if (step >= 56) label(String(count),x,1214-height,32);
    });
    label('记录每一次进步', 84, 1350, 40, muted);
    label('FIT STUDIO', 750, 1350, 40, green);
  }

  function preview(counts) {
    if (!counts.length) return;
    const el = id => document.getElementById(id);
    const dialog = el('shareDialog'), canvas = el('scoreCard');
    const info = el('shareInfo'), send = el('sendCard'), save = el('saveCard');
    draw(canvas, counts);
    info.textContent = '本机生成 · 仅含动作数、总组数和组数分布。';
    send.hidden = true;
    save.disabled = true;
    dialog.showModal();
    el('shareClose').onclick = () => dialog.close();
    let active = true;
    dialog.onclose = () => {
      active = false;
      send.onclick = save.onclick = null;
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
    };
    canvas.toBlob(blob => {
      if (!active) return;
      if (!blob) { info.textContent = '生成图片失败，请截图保存。'; return; }
      save.disabled = false;
      save.onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Fit-Studio.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      };
      if (!navigator.canShare || !navigator.share) return;
      const data = { files: [new File([blob], 'Fit-Studio.png', { type: blob.type })] };
      send.hidden = !navigator.canShare(data);
      send.onclick = async () => {
        try { await navigator.share(data); }
        catch (e) {
          if (active && e.name !== 'AbortError') info.textContent = '系统分享不可用，请先保存图片。';
        }
      };
    }, 'image/png');
  }
  return { summary, preview };
})();

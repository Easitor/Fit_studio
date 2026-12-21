const Fig = (() => {
  const MUSCLE_LABEL = {
    quad: '股四头肌', ham: '腘绳肌', glute: '臀肌', calf: '小腿', chest: '胸肌',
    back: '背部', core: '核心', shoulder: '肩部', triceps: '肱三头', biceps: '肱二头',
    forearm: '前臂/握力', traps: '斜方肌', adductor: '内收肌'
  };
  // Per-exercise atlas: side, front and oblique pairs, each from the same photo session.
  const images = new Map(), requests = new WeakMap();
  function keyPose(id,t) {
    return id === 'wall-sit' || id === 'plank' ? t >= .12 && t < .95 : t >= .25 && t < .75;
  }
  function render(ctx,w,h,ex,t,opts={}) {
    if (!w || !h) return;
    const id = opts.id || Object.keys(EX).find(k => EX[k] === ex);
    const canvas = ctx.canvas;
    let img = images.get(id);
    if (!img) {
      img = new Image();
      img.src = 'icons/'+id+'.jpg?v=32';
      images.set(id,img);
    }
    if (!img.complete) {
      if (requests.get(canvas)?.img !== img) {
        img.addEventListener('load',()=>{
          const latest = requests.get(canvas);
          if (latest?.img === img) render(...latest.args);
        },{once:true});
      }
      requests.set(canvas,{img,args:[ctx,w,h,ex,t,opts]});
      ctx.clearRect(0,0,w,h);
      return;
    }
    requests.delete(canvas);
    ctx.clearRect(0,0,w,h);
    const side = img.naturalHeight, size = Math.min(w,h);
    if (!side) {
      ctx.fillStyle = '#eee'; ctx.textAlign='center';
      ctx.fillText('图片加载失败，重新联网后刷新',w/2,h/2);
      return;
    }
    const hold = id==='wall-sit'||id==='plank';
    const end = opts.thumb || keyPose(id,t);
    const frame = ({side:0,front:2,angle:4}[opts.view]||0)+Number(end);
    ctx.fillStyle='#1a232c';ctx.fillRect(0,0,w,h);
    ctx.drawImage(img,frame*side,0,side,side,(w-size)/2,(h-size)/2,size,size);
    if (!opts.thumb) {
      const tag = (end ? (hold?'保持':'关键位') : '起始位') + (opts.glow ? '   ·   '+ex.muscles.slice(0,2).map(m=>MUSCLE_LABEL[m]||m).join(' / ') : '');
      ctx.font='bold 12px sans-serif';ctx.textAlign='left';
      ctx.fillStyle='rgba(12,27,33,.84)';ctx.fillRect(6,6,ctx.measureText(tag).width+20,25);
      ctx.fillStyle='#b4ffdb';ctx.fillText(tag,16,23);
      ctx.fillStyle='#51e8a0';ctx.fillRect(0,h-3,w*t,3);
    }
  }
  function thumb(canvas,ex) {
    if (!canvas.isConnected) return;
    const w=canvas.clientWidth||160,h=canvas.clientHeight||132,dpr=window.devicePixelRatio||1;
    canvas.width=w*dpr;canvas.height=h*dpr;
    const ctx=canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    render(ctx,w,h,ex,.5,{thumb:true,view:'angle'});
  }
  return {render,thumb,keyPose,MUSCLE_LABEL};
})();

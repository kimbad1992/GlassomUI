(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const desk = $('#desk'), wave = $('#wave');
  const viewport = $('#viewport'), collection = $('#collection');
  const photos = all('#sources img');
  let decoded;
  // A hidden image can have a naturalWidth before WebKit can draw its pixels.
  const decodePhotos = () => decoded ??= Promise.allSettled(photos.map(im => im.decode()));
  const more = matchMedia('(prefers-contrast: more)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const solid = matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)');
  const defaults = {theme:'dark', motion:true, contrast:false, finish:'spectrum', opacity:22};
  const prefs = {...defaults};
  let page = 'modules', photo = null, selectedImage, selectedName, gallery, noticeTimer;
  const finishes = {spectrum:'스펙트럼', clear:'클리어', soft:'소프트'};
  const names = ['home','calendar','drop','settings','photo','sun','moon','check','plus','close','chevron-right',
    'chevron-left','search','heart','bell','bulb','lamp','pc','wind','play','pause','power','prism','arrow-up-right'];
  const sprite = $('#xg-prism') ? '' : '../web/glassomui-icons.svg';
  function icon(name) {
    const shape = name === 'grid'
      ? '<path d="M3 4.5Q3 3 4.5 3H9q1 0 1 1v5q0 1-1 1H4q-1 0-1-1ZM14 4q0-1 1-1h4.5Q21 3 21 4.5V9q0 1-1 1h-5q-1 0-1-1ZM3 15q0-1 1-1h5q1 0 1 1v5q0 1-1 1H4.5Q3 21 3 19.5ZM14 15q0-1 1-1h5q1 0 1 1v4.5q0 1.5-1.5 1.5H15q-1 0-1-1Z"/>'
      : '<use href="'+sprite+'#xg-'+name+'"/>';
    return '<svg class="xg-icon" viewBox="0 0 24 24" aria-hidden="true">'+shape+'</svg>';
  }
  for (const el of all('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
  $('#sprite').innerHTML = names.map(n => '<button data-xg-action><span class="xg-squircle">'+icon(n)+'</span>'+n+'</button>').join('');

  // One atlas supplies nine studies. The other three are the existing demo photos.
  const studies = [
    ['Long Exposure','도시의 빛',2], ['Off Axis','은빛 곡면',3], ['Pale Summit','첫 햇살',4], ['Blue Interval','수평선 위',7],
    ['High Water','너울',6], ['Wet Season','파도의 안쪽',0], ['Cloud Nine','여름의 적운',1], ['Nightfall','별이 뜨는 시간',5],
    ['Redwoods','삼나무 숲',-3], ['New York','다리 너머',-1], ['Moraine','빙하 호수',-2], ['Golden Hour','사암의 결',8]
  ];
  function drawPhoto(g, number, x, y, w, h) {
    const index = studies[number][2], image = photos[index < 0 ? -1-index : 3];
    if (!image.naturalWidth) return;
    const columns = index < 0 ? 1 : 3;
    const iw = image.naturalWidth/columns, ih = image.naturalHeight/columns;
    const scale = Math.max(w/(iw-6),h/(ih-6));
    const ox = index < 0 ? 0 : (index%3)*iw, oy = index < 0 ? 0 : Math.floor(index/3)*ih;
    g.drawImage(image,ox+(iw-w/scale)/2,oy+(ih-h/scale)/2,w/scale,h/scale,x,y,w,h);
  }
  // Give the renderer a real photo. It preserves the original outside light glass,
  // adjusts contrast inside it and shares the source between light and dark.
  function photoSource(i) {
    const index = studies[i][2], image = photos[index < 0 ? -1-index : 3];
    if (!image.naturalWidth) return null;
    if (index<0) return image;
    const crop=document.createElement('canvas');
    crop.width=Math.floor(image.naturalWidth/3)-6;
    crop.height=Math.floor(image.naturalHeight/3)-6;
    const g=crop.getContext('2d');
    if (!g) return null;
    drawPhoto(g,i,0,0,crop.width,crop.height);
    return crop;
  }
  // Draw a folded ribbon once per scene/resize. The actual refraction comes from the kit.
  function backdrop(g,w,h,light) {
    g.fillStyle = light ? '#efeff4' : '#0c0d14';
    g.fillRect(0,0,w,h);
    if (page==='gallery') return;
    const glow=g.createRadialGradient(.24*w,.35*h,0,.24*w,.35*h,.78*w);
    glow.addColorStop(0,light?'#dedbf8':'#272641');
    glow.addColorStop(1,light?'#f2edf400':'#090b1400');
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    const mobile=w<=850, size=Math.min(w,1200);
    const center=mobile?w*.5:w*.5-size*.197, y=mobile?156+Math.min(134,Math.max(104,h*.135)):Math.min(320,h*.365);
    const length=mobile?w*1.4:size*.85, height=mobile?114:168;
    g.translate(center,y);
    // Each line is a fibre in the same ribbon. Highlights travel along its folded edge.
    const stops = light ? ['#10bdb9','#4851aa','#ffffff','#868ee8','#5949bc','#ffffff','#ffa55a','#ad4d80','#7e66d2']
                        : ['#53ecea','#3552ef','#f2ffff','#879aff','#6333c2','#ffeef9','#fd865e','#c33d94','#7256fa'];
    for (let i=0;i<=192;i++) {
      const t=i/192, a=t-.5;
      const line = g.createLinearGradient(-length*.54,0,length*.6,0);
      const positions=[0,.14,.21+.19*t,.29+.13*t,.42+.11*t,.54+.16*t,.75,.88,1];
      stops.forEach((color,j) => line.addColorStop(positions[j],color));
      g.strokeStyle=line;
      g.globalAlpha=(light?.82:1)*(.13+.53*Math.pow(Math.cos(4.8*t+.26),6)+.26*Math.pow(Math.cos(10*t),12));
      g.lineWidth=1.24;
      g.beginPath();
      g.moveTo(-w,height*(1.52+.6*a));
      g.bezierCurveTo(-length*.47,height*(.96+1.2*a),-length*(.47+.2*t),height*(-1.34+.48*a),-length*.10,height*(-.21+1.08*a));
      g.bezierCurveTo(length*(.19-.03*t),height*(.72+1.3*a),length*(.21+.25*t),height*(-1.4-.75*a),length*.65,height*(-.38+.61*a));
      g.bezierCurveTo(length*(.892-.1375*t),height*(.181+1.358*a),length*.96,height*(1.6+.8*a),w,height*(.7+a));
      g.stroke();
      if (i===0||i===192||i===113||i%26===1) {
        g.globalAlpha=i===0||i===113?.74:.36;
        g.lineWidth=i===0?2.4:.9;
        g.strokeStyle=light?'#fff':'#e6f3ff'; g.stroke();
      }
    }
    g.globalAlpha=1;
  }

  function placePill(pane,floating) {
    const attr=floating?'data-xg-float':'data-xg-pane';
    if(pane.hasAttribute(attr))return;
    pane.removeAttribute(floating?'data-xg-pane':'data-xg-float');
    pane.setAttribute(attr,'pill');
  }
  const ui = GlassomUI.mount(desk,{style:'tactile',theme:prefs.theme,opacity:prefs.opacity,background:backdrop});
  function toast(text) {
    const el = $('.xg-toast');
    el.textContent = text; el.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => el.hidden=true,2000);
  }
  function setFinish(value) {
    prefs.finish = value;
    wave.dataset.xgFinish = value;
    for (const pane of all('#scroll-lens,#prints .plate')) pane.dataset.xgFinish = value;
    $('#finish-label').textContent = finishes[value];
    for (const b of all('[data-finish]')) b.ariaPressed = String(value===b.dataset.finish);
    ui.refresh();
  }
  for (const b of all('[data-finish]')) b.onclick = () => setFinish(b.dataset.finish);
  const symbols = all('#sprite button');
  const keywords = ['홈 집','달력 일정','물방울 물결','설정','사진 갤러리','해 태양','달 밤','확인 체크','더하기 추가','닫기 취소',
    '오른쪽 다음','왼쪽 이전','검색','하트 좋아요','알림 종','전구','조명 등','컴퓨터 모니터','바람','재생','일시정지','전원','프리즘','화살표 열기'];
  function filterIcons() {
    const term = $('#search').value.trim().toLowerCase();
    symbols.forEach((b,i) => b.hidden = !b.textContent.includes(term) && !keywords[i].includes(term));
    $('#no-results').hidden = symbols.some(b => !b.hidden);
  }
  $('#search').oninput = filterIcons;
  for (const [i,b] of symbols.entries()) b.onclick = () => {
    $('.wave-symbol').innerHTML = icon(names[i]);
    $('#icons').close();
    toast('미리보기 아이콘을 바꿨습니다');
  };
  function selectPhoto(i,frame=null) {
    const source=frame||photoSource(i);
    if (!source) { toast('사진을 열 수 없습니다'); return false; }
    selectedImage=source;selectedName=frame?filmTitle():studies[i][0];
    photo=i; desk.toggleAttribute('data-photo',true);
    $('#clear-photo').hidden=false;
    return true;
  }
  const buttons = studies.map(([title,label],i) => {
    const tile = document.createElement('button');
    tile.type = 'button'; tile.className='wall-caption';tile.dataset.xgPane='';tile.dataset.xgFinish='clear';
    tile.setAttribute('aria-label',title+' · '+label+' 배경 선택');
    tile.innerHTML='<span><span>TC–'+String(i+1).padStart(2,'0')+'</span><span>TACTILE</span></span>'+
      '<span><span><strong>'+title+'</strong><small>'+label+'</small></span>'+icon('arrow-up-right')+'</span>';
    tile.onclick = () => {
      if (!selectPhoto(i,i===filmIndex?snapshot():null)) return;
      go('modules'); wave.focus({preventScroll:true});
    };
    collection.append(tile);
    return tile;
  });
  function tileRect(tile) {
    const offset = tile.getBoundingClientRect(), base = collection.getBoundingClientRect();
    return {x:offset.left-base.left,y:offset.top-base.top,w:offset.width,h:offset.height};
  }
  function mosaic(g,w,h,light) {
    g.fillStyle = light?'#e3e4ec':'#090d1a'; g.fillRect(0,0,w,h);
    buttons.forEach((tile,i) => {
      const {x,y,w,h} = tileRect(tile);
      g.save(); g.beginPath(); g.roundRect(x,y,w,h,h*.17); g.clip();
      drawPhoto(g,i,x,y,w,h);
      const shade=g.createLinearGradient(0,y,0,y+h);
      shade.addColorStop(0,'#05081570'); shade.addColorStop(.31,'#05081500');
      shade.addColorStop(.55,'#05081500'); shade.addColorStop(1,'#030614c2');
      g.fillStyle=shade;g.fillRect(x,y,w,h);
      g.restore();
    });
  }
  let current=5,wall,unavailable=false,previewObserver,tileObserver;
  // One silent loop shares the same optical surface as the photos. Decoding is
  // demand-driven, and a local file never leaves the browser.
  const film=$('#film'),file=$('#film-file'),filmPlay=$('#film-play');
  const filmIndex=5;
  let inFrame=false,wantsFilm=true,localFilm='',filmFailed=false;
  film.muted=true;
  const filmTitle=()=>localFilm?'My Video':'Afterglow';
  const filmAvailable=()=>!!wall&&!filmFailed;
  function filmLabels(){
    const enabled=filmAvailable(),title=enabled?filmTitle():studies[filmIndex][0];
    const sub=enabled?(localFilm?'내 영상':'저녁 바다'):studies[filmIndex][1];
    const label=title+' · '+sub+(enabled?' 현재 장면':'')+' 배경 선택';
    buttons[filmIndex].setAttribute('aria-label',label);
    for(const tag of all('#collection [data-film]')){
      const tile=tag.closest('.wall-caption');
      tile.querySelector('strong').textContent=title;
      tile.querySelector('small').textContent=sub;
      tag.classList.toggle('film-tag',enabled);
      tag.innerHTML=enabled?icon(film.paused?'pause':'play')+' VIDEO':'TACTILE';
    }
    $('#film-tools').hidden=!wall;
    $('#pan-hint').hidden=!!wall;
    $('#film-reset').hidden=!localFilm;
    const on=inFrame&&!film.paused;
    filmPlay.disabled=filmFailed;
    filmPlay.querySelector('i').innerHTML=icon(on?'pause':'play');
    filmPlay.querySelector('span').textContent=filmFailed?'재생 불가':
      !inFrame?'영상 보기':on?'일시 정지':'영상 재생';
  }
  buttons[filmIndex].firstElementChild.lastElementChild.dataset.film='';
  function syncFilm(visible){
    inFrame=visible;
    if(!visible||!wantsFilm||filmFailed){
      film.pause();
    }else{
      if(!film.hasAttribute('src'))film.src=localFilm||film.dataset.src;
      if(film.paused)film.play().catch(error=>{
        if(error.name==='NotAllowedError')filmLabels();
      });
    }
    filmLabels();
  }
  function setFilm(blob){
    if(localFilm)URL.revokeObjectURL(localFilm);
    localFilm=blob?URL.createObjectURL(blob):'';
    wantsFilm=true;filmFailed=false;
    film.pause();film.src=localFilm||film.dataset.src;
    if(page==='gallery')center(filmIndex);
    syncFilm(inFrame);
  }
  filmPlay.onclick=()=>{
    if(!inFrame){wantsFilm=true;center(filmIndex);return}
    wantsFilm=film.paused;syncFilm(true);
  };
  $('#film-open').onclick=()=>file.click();
  file.onchange=()=>{if(file.files.length)setFilm(file.files[0]);file.value=''};
  $('#film-reset').onclick=()=>setFilm(null);
  film.onplay=film.onpause=filmLabels;
  function filmError(){
    if(filmFailed)return;
    if(localFilm){
      toast('영상을 재생할 수 없어 기본 영상으로 돌아왔습니다');
      setFilm(null);
    }else{
      filmFailed=true;film.pause();film.removeAttribute('src');film.load();
      filmLabels();
      toast('영상 대신 사진을 표시합니다');
    }
  }
  film.onerror=filmError;
  film.onstalled=()=>{
    if(inFrame&&!film.paused&&!localFilm&&film.readyState===0)filmError();
  };
  function snapshot(){
    if(!filmAvailable()||film.readyState<2||!film.videoWidth)return null;
    const frame=document.createElement('canvas');
    const scale=Math.min(1,1600/Math.max(film.videoWidth,film.videoHeight));
    frame.width=Math.round(film.videoWidth*scale);frame.height=Math.round(film.videoHeight*scale);
    const g=frame.getContext('2d');
    if(!g)return null;
    g.drawImage(film,0,0,frame.width,frame.height);
    return frame;
  }
  function center(i,animate = true) {
    current = (i+buttons.length)%buttons.length;
    if(wall){wall.center(current,animate);return}
    const {x,y,w,h} = tileRect(buttons[current]);
    viewport.scrollTo({left:x+(w-viewport.clientWidth)/2,top:y+(h-viewport.clientHeight)/2,
      behavior:ui.motion&&animate?'smooth':'instant'});
  }
  // Keep a real photo preview even when the system replaces glass with solid surfaces.
  function solidPreviews() {
    if (collection.dataset.xgRender!=='solid') return;
    buttons.forEach((tile,i) => {
      if (tile.querySelector('.fallback')) return;
      const bitmap=document.createElement('canvas');
      bitmap.className='fallback'; bitmap.width=520; bitmap.height=190;
      bitmap.setAttribute('aria-hidden','true');
      const g=bitmap.getContext('2d');
      if (g) { drawPhoto(g,i,0,0,520,190); tile.firstElementChild.after(bitmap); }
    });
  }
  function useWall(){
    return !unavailable&&ui.engine==='webgl2'&&ui.motion&&!ui.contrast&&!solid.matches;
  }
  function openGallery() {
    if(useWall()){
      if(gallery){
        tileObserver?.disconnect();previewObserver?.disconnect();
        gallery.destroy();gallery=null;
        for(const node of all('#collection .fallback'))node.remove();
      }
      if(!wall){
        wall=createTactileWall(viewport,collection,buttons,drawPhoto,decodePhotos(),{
          clip:film,index:filmIndex,visible:syncFilm,failure:filmError,
          centered:i=>{current=i},
          lost:()=>{wall=null;unavailable=true;if(page==='gallery')openGallery()}
        });
        if(!wall)unavailable=true;
      }
      if(wall){
        current=photo??current;
        filmLabels();wall.show(current,prefs.theme==='light');return;
      }
    }
    if(wall){wall.release();wall=null}
    filmLabels();
    if (!gallery) {
      gallery = GlassomUI.mount(collection,{local:true, style:'tactile', theme:prefs.theme,
        background:mosaic, opacity:5, motion:false, contrast:prefs.contrast});
      const mounted=gallery;
      decodePhotos().then(results => {
        if(gallery!==mounted)return;
        if (results.some(x=>x.status==='rejected')) toast('일부 사진을 열 수 없습니다');
        solidPreviews(); gallery.invalidate();
        previewObserver=new MutationObserver(solidPreviews);
        previewObserver.observe(collection,{attributes:true,attributeFilter:['data-xg-render']});
      });
      tileObserver=new ResizeObserver(()=>{if(page==='gallery'&&gallery===mounted)gallery.invalidate()});
      tileObserver.observe(buttons[0]);
    }
    center(photo ?? current,false);
    gallery.refresh();
  }
  $('#prev').onclick = () => center(current-1);
  $('#next').onclick = () => center(current+1);
  function clearPhoto() {
    photo = null; selectedImage = null; desk.removeAttribute('data-photo');
    $('#clear-photo').hidden = true; $('#scene-name').textContent='빛의 물결';
    updateScene();
  }
  $('#clear-photo').onclick = () => { clearPhoto(); toast('기본 배경으로 돌아왔습니다'); };
  // Touch uses native inertia. A mouse drag takes capture only after it leaves the click slop.
  let drag;
  viewport.addEventListener('pointerdown',e => {
    if (e.pointerType!=='mouse'||e.button!==0) return;
    drag = {x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,id:e.pointerId,
      time:e.timeStamp,dx:0,dy:0,vx:0,vy:0};
  });
  viewport.addEventListener('pointermove',e => {
    if (!drag||drag.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if (!viewport.hasPointerCapture(e.pointerId)) {
      if (dx*dx+dy*dy<25) return;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('dragging');
    }
    const dt=Math.max(1,e.timeStamp-drag.time),k=1-Math.exp(-dt/48);
    drag.vx+=((drag.dx-dx)/dt-drag.vx)*k;
    drag.vy+=((drag.dy-dy)/dt-drag.vy)*k;
    drag.dx=dx;drag.dy=dy;drag.time=e.timeStamp;
    viewport.scrollTo(drag.left-dx,drag.top-dy);
  });
  function release(e) {
    if(drag&&e?.type==='pointerup'&&e.pointerId===drag.id){
      const damp=Math.exp(-Math.max(0,e.timeStamp-drag.time)/44);
      if(Math.hypot(drag.vx,drag.vy)*damp>.08)wall?.coast(drag.vx*damp,drag.vy*damp);
    }
    drag=null; viewport.classList.remove('dragging');
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(event,release);
  viewport.addEventListener('pointerleave',e => { if (!viewport.hasPointerCapture(e.pointerId)) release(); });
  collection.addEventListener('focusin',e=>{
    const i=buttons.indexOf(e.target);
    if(wall&&i>=0&&i!==current&&e.target.matches(':focus-visible'))center(i);
  });
  document.addEventListener('keydown',e => {
    if (page!=='gallery'||$('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey) return;
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4}[e.key];
    if (step) {
      e.preventDefault(); center(current+step); buttons[current].focus({preventScroll:true});
    } else if (e.key==='Escape') go('modules');
  });
  const scrollPage=$('#scroll-study'), prints=$('#prints'), play=$('#auto-scroll'), progress=$('#scroll-progress');
  const scrollDefault=studies.findIndex(s=>s[2]===-1);
  let running=0, speed=1, limit=0, printsReady=false;
  function updateScene() {
    let background=page==='gallery'?backdrop:selectedImage||backdrop;
    if(page==='scroll'){
      const current=photo??scrollDefault;
      $('#backdrop-name').textContent=photo===null?studies[current][0]:selectedName;
      for(const [i,card] of [...prints.children].entries()){
        const active=i===current&&(photo===null||studies[i][0]===selectedName);
        if(card.ariaPressed===String(active))continue;
        card.ariaPressed=String(active);
        card.querySelector('.print-caption > i').innerHTML=icon(active?'check':'arrow-up-right');
      }
      if(!printsReady&&!selectedImage)return;
      background=selectedImage||photoSource(current)||backdrop;
    }
    ui.update({background});
  }
  function preparePrints() {
    if(prints.childElementCount)return;
    // Rasterize the small photographs once. Only the visible glass panes use the shared surface.
    const tiles=studies.map(([title,label],i)=>{
      const card=document.createElement('button'),wide=i%2===0;
      card.type='button';card.className='xg-card '+(wide?'wide':'plate');
      card.dataset.xgPane='';
      if(!wide)card.dataset.xgFinish=prefs.finish;
      card.setAttribute('aria-label',title+' · '+label+' 배경 선택');
      const image=document.createElement('canvas');
      image.width=wide?940:320;image.height=wide?444:240;
      image.setAttribute('aria-hidden','true');
      card.append(image);
      card.insertAdjacentHTML('beforeend','<span class="print-caption"><span><small>'+
        String(i+1).padStart(2,'0')+'　'+label+'</small><strong>'+title+'</strong></span><i aria-hidden="true"></i></span>');
      card.onclick=()=>{
        pauseScroll();
        if(selectPhoto(i)){updateScene();toast(title+' 배경을 적용했습니다');}
      };
      prints.append(card);
      return image;
    });
    decodePhotos().then(()=>{
      printsReady=true;
      tiles.forEach((image,i)=>{
        const g=image.getContext('2d');
        if(g)drawPhoto(g,i,0,0,image.width,image.height);
      });
      if(page==='scroll'&&photo===null)updateScene();
    });
  }
  function measureScroll() {
    if(page!=='scroll')return;
    limit=Math.max(0,document.documentElement.scrollHeight-innerHeight);
    showProgress();
  }
  function showProgress() {
    if(page!=='scroll')return;
    const percent=limit?Math.round(100*Math.min(1,Math.max(0,scrollY/limit))):0;
    if(progress.value!==percent)progress.value=percent;
  }
  function showPlayer(on) {
    play.ariaPressed=String(on);
    play.querySelector('span').textContent=on?'일시 정지':'자동 스크롤';
    play.querySelector('i').innerHTML=icon(on?'pause':'play');
  }
  function pauseScroll() {
    if(!running)return;
    cancelAnimationFrame(running); running=0; showPlayer(false);
  }
  play.onclick=()=>{
    if(running){pauseScroll();return;}
    measureScroll();
    if(limit<=0)return;
    let y=scrollY>=limit-1?0:scrollY, last=performance.now();
    function step(now){
      y+=Math.min(60,Math.max(0,now-last))*.13*speed;
      last=now;
      window.scrollTo({top:Math.min(y,limit),behavior:'instant'});
      if(y>=limit){pauseScroll();return;}
      running=requestAnimationFrame(step);
    }
    showPlayer(true);running=requestAnimationFrame(step);
  };
  $('#speed').onclick=e=>{
    speed=speed===4?1:speed*2;
    e.currentTarget.textContent=speed+'×';
    e.currentTarget.ariaLabel='스크롤 속도 '+speed+'배';
  };
  $('#scroll-home').onclick=()=>{
    pauseScroll();window.scrollTo({top:0,behavior:ui.motion?'smooth':'instant'});
  };
  const scrollKeys=['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' ','Escape'];
  for(const name of ['wheel','pointerdown','touchmove','keydown'])window.addEventListener(name,e=>{
    if(!running)return;
    if(name==='keydown'&&!scrollKeys.includes(e.key))return;
    const control=e.target.closest?.('#speed,#auto-scroll');
    if(control&&(name==='pointerdown'||name==='keydown'&&e.key===' '))return;
    pauseScroll();
  },{passive:true,capture:true});
  window.addEventListener('scroll',showProgress,{passive:true});
  window.addEventListener('resize',measureScroll,{passive:true});
  new ResizeObserver(measureScroll).observe(scrollPage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseScroll()});
  window.addEventListener('blur',pauseScroll);
  function go(next,writeHash=true) {
    pauseScroll();
    if (next!=='gallery'&&next!=='scroll') next='modules';
    $('#scene-name').textContent=photo===null?'빛의 물결':selectedName;
    page = next; desk.dataset.page = next;
    if(page==='scroll')preparePrints();
    // Keep the header on the shared render target when it scrolls with the dashboard.
    for (const pane of all('header .xg-actions button,header nav'))
      placePill(pane,next==='gallery'||next==='scroll'&&pane.matches('nav'));
    for (const b of all('[data-view]')) {
      const active = b.dataset.view===page;
      if (active) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
      const target=b.dataset.view==='scroll'?scrollPage:$('#'+b.dataset.view);
      target.hidden = !active;
    }
    if (writeHash&&location.hash!=='#'+page) {
      // Chromium blocks navigation to a local blob URL, even for a fragment.
      // Firefox may instead reject replaceState on an opaque origin.
      try { history.replaceState(history.state,'','#'+page); }
      catch (error) {
        if (error.name!=='SecurityError'||location.protocol!=='blob:') throw error;
        const url=new URL(location.href);
        url.hash=page;
        location.replace(url.href);
      }
    }
    viewport.hidden = page!=='gallery';
    if (!viewport.hidden) openGallery();else{wall?.hide();release()}
    window.scrollTo({top:0,behavior:'instant'});
    if (page==='modules') updateMeter();
    updateScene();
    ui.refresh();
  }
  for (const b of all('[data-open],[data-view]')) b.onclick = () => go(b.dataset.view||b.dataset.open);
  const openView=()=>go(location.hash.slice(1)||document.documentElement.dataset.initialView,false);
  window.addEventListener('hashchange',()=>{
    if (location.hash!=='#'+page) openView();
  });

  for (const b of all('[data-settings]')) b.onclick = () => { pauseScroll(); $('#settings').showModal(); ui.refresh(); };
  $('#show-icons').onclick = () => {
    $('#search').value=''; filterIcons(); $('#icons').showModal(); ui.refresh();
  };
  for (const b of all('[data-close]')) b.onclick = () => b.closest('dialog').close();
  for (const modal of all('dialog')) modal.onclose = () => ui.refresh();
  function updateMeter() {
    const percent = 100-ui.opacity, y = 56-percent*.52;
    const path = 'M2 50 Q18 29 37 40 T71 28 T107 25 T140 18 Q158 8 178 '+y;
    $('#transmission').textContent = percent;
    $('#meter').style.width = percent+'%';
    $('#line').setAttribute('d',path); $('#fill').setAttribute('d',path+'V60H2Z');
    $('#dot').setAttribute('cy',y);
  }
  desk.addEventListener('input',e => {
    if (e.target.matches('input[type=range]')) { prefs.opacity=ui.opacity; if (page==='modules') updateMeter(); }
  });
  function sync() {
    if(reduce.matches)pauseScroll();
    play.disabled=reduce.matches;
    const dark = prefs.theme==='dark';
    const waves = ui.style==='tactile' && ui.engine==='webgl2' && desk.dataset.xgRender==='lens';
    $('#theme').ariaLabel = dark?'라이트 모드':'다크 모드';
    $('#theme i').innerHTML = icon(dark?'sun':'moon');
    for (const b of all('[data-toggle]')) {
      const key = b.dataset.toggle;
      b.disabled = key==='contrast'?more.matches:
        key==='motion'&&(reduce.matches||solid.matches||!waves||ui.contrast);
      const on = key==='dark'?dark:key==='contrast'?ui.contrast:!b.disabled&&prefs[key];
      if (b.hasAttribute('data-xg-switch')) b.ariaChecked=String(on);
      else { b.ariaPressed=String(on); b.querySelector('small').textContent = on?'켜짐':'꺼짐'; }
    }
    $('#gesture').textContent=solid.matches?'투명도 줄이기':!ui.motion?'동작 줄이기':ui.contrast?'대비 높이기':
      !waves?'고정 반사':matchMedia('(pointer:coarse)').matches?'유리를 눌러 보세요':'마우스를 움직이거나 유리를 눌러 보세요';
    wave.ariaDisabled=String(!ui.motion||ui.contrast||solid.matches||!waves);
    wave.ariaLabel=wave.ariaDisabled==='true'?'유리 미리보기':'눌러서 유리에 물결 만들기';
    if(page==='gallery'&&useWall()!==!!wall)openGallery();
    wall?.update(prefs.theme==='light');
    gallery?.update({theme:prefs.theme,contrast:prefs.contrast});
  }
  for (const b of all('[data-toggle]')) b.onclick = () => {
    const key = b.dataset.toggle;
    if (key==='dark') { $('#theme').click(); return; }
    prefs[key] = !prefs[key];
    ui.update({[key]:prefs[key]});
    sync();
  };
  $('#theme').onclick = e => {
    prefs.theme = prefs.theme==='dark'?'light':'dark';
    ui.transition({theme:prefs.theme},e.currentTarget);
    sync();
  };
  $('#reset').onclick = () => {
    Object.assign(prefs,defaults);
    if(localFilm)setFilm(null);
    wantsFilm=true;current=filmIndex;
    clearPhoto(); $('.wave-symbol').innerHTML=icon('drop');
    ui.update({theme:prefs.theme,opacity:prefs.opacity,motion:prefs.motion,contrast:prefs.contrast});
    setFinish(prefs.finish); sync(); updateMeter(); toast('기본 설정으로 돌아왔습니다');
  };
  for (const query of [reduce,solid,more]) query.addEventListener('change',sync);
  new MutationObserver(sync).observe(desk,{attributes:true,attributeFilter:['data-xg-style','data-xg-engine','data-xg-render']});
  sync(); setFinish(prefs.finish);
  openView();
})();

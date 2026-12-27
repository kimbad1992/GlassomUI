import {join} from 'node:path';

export const renderers=[['prism',false],['dew',false],['prism',true],['tactile',false],['tactile',true]];
export function rendererLabel(style,cpu){
  if(!cpu)return style;
  return style==='prism'?'canvas2d':style+'-2d';
}

// Share the same geometry between live timings and still comparisons.
// Repositioning an already-mounted control is a separate regression case.
const alignedStyle={top:'20%',left:'18%',borderRadius:'29px'};
export async function alignPanes(page) {
  await page.evaluate(style=>{
    for(const el of host.querySelectorAll('article'))Object.assign(el.style,style);
    ui.refresh();
  },alignedStyle);
}

// No demo IDs or CSS. The depth varies independently from the number of
// controls. Cards are siblings, a sheet is a sibling with its own wash.
export async function layers(page, kit, {style='prism',cpu=false,count=3,sheet=false,controls=true,source,aligned=false}={}) {
  await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8">
  <style>
    body{margin:0;font:16px/1.25 sans-serif}
    main{position:relative;width:100vw;height:100vh;overflow:clip}
    article{position:absolute;width:58%;height:53%;padding:14px;border-radius:28px}
    .first{top:7%;left:6%}.middle{top:20%;left:18%;border-radius:40px}
    .top{top:34%;left:31%;border-radius:22px}
    .content{overflow:auto;max-height:105px;scrollbar-width:none}
    .content div{padding:6px 0 108px 12px}
    .inside{width:80%;margin:6px;height:62%;padding:8px;border-radius:18px}
    [hidden]{display:none!important}
  </style><main></main></html>`);
  await page.addStyleTag({path:join(kit,'assets/web/glassomui-all.css')});
  await page.addScriptTag(source ? {content:source} : {path:join(kit,'assets/web/glassomui.js')});
  await page.evaluate(({style,cpu,count,sheet,controls,geometry})=>{
    if(cpu){
      const context=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:context.call(this,type,...args);
      };
    }
    addEventListener('xg-error',event=>{throw event.detail},true);
    window.host=document.querySelector('main');
    const cards=['first','middle','top'].slice(-count);
    for(const name of cards){
      const node=document.createElement('article');
      node.className=name;
      if(geometry)Object.assign(node.style,geometry);
      if(sheet&&name==='top'){
        node.dataset.xgFloat='';node.dataset.xgLayer='frosted';
      }else node.dataset.xgPane='';
      node.innerHTML='<strong>상태 '+name+'</strong>';
      if(controls&&name==='top')node.insertAdjacentHTML('beforeend',
        '<div class="content"><div><button type="button" data-xg-switch role="switch" aria-label="알림" aria-checked="true"></button></div></div>');
      host.append(node);
    }
    window.front=host.querySelector('.top');
    window.firstCard=host.querySelector('.first');
    window.middle=host.querySelector('.middle');
    window.cfg={style,local:true,theme:'dark',opacity:50,
      background(ctx,w,h){
        ctx.fillStyle='#413060';ctx.fillRect(0,0,w,h);
        for(let x=0;x<w;x+=17){ctx.fillStyle='#7abdfe';ctx.fillRect(x,0,8,h)}
        for(let y=0;y<h;y+=29){ctx.fillStyle='#ffc087';ctx.fillRect(0,y,w,7)}
      }};
    window.attach=()=>{window.ui=GlassomUI.mount(host,cfg)};
    attach();
  },{style,cpu,count,sheet,controls,geometry:aligned?alignedStyle:null});
}

export const settle = page => page.evaluate(async()=>{
  await document.fonts.ready;
  const frame=()=>new Promise(r=>requestAnimationFrame(r));
  await frame();await frame();
  await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getComputedTiming().endTime<Infinity)
    .map(a=>a.finished));
  await new Promise(r=>setTimeout(r,210));
  await frame();await frame();
});

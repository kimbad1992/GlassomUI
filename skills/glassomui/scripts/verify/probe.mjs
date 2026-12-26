// Installed only in the test browser. Track shader arguments independently
// from DOM positions. A submission is not a displayed frame or GPU fence.
export function installProbe(live) {
  const contexts=new WeakMap(), boxes=new WeakMap(), errors=[];
  const proto=HTMLCanvasElement.prototype,get=proto.getContext;
  proto.getContext=function(type,...args){
    const ctx=get.call(this,type,...args);
    if(ctx)contexts.set(this,{type,ctx});
    return ctx;
  };
  addEventListener('xg-error',event=>errors.push(String(event.detail?.message||event.detail)),true);
  const gl=window.WebGL2RenderingContext?.prototype;
  if(live&&gl){
    const lookup=gl.getUniformLocation,send=gl.uniform4fv,integer=gl.uniform1i;
    const names=new WeakMap(),part=new WeakMap();
    gl.getUniformLocation=function(program,name){
      const loc=lookup.call(this,program,name);
      if(loc&&(name==='box'||name==='part'||(name==='area'&&lookup.call(this,program,'shape'))))
        names.set(loc,name);
      return loc;
    };
    gl.uniform1i=function(loc,value){
      if(names.get(loc)==='part')part.set(this,value);
      return integer.call(this,loc,value);
    };
    gl.uniform4fv=function(loc,values,...rest){
      const result=send.call(this,loc,values,...rest),name=names.get(loc);
      if(name==='area'||name==='box'&&part.get(this)===0){
        const time=performance.now(),list=boxes.get(this.canvas)||[];
        for(let i=0;i<values.length;i+=4){
          const x=values[i],y=values[i+1],w=values[i+2],h=values[i+3];
          list.push(name==='box'?{x:x-w,y:y-h,w:2*w,h:2*h,time}:{x,y,w,h,time});
        }
        if(list.length>256)list.splice(0,list.length-256);
        boxes.set(this.canvas,list);
      }
      return result;
    };
  }
  function unique(selector){
    const found=document.querySelectorAll(selector);
    if(found.length!==1)throw Error('Expected one element for '+selector+', found '+found.length);
    return found[0];
  }
  function visible(el) {
    if(!el||el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false)return false;
    const rect=el.getBoundingClientRect();
    return !!(rect.width&&rect.height&&rect.bottom>0&&rect.right>0&&rect.left<innerWidth&&rect.top<innerHeight);
  }
  function surface(root){
    const candidates=root.querySelectorAll(root.id==='prism-glassom'?'.pg-art':':scope > .xg-surface:not(.xg-previous)');
    return [...candidates].find(visible)||candidates[0];
  }
  function info(selector) {
    const root=unique(selector),canvas=surface(root);
    const {type,ctx}=contexts.get(canvas)||{};
    const gl=type==='webgl2'?ctx:null,debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return {context:type==='2d'?'canvas2d':type||null,canvas:!!canvas,errors,
      width:canvas?.width,height:canvas?.height,gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
      desynchronized:gl?.getContextAttributes()?.desynchronized??null,
      preserveDrawingBuffer:gl?.getContextAttributes()?.preserveDrawingBuffer??null,
      lost:gl?.isContextLost()||false,visible:visible(canvas),
      elements:[...root.querySelectorAll('.pg-deck,.pg-dialog,[data-xg-pane],[data-xg-float],[data-xg-tabs],[data-xg-switch],[data-xg-opacity]')].filter(visible).length,
      home:root.id==='prism-glassom',lens:root.hasAttribute('data-surface'),
      forced:matchMedia('(forced-colors:active)').matches,reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
  }

  let follow;
  function record(){
    const {pane,label,root,frames,ambiguous}=follow,canvas=surface(root);
    const r=pane.getBoundingClientRect(),f=label.getBoundingClientRect(),c=canvas.getBoundingClientRect();
    const kx=c.width/canvas.clientWidth,ky=c.height/canvas.clientHeight;
    const match=(boxes.get(canvas)||[]).findLast(b=>Math.abs(b.w*kx-r.width)<.1&&Math.abs(b.h*ky-r.height)<.1);
    const seen=visible(canvas)&&visible(pane)&&visible(label);
    const glass=!ambiguous&&seen&&match?[c.left+match.x*kx,c.top+match.y*ky]:null;
    frames.push({id:frames.length,time:performance.now(),submittedMs:match?.time,
      inputMs:follow.inputMs,glass,pane:[r.left,r.top],foreground:seen?[f.left,f.top]:null});
  }
  function start({pane,foreground}) {
    const node=unique(pane),label=unique(foreground);
    const root=node.closest('[data-xg-root],#prism-glassom');
    if(!root||node===label||!node.contains(label))throw Error('Supply separate pane and foreground elements in one root');
    const size=node.getBoundingClientRect();
    // A shader batch has no element identities. Never guess between equal
    // size siblings, or treat a nested highlight as a separate glass layer.
    const ambiguous=root.id==='prism-glassom'?!node.matches('.pg-deck'):
      !node.matches('[data-xg-pane]')||node.matches('[data-xg-float]')||
      !!node.parentElement.closest('[data-xg-pane],[data-xg-float]')||
      [...root.querySelectorAll('[data-xg-pane],[data-xg-float]')].some(el=>{
        if(el===node||el.parentElement.closest('[data-xg-pane],[data-xg-float]'))return false;
        const r=el.getBoundingClientRect();
        return Math.abs(r.width-size.width)<.1&&Math.abs(r.height-size.height)<.1;
      });
    follow={pane:node,label,root,ambiguous,frames:[]};
    record();
  }
  function arm(){
    if(!follow||follow.pending)return;
    const active=follow;
    active.inputMs=performance.now();
    active.pending=new Promise(resolve=>{
      requestAnimationFrame(()=>{
        const task=new MessageChannel();
        task.port1.onmessage=()=>{
          task.port1.close();task.port2.close();
          try{record()}catch(error){active.error=error}
          resolve();
        };
        task.port2.postMessage(1);
      });
    });
  }
  addEventListener('pointermove',event=>{if(event.buttons)arm()},true);
  async function sample(timeout){
    if(!follow.pending)throw Error('Expected a pointer move with the button held');
    let timer;
    try{
      await Promise.race([follow.pending,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('No animation frame after pointer input')),timeout);
      })]);
      if(follow.error)throw follow.error;
    }finally{clearTimeout(timer);follow.pending=null}
  }
  function stop(){
    const {ambiguous,frames}=follow;
    follow=null;
    return {ambiguous,frames};
  }
  window.__glassomVerification={info,start,sample,stop};
}

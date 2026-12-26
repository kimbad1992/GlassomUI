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
    const lookup=gl.getUniformLocation,send=gl.uniform4fv,integer=gl.uniform1i,vector=gl.uniform4f;
    const names=new WeakMap(),part=new WeakMap();
    gl.getUniformLocation=function(program,name){
      const loc=lookup.call(this,program,name);
      if(loc&&(name==='box'||name==='part'||(['area','frame'].includes(name)&&lookup.call(this,program,'shape'))))
        names.set(loc,name);
      return loc;
    };
    gl.uniform1i=function(loc,value){
      if(names.get(loc)==='part')part.set(this,value);
      return integer.call(this,loc,value);
    };
    gl.uniform4f=function(loc,...args){
      // Each dock and the main surface have their own stage. A new pane
      // stage replaces all prior batches, even if it contains zero panes.
      if(names.get(loc)==='frame')boxes.set(this.canvas,[]);
      return vector.call(this,loc,...args);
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
  function peers(root,pane,size){
    return [...root.querySelectorAll('[data-xg-pane]:not([data-xg-float])')].flatMap(el=>{
      if(el===pane||el.parentElement.closest('[data-xg-pane],[data-xg-float]')||!visible(el))return [];
      const r=el.getBoundingClientRect();
      return Math.abs(r.width-size.width)<.1&&Math.abs(r.height-size.height)<.1?[{el,x:r.left,y:r.top}]:[];
    });
  }
  function identify(canvas,c,kx,ky,size){
    const {root,pane,others}=follow;
    const candidates=(boxes.get(canvas)||[]).filter(b=>
      Math.abs(b.w*kx-size.width)<.1&&Math.abs(b.h*ky-size.height)<.1);
    if(!others)return candidates.at(-1); // Home has its own shader part.
    const current=peers(root,pane,size);
    if(!current.length&&!others.length&&candidates.length<=1)return candidates[0];
    // Subtract uniquely matched stationary siblings. Do not select the
    // rectangle nearest the moving label, which would hide stale glass.
    if(current.length!==others.length||candidates.length!==current.length+1)return;
    for(const [i,{el,x,y}] of current.entries()){
      const initial=others[i];
      if(initial.el!==el||initial.x!==x||initial.y!==y)return;
      if(Math.hypot(x-size.left,y-size.top)<=1/32)return;
      const matches=candidates.filter(b=>Math.hypot(c.left+b.x*kx-x,c.top+b.y*ky-y)<=1/32);
      if(matches.length!==1)return;
      candidates.splice(candidates.indexOf(matches[0]),1);
    }
    return candidates[0];
  }
  function record(){
    const {pane,label,root,frames,ambiguous}=follow,canvas=surface(root);
    const r=pane.getBoundingClientRect(),f=label.getBoundingClientRect(),c=canvas.getBoundingClientRect();
    const kx=c.width/canvas.clientWidth,ky=c.height/canvas.clientHeight;
    const match=!ambiguous&&identify(canvas,c,kx,ky,r);
    if(!match&&follow.others?.length)follow.ambiguous=true;
    const seen=visible(canvas)&&visible(pane)&&visible(label);
    const glass=!ambiguous&&seen&&match?[c.left+match.x*kx,c.top+match.y*ky]:null;
    frames.push({id:frames.length,time:performance.now(),submittedMs:match?.time,
      inputMs:follow.inputMs,glass,pane:[r.left,r.top],foreground:seen?[f.left,f.top]:null});
  }
  function start({pane,foreground},scroller) {
    const node=unique(pane),label=unique(foreground);
    const root=node.closest('[data-xg-root],#prism-glassom');
    if(!root||node===label||!node.contains(label))throw Error('Supply separate pane and foreground elements in one root');
    const size=node.getBoundingClientRect();
    // A nested highlight has no independent shader rectangle.
    const ambiguous=root.id==='prism-glassom'?!node.matches('.pg-deck'):
      !node.matches('[data-xg-pane]')||node.matches('[data-xg-float]')||
      !!node.parentElement.closest('[data-xg-pane],[data-xg-float]');
    const others=root.id==='prism-glassom'?null:peers(root,node,size);
    follow={pane:node,label,root,ambiguous,others,scroller,frames:[]};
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
  addEventListener('pointermove',event=>{if(event.buttons&&!follow?.scroller)arm()},true);
  addEventListener('scroll',event=>{
    if(follow?.scroller&&follow.scroller===(event.target===document?document.scrollingElement:event.target))arm();
  },{capture:true,passive:true});
  async function sample(timeout){
    // An asynchronous wheel offset may be visible before its scroll event.
    if(follow.scroller&&!follow.pending)await new Promise(r=>requestAnimationFrame(r));
    if(!follow.pending)throw Error(follow.scroller?'Expected a scroll event':'Expected a pointer move with the button held');
    let timer;
    try{
      await Promise.race([follow.pending,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('No animation frame after input')),timeout);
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

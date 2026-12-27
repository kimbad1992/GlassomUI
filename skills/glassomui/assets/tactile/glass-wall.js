// The curved photo wall is part of the Tactile showcase only. All plates share
// a single 3D mesh, a texture array and one draw. Text and hit areas stay in HTML.
function createTactileWall(view, stage, buttons, drawPhoto, decoded, options) {
  'use strict';
  const canvas=document.createElement('canvas');
  canvas.className='wall-scene';
  canvas.setAttribute('aria-hidden','true');
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:false,
    preserveDrawingBuffer:true});
  if(!gl)return null;
  const vertex=`#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 surface;
    layout(location=2) in vec3 across;
    layout(location=3) in vec3 down;
    layout(location=4) in vec4 placement;
    uniform vec3 camera;
    out vec3 local,normal,eye;
    flat out mat3 frame;
    flat out float layer;
    void main(){
      frame=mat3(across,down,cross(across,down));
      vec3 world=placement.xyz+frame*position;
      gl_Position=vec4(world.xy*camera.xy,-world.z*.25,1.-world.z/camera.z);
      eye=transpose(frame)*(vec3(0.,0.,camera.z)-world);
      normal=surface;
      local=position;
      layer=placement.w;
    }`;
  const fragment=`#version 300 es
    precision highp float;
    precision highp sampler2DArray;
    in vec3 local,normal,eye;
    flat in mat3 frame;
    flat in float layer;
    uniform sampler2DArray photos;
    uniform sampler2D movie;
    uniform float movieLayer;
    uniform vec2 light,crop;
    vec3 media(vec2 uv){
      if(layer==movieLayer)return texture(movie,.5+(uv-.5)*crop).rgb;
      return texture(photos,vec3(uv,layer)).rgb;
    }
    vec3 mediaLod(vec2 uv,float lod){
      if(layer==movieLayer)return textureLod(movie,.5+(uv-.5)*crop,lod).rgb;
      return textureLod(photos,vec3(uv,layer),lod).rgb;
    }
    out vec4 pixel;
    float gauss(float x){return exp2(-x*x);}
    float panel(float x,float width,float feather){
      return 1.-smoothstep(width,width+feather,abs(x));
    }
    // Soft studio windows seen in the reflection vector. The narrow sources form
    // long specular lines on the bevel, a broad angled window crosses the face.
    vec3 studio(vec3 r,vec2 xy,float curve){
      vec2 k=r.xy+light*.12+xy*.067;
      float vertical=gauss((k.x+.93)*30.)*panel(k.y,.36,.44)*smoothstep(-.15,.24,r.z);
      float top=gauss((k.y+.88+.038*k.x)*28.)*panel(k.x-.34,.30,.46)*smoothstep(-.19,.25,r.z);
      float glint=gauss((k.x-.69)*10.)*gauss((k.y+.57)*12.)*smoothstep(-.1,.28,r.z);
      float back=gauss((k.y-.72)*10.)*panel(k.x+.46,.16,.65);
      vec2 q=vec2(.901*k.x+.434*k.y,-.434*k.x+.901*k.y)+.62*light;
      float broad=panel(q.x+.16,.087,.165)*panel(q.y+.14,.39,.40);
      float slit=panel(q.x+.32,.009,.026)*panel(q.y+.11,.38,.31);
      float sky=gauss((q.y+.34)*2.4);
      vec3 env=vec3(.24,.34,.50)*sky+vec3(.88,.95,1.)*(1.31*broad+.62*slit);
      return env*smoothstep(-.05,.6,r.z)+
             vec3(.92,.965,1.)*(vertical*4.4+top*3.1+glint*3.6+back*.56)*
             (.08+.92*smoothstep(.0,.075,curve));
    }
    void main(){
      vec2 xy=local.xy/vec2(.50,.375);
      vec3 V=normalize(eye);
      // Slight convexity across the front joins the polished quarter-round edge.
      vec2 bow=xy*vec2(.18,.143)+.018*sin(3.9*xy.yx+xy);
      vec3 N=normalize(normal+vec3(bow,0.)*normal.z);
      float cosI=clamp(dot(V,N),0.,1.);
      vec3 ray=refract(-V,N,1./1.49);
      // Intersect the transmitted ray with the inset image plane, in card units.
      float path=max(.001,.111+local.z)/max(.19,-ray.z);
      vec2 hit=local.xy+ray.xy*path;
      float rim=1.-normal.z;
      vec2 bend=hit-local.xy;
      vec2 uv=vec2(.5)+hit*vec2(.97,1.294);
      vec2 split=clamp(bend*(.022+.105*rim),vec2(-.004),vec2(.004));
      vec3 col=media(uv);
      if(rim>.001){
        col.r=mediaLod(uv+split,.7).r;
        col.b=mediaLod(uv-split,.7).b;
      }
      float shade=.19*smoothstep(.40,1.,-xy.y)+.52*smoothstep(.27,1.,xy.y);
      col*=1.-shade;
      vec3 reflected=frame*reflect(-V,N);
      float fresnel=.041+.959*pow(1.-cosI,5.);
      vec3 radiance=studio(reflected,xy,rim);
      // The transmitted image and a softer second reflection are separated by
      // the glass thickness. Attenuate the path through its rolled sides.
      float side=smoothstep(.035,.081,-local.z);
      float roll=smoothstep(.0,.29,rim)*(1.-side);
      vec2 ghost=uv+vec2(1.,1.333)*(ray.xy*path*.58+normal.xy*.018);
      vec3 echo=rim>.001?mediaLod(ghost,1.9):col;
      col=mix(col,echo,.045+.40*rim+.22*side);
      col*=.82-.25*roll-.29*side-.15*fresnel;
      col+=vec3(.48,.65,.84)*(.037+.092*roll+.12*side);
      float presence=.215+.59*fresnel+.08*roll;
      col+=min(radiance*presence,vec3(.92))*(1.-.91*col);
      col+=vec3(.82,.92,1.)*(.13*gauss((rim-.21)*8.)+.23*pow(1.-cosI,7.));
      pixel=vec4(col,1.);
    }`;

  // The unit-width solid has a 4:3 face, rounded plan corners, a swept
  // elliptical bevel and a vertical side. It is reused regardless of DPI.
  function plate(){
    const vertices=[0,0,0,0,0,1],indices=[];
    const corner=.128,segments=16,perimeter=4*(segments+1);
    function ring(inset,z,nxy,nz){
      const start=vertices.length/6;
      for(let cornerNo=0;cornerNo<4;cornerNo++){
        const x=(cornerNo===0||cornerNo===3?1:-1)*(.5-corner);
        const y=(cornerNo<2?1:-1)*(.375-corner);
        for(let k=0;k<=segments;k++){
          const a=Math.PI*.5*(cornerNo+k/segments),c=Math.cos(a),s=Math.sin(a);
          vertices.push(x+(corner-inset)*c,y+(corner-inset)*s,z,c*nxy,s*nxy,nz);
        }
      }
      for(let i=0;i<perimeter;i++){
        const a=start+i,b=start+(i+1)%perimeter;
        if(start===1)indices.push(0,a,b);
        else indices.push(a-perimeter,a,b,b,b-perimeter,a-perimeter);
      }
    }
    const width=.074,drop=.052,steps=10;
    for(let j=0;j<=steps;j++){
      const t=j/steps*Math.PI*.5,s=Math.sin(t),c=Math.cos(t);
      const length=Math.hypot(drop*s,width*c);
      ring(width*(1-s),-drop*(1-c),drop*s/length,width*c/length);
    }
    ring(0,-.075,1,0);
    ring(.004,-.082,.83,-.55);
    ring(.013,-.086,.28,-.96);
    return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
  }
  const columns=4, rows=buttons.length/columns, pitchX=1.057, pitchY=.807;
  const distance=5.15,origin=65536,capacity=48;
  const instances=new Float32Array(capacity*10);
  const mod=(n,k)=>n-k*Math.floor(n/k),clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
  const activeCards=new Set(),copies=new Map();
  let program,photoMap,data,count,camera,light,textureWidth=0;
  let width=0,height=0,unit=0,ready=false,active=false,dirty=true,raf=0;
  let aimX=0,aimY=0,pointerX=0,pointerY=0,inside=0,strength=0;
  let turnX=0,turnY=0,oldX=0,oldY=0,last=0,glideX=0,glideY=0;
  let bright=false;
  // Keep video in its own 2D texture. A decoded frame never rebuilds the photo
  // array, and both paths use the exact same hit, dispersion and echo coordinates.
  const {clip}=options;
  let clipLayer,clipCrop,clipCount=0,visible=false,pending=false,watch=null;
  let buffer2d,filmWidth=0,filmHeight=0;
  function startFilm(){
    gl.uniform1i(gl.getUniformLocation(program,'movie'),1);
    clipLayer=gl.getUniformLocation(program,'movieLayer');
    clipCrop=gl.getUniformLocation(program,'crop');
    gl.uniform1f(clipLayer,-1);
    gl.activeTexture(gl.TEXTURE1);
    const t=gl.TEXTURE_2D;
    gl.bindTexture(t,gl.createTexture());
    gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(t,axis,gl.MIRRORED_REPEAT);
    gl.texImage2D(t,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.activeTexture(gl.TEXTURE0);
  }
  function unwatch(){
    if(watch===null)return;
    clip.cancelVideoFrameCallback(watch);watch=null;
  }
  function markFrame(){
    if(!visible||clip.error)return;
    pending=true;request();
    if(watch===null&&!clip.paused&&clip.requestVideoFrameCallback){
      watch=clip.requestVideoFrameCallback(()=>{watch=null;markFrame()});
    }
  }
  function showFilm(show){
    if(show===visible)return;
    visible=show;options.visible(show);
    if(!show){unwatch();pending=false}
    else if(clip.readyState>=2)markFrame();
  }
  function clearFilm(){
    unwatch();pending=false;
    gl.uniform1f(clipLayer,-1);
    dirty=true;request();
  }
  function uploadFilm(){
    pending=false;
    if(!visible||clip.readyState<2||!clip.videoWidth)return false;
    const w=clip.videoWidth,h=clip.videoHeight,r=w/h*.75;
    let source=clip,x=Math.min(1,1/r),y=Math.min(1,r),sw=w,sh=h;
    // Crop large local sources before upload. A vertical or 4K file cannot
    // allocate a full-size texture and mip chain for a single small tile.
    if(w*h>1048576||Math.max(w,h)>2048){
      if(!buffer2d){
        const target=document.createElement('canvas');
        target.width=864;target.height=648;
        buffer2d=target.getContext('2d',{alpha:false});
      }
      if(!buffer2d)return false;
      source=buffer2d.canvas;sw=source.width;sh=source.height;
      buffer2d.drawImage(clip,w*(1-x)*.5,h*(1-y)*.5,w*x,h*y,0,0,sw,sh);
      x=y=1;
    }
    const t=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE1);
    if(filmWidth!==sw||filmHeight!==sh){
      gl.texImage2D(t,0,gl.RGBA,sw,sh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      filmWidth=sw;filmHeight=sh;
    }
    try{
      gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(t);
    }catch(e){
      clearFilm();options.failure();return false;
    }finally{gl.activeTexture(gl.TEXTURE0)}
    gl.uniform2f(clipCrop,x,y);
    gl.uniform1f(clipLayer,options.index);
    return true;
  }
  function init(){
    program=gl.createProgram();
    for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,text);gl.compileShader(shader);gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      const error=gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)).join(' ');
      throw new Error(error||gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    camera=gl.getUniformLocation(program,'camera');light=gl.getUniformLocation(program,'light');
    const {vertices,indices}=plate();
    count=indices.length;
    const put=(target,values,usage=gl.STATIC_DRAW)=>{
      const buf=gl.createBuffer();gl.bindBuffer(target,buf);
      gl.bufferData(target,values,usage);return buf;
    };
    const attr=(index,n,stride,offset,divisor=0)=>{
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,n,gl.FLOAT,false,stride*4,offset*4);
      gl.vertexAttribDivisor(index,divisor);
    };
    gl.bindVertexArray(gl.createVertexArray());
    put(gl.ARRAY_BUFFER,vertices);attr(0,3,6,0);attr(1,3,6,3);
    put(gl.ELEMENT_ARRAY_BUFFER,indices);
    data=put(gl.ARRAY_BUFFER,instances.byteLength,gl.DYNAMIC_DRAW);
    attr(2,3,10,0,1);attr(3,3,10,3,1);attr(4,4,10,6,1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.uniform1i(gl.getUniformLocation(program,'photos'),0);
    textureWidth=0;photoMap=null;startFilm();
  }
  function upload(){
    // Allocate once per size class. The atlas cannot bleed across tiles at any mip level.
    const w=unit*fullScale>585?768:576,h=w*.75;
    if(w===textureWidth)return;
    if(photoMap)gl.deleteTexture(photoMap);
    textureWidth=w;
    photoMap=gl.createTexture();
    const target=gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(target,photoMap);
    gl.texStorage3D(target,5,gl.RGBA8,w,h,buttons.length);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,axis,gl.MIRRORED_REPEAT);
    const buffer=document.createElement('canvas');
    buffer.width=w;buffer.height=h;
    const g=buffer.getContext('2d',{alpha:false});
    g.imageSmoothingQuality='high';
    buttons.forEach((_,i)=>{
      g.clearRect(0,0,w,h);drawPhoto(g,i,0,0,w,h);
      gl.texSubImage3D(target,0,0,0,i,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
    });
    gl.generateMipmap(target);buffer.width=buffer.height=1;
  }

  // The native scrollport provides touch momentum and trackpad input. Positions
  // are unwrapped in a large, bounded track and folded to the nearest row/column.
  // A photo stays at its original mip resolution throughout a drag. Back off
  // only the moving surface after several slow animation frames. Captions live
  // in the DOM, and the last frame is always presented at the full size.
  let fullScale=1,scale=1,interactive=1,slow=0;
  function resizeSurface(next){
    scale=next;
    const w=Math.round(width*fullScale*next),h=Math.round(height*fullScale*next);
    if(canvas.width===w&&canvas.height===h)return;
    canvas.width=w;canvas.height=h;
    gl.viewport(0,0,w,h);
    dirty=true;
  }
  function adjustQuality(moving,elapsed){
    if(!moving){slow=0;if(scale!==1)resizeSurface(1);return}
    if(elapsed>24&&elapsed<180)slow++;
    else slow=Math.max(0,slow-1);
    if(slow>=4&&interactive>.5){
      interactive=Math.max(.5,interactive*(elapsed>46 ? .66 : .82));
      slow=0;
    }
    if(scale!==interactive)resizeSurface(interactive);
  }
  function measure(){
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h||w===width&&h===height)return;
    const x=unit?(view.scrollLeft-origin)/unit:0,y=unit?(view.scrollTop-origin)/unit:0;
    width=w;height=h;
    unit=Math.round(Math.max(248,Math.min(w*.81,Math.max(w*.366,h*.515))));
    fullScale=Math.min(devicePixelRatio||1,2,Math.sqrt(3900000/(width*height)));
    interactive=1;slow=0;resizeSurface(1);
    gl.uniform3f(camera,2*unit/width,-2*unit/height,distance);
    stage.style.width=width+'px';stage.style.height=height+'px';
    stage.style.setProperty('--tile',unit+'px');
    oldX=origin+x*unit;oldY=origin+y*unit;
    view.scrollTo({left:oldX,top:oldY,behavior:'instant'});
    if(ready)upload();
    dirty=true;
  }
  function center(index,smooth){
    stop();
    const x=(view.scrollLeft-origin)/unit/pitchX, y=(view.scrollTop-origin)/unit/pitchY;
    const base=Math.floor(index/columns);
    const row=base+rows*Math.round((y-base)/rows);
    const start=mod(index,columns)+2*Math.floor(row/rows)+.5*mod(row,2);
    const col=start+columns*Math.round((x-start)/columns);
    const left=origin+col*unit*pitchX,top=origin+row*unit*pitchY;
    if(!smooth){oldX=Math.round(left);oldY=Math.round(top);turnX=turnY=0}
    view.scrollTo({left,top,behavior:smooth?'smooth':'instant'});
    request();
  }
  function label(index,used){
    if(!used.has(buttons[index]))return buttons[index];
    let clone=copies.get(index);
    if(!clone){
      clone=document.createElement('div');clone.className='wall-caption';
      clone.setAttribute('aria-hidden','true');
      clone.innerHTML=buttons[index].innerHTML;
      clone.onclick=()=>buttons[index].click();
      copies.set(index,clone);stage.append(clone);
    }
    return clone;
  }
  // Test the projected solid, not the unrotated card. A copy beyond either
  // edge of the curved wall must not keep the decoder running.
  function intersects(x,y,z,c,s,a,b,hw,hh){
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(let i=0;i<8;i++){
      const u=(i&1) ? .5 : -.5,v=(i&2) ? .375 : -.375,w=(i&4) ? -.086 : 0;
      const depth=w*a-v*b;
      const inv=1/(1-(z-u*s+depth*c)/distance);
      const px=(x+c*u+s*depth)*inv,py=(y+a*v+b*w)*inv;
      left=Math.min(left,px);right=Math.max(right,px);
      top=Math.min(top,py);bottom=Math.max(bottom,py);
    }
    return left<hw&&right>-hw&&top<hh&&bottom>-hh;
  }
  function scene(sx,sy,settled){
    const x=(sx-origin)/unit,y=(sy-origin)/unit;
    const halfW=.5*width/unit,halfH=.5*height/unit;
    // Wide-radius arcs keep the seams close as panels turn away from the viewer.
    const rx=Math.max(3.4,halfW*2.38),ry=Math.max(4.12,halfH*2.43);
    const use=new Set(), placements=[];
    const first=Math.ceil((y-halfH*1.25-.47)/pitchY),end=Math.floor((y+halfH*1.25+.47)/pitchY);
    for(let row=first;row<=end;row++){
      const dy=row*pitchY-y,shift=.5*mod(row,2),start=Math.floor(x/pitchX-shift);
      const ay=dy/ry;
      for(let col=start-2;col<=start+3;col++){
        const dx=(col+shift)*pitchX-x;
        if(Math.abs(dx)>halfW*1.25+.59)continue;
        const index=mod(row,rows)*columns+mod(col-2*Math.floor(row/rows),columns);
        const ax=dx/rx;
        const cx=rx*Math.sin(ax),cy=ry*Math.sin(ay);
        const mx=pointerX*halfW-cx,my=pointerY*halfH-cy;
        const local=strength*Math.exp(-3.6*(mx*mx+my*my));
        const yaw=ax+.19*turnX-.45*mx*local;
        const pitch=ay+.17*turnY-.45*my*local;
        const cz=rx*(Math.cos(ax)-1)+ry*(Math.cos(ay)-1)+.14*local;
        const z=1-cz/distance;
        if(Math.abs(cx)>.64+halfW*z||Math.abs(cy)>.52+halfH*z)continue;
        placements.push({cx,cy,cz,yaw,pitch,index});
      }
    }
    // Nearest copies own keyboard focus. Opposite edges can show the same tile on tall phones.
    // Movie instances lead the array so a new frame at rest can redraw just
    // that mesh against the preserved depth buffer, without a layout pass.
    const film=p=>Number(p.index===options.index);
    placements.sort((a,b)=>film(b)-film(a)||b.cz-a.cz);
    if(settled&&placements.length){
      const radius=p=>p.cx*p.cx+p.cy*p.cy;
      options.centered(placements.reduce((a,b)=>radius(a)<radius(b)?a:b).index);
    }
    clipCount=0;
    let onScreen=false;
    let n=0;
    for(const {cx,cy,cz,yaw,pitch,index} of placements){
      if(n===capacity)break;
      const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
      if(index===options.index){
        clipCount++;
        onScreen||=intersects(cx,cy,cz,c,s,a,b,halfW,halfH);
      }
      instances.set([c,0,-s,-s*b,a,-c*b,cx,cy,cz,index],n*10);
      const cell=label(index,use),k=1/(unit*distance);
      // Use the same perspective divide as the GPU for the DOM click target and label.
      cell.style.transform='matrix3d('+[c,0,0,s*k,-s*b,a,0,c*b*k,0,0,1,0,cx*unit,cy*unit,0,1-cz/distance].join(',')+')';
      if(!activeCards.has(cell))cell.classList.add('in-frame');
      use.add(cell);n++;
    }
    for(const item of activeCards)if(!use.has(item))item.classList.remove('in-frame');
    activeCards.clear();use.forEach(item=>activeCards.add(item));
    showFilm(onScreen);
    if(pending)uploadFilm();
    if(bright)gl.clearColor(.82,.85,.91,1);else gl.clearColor(.021,.039,.084,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(light,pointerX*strength+.59*turnX,pointerY*strength+.59*turnY);
    gl.bindBuffer(gl.ARRAY_BUFFER,data);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,instances,0,n*10);
    gl.drawElementsInstanced(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0,n);
  }
  function stop(){glideX=glideY=0}
  function request(){
    if(active&&ready&&!raf&&!document.hidden)raf=requestAnimationFrame(frame);
  }
  function frame(now){
    raf=0;
    if(!active||!ready||gl.isContextLost())return;
    const elapsed=last?now-last:16,dt=clamp(elapsed,1,70);
    last=now;
    let sx=view.scrollLeft,sy=view.scrollTop;
    if(glideX||glideY){
      const decay=Math.exp(-dt/174);
      sx+=glideX*174*(1-decay);sy+=glideY*174*(1-decay);
      glideX*=decay;glideY*=decay;
      if(Math.hypot(glideX,glideY)<.018)stop();
      view.scrollTo(sx,sy);sx=view.scrollLeft;sy=view.scrollTop;
    }
    const dx=sx-oldX,dy=sy-oldY;
    oldX=sx;oldY=sy;
    const ease=1-Math.exp(-dt/89);
    const blend=(v,to)=>Math.abs(v-to)<.0006?to:v+(to-v)*ease;
    pointerX=blend(pointerX,aimX);pointerY=blend(pointerY,aimY);
    strength=blend(strength,inside);
    turnX=blend(turnX,Math.tanh(340*dx/(dt*unit)));
    turnY=blend(turnY,Math.tanh(340*dy/(dt*unit)));
    const moving=glideX||glideY||turnX||turnY||strength!==inside||
      pointerX!==aimX||pointerY!==aimY;
    adjustQuality(moving,elapsed);
    if(dirty||moving||dx||dy)scene(sx,sy,!moving);
    else if(pending&&uploadFilm())gl.drawElementsInstanced(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0,clipCount);
    // Always present the exact resting frame once, then sleep until the next input.
    dirty=!!moving;
    if(moving)request();else last=0;
  }
  function point(e){
    if(!active||e.pointerType==='touch')return;
    aimX=2*e.clientX/width-1;aimY=2*e.clientY/height-1;inside=1;
    dirty=true;request();
  }
  function leave(){inside=0;request()}
  function hide(){
    active=false;showFilm(false);cancelAnimationFrame(raf);raf=last=0;stop();inside=strength=0;
    turnX=turnY=0;pointerX=pointerY=aimX=aimY=0;
  }
  function show(index,day){
    active=true;bright=day;measure();dirty=true;center(index,false);
    request();
  }
  function release(){
    hide();events.abort();observe.disconnect();
    for(const copy of copies.values())copy.remove();
    for(const item of buttons){item.classList.remove('in-frame');item.style.removeProperty('transform')}
    stage.style.removeProperty('width');stage.style.removeProperty('height');stage.style.removeProperty('--tile');
    delete stage.dataset.wall;canvas.remove();
    if(!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  try{init()}catch(e){console.warn('Tactile gallery',e);return null}
  const events=new AbortController(),signal=events.signal;
  stage.dataset.wall='3d';stage.prepend(canvas);
  const observe=new ResizeObserver(()=>{if(active){measure();request()}});
  observe.observe(view);
  view.addEventListener('scroll',request,{passive:true,signal});
  view.addEventListener('pointermove',point,{passive:true,signal});
  view.addEventListener('pointerleave',leave,{signal});
  for(const event of ['wheel','pointerdown'])view.addEventListener(event,stop,{passive:true,signal});
  window.addEventListener('blur',()=>{stop();leave()},{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stop();showFilm(false);cancelAnimationFrame(raf);raf=last=0}
    else{dirty=true;request()}
  },{signal});
  for(const name of ['loadeddata','playing','seeked'])clip.addEventListener(name,markFrame,{signal});
  if(!clip.requestVideoFrameCallback)clip.addEventListener('timeupdate',markFrame,{signal});
  clip.addEventListener('pause',()=>{unwatch();markFrame()},{signal});
  for(const name of ['emptied','error'])clip.addEventListener(name,clearFilm,{signal});
  canvas.addEventListener('webglcontextlost',()=>{release();options.lost()},{signal});
  decoded.then(()=>{
    if(signal.aborted)return;
    try{upload();ready=true;dirty=true;request()}
    catch(e){console.warn('Tactile photos',e);release();options.lost()}
  });
  return {show,hide,center,release,
    update(day){if(bright!==day){bright=day;dirty=true;request()}},
    coast(vx,vy){glideX=clamp(vx,-2.8,2.8);glideY=clamp(vy,-2.8,2.8);request()}
  };
}

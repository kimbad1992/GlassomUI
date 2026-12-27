// Capture CSS geometry separately from the image. Straight lines, the
// material, controls, text and all non-Dew pixels stay under strict comparison.
import {compare,decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';

export function curves(){
  const arcs=[];
  for(const root of document.querySelectorAll('[data-xg-style=dew][data-xg-render=lens]')){
    const surface=root.querySelector(':scope > .xg-surface:not(.xg-previous)');
    const frame=surface.getBoundingClientRect();
    const pixel=Math.max(frame.width/surface.width,frame.height/surface.height);
    const pane='[data-xg-pane],[data-xg-float]';
    for(const el of root.querySelectorAll(pane)){
      const r=el.getBoundingClientRect(),css=getComputedStyle(el);
      if(!r.width||!r.height||css.visibility==='hidden'||el.parentElement.closest(pane))continue;
      const wash=el.querySelector(':scope > .xg-wash[data-xg-painted]');
      if(el.hasAttribute('data-xg-float')&&!wash)continue;
      const corner=value=>Math.min(parseFloat(value)*(value.endsWith('%')?Math.min(r.width,r.height)/100:1),r.width/2,r.height/2);
      const top=corner(css.borderTopLeftRadius),bottom=wash?corner(css.borderBottomLeftRadius):top;
      const radius=Math.max(top,bottom);
      if(radius<.5)continue;
      for(const x of [-1,1])for(const y of [-1,1]){
        if(!(y<0?top:bottom))continue;
        arcs.push({x,y,radius,cx:x<0?r.left+radius:r.right-radius,cy:y<0?r.top+radius:r.bottom-radius,
          pixel,layer:!!wash});
      }
    }
  }
  return {arcs,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio};
}

export function boundary(expected,actual,{arcs,viewport,dpr},exact=false) {
  const {diff,...raw}=compare(expected,actual,true);
  if(!raw.pixels)return {...raw,outside:raw.pixels};
  const {width,height,data}=decode(diff),[w,h]=viewport;
  let outside=0,firstOutside;
  for(let i=3;i<data.length;i+=4){
    if(!data[i])continue;
    const col=(i>>2)%width,row=Math.floor((i>>2)/width);
    const x=(col+.5)*w/width,y=(row+.5)*h/height;
    const onCurve=arcs.some(a=>{
      const dx=(x-a.cx)*a.x,dy=(y-a.cy)*a.y;
      // The analytic support is [-sqrt(2)/2, .75 CSS px + sqrt(2)/2].
      // A copied layer or scaled surface can move a sample by one device pixel.
      const scaled=viewport.some(n=>!Number.isInteger(n*dpr));
      const footprint=!exact&&(a.layer||scaled)?Math.SQRT2*a.pixel:1/256;
      if(dx<=-footprint||dy<=-footprint)return false;
      const sd=Math.hypot(dx,dy)-a.radius;
      return sd>=-.708*a.pixel-footprint&&sd<=.75+.708*a.pixel+footprint;
    });
    if(!onCurve){outside++;firstOutside??=[col,row]}
  }
  return {...raw,diff,outside,firstOutside};
}

// Browser bilinear filtering can reach an adjacent source texel in each
// axis. Require an actual changed texel in that footprint, even at 2.625x.
export function unlinked(screen,source){
  const a=decode(screen),b=decode(source);
  if(a.width!==b.width||a.height!==b.height)throw Error('Unmatched surface sizes');
  let count=0;
  for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    if(!a.data[4*(y*a.width+x)+3])continue;
    let found=false;
    for(let j=Math.max(0,y-1);j<=Math.min(y+1,a.height-1);j++)
      for(let i=Math.max(0,x-1);i<=Math.min(x+1,a.width-1);i++)
        if(b.data[4*(j*a.width+i)+3])found=true;
    if(!found)count++;
  }
  return count;
}

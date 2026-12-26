import assert from 'node:assert/strict';

// On headed Chrome's headless backend, the CDP surface can be smaller
// than Playwright's emulated viewport by the size of the browser chrome.
// Check the underlying surface before loading content or starting timers.
// Keep the app's CSS layout, zoom and DPR untouched. Narrow viewports may
// have a margin because Chrome enforces a minimum outer window width.
export async function fitSurface(page) {
  const {width,height}=page.viewportSize();
  const cdp=await page.context().newCDPSession(page);
  const size=async()=>{
    const {data}=await cdp.send('Page.captureScreenshot',{format:'png'});
    const png=Buffer.from(data,'base64');
    return {width:png.readUInt32BE(16),height:png.readUInt32BE(20)};
  };
  try{
    let surface=await size();
    if(surface.width<width||surface.height<height){
      const {windowId,bounds}=await cdp.send('Browser.getWindowForTarget');
      await cdp.send('Browser.setWindowBounds',{windowId,bounds:{
        width:bounds.width+Math.max(0,width-surface.width),
        height:bounds.height+Math.max(0,height-surface.height)
      }});
      surface=await size();
    }
    assert.ok(surface.width>=width&&surface.height>=height,'Clipped CDP viewport');
    const viewport=await page.evaluate(()=>[innerWidth,innerHeight]);
    assert.deepEqual(viewport,[width,height],'CSS viewport changed');
    return surface;
  } finally {await cdp.detach()}
}

// Self-contained so Playwright can evaluate this in any installed project.
export function auditRoots(options) {
  const {version:expectedVersion,panes=[]}=typeof options==='string'?{version:options}:options||{};
  return Array.from(document.querySelectorAll('[data-xg-root]'), (root,index) => {
    const violations = [], warnings = [];
    const rootStyle = getComputedStyle(root);
    const version = rootStyle.getPropertyValue('--xg-ds-version').trim().replace(/^["']|["']$/g, '');
    const render = root.dataset.xgRender || '';
    if (!version) {
      violations.push('Missing --xg-ds-version token — load glassomui-tokens.css or glassomui-all.css.');
    }
    if (version && (version !== window.GlassomUI?.version || expectedVersion && version !== expectedVersion))
      violations.push('GlassomUI version mismatch (CSS ' + version + ', JS ' + (window.GlassomUI?.version ?? 'missing') + ').');
    if (!['lens','solid'].includes(render) || root.querySelectorAll(':scope > canvas.xg-surface:not(.xg-previous)').length !== 1)
      violations.push('Missing mounted surface or render mode.');
    if (root.querySelector('[data-xg-pane] [data-xg-float], [data-xg-float] [data-xg-float]'))
      violations.push('Place floating sheets beside the containing pane, inside the same root.');
    const veil = parseFloat(rootStyle.getPropertyValue('--xg-veil')) || 0;

    // 1. Horizontal overflow check
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    if (overflow > 1) {
      violations.push(`Horizontal overflow detected (+${overflow}px).`);
    }

    const visible = el => {
      if (!el || el.closest('[hidden], dialog:not([open])') ||
          el.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const onScreen = el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    };
    const surface=root.querySelector(':scope > canvas.xg-surface:not(.xg-previous)');
    const active=[...root.querySelectorAll('[data-xg-pane],[data-xg-float],[data-xg-tabs],[data-xg-opacity],[data-xg-switch]')]
      .filter(onScreen).length;
    if (!active) warnings.push('No visible glass components in the viewport. Exercise a dialog or scroll first.');
    const surfaceVisible=onScreen(surface)&&surface.width>0&&surface.height>0;
    const labelOf = el => {
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };
    const alphaOf = bg => {
      if (!bg || bg === 'transparent') return 0;
      const m = bg.match(/rgba?\(\s*[\d.]+\s*[, ]\s*[\d.]+\s*[, ]\s*[\d.]+(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
      return m ? (m[1] === undefined ? 1 : parseFloat(m[1])) : 0;
    };

    // A style on another card does not establish that the requested pane is mounted.
    // A closed dialog may qualify in a later snapshot of the same scenario.
    const matchedPanes=panes.filter(selector=>{
      const matches=document.querySelectorAll(selector);
      const el=matches[0];
      if(matches.length!==1 || el===root || !root.contains(el) || !onScreen(el) ||
         !el.matches('[data-xg-pane],[data-xg-float]') ||
         el.parentElement?.closest('[data-xg-pane],[data-xg-float]'))return false;
      return render==='lens' && surfaceVisible && alphaOf(getComputedStyle(el).backgroundColor)<0.85;
    });
    // Bounding boxes give a review hint only. Rounded corners, masks and
    // intentional transparency can leave the apparent intersection empty.
    const siblings=new Map();
    let pairs=0,inversions=0;
    function overlap(el,cs){
      const r=el.getBoundingClientRect(),parent=el.parentElement;
      if(r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight)return;
      if(!siblings.has(parent))siblings.set(parent,{prior:[],layout:/flex|grid/.test(getComputedStyle(parent).display)});
      const {prior,layout}=siblings.get(parent);
      const z=layout||cs.position!=='static'?Number(cs.zIndex)||0:0;
      const order=layout&&cs.position!=='absolute'&&cs.position!=='fixed'?Number(cs.order)||0:0;
      for(const a of prior){
        if(r.right<=a.r.left||r.left>=a.r.right||r.bottom<=a.r.top||r.top>=a.r.bottom)continue;
        pairs++;
        if(a.z>z||a.z===z&&a.order>order){
          inversions++;
          if(parent.dataset.xgStack!=='z-index'&&warnings.length<8)
            warnings.push('Overlapping '+labelOf(a.el)+' and '+labelOf(el)+
              ' have different DOM and CSS paint order. Check data-xg-stack="z-index" on '+labelOf(parent)+'.');
        }
      }
      prior.push({r,el,z,order});
    }
    // 2. Forbidden opaque background or duplicate backdrop-filter on glass surfaces
    if (render === 'lens') {
      for (const el of root.querySelectorAll('[data-xg-pane], [data-xg-float]')) {
        if (!visible(el)) continue;
        // Skip nested pane inside another pane (intentionally highlighted) or active pressed quick tile
        if (el.parentElement?.closest('[data-xg-pane], [data-xg-float]')) continue;
        if (el.closest('[aria-pressed="true"]') && el.classList.contains('xg-quick-tile')) continue;
        const cs = getComputedStyle(el);
        if(el.hasAttribute('data-xg-pane')&&!el.hasAttribute('data-xg-float'))overlap(el,cs);
        const bf = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
        if (bf && bf !== 'none') {
          violations.push(`Forbidden CSS backdrop-filter (${bf}) on glass surface ${labelOf(el)} — this adds a second blur to the pane.`);
        }
        const a = alphaOf(cs.backgroundColor);
        if (veil < 0.8 && a >= 0.85) {
          violations.push(`Forbidden opaque background (${cs.backgroundColor}) covering glass surface ${labelOf(el)}.`);
        }
      }
    }

    // 3. Canonical touch target minimum (>= 44px) on official interactive components
    const interactiveSel = '.xg-btn, .xg-icon-btn, .xg-input-pill input, button.xg-row, .xg-nav > button, .xg-nav > a, .xg-segment > button, [data-xg-switch]';
    for (const el of root.querySelectorAll(interactiveSel)) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) {
        violations.push(`Touch target below 44x44px (${Math.round(r.width)}x${Math.round(r.height)}) on ${labelOf(el)}.`);
      }
    }

    const radiusPx = (el, r) => {
      const raw = getComputedStyle(el).borderTopLeftRadius.trim();
      return raw.endsWith('%') ? (parseFloat(raw) / 100) * Math.min(r.width, r.height) : parseFloat(raw);
    };

    // 4. Canonical radii discipline
    for (const el of root.querySelectorAll('.xg-card')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      const rad = radiusPx(el, r);
      if (rad < 20 || rad > 36) {
        violations.push(`Non-canonical card radius (${Math.round(rad)}px, expected 24–28px) on ${labelOf(el)}.`);
      }
    }
    for (const el of root.querySelectorAll('[data-xg-pane="pill"], .xg-btn')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      const rad = radiusPx(el, r);
      if (rad < Math.min(r.width, r.height) * 0.5 - 2) {
        violations.push(`Pill element ${labelOf(el)} lacks full pill radius (${Math.round(rad)}px for ${Math.round(r.height)}px height).`);
      }
    }
    for (const el of root.querySelectorAll('[data-xg-pane="circle"]')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      const rad = radiusPx(el, r);
      if (Math.abs(r.width - r.height) > 2 || rad < r.width * 0.5 - 2) {
        violations.push(`Circle element ${labelOf(el)} is not circular (${Math.round(r.width)}x${Math.round(r.height)}, r=${Math.round(rad)}px).`);
      }
    }

    const {xgRequestedStyle:requestedStyle, xgStyle:style, xgEngine:engine, xgMotion:motion} = root.dataset;
    if (!['prism','dew','tactile'].includes(style)) violations.push('Unknown glass style.');
    if (requestedStyle && style !== 'prism' && rootStyle.getPropertyValue('--xg-style-layer').trim() !== style)
      violations.push('Missing CSS for ' + style + '. Load glassomui-' + style + '.css or glassomui-all.css.');
    if (requestedStyle && requestedStyle !== style)
      warnings.push('Requested ' + requestedStyle + ', resolved ' + style + ' on ' + engine + '.');
    return {index, id:root.id, version, active, surfaceVisible, matchedPanes, contrast:root.dataset.xgContrast, render, engine, requestedStyle, style, motion, violations,
      overlap:{pairs,inversions},warnings};
  });
}

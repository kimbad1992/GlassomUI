// CSS stays in the host page. This entry can be imported during SSR.
import './glassomui.js';

const runtime = typeof window === 'undefined' ? null : window.GlassomUI;
export const version = runtime?.version ?? '4.0.0';

export function mount(root, options) {
  if (!runtime) throw new Error('Mount GlassomUI after the browser has attached the root');
  return runtime.mount(root, options);
}

export default Object.freeze({mount, version});

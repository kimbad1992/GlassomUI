import {createReadStream, realpathSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {randomInt} from 'node:crypto';
import {once} from 'node:events';
import {dirname, extname, isAbsolute, relative, resolve, sep} from 'node:path';

const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.ico':'image/x-icon', '.gif':'image/gif', '.avif':'image/avif', '.webm':'video/webm',
  '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.otf':'font/otf',
  '.wasm':'application/wasm'
};

function localFile(root, file) {
  const path = realpathSync(file);
  const rel = relative(root, path);
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) ||
      rel.split(sep).some(name => name.startsWith('.')) || !statSync(path).isFile())
    throw Error('Use a file inside the web root');
  return rel;
}

// Local HTML needs HTTP for modules, SVG sprites and untainted images.
// Limit the temporary server to the app's asset directory and loopback.
export async function openTarget(target, webRoot) {
  if (/^https?:\/\//i.test(target)) {
    const url = new URL(target);
    if (url.username || url.password) throw Error('Use a test URL without credentials');
    return {url:url.href, close() {}};
  }
  const file = resolve(target), root = realpathSync(webRoot || dirname(file));
  const entry = localFile(root, file);
  const server = createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD' ||
          req.headers.host !== '127.0.0.1:' + server.address().port) throw Error();
      const pathname = decodeURIComponent(req.url.split('?')[0]);
      if (!pathname.startsWith('/') || /[\\:\0]/.test(pathname)) throw Error();
      const path = resolve(root, pathname === '/' ? entry : '.' + pathname);
      const rel = localFile(root, path), type = mime[extname(rel).toLowerCase()];
      if (!type) throw Error();
      res.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-store'});
      if (req.method === 'HEAD') res.end();
      else createReadStream(resolve(root,rel)).on('error', () => res.destroy()).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  // Some OS ephemeral ranges include ports browsers reject (e.g. 6666).
  // Bind directly in the dynamic range without a separate availability check.
  for(let attempt=0;;attempt++){
    try{
      server.listen(randomInt(49152,65536),'127.0.0.1');
      await once(server,'listening');
      break;
    }catch(error){
      if(attempt>=7||!['EADDRINUSE','EACCES'].includes(error.code))throw error;
    }
  }
  const url = 'http://127.0.0.1:' + server.address().port + '/' + entry.split(sep).map(encodeURIComponent).join('/');
  return {url, close() {
    server.close();
    server.closeAllConnections();
  }};
}

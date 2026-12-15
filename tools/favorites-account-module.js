// Read only main-page dependencies, never evaluate an entry point or a viewer.
// 3.71 split the session and tags, 3.72 shared db-pure, 3.73 bundles both in styles.
const SEATALK_CHUNK = /^https:\/\/static\.cdn\.haiserve\.com\/seatalk\/fe\/static\/js\/chunk-(styles|src|db-pure)-[A-Za-z0-9_-]+\.js$/;
const SEATALK_VIEWER = 'https://static.cdn.haiserve.com/seatalk/fe/static/js/chunk-src-DcOtnrHP.js';
function readSeaTalkDeclarations() {
  const version = document.documentElement?.getAttribute('data-web-semantic-version') || '';
  const minor = Number(/^3\.(\d+)\./.exec(version)?.[1]);
  const modern = minor >= 72;
  const selector = modern ? 'link[rel~="modulepreload"][href]'
    : 'link[rel~="modulepreload"][href],script[type="module"][src]';
  const styles = new Set(), db = new Set(), src = new Set();
  let viewer = false;
  for (const tag of document.head.querySelectorAll(selector)) {
    const url = tag.href || tag.src;
    const family = typeof url === 'string' && SEATALK_CHUNK.exec(url)?.[1];
    if (family === 'styles') styles.add(url);
    if (family === 'db-pure') db.add(url);
    if (url === SEATALK_VIEWER) viewer = true;
    else if (family === 'src' && !modern) src.add(url);
  }
  const bundled = minor >= 73 && db.size === 0;
  return { styles, db, src, viewer, legacy: minor === 71, modern, bundled };
}
function uniqueSeaTalkModule(urls) {
  if (urls.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...urls][0];
}
function getFavoritesAccountModuleUrl(layout = readSeaTalkDeclarations()) {
  if (layout.bundled) return uniqueSeaTalkModule(layout.styles);
  if (layout.legacy) return uniqueSeaTalkModule(layout.src);
  return uniqueSeaTalkModule(layout.db);
}
function getFavoritesSession(namespace) {
  const sessions = new Set();
  for (const value of Object.values(namespace)) {
    if (value && typeof value === 'object' && 'loggedIn' in value && 'userId' in value &&
        value.loggedIn === true && Number.isSafeInteger(value.userId) && value.userId > 0) sessions.add(value);
  }
  if (sessions.size !== 1) throw Error('METADATA_ACCOUNT_CHANGED');
  return [...sessions][0];
}

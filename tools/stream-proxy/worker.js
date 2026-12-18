/* home movie — سيرفر وسيط لتشغيل الحلقات في المتصفحات اللي ما تدعم Service Worker
   (مثل تطبيق Car TV على الآيفون).
   الطلب: GET /<FILE_ID>?t=<ACCESS_TOKEN>
   - ما يخزّن شي، ويمرر الحلقة من درايف للمشغّل فقط.
   - بدون مفتاح دخول صالح من حسابك في قوقل ما يرجع أي شي (درايف نفسه يرفض).
   - يرفض الطلبات اللي جاية من موقع غير تطبيقك. */
const ALLOWED = ['https://mibxmib-dev.github.io'];

function cors(origin) {
  const h = new Headers();
  if (origin && ALLOWED.includes(origin)) {
    h.set('Access-Control-Allow-Origin', origin);
    h.set('Vary', 'Origin');
    h.set('Access-Control-Allow-Headers', 'Range');
    h.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
  }
  return h;
}

export default {
  async fetch(req) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const referer = req.headers.get('Referer') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });

    /* من وين جاي الطلب؟ إذا المتصفح قال، لازم يكون تطبيقك */
    const from = origin || (referer ? new URL(referer).origin : '');
    if (from && !ALLOWED.includes(from)) return new Response('Forbidden', { status: 403 });

    const id = url.pathname.replace(/^\/+/, '');
    const token = url.searchParams.get('t') || '';
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(id) || !token) return new Response('Not found', { status: 404 });

    const up = new Headers({ Authorization: 'Bearer ' + token });
    const range = req.headers.get('Range'); if (range) up.set('Range', range);
    const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&supportsAllDrives=true', { method: req.method, headers: up });

    const h = cors(origin);
    for (const k of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified']) {
      const v = r.headers.get(k); if (v) h.set(k, v);
    }
    if (!h.has('Accept-Ranges')) h.set('Accept-Ranges', 'bytes');
    h.set('Cache-Control', 'private, no-store');
    h.set('X-Robots-Tag', 'noindex');
    if (!r.ok && r.status !== 206) return new Response(r.status === 401 ? 'Expired' : 'Error', { status: r.status, headers: h });
    return new Response(r.body, { status: r.status, headers: h });
  }
};

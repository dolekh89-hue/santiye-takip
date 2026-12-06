const C='santiye-v17';const F=['./','./index.html','./cloud.js','./manifest.webmanifest','./icon-180.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  // Firebase kütüphaneleri sürüm numaralı: önce önbellek (hızlı açılış)
  if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(x=>{const cp=x.clone();caches.open(C).then(c=>c.put(r,cp));return x})));return}
  if(u.origin!==location.origin||u.pathname.includes('/mesai/'))return;
  // uygulama dosyaları: ağ (en fazla 2,5 sn), yavaşsa önbellek; arka planda güncellenir
  e.respondWith(caches.open(C).then(c=>c.match(r).then(m=>{const net=fetch(r).then(x=>{if(x.ok)c.put(r,x.clone());return x});
    if(!m)return net.catch(()=>c.match('./index.html'));
    return Promise.race([net.catch(()=>m),new Promise(res=>setTimeout(()=>res(m),2500))])})))});

/* Fast, bounded network-first app shell. Data requests always use the network. */
const CACHE='armax-gayrimenkul-v28';
const ASSET_VERSION='28';
const CORE=['./index.html','./config.js?v='+ASSET_VERSION,'./manifest.webmanifest','./logo.png','./icon-192.png','./icon-512.png',
  './portfolio-addons.js?v='+ASSET_VERSION,'./tasks-feature.js?v='+ASSET_VERSION,'./recovery.js?v='+ASSET_VERSION,'./staff-location.js?v='+ASSET_VERSION,
  './vendor/supabase-2.45.4.min.js','./vendor/591.supabase.js'];
const CORE_URLS=new Set(CORE.map(path=>new URL(path,self.registration.scope).href));
const LEGACY_URLS=new Set(['./config.js','./portfolio-addons.js','./tasks-feature.js','./recovery.js','./staff-location.js'].map(path=>new URL(path,self.registration.scope).href));
const HOME=new URL('./index.html',self.registration.scope).href;
const NAV_TIMEOUT_MS=1200;

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(CORE);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=(await caches.keys()).filter(k=>/^armax-gayrimenkul-v\d+$/.test(k)&&k!==CACHE);
  keys.sort((a,b)=>Number(b.match(/\d+$/)[0])-Number(a.match(/\d+$/)[0]));
  // Keep the most recent previous shell while existing tabs finish using it.
  await Promise.all(keys.slice(1).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

function homeNavigation(event){
  const cachedPromise=caches.open(CACHE).then(cache=>cache.match(HOME)).then(hit=>hit||caches.match(HOME)).catch(()=>null);
  const controller=new AbortController(),networkDeadline=setTimeout(()=>controller.abort(),15000);
  const networkPromise=fetch(event.request,{cache:'no-cache',signal:controller.signal}).finally(()=>clearTimeout(networkDeadline)).then(response=>{
    if(!response.ok)throw new Error('Sunucu yanıtı alınamadı');
    return {client:response,cache:response.clone()};
  });
  const decision=(async()=>{
    const cached=await cachedPromise;
    if(!cached){
      try{return {response:(await networkPromise).client,cached:null,fallback:false}}
      catch(_){return {response:new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>İnternet bağlantısı kurulamadı. Lütfen bağlantınızı kontrol edip tekrar deneyin.</p>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}}),cached:null,fallback:false}}
    }
    let timer;
    const result=await Promise.race([
      networkPromise.then(result=>({response:result.client}),()=>({failed:true})),
      new Promise(resolve=>{timer=setTimeout(()=>resolve({timeout:true}),NAV_TIMEOUT_MS)})
    ]);
    clearTimeout(timer);
    return result.response?{response:result.response,cached,fallback:false}:{response:cached.clone(),cached,fallback:true};
  })();
  // Keep the worker alive until a slow network response updates the cache.
  event.waitUntil(Promise.all([decision,networkPromise]).then(async([choice,network])=>{
    const response=network.cache;
    const changed=choice.fallback&&choice.cached&&await choice.cached.clone().text()!==await response.clone().text();
    try{await (await caches.open(CACHE)).put(HOME,response.clone())}catch(_){}
    if(changed){const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});windows.forEach(client=>client.postMessage({type:'APP_UPDATE_AVAILABLE'}))}
  }).catch(()=>{}));
  return decision.then(choice=>choice.response);
}
self.addEventListener('fetch',event=>{
  const request=event.request;if(request.method!=='GET')return;
  const url=new URL(request.url),scope=new URL(self.registration.scope);
  if(request.mode==='navigate'){
    if(url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===new URL('./index.html',scope).pathname))event.respondWith(homeNavigation(event));
    return;
  }
  // Never intercept Supabase records, signed photos, or other live data.
  if(!CORE_URLS.has(url.href)&&!LEGACY_URLS.has(url.href))return;
  event.respondWith((async()=>{
    const hit=await caches.match(request).catch(()=>null);if(hit)return hit;
    const response=await fetch(request);if(response.ok&&CORE_URLS.has(url.href)){try{await (await caches.open(CACHE)).put(request,response.clone())}catch(_){}}
    return response;
  })());
});
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='GET_VERSION'&&event.source)event.source.postMessage({type:'WORKER_VERSION',version:ASSET_VERSION});
});
self.addEventListener('push',event=>{let d={};try{d=event.data.json()}catch(_){}
  event.waitUntil(self.registration.showNotification(d.title||'Randevu',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.id,data:d,renotify:true,requireInteraction:true,silent:false}))});
self.addEventListener('notificationclick',event=>{event.notification.close();const id=(event.notification.data||{}).id;
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    for(const c of cs){if('focus' in c){c.postMessage({open:id});return c.focus()}}
    return clients.openWindow('./?a='+id)}))});

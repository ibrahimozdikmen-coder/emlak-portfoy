/* Çalışanın kendisinin başlatıp durdurabildiği, son konum paylaşımı. */
(() => {
  'use strict';
  let timer=null, map=null, markers=null, mapEnabled=false, pending=false, pendingOwner='', pendingDevice=null, pendingSecret=null, authEpoch=0;
  const native=()=>window.AndroidApp && typeof window.AndroidApp.requestStaffLocationPermission==='function';
  function stopTimer(){if(timer){clearInterval(timer);timer=null}if(map){map.remove();map=null;markers=null}}
  function active(){try{return !!(native()&&window.AndroidApp.isStaffLocationRunning())}catch(e){return false}}
  function when(value){if(!value)return 'Henüz konum alınmadı';const t=new Date(value);if(Number.isNaN(t.getTime()))return 'Zaman bilinmiyor';const s=Math.max(0,Math.floor((Date.now()-t.getTime())/1000));return s<60?'Az önce':s<3600?Math.floor(s/60)+' dakika önce':t.toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})}
  function listHtml(rows){return rows.length?rows.map(r=>'<div class="card" style="display:block;padding:12px"><b>'+esc(nm(r.owner))+'</b><div class="mu">'+esc(when(r.updated_at))+(r.latitude==null?' · Güncel konum yok':' · Yaklaşık doğruluk: '+esc(Math.round(r.accuracy||0))+' m')+'</div></div>').join(''):'<p class="empty">Şu anda konum paylaşan cihaz yok.</p>'}
  async function refresh(){
    const root=$('#staff_location_content');if(!root){stopTimer();return}
    try{
      const r=await sb.rpc('list_staff_locations');if(r.error)throw r.error;
      if(!root.isConnected)return;const rows=Array.isArray(r.data)?r.data:[];
      const list=$('#staff_location_list');if(list)list.innerHTML=listHtml(rows);
      const state=$('#staff_location_state');if(state)state.textContent=active()?'Bu cihazda paylaşım açık. Bildirimden veya aşağıdan durdurabilirsiniz.':'Bu cihazda konum paylaşımı kapalı.';
      const toggle=$('#staff_location_toggle');if(toggle){toggle.textContent=active()?'Bu cihazda paylaşımı durdur':'Bu cihazda paylaşımı başlat';toggle.dataset.a=active()?'staffLocationStop':'staffLocationStart'}
      const target=$('#staff_location_map');if(!target||!mapEnabled)return;target.hidden=false;
      const points=rows.filter(r=>r.latitude!=null&&r.longitude!=null&&validLocation(r.latitude,r.longitude));
      if(!map){const leaflet=await loadMapLibrary();if(!target.isConnected)return;map=leaflet.map(target).setView([41.065,28.913],11);leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);markers=leaflet.layerGroup().addTo(map)}
      markers.clearLayers();const bounds=[];for(const row of points){const pos=[Number(row.latitude),Number(row.longitude)],title=document.createElement('span');title.textContent=nm(row.owner)+' · '+when(row.updated_at);window.L.circleMarker(pos,{radius:8,color:'#0756b8',fillOpacity:.85}).bindPopup(title).addTo(markers);bounds.push(pos)}
      if(bounds.length&&!target.dataset.fitted){map.fitBounds(bounds,{padding:[25,25],maxZoom:15});target.dataset.fitted='1'}setTimeout(()=>{if(map&&target.isConnected)map.invalidateSize()},0)
    }catch(e){const list=$('#staff_location_list');if(list)list.innerHTML='<p class="empty">Konumlar alınamadı: '+esc(e&&e.message||'Bağlantıyı kontrol edin.')+'</p>'}
  }
  function show(){
    stopTimer();mapEnabled=false;moreOpen=false;render();
    modal('<h2>Çalışan konumları</h2><p class="mu">Yalnızca kendi izniyle paylaşım başlatan cihazlar görünür. Uygulamaya kayıt olup giriş yapan herkes konumunuzu görebilir. Konum yaklaşık 30 saniyede bir güncellenmeye çalışılır; bağlantı veya telefon ayarları nedeniyle gecikebilir. İki dakikadan eski konum haritada gösterilmez.</p><p id="staff_location_state" class="mu"></p><div class="acts"><button class="btn" id="staff_location_toggle" data-a="staffLocationStart">Bu cihazda paylaşımı başlat</button><button class="btn g" data-a="staffLocationRefresh">Yenile</button></div><p class="mu">Paylaşım açıkken telefonda sürekli bildirim görünür. Bu cihazdaki paylaşım bildirimden veya buradan durdurulabilir. Konum geçmişi tutulmaz. Cihaz izni en fazla 30 gün geçerlidir; süre sonunda yeniden başlatmanız gerekir. Uygulama arka plandayken paylaşım sürebilir; telefon yeniden başlatılırsa veya uygulama zorla durdurulursa yeniden başlatmanız gerekir. İnternet yokken paylaşımı durdurursanız son konum diğer cihazlarda iki dakikaya kadar görünebilir.</p><div id="staff_location_content"><button class="btn g" data-a="staffLocationMap">Haritayı aç</button><p class="mu">Harita OpenStreetMap kullanır; harita açıldığında görüntülenen alan ve cihazın IP adresi bu hizmete iletilebilir.</p><div id="staff_location_map" hidden style="height:280px;border-radius:12px"></div><div id="staff_location_list"></div></div><div class="acts"><button class="btn g" data-a="x">Kapat</button></div>');
    refresh();timer=setInterval(refresh,15000);
  }
  act.staffLocations=show;
  act.staffLocationRefresh=refresh;
  act.staffLocationMap=()=>{if(!confirm('Harita OpenStreetMap kullanır. Haritada görüntülenen alan ve cihazınızın IP adresi bu hizmete iletilebilir. Harita açılsın mı?'))return;mapEnabled=true;refresh()};
  act.staffLocationStart=()=>{if(pending)return;if(!me)return alert('Önce oturum açmanız gerekiyor.');if(!native())return alert('Konum paylaşımı için güncel Android uygulamasını yükleyin.');if(active())return alert('Bu cihazda konum paylaşımı zaten açık.');if(!confirm('Uygulamaya kayıt olup giriş yapan herkes bu cihazın konumunu görebilir. Paylaşım siz durdurana kadar sürer, telefonda sürekli bildirim gösterilir ve izin en fazla 30 gün geçerlidir. Başlatılsın mı?'))return;pendingOwner=me;pending=true;window.AndroidApp.requestStaffLocationPermission()};
  act.staffLocationStop=()=>{if(!native())return;if(!confirm('Bu cihazın konum paylaşımı durdurulsun mu?'))return;pending=false;pendingOwner='';window.AndroidApp.stopStaffLocation();setTimeout(refresh,600)};
  window.staffLocationPermission=async granted=>{
    if(!pending)return;if(!granted){pending=false;pendingOwner='';return alert('Konum veya bildirim izni verilmedi. Paylaşım başlamadı.')}
    const epoch=authEpoch,owner=pendingOwner;if(!owner||owner!==me){pending=false;pendingOwner='';return;}
    try{
      const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);const secret=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      const r=await sb.rpc('start_staff_location',{p_secret:secret});if(r.error)throw r.error;if(!r.data)throw Error('Cihaz kaydı oluşturulamadı.');
      if(!pending||epoch!==authEpoch||owner!==me){try{await sb.rpc('stop_staff_location',{p_device:r.data,p_secret:secret})}catch(e){}return;}
      pendingDevice=r.data;pendingSecret=secret;window.AndroidApp.startStaffLocation(r.data,secret,CFG.key,owner)
    }catch(e){pending=false;pendingOwner='';alert('Konum paylaşımı başlatılamadı: '+(e&&e.message||e))}
  };
  window.staffLocationStarted=async started=>{
    pending=false;pendingOwner='';if(!started&&pendingDevice){const device=pendingDevice,secret=pendingSecret;pendingDevice=null;pendingSecret=null;try{await sb.rpc('stop_staff_location',{p_device:device,p_secret:secret})}catch(e){}return alert('Konum paylaşımı başlayamadı. Konum hizmetlerini ve izinleri kontrol edin.')}
    const device=pendingDevice,secret=pendingSecret;pendingDevice=null;pendingSecret=null;setTimeout(async()=>{if(device&&!active()){try{await sb.rpc('stop_staff_location',{p_device:device,p_secret:secret})}catch(e){}alert('Konum paylaşımı başlayamadı. Telefonun konum ve bildirim ayarlarını kontrol edin.')}refresh()},1200)
  };
  const previousOut=act.out;
  act.out=async()=>{authEpoch++;pending=false;pendingOwner='';const device=pendingDevice,secret=pendingSecret;pendingDevice=null;pendingSecret=null;try{if(native())window.AndroidApp.stopStaffLocation()}catch(e){}if(device&&secret)try{await sb.rpc('stop_staff_location',{p_device:device,p_secret:secret})}catch(e){}stopTimer();return previousOut()};
  if(sb&&sb.auth)sb.auth.onAuthStateChange((_event,session)=>{try{if(!native())return;const owner=window.AndroidApp.staffLocationOwner();if(!session||!session.user||(owner&&owner!==session.user.id)||(pendingOwner&&pendingOwner!==session.user.id)){authEpoch++;pending=false;pendingOwner='';const device=pendingDevice,secret=pendingSecret;pendingDevice=null;pendingSecret=null;window.AndroidApp.stopStaffLocation();if(device&&secret)setTimeout(()=>{sb.rpc('stop_staff_location',{p_device:device,p_secret:secret}).catch(()=>{})},0)}}catch(e){}});
})();

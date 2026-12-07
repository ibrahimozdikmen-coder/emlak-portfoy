/* Görevler ve eşleşmeler: ortak verilerden her zaman güncel liste üretir. */
let TFtasks=[], TFready=false, TFpending='', TFtaskFilter='Açık', TFmatchSearch='', TFtaskReminderState=null;

function TFtaskStatus(task){return task.status==='Tamamlandı'?'Tamamlandı':'Açık'}
function TFreminderTime(task){
  if(!task||task.reminder==='none'||!task.due)return NaN;
  const minutes=Number(task.reminder);
  const time=new Date(task.due).getTime();
  return Number.isFinite(minutes)&&minutes>=0&&Number.isFinite(time)?time-minutes*60000:NaN;
}
function TFmatchPairs(listings,seekers){
  const pairs=[];
  for(const l of listings)for(const s of seekers){
    if(!listingMatches(l,s))continue;
    pairs.push({listing:l,seeker:s});
  }
  return pairs.sort((a,b)=>(+b.listing.at||0)-(+a.listing.at||0)||String(a.seeker.name||'').localeCompare(String(b.seeker.name||''),'tr'));
}
function TFsetTasks(rows){
  TFtasks=rows;TFready=true;TFsyncReminders();
  if(TFpending){const id=TFpending;TFpending='';setTimeout(()=>TFopenTask(id),0)}
}
function TFopenFromNotification(id){
  tab='t';moreOpen=false;render();
  if(TFready)TFopenTask(id);else TFpending=id;
}
function TFsyncReminders(){
  const android=window.AndroidApp;
  if(!me||!TFready||!android||typeof android.scheduleTaskReminder!=='function'||typeof android.cancelTaskReminder!=='function')return;
  try{
  if(!TFtaskReminderState){
    let entries=[];try{entries=JSON.parse(localStorage.getItem('armax-task-reminders:'+me)||'[]')}catch(e){}
    TFtaskReminderState=new Map(Array.isArray(entries)?entries.filter(x=>Array.isArray(x)&&x.length===2&&typeof x[0]==='string'&&typeof x[1]==='string'):[]);
  }
  const desired=new Map();
  for(const t of TFtasks){
    const when=TFreminderTime(t);
    if(TFtaskStatus(t)!=='Açık'||t.assignee!==me||!Number.isFinite(when)||when<=Date.now())continue;
    desired.set(t.id,JSON.stringify([when,t.title]));
  }
  for(const id of TFtaskReminderState.keys())if(!desired.has(id))android.cancelTaskReminder(id);
  for(const [id,signature] of desired)if(TFtaskReminderState.get(id)!==signature){
    const t=TFtasks.find(x=>x.id===id);android.scheduleTaskReminder(id,'Görev: '+String(t.title||''),String(TFreminderTime(t)));
  }
  TFtaskReminderState=desired;
  try{localStorage.setItem('armax-task-reminders:'+me,JSON.stringify([...desired]))}catch(e){}
  }catch(e){console.warn('Görev hatırlatmaları planlanamadı',e)}
}
function TFclearReminders(){
  try{if(TFtaskReminderState&&window.AndroidApp&&typeof window.AndroidApp.cancelTaskReminder==='function')for(const id of TFtaskReminderState.keys())window.AndroidApp.cancelTaskReminder(id);if(me)localStorage.removeItem('armax-task-reminders:'+me)}catch(e){}
  TFtaskReminderState=null;TFtasks=[];TFready=false;TFpending='';
}
function TFrender(tabName,el){
  if(tabName==='matches'){
    const search=TFmatchSearch.toLocaleLowerCase('tr-TR').trim();
    const pairs=TFmatchPairs(L,S).filter(({listing:l,seeker:s})=>[l.title,l.address,l.rooms,s.name,s.phone].join(' ').toLocaleLowerCase('tr-TR').includes(search));
    const focused=document.activeElement&&document.activeElement.id==='tf_match_search';
    el.innerHTML='<h2>Portföy–müşteri eşleşmeleri</h2><p class="mu">Aktif portföyler kayıtlı tercihlerle karşılaştırılır. Bilgisi eksik olan ilanlar uygun görünmeyebilir; görüşmeden önce ayrıntıları doğrulayın.</p><div class="bar"><input id="tf_match_search" placeholder="Portföy veya müşteri ara" value="'+esc(TFmatchSearch)+'"></div><div class="mu">'+pairs.length+' eşleşme</div>'+(pairs.length?pairs.map(({listing:l,seeker:s})=>'<div class="card row" data-a="vm" data-i="'+esc(l.id+'|'+s.id)+'" style="display:block"><div class="t">'+esc(l.title||'Portföy')+' · '+esc(s.name||'Müşteri')+'</div><div class="mu">'+esc([l.rooms,l.floor,l.siteName,money(l.price)].filter(Boolean).join(' · '))+'</div><div class="mu">'+esc([s.rooms,s.site,s.front,s.maxBudget?'En çok '+money(s.maxBudget):''].filter(Boolean).join(' · '))+'</div></div>').join(''):'<p class="empty">Henüz uygun eşleşme bulunmuyor.</p>');
    if(focused){const input=$('#tf_match_search');input.focus();input.setSelectionRange(TFmatchSearch.length,TFmatchSearch.length)}
    return;
  }
  const list=TFtasks.filter(t=>TFtaskFilter==='Tümü'||TFtaskStatus(t)===TFtaskFilter).sort((a,b)=>String(a.due||'9999').localeCompare(String(b.due||'9999'))||(+b.at||0)-(+a.at||0));
  const all=TFtasks.length,open=TFtasks.filter(t=>TFtaskStatus(t)==='Açık').length;
  el.innerHTML='<h2>Takip görevleri</h2><p class="mu">Açık: '+open+' · Toplam: '+all+'</p><div class="acts" aria-label="Görev filtresi">'+['Açık','Tamamlandı','Tümü'].map(x=>'<button class="btn '+(TFtaskFilter===x?'':'g')+'" data-a="tfFilter" data-i="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div><p class="mu">Hatırlatma için görevli kişi uygulamayı açıp internete bağlanmalı ve bildirimlere izin vermelidir.</p>'+(list.length?list.map(t=>{const date=t.due?new Date(t.due):null;const dateText=date&&Number.isFinite(date.getTime())?date.toLocaleString('tr-TR',{dateStyle:'medium',timeStyle:'short'}):'Tarih yok';const late=TFtaskStatus(t)==='Açık'&&date&&date.getTime()<Date.now();return '<div class="card row" style="display:block" data-a="tfView" data-i="'+esc(t.id)+'"><div class="t">'+esc(t.title||'Görev')+' <span class="tag">'+esc(TFtaskStatus(t))+'</span></div><div class="mu">'+esc(dateText)+' · '+esc(nm(t.assignee))+' · '+esc(t.priority||'Normal')+(late?' · Gecikmiş':'')+'</div></div>'}).join(''):'<p class="empty">Bu bölümde görev bulunmuyor.</p>');
}
function TFform(task){
  const users=Object.values(U).slice().sort((a,b)=>String(a.name||a.email||'').localeCompare(String(b.name||b.email||''),'tr'));
  if(me&&!users.some(u=>u.id===me))users.push({id:me,name:nm(me)});
  const selected=task&&task.assignee||me;
  const userOptions=users.map(u=>'<option value="'+esc(u.id)+'"'+(u.id===selected?' selected':'')+'>'+esc(u.name||u.email||'Kullanıcı')+'</option>').join('');
  const listingOptions='<option value="">Bağlantı yok</option>'+L.filter(l=>!['Satıldı','Kiralandı'].includes(l.status)||(task&&task.listing===l.id)).map(l=>'<option value="'+esc(l.id)+'"'+(task&&task.listing===l.id?' selected':'')+'>'+esc(l.title||'Portföy')+'</option>').join('');
  const seekerOptions='<option value="">Bağlantı yok</option>'+S.map(s=>'<option value="'+esc(s.id)+'"'+(task&&task.seeker===s.id?' selected':'')+'>'+esc(s.name||'Müşteri')+'</option>').join('');
  const reminders=[['none','Hatırlatma yok'],['0','Görev saatinde'],['30','30 dakika önce'],['60','1 saat önce'],['1440','1 gün önce']];
  const reminder=task&&task.reminder!=null?String(task.reminder):'none';
  modal('<h2>'+(task?'Görevi düzenle':'Yeni takip görevi')+'</h2>'+fld('Görev başlığı *','tf_title','text',task&&task.title)+'<label>Görev tarihi ve saati *</label><input type="datetime-local" id="tf_due" value="'+esc(task&&task.due||'')+'"><label>Görevli kişi *</label><select id="tf_assignee">'+userOptions+'</select><label>Öncelik</label><select id="tf_priority">'+options(['Düşük','Normal','Yüksek'],task&&task.priority||'Normal')+'</select><label>Hatırlatma</label><select id="tf_reminder">'+reminders.map(([value,label])=>'<option value="'+value+'"'+(value===reminder?' selected':'')+'>'+label+'</option>').join('')+'</select><p class="mu">Hatırlatma, görevli kişinin güncel Android uygulaması internete bağlanıp görevi eşitledikten sonra cihazında kurulur. Bildirim izni gerekir.</p>'+(window.AndroidApp&&typeof window.AndroidApp.scheduleTaskReminder==='function'?'':'<p class="mu">Görev hatırlatmaları için güncel Android uygulaması gereklidir.</p>')+'<label>İlgili portföy</label><select id="tf_listing">'+listingOptions+'</select><label>İlgili müşteri</label><select id="tf_seeker">'+seekerOptions+'</select><label>Not</label><textarea id="tf_notes">'+esc(task&&task.notes||'')+'</textarea><div class="acts"><button class="btn g" data-a="x">Vazgeç</button><button class="btn" data-a="tfSave"'+(task?' data-i="'+esc(task.id)+'"':'')+'>Kaydet</button></div>');
}
function TFopenTask(id){
  const t=TFtasks.find(x=>x.id===id);if(!t)return alert('Görev bulunamadı.');
  const l=L.find(x=>x.id===t.listing),s=S.find(x=>x.id===t.seeker),date=t.due?new Date(t.due):null;
  const dateText=date&&Number.isFinite(date.getTime())?date.toLocaleString('tr-TR',{dateStyle:'medium',timeStyle:'short'}):'Belirtilmedi';
  modal('<h2>'+esc(t.title)+'</h2><div class="kv"><b>Durum</b>'+esc(TFtaskStatus(t))+'</div><div class="kv"><b>Tarih</b>'+esc(dateText)+'</div><div class="kv"><b>Görevli</b>'+esc(nm(t.assignee))+'</div><div class="kv"><b>Öncelik</b>'+esc(t.priority||'Normal')+'</div>'+(t.notes?'<div class="kv"><b>Not</b>'+esc(t.notes)+'</div>':'')+(l?'<div class="kv"><b>Portföy</b><button class="btn g" data-a="vl" data-i="'+esc(l.id)+'">'+esc(l.title)+'</button></div>':'')+(s?'<div class="kv"><b>Müşteri</b><button class="btn g" data-a="vs" data-i="'+esc(s.id)+'">'+esc(s.name)+'</button></div>':'')+'<div class="acts"><button class="btn g" data-a="x">Kapat</button><button class="btn" data-a="tfToggle" data-i="'+esc(t.id)+'">'+(TFtaskStatus(t)==='Açık'?'Tamamla':'Yeniden aç')+'</button><button class="btn g" data-a="tfEdit" data-i="'+esc(t.id)+'">Düzenle</button><button class="btn d" data-a="tfDelete" data-i="'+esc(t.id)+'">Sil</button></div>');
}
function TFinitializeActions(actions){Object.assign(actions,{
  tfFilter(i){TFtaskFilter=['Açık','Tamamlandı','Tümü'].includes(i)?i:'Açık';render()},
  tfView(i){TFopenTask(i)},tfEdit(i){const t=TFtasks.find(x=>x.id===i);if(t)TFform(t)},
  tfSave(i){
    const title=v('tf_title').trim(),due=v('tf_due'),assignee=v('tf_assignee'),reminder=v('tf_reminder');
    if(!title||!due||!assignee||!Number.isFinite(new Date(due).getTime()))return alert('Görev başlığı, geçerli tarih ve görevli kişi gereklidir.');
    const current=i?TFtasks.find(x=>x.id===i):null;if(i&&!current)return alert('Görev bulunamadı.');
    const data={title,due,assignee,reminder,priority:v('tf_priority'),listing:v('tf_listing'),seeker:v('tf_seeker'),notes:v('tf_notes').trim(),status:current?TFtaskStatus(current):'Açık'};
    const when=TFreminderTime(data),unchanged=current&&String(current.reminder)===reminder&&current.due===due&&current.assignee===assignee;
    if(reminder!=='none'&&TFtaskStatus(data)==='Açık'&&(!Number.isFinite(when)||when<=Date.now())&&!unchanged)return alert('Hatırlatma zamanı geçmiş. İleri bir tarih seçin veya hatırlatmayı kapatın.');
    if(current)replace('tasks',current,data);else save('tasks',data);
  },
  async tfToggle(i){const t=TFtasks.find(x=>x.id===i);if(!t)return;const status=TFtaskStatus(t)==='Açık'?'Tamamlandı':'Açık';if(status==='Açık'&&t.reminder!=='none'&&TFreminderTime(t)<=Date.now()&&!confirm('Bu görevin hatırlatma zamanı geçmiş. Hatırlatma kurulmadan yeniden açılsın mı?'))return;await replace('tasks',t,{status})},
  async tfDelete(i){if(!confirm('Bu görev silinsin mi?'))return;try{await db.doc('tasks/'+i).delete();closeM()}catch(e){alert('Görev silinemedi: '+((e&&e.message)||e))}}
})}

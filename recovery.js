/* Çöp kutusu ve işlem geçmişi. Kayıtların asıl veri işlemleri sunucudadır. */
(() => {
  'use strict';
  let trashPage=0, auditPage=0;
  const pageSize=50;
  const collections={listings:'Portföy',appointments:'Randevu',seekers:'Daire arayan',finances:'Kasa',calls:'Arama',tasks:'Görev'};
  const fields={title:'Başlık',name:'Ad',customer:'Müşteri',phone:'Telefon',number:'Numara',price:'Fiyat',resultPrice:'Gerçekleşen tutar',commissionAmount:'Komisyon',status:'Durum',kind:'Tür',category:'Kategori',address:'Adres',rooms:'Oda sayısı',floor:'Kat',occupancy:'Oturum durumu',notes:'Notlar',note:'Not',images:'Fotoğraflar',image:'Fotoğraf',receipt:'Fiş',dekont:'Dekont',amount:'Tutar',date:'Tarih',start:'Randevu zamanı',outcome:'Randevu sonucu',source:'Açıklama',deleted:'Silinme durumu',locationLat:'Konum',locationLng:'Konum',dueAt:'Görev zamanı',completed:'Tamamlanma durumu'};
  const actionName={INSERT:'eklendi',UPDATE:'düzenlendi',DELETE:'silindi',TRASH:'silindi',RESTORE:'geri yüklendi'};
  const who=id=>id?nm(id):'Sistem';
  const timestamp=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'—':d.toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})};
  const errorText=e=>e&&e.message?e.message:'Bir hata oluştu';
  const callTitle=c=>c.name||c.number||'Arama kaydı';
  function softCalls(){return C.filter(c=>c.deleted===true).sort((a,b)=>(b.deletedAt||0)-(a.deletedAt||0))}
  function pane(content){const el=$('#recovery_content');if(el)el.innerHTML=content}
  function nav(page,hasNext,previousAction,nextAction){return '<div class="acts"><button class="btn g" data-a="'+previousAction+'"'+(page===0?' disabled':'')+'>Önceki</button><span class="mu">Sayfa '+(page+1)+'</span><button class="btn g" data-a="'+nextAction+'"'+(!hasNext?' disabled':'')+'>Sonraki</button></div>'}
  async function drawTrash(){
    pane('<p class="mu">Kayıtlar yükleniyor…</p>');
    try{
      const r=await sb.from('app_recycle_bin').select('trash_id,collection,deleted_by,deleted_at,title').order('deleted_at',{ascending:false}).range(trashPage*pageSize,trashPage*pageSize+pageSize);
      if(r.error)throw r.error;
      const records=r.data||[], shown=records.slice(0,pageSize), calls=trashPage===0?softCalls():[];
      let html='<p class="mu">Silinen kayıtlar burada saklanır. Geri yükleme, kaydı eski bilgileriyle yerine koyar.</p>';
      if(calls.length)html+='<h3>Silinen otomatik aramalar</h3>'+calls.map(c=>'<div class="card" style="display:block;padding:12px"><b>'+esc(callTitle(c))+'</b><div class="mu">Arama · '+esc(timestamp(c.deletedAt))+' · '+esc(who(c.deletedBy))+'</div><div class="acts"><button class="btn g" data-a="recoveryCall" data-i="'+esc(c.id)+'">Geri yükle</button></div></div>').join('');
      html+='<h3>Silinen kayıtlar</h3>'+(shown.length?shown.map(x=>'<div class="card" style="display:block;padding:12px"><b>'+esc(x.title||'Kayıt')+'</b><div class="mu">'+esc(collections[x.collection]||'Kayıt')+' · '+esc(timestamp(x.deleted_at))+' · '+esc(who(x.deleted_by))+'</div><div class="acts"><button class="btn g" data-a="recoveryRestore" data-i="'+esc(x.trash_id)+'">Geri yükle</button></div></div>').join(''):'<p class="empty">Bu sayfada silinmiş kayıt yok.</p>');
      pane(html+nav(trashPage,records.length>pageSize,'recoveryTrashPrev','recoveryTrashNext'));
    }catch(e){pane('<p class="empty">Çöp kutusu yüklenemedi: '+esc(errorText(e))+'</p>')}
  }
  async function drawAudit(){
    pane('<p class="mu">Geçmiş yükleniyor…</p>');
    try{
      const r=await sb.from('app_activity_log').select('event_id,collection,operation,actor,event_at,title,changed_fields').order('event_id',{ascending:false}).range(auditPage*pageSize,auditPage*pageSize+pageSize);
      if(r.error)throw r.error;
      const rows=r.data||[], shown=rows.slice(0,pageSize);
      const html='<p class="mu">Bu özellik açıldıktan sonraki işlemler gösterilir. Geçmişte değişen alanlar gösterilir; eski fotoğraf ve belgeler tekrar kopyalanmaz.</p>'+(shown.length?shown.map(x=>{const changed=[...new Set((x.changed_fields||[]).map(k=>fields[k]||k))];return '<div class="card" style="display:block;padding:12px"><b>'+esc(x.title||'Kayıt')+'</b><div>'+esc(collections[x.collection]||'Kayıt')+' '+esc(actionName[x.operation]||'değiştirildi')+'</div><div class="mu">'+esc(who(x.actor))+' · '+esc(timestamp(x.event_at))+'</div>'+(changed.length?'<div class="mu">Değişen alanlar: '+esc(changed.join(', '))+'</div>':'')+'</div>'}).join(''):'<p class="empty">Henüz işlem geçmişi yok.</p>');
      pane(html+nav(auditPage,rows.length>pageSize,'recoveryAuditPrev','recoveryAuditNext'));
    }catch(e){pane('<p class="empty">İşlem geçmişi yüklenemedi: '+esc(errorText(e))+'</p>')}
  }
  act.recoveryTrash=()=>{moreOpen=false;render();trashPage=0;modal('<h2>Çöp kutusu</h2><div id="recovery_content"></div><div class="acts"><button class="btn g" data-a="x">Kapat</button></div>');drawTrash()};
  act.recoveryAudit=()=>{moreOpen=false;render();auditPage=0;modal('<h2>İşlem geçmişi</h2><div id="recovery_content"></div><div class="acts"><button class="btn g" data-a="x">Kapat</button></div>');drawAudit()};
  act.recoveryTrashPrev=()=>{trashPage=Math.max(0,trashPage-1);drawTrash()};
  act.recoveryTrashNext=()=>{trashPage++;drawTrash()};
  act.recoveryAuditPrev=()=>{auditPage=Math.max(0,auditPage-1);drawAudit()};
  act.recoveryAuditNext=()=>{auditPage++;drawAudit()};
  act.recoveryRestore=async id=>{if(!confirm('Bu kayıt geri yüklensin mi?'))return;try{const r=await sb.rpc('restore_deleted_record',{p_trash:id});if(r.error)throw r.error;await drawTrash()}catch(e){alert('Kayıt geri yüklenemedi: '+errorText(e))}};
  act.recoveryCall=async id=>{const c=C.find(x=>x.id===id&&x.deleted===true);if(!c||!confirm('Bu arama kaydı geri yüklensin mi?'))return;try{const {id:ignored,deleted,deletedAt,deletedBy,...record}=c;await db.doc('calls/'+id).set(record);C=C.map(x=>x.id===id?Object.assign({id},record):x);await drawTrash()}catch(e){alert('Arama geri yüklenemedi: '+errorText(e))}};
})();

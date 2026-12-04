/* HK native-map renderer. The map adapter must supply confirmed anchors and projection.
   This module never queries the game, modifies native map state, or guesses coordinates. */
(function(global){
  'use strict';

  const format = new Intl.NumberFormat('ru-RU');
  const valid = Number.isFinite;
  const css = `
    .hk-district-ranking-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:15}
    .hk-district-ranking{position:absolute;transform:translate(-50%,8px);width:148px;max-width:148px;border:1px solid #ad9359;border-radius:7px;background:rgba(16,22,29,.94);color:#f2f5f6;box-shadow:0 2px 8px #0008;font:650 10px/1.3 system-ui,sans-serif;padding:4px 6px;box-sizing:border-box}
    .hk-district-ranking h3{margin:0 0 3px;font-size:10px;color:#f0ce88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .hk-district-ranking ol{list-style:none;margin:0;padding:0;display:grid;gap:2px}
    .hk-district-ranking li{display:grid;grid-template-columns:14px minmax(0,1fr) auto;gap:3px;align-items:center;white-space:nowrap}
    .hk-district-ranking li span:nth-child(2){min-width:0;overflow:hidden;text-overflow:ellipsis}
    .hk-district-ranking li span:first-child{color:#e1c486;font-weight:850}
    .hk-district-ranking li span:last-child{color:#adbece;font-variant-numeric:tabular-nums}
    .hk-district-ranking[data-compact="true"]{width:100px;max-width:100px}
    .hk-district-ranking[data-compact="true"] li:not(:first-child){display:none}
    .hk-district-ranking .hk-rank-more{display:none;font-size:9px;color:#e1c486}
    .hk-district-ranking[data-compact="true"] .hk-rank-more{display:block}
    .hk-district-ranking .hk-rank-stale{color:#e2ad6b;font-size:9px;margin-top:3px}
  `;

  function mount({host, project, mapId, coordinateSpace, subscribe, compact=false}){
    if(!host||typeof project!=='function'||typeof mapId!=='string'||!mapId||typeof coordinateSpace!=='string'||!coordinateSpace)throw TypeError('Explicit map adapter required');
    const doc=host.ownerDocument,win=doc.defaultView;
    const layer=doc.createElement('div');layer.className='hk-district-ranking-layer';layer.setAttribute('aria-label','Рейтинг округов');
    const style=doc.createElement('style');style.textContent=css;
    layer.append(style);host.append(layer);
    let disposed=false,raf=0,view={mapId,coordinateSpace,compact:!!compact},records=new Map();
    let stop=null;
    const node=(tag,value)=>{const e=doc.createElement(tag);e.textContent=String(value??'—');return e;};

    function card(row){
      const e=doc.createElement('section');e.className='hk-district-ranking';e.dataset.districtId=row.district_id;
      e.append(node('h3',row.name));
      const list=doc.createElement('ol');
      for(const r of row.ranking){
        const li=doc.createElement('li');li.append(node('span',r.rank),node('span',r.name),node('span',Number.isSafeInteger(r.points)?format.format(r.points):'—'));list.append(li);
      }
      e.append(list);
      if(row.ranking.length>1){const more=node('div','+'+(row.ranking.length-1)+' в ТОПе');more.className='hk-rank-more';e.append(more);}
      if(row.newer_partial){const stale=node('div','Предыдущий полный снимок');stale.className='hk-rank-stale';e.append(stale);}
      return e;
    }
    function schedule(){
      if(!disposed&&!raf)raf=win.requestAnimationFrame(draw);
    }
    function draw(){
      raf=0;if(disposed)return;
      const w=layer.clientWidth,h=layer.clientHeight;
      for(const {row,el} of records.values()){
        const a=row.map_anchor;
        if(a.map_id!==view.mapId||a.coordinate_space!==view.coordinateSpace||!w||!h){el.hidden=true;continue;}
        let p;
        try{p=project({x:a.x,y:a.y,mapId:a.map_id,coordinateSpace:a.coordinate_space})}catch(_){el.hidden=true;continue;}
        if(!p||!valid(p.x)||!valid(p.y)||p.x<0||p.y<0||p.x>w||p.y>h){el.hidden=true;continue;}
        el.hidden=false;el.dataset.compact=String(view.compact);
        el.style.left=Math.round(p.x)+'px';el.style.top=Math.round(p.y)+'px';
      }
    }
    function setSnapshot(snapshot){
      if(disposed)return;
      if(!snapshot||snapshot.schema_version!==1||!Array.isArray(snapshot.districts))throw TypeError('Invalid district snapshot');
      const next=new Map();
      for(const row of snapshot.districts){
        const a=row?.map_anchor;
        // An unknown/incomplete ranking is not a verified label. Never infer anchors.
        if(!row||typeof row.district_id!=='string'||typeof row.name!=='string'||row.identity_kind==='display_name'||row.ranking_complete!==true||
          !Array.isArray(row.ranking)||!row.ranking.length||row.ranking.length>5||!a||
          typeof a.map_id!=='string'||typeof a.coordinate_space!=='string'||!valid(a.x)||!valid(a.y)||
          !row.ranking.every((r,i)=>r&&r.rank===i+1&&typeof r.name==='string'))continue;
        if(next.has(row.district_id))throw TypeError('Duplicate district ID');
        const fingerprint=JSON.stringify([row.name,a,row.ranking,row.newer_partial]);
        const old=records.get(row.district_id);
        if(old&&old.fingerprint===fingerprint)next.set(row.district_id,old);
        else{
          const el=card(row);el.hidden=true;next.set(row.district_id,{row,el,fingerprint});
        }
      }
      for(const [id,r] of records)if(next.get(id)!==r)r.el.remove();
      for(const r of next.values())if(!r.el.isConnected)layer.append(r.el);
      records=next;schedule();
    }
    function setView(info){
      if(disposed)return;
      if(!info||typeof info.mapId!=='string'||!info.mapId||typeof info.coordinateSpace!=='string'||!info.coordinateSpace)throw TypeError('Explicit map view required');
      view={mapId:info.mapId,coordinateSpace:info.coordinateSpace,compact:!!info.compact};schedule();
    }
    if(typeof subscribe==='function')stop=subscribe(schedule);
    win.addEventListener('resize',schedule);
    return {
      setSnapshot,setView,refresh:schedule,
      dispose(){if(disposed)return;disposed=true;if(raf)win.cancelAnimationFrame(raf);win.removeEventListener('resize',schedule);if(typeof stop==='function')stop();layer.remove();records.clear();}
    };
  }
  global.HKDistrictRankingOverlay=Object.freeze({mount});
})(globalThis);

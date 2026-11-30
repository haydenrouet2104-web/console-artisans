(function(){
  const C = window.C, h = C.h;
  const TAGS = [['note','Note'],['decision','Décision'],['idee','Idée'],['alerte','Alerte'],['orders','Commande'],['products','Produit'],['artisans','Artisan'],['sav','SAV']];
  const TONE = {decision:'good',idee:'brass',alerte:'bad',note:'muted',orders:'info',products:'accent',artisans:'brass',sav:'warn'};
  const ui = { tag:'', names:{}, asked:new Set(), draft:'', draftTag:'note' };

  function resolveNames(ids){
    const u = C.caps.user; if (!u || !u.profiles) return;
    const missing = ids.filter(id=>id && !ui.asked.has(id)); if (!missing.length) return;
    missing.forEach(id=>ui.asked.add(id));
    Promise.resolve().then(()=>u.profiles(missing)).then(ps=>{
      let changed=false; missing.forEach(id=>{ const n = ps && ps[id] && ps[id].name; if (n){ ui.names[id]=n; changed=true; } });
      if (changed) C.rerender();
    }).catch(()=>{});
  }

  async function post(){
    const el = document.getElementById('filText'); const text = (el && el.value || '').trim();
    if (!text){ C.toast('Écris un message'); return; }
    await C.save('journal', null, {text, tag: ui.draftTag, at:new Date().toISOString(), author: C.me || null});
    ui.draft=''; C.toast('Publié dans le fil');
  }

  C.register('fil', { render(root){
    const ta = h('textarea',{id:'filText',placeholder:'Décision prise, info artisan, idée produit… visible par ton associé.',style:'width:100%;min-height:70px;background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:8px 10px',
      oninput:e=>{ ui.draft=e.target.value; }, onkeydown:e=>{ if(e.key==='Enter' && (e.metaKey||e.ctrlKey)) post(); }});
    ta.value = ui.draft;
    const tagSel = h('select',{class:'btn',id:'filTag',onchange:e=>{ ui.draftTag=e.target.value; }}, TAGS.slice(0,4).map(([v,l])=>h('option',{value:v},l))); tagSel.value=ui.draftTag;
    root.append(h('section',{class:'card'}, h('h2',null,'Écrire dans le fil'), ta,
      h('div',{class:'row between',style:'margin-top:8px'}, tagSel, h('button',{class:'btn primary',onclick:post},'Publier'))));

    root.append(h('div',{class:'row'}, h('button',{class:'btn sm'+(ui.tag===''?' primary':''),onclick:()=>{ui.tag='';C.rerender();}},'Tout'),
      TAGS.map(([v,l])=>h('button',{class:'btn sm'+(ui.tag===v?' primary':''),onclick:()=>{ui.tag=v;C.rerender();}},l))));

    const q = C.query();
    const items = C.list('journal').filter(j=>(!ui.tag || j.tag===ui.tag) && C.match(j,q)).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))).slice(0,200);
    if (!items.length){ root.append(C.empty('Le fil est vide','Chaque ajout de commande, produit ou artisan s’inscrit ici automatiquement. Tu peux aussi y écrire tes décisions pour ton associé.')); return; }
    resolveNames([...new Set(items.map(i=>i.author).filter(Boolean))]);
    let day=null; const box=h('section',{class:'card'});
    items.forEach(j=>{
      const d = (j.at||'').slice(0,10);
      if (d!==day){ day=d; box.append(h('div',{class:'eyebrow',style:'margin:12px 0 4px'}, d? new Date(d).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}) : 'Sans date')); }
      const who = j.author ? (j.author===C.me ? 'Toi' : (ui.names[j.author] || 'Associé')) : 'Console';
      box.append(h('div',{style:'display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);align-items:baseline'},
        h('span',{class:'pill '+(TONE[j.tag]||'muted')}, C.label(TAGS, j.tag) || 'Note'),
        h('span',{style:'overflow-wrap:anywhere'}, h('b',null, who+' · '), j.text),
        h('span',{class:'small muted num'}, j.at ? new Date(j.at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}) : '')));
    });
    root.append(box);
  }});
})();

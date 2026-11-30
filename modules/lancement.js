(function(){
  const C = window.C, h = C.h;
  const AREAS = [['juridique','Juridique'],['associe','Associé'],['produits','Produits'],['artisans','Artisans'],['plateformes','Plateformes'],['outils','Outils']];
  const ui = { hideDone:false, quick:'' };

  async function toggle(t){
    const next = t.status==='fait' ? 'a_faire' : 'fait';
    await C.patch('tasks', t.id, {status:next, doneAt: next==='fait' ? new Date().toISOString() : ''});
    if (next==='fait') C.log('Tâche terminée : '+t.title, 'decision');
  }
  async function quickAdd(area){
    const el = document.getElementById('quick_'+area); const title=(el&&el.value||'').trim(); if(!title) return;
    await C.save('tasks', null, {title, area, status:'a_faire'}); el.value='';
  }

  C.register('lancement', { render(root){
    const q = C.query();
    const all = C.list('tasks');
    const done = all.filter(t=>t.status==='fait').length;
    const ratio = all.length ? done/all.length : 0;
    root.append(h('section',{class:'card'},
      h('div',{class:'row between'}, h('div',null, h('div',{class:'eyebrow'},'Préparation du lancement'), h('div',{class:'kpi'}, h('div',{class:'v num'}, `${done} / ${all.length}`))),
        h('div',{class:'row'},
          h('label',{class:'row small'}, h('input',{type:'checkbox',id:'hideDone',checked:ui.hideDone,onchange:e=>{ui.hideDone=e.target.checked;C.rerender();}}),'Masquer les tâches faites'),
          h('button',{class:'btn sm primary',onclick:()=>C.openForm('tasks',null,{defaults:{status:'a_faire'}})},'Nouvelle tâche'))),
      h('div',{style:'height:8px;border-radius:999px;background:var(--surface-2);overflow:hidden;margin-top:10px'}, h('div',{style:`height:100%;width:${Math.round(ratio*100)}%;background:var(--good);transition:width .4s`})),
      h('p',{class:'small muted',style:'margin:8px 0 0'},"Règle : aucune dépense avant 10 ventes rentables avec un artisan pilote. Coche au fil de l'eau, ton associé voit la même liste.")));

    if (!all.length){ root.append(C.empty('Aucune tâche','La checklist de lancement apparaîtra ici.','Ajouter une tâche',()=>C.openForm('tasks',null,{defaults:{status:'a_faire'}}))); return; }

    const grid = h('div',{class:'grid g3'});
    AREAS.forEach(([area,label])=>{
      const items = all.filter(t=>(t.area||'outils')===area && C.match(t,q) && !(ui.hideDone && t.status==='fait'))
        .sort((a,b)=>(a.status==='fait')-(b.status==='fait') || String(a.due||'9').localeCompare(String(b.due||'9')));
      const total = all.filter(t=>(t.area||'outils')===area);
      const card = h('section',{class:'card'},
        h('div',{class:'row between',style:'margin-bottom:6px'}, h('h3',{style:'margin:0'},label), h('span',{class:'small muted num'}, total.filter(t=>t.status==='fait').length+' / '+total.length)));
      items.forEach(t=>{
        const late = t.status!=='fait' && t.due && t.due < C.today();
        card.append(h('div',{style:'display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:start;padding:6px 0;border-top:1px solid var(--line)'},
          h('input',{type:'checkbox',id:'tk_'+t.id,checked:t.status==='fait',onchange:()=>toggle(t),'aria-label':'Terminer : '+t.title,style:'margin-top:3px'}),
          h('label',{for:'tk_'+t.id,style:'cursor:pointer;overflow-wrap:anywhere;'+(t.status==='fait'?'color:var(--fg-3);text-decoration:line-through':'')}, t.title,
            t.status==='en_cours' ? h('span',{class:'pill warn',style:'margin-left:6px'},'En cours') : null,
            t.owner ? h('span',{class:'small muted'},' · '+t.owner) : null),
          h('span',{class:'row',style:'gap:4px'},
            t.due ? h('span',{class:'small num',style:'color:var('+(late?'--bad':'--fg-3')+')'}, C.date(t.due)) : null,
            h('button',{class:'btn ghost sm',onclick:()=>C.openForm('tasks',t),'aria-label':'Modifier'},'…'))));
      });
      card.append(h('div',{class:'row',style:'margin-top:8px;flex-wrap:nowrap'},
        h('input',{id:'quick_'+area,placeholder:'Ajouter…',style:'flex:1;min-width:0;background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:5px 8px',onkeydown:e=>{ if(e.key==='Enter') quickAdd(area); }}),
        h('button',{class:'btn sm',onclick:()=>quickAdd(area)},'+')));
      grid.append(card);
    });
    root.append(grid);
  }});
})();

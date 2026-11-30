(function(){
  const C = window.C, h = C.h;
  const ui = { view:'pipeline', searchFocus:false };
  const NARROW = '(max-width:760px)';
  const narrow = () => !!(window.matchMedia && window.matchMedia(NARROW).matches);

  // Bascule empilé / colonnes quand on franchit 760 px (écouteur posé une seule fois, hors render).
  if (window.matchMedia){
    const mq = window.matchMedia(NARROW);
    const onChange = () => { if (C.current && C.current()==='artisans') C.rerender(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  const STAGES = C.STATUS.artisans;
  const stageIdx = k => Math.max(0, STAGES.findIndex(s=>s[0]===k));
  const stageOf = a => a.stage || 'a_contacter';

  async function copy(text){
    try { await navigator.clipboard.writeText(text); C.toast('Copié'); }
    catch(e){ C.toast('Copie impossible : sélectionne le texte'); }
  }
  function safeUrl(u){
    u = String(u||'').trim(); if (!u) return null;
    if (/^https:\/\//i.test(u)) return u;
    if (/^http:\/\//i.test(u)) return null;
    if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(u)) return 'https://'+u;
    return null;
  }
  const overdue = a => a.nextDate && a.nextDate < C.today() && !['signe','refuse'].includes(stageOf(a));

  async function moveStage(a, dir){
    const i = stageIdx(stageOf(a)) + dir;
    if (i<0 || i>=STAGES.length) return;
    const from = C.label(STAGES, stageOf(a)), to = STAGES[i][1];
    const history = (a.history||[]).concat([{at:new Date().toISOString(), text:`Étape : ${from} → ${to}`}]);
    try {
      await C.patch('artisans', a.id, {stage:STAGES[i][0], history});
      C.log(`${a.name} : ${from} → ${to}`, 'artisans');
    } catch(e){}
  }

  function pitch(a){
    const nom = (a.name||'').trim() || '[À COMPLÉTER : nom]';
    const spe = (a.specialty||'').trim() || '[À COMPLÉTER : spécialité]';
    return [
      `Bonjour ${nom}, je m'appelle [votre prénom]. Je vous appelle car j'apprécie beaucoup votre travail en ${spe}.`,
      `Nous vendons des produits d'artisans français sur eBay, Amazon et d'autres marketplaces, en France et à l'étranger.`,
      `Pour vous, c'est un nouveau canal de vente sans aucun frais fixe : pas d'abonnement, pas de stock à nous confier.`,
      `Nous affichons votre prix public, sans le casser. Quand une commande arrive, nous vous la transmettons et vous expédiez directement au client.`,
      `En échange, nous visons une remise d'environ 50 % sur le prix public, qui couvre les commissions des plateformes, la publicité et le service client.`,
      `Est-ce qu'on pourrait commencer avec deux ou trois pièces de votre ${spe} pour tester ? Je peux vous envoyer un récapitulatif par e-mail aujourd'hui.`
    ].join('\n\n');
  }

  function openArtisan(a){
    if (!a) return;
    const products = C.list('products').filter(p=>p.artisanId===a.id);
    const pids = new Set(products.map(p=>p.id));
    const orders = C.list('orders').filter(o=>pids.has(o.productId));
    const delays = orders.filter(o=>o.date && o.shippedAt).map(o=>(new Date(o.shippedAt)-new Date(o.date))/86400000).filter(d=>isFinite(d) && d>=0);
    const avgDelay = delays.length ? (delays.reduce((s,d)=>s+d,0)/delays.length) : null;

    const contactLine = (label, value) => value ? h('div',{class:'row between',style:'gap:6px'},
      h('div',{style:'min-width:0'}, h('div',{class:'eyebrow'},label), h('div',{class:'mono',style:'user-select:all;word-break:break-all'}, value)),
      h('button',{class:'btn sm',onclick:()=>copy(value)},'Copier')) : null;
    const url = safeUrl(a.website);

    const coord = h('div',{class:'card',style:'display:flex;flex-direction:column;gap:8px'},
      h('div',{class:'row between'}, h('div',null, h('b',null,a.company||'Atelier non renseigné'), h('div',{class:'muted small'}, [a.specialty, a.city, a.region].filter(Boolean).join(' · ')||'—')), C.pill('artisans', stageOf(a))),
      contactLine('E-mail', a.email), contactLine('Téléphone', a.phone),
      a.website ? h('div',null, h('div',{class:'eyebrow'},'Site'), url ? h('a',{href:url},a.website) : h('span',{class:'muted small'}, a.website+' (lien non sécurisé, non ouvert)')) : null,
      !a.email && !a.phone && !a.website ? h('div',{class:'muted small'},'Aucune coordonnée. Ajoute-les avec « Modifier ».') : null,
      h('div',{class:'row small'},
        h('span',null,'Remise : ', h('b',null, a.discount!==''&&a.discount!=null ? a.discount+' %' : '—')),
        h('span',null,'Délai annoncé : ', h('b',null, a.delayDays ? a.delayDays+' j' : '—')),
        a.capacity ? h('span',null,'Capacité : ', h('b',null,a.capacity)) : null),
      a.nextAction || a.nextDate ? h('div',{class:'small',style: overdue(a)?'color:var(--bad)':''}, 'Prochaine action : ', a.nextAction||'—', a.nextDate ? ' · '+C.date(a.nextDate) : '') : null,
      a.notes ? h('div',{class:'small',style:'white-space:pre-wrap;color:var(--fg-2)'}, a.notes) : null);

    const prodBox = h('div',{class:'card'}, h('h3',null,`Produits (${products.length})`),
      products.length ? h('div',{style:'display:flex;flex-direction:column;gap:6px'}, products.map(p=>h('button',{class:'btn ghost',style:'justify-content:space-between;width:100%;text-align:left',onclick:()=>C.openForm('products',p)},
        h('span',{style:'overflow:hidden;text-overflow:ellipsis'},p.name||'Sans nom'), h('span',{class:'row',style:'gap:6px'}, h('span',{class:'num small'},C.eur(C.num(p.salePrice))), C.pill('products',p.status)))))
      : h('div',{class:'muted small'},'Aucun produit lié à cet artisan.'));

    const ordBox = h('div',{class:'card'}, h('h3',null,`Commandes liées (${orders.length})`),
      h('div',{class:'small',style:'margin-bottom:8px'}, 'Délai moyen constaté (commande → expédition) : ', h('b',{class:'num'}, avgDelay==null ? '—' : avgDelay.toFixed(1).replace('.',',')+' j'), delays.length ? h('span',{class:'muted'},` sur ${delays.length} expédition(s)`) : null),
      orders.length ? h('div',{style:'display:flex;flex-direction:column;gap:4px'}, orders.slice(0,12).map(o=>h('div',{class:'row between small'},
        h('span',{class:'mono'},o.ref||'—'), h('span',{class:'muted'},C.date(o.date)), C.pill('orders',o.status), h('span',{class:'num'},C.eur(C.num(o.price)*(C.num(o.qty)||1))))),
        orders.length>12 ? h('div',{class:'muted small'},`… et ${orders.length-12} autres`) : null)
      : h('div',{class:'muted small'},'Aucune commande pour ces produits.'));

    const noteIn = h('textarea',{placeholder:'Ex. Appel : intéressé, rappeler jeudi avec une proposition chiffrée.'});
    const addNote = h('button',{class:'btn primary sm',onclick:async()=>{
      const text = noteIn.value.trim(); if (!text){ C.toast('Écris la note avant de l’ajouter'); return; }
      addNote.disabled = true;
      const history = (a.history||[]).concat([{at:new Date().toISOString(), text}]);
      try {
        await C.patch('artisans', a.id, {history});
        C.log(`Échange avec ${a.name} : ${text.slice(0,80)}`, 'artisans');
        C.toast('Note ajoutée');
        openArtisan(Object.assign({}, C.find('artisans',a.id)||a, {history}));
      } catch(e){ addNote.disabled = false; }
    }},"Ajouter une note d'échange");
    const hist = (a.history||[]).slice().sort((x,y)=>String(y.at||'').localeCompare(String(x.at||'')));
    const histBox = h('div',{class:'card'}, h('h3',null,'Historique des échanges'),
      h('div',{class:'field'}, h('label',null,"Ajouter une note d'échange"), noteIn), h('div',{class:'row',style:'margin:8px 0 12px'}, addNote),
      hist.length ? h('div',{style:'display:flex;flex-direction:column;gap:8px'}, hist.map(e=>h('div',{style:'border-left:2px solid var(--line-2);padding-left:10px'},
        h('div',{class:'muted small'}, C.dateTime(e.at)), h('div',{style:'white-space:pre-wrap'}, e.text||''))))
      : h('div',{class:'muted small'},'Aucun échange noté pour l’instant.'));

    const script = pitch(a);
    const scriptBox = h('div',{class:'card'}, h('div',{class:'row between',style:'margin-bottom:8px'}, h('h3',{style:'margin:0'},"Script d'appel"), h('button',{class:'btn sm',onclick:()=>copy(script)},'Copier le script')),
      h('div',{style:'white-space:pre-wrap;background:var(--surface-2);border-radius:8px;padding:10px 12px;font-size:13.5px;user-select:text'}, script));

    C.openDrawer(a.name||'Artisan', [coord, scriptBox, histBox, prodBox, ordBox],
      [h('button',{class:'btn primary',onclick:()=>C.openForm('artisans', C.find('artisans',a.id)||a)},'Modifier'), h('button',{class:'btn',onclick:C.closeDrawer},'Fermer')]);
  }

  function card(a){
    const i = stageIdx(stageOf(a));
    const late = overdue(a);
    return h('div',{class:'card',style:'padding:10px 12px;cursor:pointer;display:flex;flex-direction:column;gap:4px',onclick:()=>openArtisan(a)},
      h('b',null, a.name||'Sans nom'),
      a.company ? h('div',{class:'small'}, a.company) : null,
      h('div',{class:'muted small'}, [a.specialty, a.city].filter(Boolean).join(' · ') || '—'),
      a.nextAction || a.nextDate ? h('div',{class:'small',style:late?'color:var(--bad);font-weight:600':'color:var(--fg-2)'}, '→ ', a.nextAction||'Action', a.nextDate ? ' · '+C.date(a.nextDate) : '', late ? ' (en retard)' : '') : null,
      h('div',{class:'row between',style:'margin-top:4px'},
        h('span',{class:'small'}, a.discount!==''&&a.discount!=null ? h('span',{class:'pill brass'},'Remise '+a.discount+' %') : h('span',{class:'muted'},'Remise —')),
        h('span',{class:'row',style:'gap:4px'},
          h('button',{class:'btn sm',title:'Étape précédente','aria-label':'Étape précédente',disabled:i===0,onclick:e=>{e.stopPropagation(); moveStage(a,-1);}},'←'),
          h('button',{class:'btn sm',title:'Étape suivante','aria-label':'Étape suivante',disabled:i===STAGES.length-1,onclick:e=>{e.stopPropagation(); moveStage(a,1);}},'→'))));
  }

  function bar(label, n, target){
    const t = C.num(target)||0, r = t ? Math.min(1, n/t) : 0;
    return h('div',{class:'card'},
      h('div',{class:'row between'}, h('span',{class:'eyebrow'},label), h('span',{class:'num small'}, h('b',null,String(n)), ' / '+(t||'—'))),
      h('div',{style:'height:8px;border-radius:999px;background:var(--surface-2);overflow:hidden;margin-top:8px'},
        h('div',{style:`height:100%;width:${Math.round(r*100)}%;background:${r>=1?'var(--good)':'var(--accent)'}`})));
  }

  const COLS = [
    {t:'Nom', v:a=>h('b',null,a.name||'—'), csv:a=>a.name},
    {t:'Atelier', v:a=>a.company||'—', csv:a=>a.company},
    {t:'Spécialité', v:a=>a.specialty||'—', csv:a=>a.specialty},
    {t:'Ville', v:a=>a.city||'—', csv:a=>a.city},
    {t:'Étape', v:a=>C.pill('artisans',stageOf(a)), csv:a=>C.label(STAGES,stageOf(a))},
    {t:'Prochaine action', v:a=>h('span',{style:overdue(a)?'color:var(--bad)':''}, (a.nextAction||'—')+(a.nextDate?' · '+C.date(a.nextDate):'')), csv:a=>[a.nextAction,a.nextDate].filter(Boolean).join(' — ')},
    {t:'Remise', r:true, v:a=>a.discount!==''&&a.discount!=null?a.discount+' %':'—', csv:a=>a.discount},
    {t:'Produits', r:true, v:a=>String(C.list('products').filter(p=>p.artisanId===a.id).length), csv:a=>C.list('products').filter(p=>p.artisanId===a.id).length}
  ];
  const CSV_EXTRA = [{t:'Région',csv:a=>a.region},{t:'E-mail',csv:a=>a.email},{t:'Téléphone',csv:a=>a.phone},{t:'Site',csv:a=>a.website},{t:'Délai (j)',csv:a=>a.delayDays},{t:'Notes',csv:a=>a.notes}];

  C.register('artisans', { render(root){
    const all = C.list('artisans');
    const q = C.query();
    const rows = all.filter(a=>C.match(a,q));
    const s = C.settings(), tg = s.targets||{};

    // En-tête
    const search = h('input',{type:'search',placeholder:'Rechercher (nom, ville, spécialité…)',value:q,'aria-label':'Recherche globale',
      style:'background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:6px 10px;min-width:0;width:min(260px,100%)',
      onfocus:()=>{ui.searchFocus=true;}, onblur:e=>{ if (e.target.isConnected) ui.searchFocus=false; },
      oninput:e=>{ ui.searchFocus=true; const g=document.getElementById('q'); if (g){ g.value=e.target.value; g.dispatchEvent(new Event('input')); } }});
    const toggle = h('div',{class:'row',style:'gap:0'},
      h('button',{class:'btn sm'+(ui.view==='pipeline'?' primary':''),'aria-pressed':String(ui.view==='pipeline'),onclick:()=>{ui.view='pipeline'; C.rerender();}},'Pipeline'),
      h('button',{class:'btn sm'+(ui.view==='table'?' primary':''),'aria-pressed':String(ui.view==='table'),onclick:()=>{ui.view='table'; C.rerender();}},'Tableau'));
    root.append(h('div',{class:'row between'},
      h('div',{class:'row'}, h('button',{class:'btn primary',onclick:()=>C.openForm('artisans',null,{defaults:{stage:'a_contacter'}})},'Nouvel artisan'),
        h('button',{class:'btn',onclick:()=>C.exportCSV('artisans', rows, COLS.concat(CSV_EXTRA)),disabled:!rows.length},'Exporter CSV')),
      h('div',{class:'row'}, toggle, search)));
    if (ui.searchFocus){ search.focus(); try{ search.setSelectionRange(search.value.length, search.value.length); }catch(e){} }

    // Objectifs
    const contacted = all.filter(a=>stageOf(a)!=='a_contacter').length;
    const talks = all.filter(a=>['discussion','signe'].includes(stageOf(a))).length;
    const signed = all.filter(a=>stageOf(a)==='signe').length;
    root.append(h('div',{class:'grid g3'}, bar('Contactés', contacted, tg.contacted), bar('En discussion', talks, tg.talks), bar('Signés', signed, tg.signed)));

    if (!all.length){
      const e = C.empty('Aucun artisan pour l’instant', 'Ajoute les ateliers que tu veux démarcher : ils apparaîtront dans le pipeline, de « À contacter » à « Signé ».', 'Nouvel artisan', ()=>C.openForm('artisans',null,{defaults:{stage:'a_contacter'}}));
      e.append(h('button',{class:'btn ghost sm',onclick:()=>C.setDemo(true)},'Voir avec des exemples'));
      root.append(e); return;
    }
    if (!rows.length){ root.append(C.empty('Aucun résultat', `Aucun artisan ne correspond à « ${q} ».`)); return; }

    if (ui.view==='table'){
      root.append(C.table(rows, COLS, openArtisan));
      return;
    }

    const stacked = narrow();
    const board = h('div',{style: stacked ? 'display:flex;flex-direction:column;gap:14px' : 'display:flex;gap:12px;overflow-x:auto;padding-bottom:6px;align-items:flex-start'});
    STAGES.forEach(([k,l,tone])=>{
      const items = rows.filter(a=>stageOf(a)===k);
      board.append(h('div',{style:(stacked?'':'flex:1 0 220px;min-width:220px;')+'background:var(--surface-2);border:1px solid var(--line);border-radius:var(--r);padding:10px;display:flex;flex-direction:column;gap:8px'},
        h('div',{class:'row between'}, h('span',{class:'pill '+tone},l), h('span',{class:'num small muted'},String(items.length))),
        items.length ? items.map(card) : h('div',{class:'muted small',style:'padding:6px 2px'},'Aucun artisan')));
    });
    root.append(board);
  }});
})();

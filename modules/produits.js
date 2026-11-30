(function(){
  'use strict';
  const C = window.C, h = C.h;
  const ui = { view:'cartes', status:'', category:'' };

  /* ---------- Aides ---------- */
  const initials = name => {
    const w = String(name||'').replace(/^Exemple\s*\u00b7\s*/,'').split(/\s+/).filter(x=>/[A-Za-z\u00c0-\u00ff0-9]/.test(x));
    return ((w[0]||'?')[0] + ((w[1]||'')[0]||'')).toUpperCase();
  };
  const artisanOf = p => C.find('artisans', p.artisanId);
  const listingsOf = p => C.list('listings').filter(l => l.productId === p.id);
  const hasPrice = p => C.num(p.salePrice) > 0;
  const marginTone = m => {
    const t = C.num(C.settings().targetMargin);
    return m*100 >= t ? 'good' : m*100 >= t-5 ? 'warn' : 'bad';
  };
  const scoreTone = s => s >= 80 ? 'good' : s >= 50 ? 'warn' : 'bad';
  const marginCell = p => {
    if (!hasPrice(p)) return h('span',{class:'muted'},'—');
    const m = C.calc.product(p).margin;
    return h('span',{class:'num',style:`color:var(--${marginTone(m)});font-weight:600`}, C.pct(m));
  };
  const gauge = s => h('div',{class:'row',style:'gap:8px;flex-wrap:nowrap'},
    h('div',{style:'flex:1;height:6px;border-radius:999px;background:var(--surface-2);overflow:hidden;min-width:50px',title:'Score de sélection'},
      h('div',{style:`height:100%;width:${s}%;background:var(--${scoreTone(s)})`})),
    h('span',{class:'small num',style:`color:var(--${scoreTone(s)});font-weight:600`}, s+' / 100'));
  const tooExpensive = p => C.num(p.publicPrice) > 0 && C.num(p.salePrice) > C.num(p.publicPrice);

  const newProduct = () => C.openForm('products', null, {defaults:{status:'idee', platform:'ebay_fr', fragile:'non', intl:'a_verifier'}, onSaved:id=>openDetail(id)});
  const newListing = p => C.openForm('listings', null, {defaults:{productId:p.id, platform:p.platform||'ebay_fr', price:p.salePrice, status:'brouillon', lang:'fr'}});

  const COLS = [
    {t:'Produit', v:p=>h('b',null,p.name||'—'), csv:p=>p.name||''},
    {t:'Artisan', v:p=>(artisanOf(p)||{}).name||'—', csv:p=>(artisanOf(p)||{}).name||''},
    {t:'Catégorie', v:p=>p.category||'—', csv:p=>p.category||''},
    {t:'Statut', v:p=>C.pill('products',p.status), csv:p=>C.label(C.STATUS.products,p.status)},
    {t:'Prix public', r:1, v:p=>C.eur(C.num(p.publicPrice)||null), csv:p=>p.publicPrice??''},
    {t:'Prix de vente', r:1, v:p=>C.eur(C.num(p.salePrice)||null), csv:p=>p.salePrice??''},
    {t:'Achat', r:1, v:p=>C.eur(C.num(p.buyPrice)||null), csv:p=>p.buyPrice??''},
    {t:'Marge', r:1, v:marginCell, csv:p=>hasPrice(p)?(C.calc.product(p).margin*100).toFixed(1).replace('.',','):''},
    {t:'Résultat estimé', r:1, v:p=>hasPrice(p)?C.eur(C.calc.product(p).net):'—', csv:p=>hasPrice(p)?C.calc.product(p).net.toFixed(2).replace('.',','):''},
    {t:'Score', r:1, v:p=>String(C.calc.score(p)), csv:p=>C.calc.score(p)},
    {t:'Annonces', r:1, v:p=>String(listingsOf(p).length), csv:p=>listingsOf(p).length}
  ];

  /* ---------- Tiroir détail ---------- */
  function openDetail(id){
    const p = C.find('products', id);
    if (!p) return;
    const a = artisanOf(p), b = C.calc.product(p), s = C.calc.score(p), ls = listingsOf(p);
    const nodes = [];

    nodes.push(h('div',{class:'row between'},
      h('div',{class:'row'}, C.pill('products',p.status), p.category ? h('span',{class:'muted small'},p.category) : null),
      h('span',{class:'small muted'}, a ? 'Artisan : '+a.name : 'Artisan non renseigné')));

    if (tooExpensive(p)) nodes.push(h('div',{class:'banner warn'}, h('div',null,
      h('b',null,"Plus cher que chez l'artisan : risque de non-vente. "),
      `Notre prix ${C.eur(C.num(p.salePrice))} dépasse le prix public ${C.eur(C.num(p.publicPrice))}.`)));

    // Critères
    nodes.push(h('div',{class:'card'},
      h('div',{class:'row between',style:'margin-bottom:8px'}, h('h3',{style:'margin:0'},'Critères de sélection'), h('div',{style:'width:160px'}, gauge(s))),
      h('div',{class:'grid',style:'gap:6px'}, C.calc.checks(p).map(c => h('div',{class:'row between',style:'flex-wrap:nowrap;gap:8px'},
        h('span',{class:'row',style:'gap:8px;flex-wrap:nowrap'},
          h('b',{style:`color:var(--${c.ok?'good':'bad'});width:14px;text-align:center`, 'aria-label':c.ok?'OK':'Non'}, c.ok?'✓':'✗'),
          h('span',null,c.label)),
        h('span',{class:'small muted num',style:'text-align:right'}, c.value))))));

    // Décomposition de marge
    const line = (label, v, strong, tone) => h('div',{class:'row between',style:strong?'border-top:1px solid var(--line);padding-top:6px;font-weight:600':''},
      h('span',null,label), h('span',{class:'num',style:tone?`color:var(--${tone})`:''}, v));
    nodes.push(h('div',{class:'card'},
      h('h3',null,'Décomposition de marge (par unité)'),
      hasPrice(p) ? h('div',{class:'grid',style:'gap:4px'},
        line("Chiffre d'affaires (prix de vente)", C.eur(b.price)),
        line("Achat artisan", '− '+C.eur(b.buy)),
        line('Livraison', '− '+C.eur(b.ship)),
        line('Commission '+C.label(C.PLATFORMS, p.platform||'ebay_fr'), '− '+C.eur(b.fee)),
        line('Cotisations', '− '+C.eur(b.cot)),
        line('Promotions', '− '+C.eur(b.promo)),
        line('Provision retours', '− '+C.eur(b.ret)),
        line('Résultat estimé', C.eur(b.net), true, b.net>=0?'good':'bad'),
        line('Marge', C.pct(b.margin), true, marginTone(b.margin)),
        h('div',{class:'small muted'}, 'Cible : '+C.settings().targetMargin+' %'))
      : h('p',{class:'muted small',style:'margin:0'},'Renseigne le prix de vente pour calculer la marge.')));

    // Annonces liées
    nodes.push(h('div',{class:'card'},
      h('div',{class:'row between',style:'margin-bottom:8px'}, h('h3',{style:'margin:0'},`Annonces liées (${ls.length})`),
        h('button',{class:'btn sm',onclick:()=>{ C.closeDrawer(); C.go('annonces'); }},'Voir les annonces')),
      ls.length ? h('div',{class:'grid',style:'gap:6px'}, ls.map(l => h('button',{class:'btn ghost',style:'justify-content:space-between;width:100%;white-space:normal;text-align:left',onclick:()=>{ C.closeDrawer(); C.go('annonces'); }},
        h('span',null, C.label(C.PLATFORMS,l.platform), ' · ', h('span',{class:'muted'}, l.title||'Sans titre')),
        C.pill('listings',l.status))))
      : h('p',{class:'muted small',style:'margin:0'},'Aucune annonce pour ce produit.')));

    // Photos
    const photos = Array.isArray(p.photos) ? p.photos : [];
    const canUpload = !!C.caps.assets;
    const status = h('span',{class:'small muted'});
    const file = h('input',{type:'file',accept:'image/*',multiple:true,style:'display:none',onchange:async e=>{
      const files = Array.from(e.target.files||[]); if (!files.length) return;
      upBtn.disabled = true; status.textContent = 'Envoi en cours…';
      try {
        const ups = await C.uploadPhotos(files);
        if (ups.length){
          const cur = (C.find('products',id)||{}).photos;
          await C.patch('products', id, {photos:[...(Array.isArray(cur)?cur:[]), ...ups]});
          C.toast(ups.length+' photo(s) ajoutée(s)');
          openDetail(id);
          return;
        }
        status.textContent = '';
      } catch(err){ status.textContent = "L'enregistrement a échoué."; }
      upBtn.disabled = false;
    }});
    const upBtn = h('button',{class:'btn sm',disabled:!canUpload,onclick:()=>file.click()},'Ajouter des photos');
    nodes.push(h('div',{class:'card'},
      h('div',{class:'row between',style:'margin-bottom:8px'}, h('h3',{style:'margin:0'},`Photos produit (${photos.length})`), h('div',{class:'row'}, status, upBtn, file)),
      !canUpload ? h('p',{class:'small muted',style:'margin:0 0 8px'},"Le stockage de photos n'est pas disponible ici.") : null,
      photos.length ? h('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px'},
        photos.map((ph,i) => h('div',{style:'position:relative'},
          h('img',{src:ph.url,alt:ph.name||('Photo '+(i+1)),loading:'lazy',style:'width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:var(--surface-2)'}),
          i===0 ? h('span',{class:'pill accent',style:'position:absolute;left:4px;top:4px'},'Principale') : null)))
      : h('p',{class:'muted small',style:'margin:0'},'Aucune photo.')));

    if (p.demand) nodes.push(h('div',{class:'card'}, h('h3',null,'Demande observée'), h('p',{class:'small',style:'margin:0;white-space:pre-wrap'},p.demand)));
    if (p.notes) nodes.push(h('div',{class:'card'}, h('h3',null,'Notes'), h('p',{class:'small',style:'margin:0;white-space:pre-wrap'},p.notes)));

    C.openDrawer(p.name||'Produit', nodes, [
      h('button',{class:'btn primary',onclick:()=>newListing(p)},'Créer une annonce'),
      h('button',{class:'btn',onclick:()=>C.openForm('products', p, {onSaved:()=>openDetail(id)})},'Modifier'),
      h('div',{style:'flex:1'}),
      h('button',{class:'btn',onclick:C.closeDrawer},'Fermer')
    ]);
  }

  /* ---------- Carte ---------- */
  function card(p){
    const a = artisanOf(p), s = C.calc.score(p), n = listingsOf(p).length;
    const photo = Array.isArray(p.photos) && p.photos[0] && p.photos[0].url;
    const visual = photo
      ? h('img',{src:photo,alt:p.name||'Photo produit',loading:'lazy',style:'width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;background:var(--surface-2);display:block'})
      : h('div',{'aria-hidden':'true',style:'width:100%;aspect-ratio:4/3;border-radius:8px;background:var(--surface-2);display:grid;place-items:center;font-family:var(--f-display);font-weight:800;font-size:28px;color:var(--fg-3)'}, initials(p.name));
    const stat = (label, val) => h('div',null, h('div',{class:'eyebrow'},label), h('div',{class:'num',style:'font-weight:600'},val));
    return h('div',{class:'card',role:'button',tabindex:'0',style:'cursor:pointer;display:flex;flex-direction:column;gap:10px;padding:12px',
      onclick:()=>openDetail(p.id), onkeydown:e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); openDetail(p.id); } }},
      visual,
      h('div',{class:'row between',style:'align-items:flex-start;flex-wrap:nowrap'},
        h('div',{style:'min-width:0'}, h('b',{style:'display:block'}, p.name||'Sans nom'), h('span',{class:'small muted'}, a ? a.name : 'Artisan non renseigné')),
        C.pill('products',p.status)),
      tooExpensive(p) ? h('div',{class:'small',style:'color:var(--bad);font-weight:600'},"Plus cher que chez l'artisan") : null,
      h('div',{style:'display:grid;grid-template-columns:repeat(3,1fr);gap:6px'},
        stat('Vente', C.eur(C.num(p.salePrice)||null)), stat('Achat', C.eur(C.num(p.buyPrice)||null)), h('div',null, h('div',{class:'eyebrow'},'Marge'), marginCell(p))),
      gauge(s),
      h('div',{class:'small muted'}, n ? `${n} annonce${n>1?'s':''} liée${n>1?'s':''}` : 'Aucune annonce'));
  }

  /* ---------- Rendu ---------- */
  C.register('produits', { render(root){
    const all = C.list('products');
    const q = C.query();

    if (!all.length){
      root.append(C.empty('Aucun produit pour le moment', "Ajoute un premier produit d'artisan pour vérifier sa marge et préparer ses annonces.", 'Nouveau produit', newProduct));
      root.append(h('div',{class:'row',style:'justify-content:center'}, h('button',{class:'btn ghost sm',onclick:()=>C.setDemo(true)},'Voir avec des exemples')));
      return;
    }

    // Bandeau de synthèse
    const published = all.filter(p => p.status==='publie' && hasPrice(p));
    const avg = published.length ? published.reduce((t,p)=>t+C.calc.product(p).margin,0)/published.length : null;
    root.append(h('div',{class:'banner'},
      h('div',{class:'row',style:'flex:1'},
        h('b',null, all.length+' produit'+(all.length>1?'s':'')),
        C.STATUS.products.map(([k,l,tone]) => { const n = all.filter(p=>p.status===k).length; return n ? h('span',{class:'pill '+tone}, l+' · '+n) : null; })),
      h('div',{class:'small'}, 'Marge moyenne publiés : ',
        avg==null ? h('span',{class:'muted'},'—') : h('b',{class:'num',style:`color:var(--${marginTone(avg)})`}, C.pct(avg)))));

    // Filtres
    const cats = [...new Set(all.map(p=>(p.category||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
    if (ui.category && !cats.includes(ui.category)) ui.category = '';
    const rows = all.filter(p =>
      (!ui.status || p.status===ui.status) &&
      (!ui.category || (p.category||'').trim()===ui.category) &&
      (!q || C.match(p,q) || C.match(artisanOf(p)||{}, q)));

    const toggle = h('div',{class:'row',style:'gap:0',role:'group','aria-label':"Mode d'affichage"},
      ['cartes','tableau'].map((v,i) => h('button',{class:'btn sm'+(ui.view===v?' primary':''),'aria-pressed':String(ui.view===v),
        style:i===0?'border-radius:8px 0 0 8px':'border-radius:0 8px 8px 0;margin-left:-1px',
        onclick:()=>{ ui.view=v; C.rerender(); }}, v==='cartes'?'Cartes':'Tableau')));

    const actions = [
      h('button',{class:'btn',onclick:()=>C.exportCSV('produits', rows, COLS)},'Exporter CSV'),
      h('button',{class:'btn primary',onclick:newProduct},'Nouveau produit')
    ];
    const bar = h('div',{class:'row between',style:'margin-bottom:12px'},
      h('div',{class:'row'},
        C.filterBar(ui, [{k:'status',label:'Tous les statuts',options:C.STATUS.products.map(x=>[x[0],x[1]])},
                         {k:'category',label:'Toutes catégories',options:cats.map(c=>[c,c])}]),
        h('span',{class:'small muted'}, rows.length+' affiché'+(rows.length>1?'s':''))),
      toggle);

    let body;
    if (!rows.length){
      body = C.empty('Aucun produit ne correspond', q ? `Rien pour « ${q} » avec ces filtres.` : 'Change les filtres pour voir plus de produits.',
        (ui.status||ui.category) ? 'Effacer les filtres' : null, ()=>{ ui.status=''; ui.category=''; C.rerender(); });
    } else if (ui.view==='tableau'){
      body = C.table(rows, COLS, p=>openDetail(p.id));
    } else {
      body = h('div',{class:'grid g3'}, rows.map(card));
    }
    root.append(C.section('Catalogue produits', actions, bar, body));
  }});
})();

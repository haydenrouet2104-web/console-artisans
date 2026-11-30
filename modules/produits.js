(function(){
  'use strict';
  const C = window.C, h = C.h;
  const ui = { view:'cartes', status:'', category:'' };

  /* ---------- Aides ---------- */
  const artisanOf = p => C.find('artisans', p.artisanId);
  const listingsOf = p => C.list('listings').filter(l => l.productId === p.id);
  const hasPrice = p => C.num(p.salePrice) > 0 && p.buyPrice!=='' && p.buyPrice!=null;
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

  const newProduct = () => C.openForm('products', null, {defaults:{status:'idee', platform:'ebay_fr', fragile:'non', intl:'a_verifier'}, onSaved:id=>C.go('produits',id)});
  const newListing = p => C.modules.annonces?.newFor?.(p);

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
      a ? C.link(a.name,'artisans',a.id,'btn sm ghost') : h('span',{class:'small muted'},'Artisan non renseigné')));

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
      ls.length ? h('div',{class:'grid',style:'gap:6px'}, ls.map(l => C.link([h('span',null, C.label(C.PLATFORMS,l.platform), ' · ', h('span',{class:'muted'}, l.title||'Sans titre')),C.pill('listings',l.status)],'annonces',l.id,'btn ghost')))
      : h('p',{class:'muted small',style:'margin:0'},'Aucune annonce pour ce produit.')));

    // Photos
    const photos = Array.isArray(p.photos) ? p.photos : [];
    const canUpload = !C.isDemo() && !!C.caps.assets;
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

  function card(p){
    const a=artisanOf(p), n=listingsOf(p).length, score=C.calc.score(p);
    const photo=Array.isArray(p.photos)&&p.photos[0]?.url;
    const pair=(label,value)=>h('div',null,h('small',null,label),h('strong',null,value));
    return h('article',{class:'catalog-item'},
      h('div',{class:'catalog-item-header'},photo?h('img',{src:photo,alt:'',loading:'lazy'}):C.icon('box'),
        h('span',null,p.category||'Sans catégorie'),C.pill('products',p.status)),
      h('div',{class:'catalog-item-body'},h('div',null,C.link(p.name||'Référence sans nom','produits',p.id),
        h('p',{class:'small muted'},a?.name||'Artisan à renseigner')),
        h('div',{class:'catalog-stats'},
          pair('Vente',C.eur(C.num(p.salePrice)||null)),pair('Marge',marginCell(p)),pair('Annonces',n)),
        h('div',{class:'status-line'},tooExpensive(p)?h('span',{class:'pill bad'},'Prix public dépassé'):h('span',null,'Score de sélection'),h('b',null,score+' / 100')),
        h('div',{class:'progress','aria-hidden':'true'},h('span',{style:'width:'+score+'%'}))));
  }

  C.register('produits',{
    openRecord:openDetail,
    render(root){
      const all=C.list('products');
      if(!all.length){
        root.append(C.empty('Le catalogue est vide','Ajoutez une référence, renseignez ses prix et contrôlez ses critères avant de préparer sa mise en vente.','Nouvelle référence',newProduct));
        return;
      }
      const q=C.query();
      const categories=[...new Set(all.map(p=>p.category?.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
      const base=all.filter(p=>(!ui.category||p.category?.trim()===ui.category)&&(!q||C.match(p,q)||C.match(artisanOf(p)||{},q)));
      const rows=base.filter(p=>!ui.status||p.status===ui.status);
      const valid=C.STATUS.products.map(([key,label])=>[key,label,base.filter(p=>p.status===key).length]);
      const filter=C.segment([['','Toutes',base.length],...valid],ui.status,key=>{ui.status=key;C.rerender();},'Étapes des références');
      const toggle=C.segment([['cartes','Fiches'],['tableau','Tableau']],ui.view,key=>{ui.view=key;C.rerender();},'Mode d’affichage du catalogue');
      root.append(h('div',{class:'toolbar'},h('div',{class:'row'},C.scopeSearch('Rechercher une référence','Produit, catégorie, artisan…'),
        C.filterBar(ui,[{k:'category',label:'Toutes catégories',options:categories.map(c=>[c,c])}])),h('div',{class:'row'},
        C.button('Exporter CSV',()=>C.exportCSV('produits',rows,COLS),{icon:'download',disabled:!rows.length}),
        C.button('Nouvelle référence',newProduct,{kind:'primary',icon:'plus'}))));
      const body=rows.length
        ? ui.view==='tableau'?h('div',{class:'panel-pad'},C.table(rows,COLS,p=>C.go('produits',p.id)))
          :h('div',{class:'catalog-grid'},rows.map(card))
        : C.empty('Aucune référence trouvée','Ajustez la recherche ou changez les filtres.','Réinitialiser les filtres',()=>{
          ui.status='';ui.category='';document.getElementById('q').value='';C.rerender();
        });
      root.append(C.panel('Références artisanales',rows.length+' affichée'+(rows.length===1?'':'s'),toggle,
        h('div',{class:'toolbar inset'},filter),body));
    }
  });
})();

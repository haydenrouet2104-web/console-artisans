(function(){
  'use strict';
  const C = window.C, h = C.h;
  const ui = { platform:'', status:'' };
  const LANGS = [['fr','Français'],['en','Anglais'],['de','Allemand']];
  const MATRIX_STATUS = ['valide','publie','pause'];

  /* ---------- Aides ---------- */
  const productOf = l => C.find('products', l.productId);
  const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const gap = l => {
    const p = productOf(l) || {}, pub = C.num(p.publicPrice), pr = C.num(l.price);
    return (pub > 0 && pr > 0) ? pr - pub : null;
  };
  const gapCell = l => {
    const g = gap(l);
    if (g == null) return h('span',{class:'muted'},'—');
    const tone = g > 0.005 ? 'bad' : g < -0.005 ? 'warn' : 'good';
    const txt = Math.abs(g) < 0.005 ? '= prix public' : (g > 0 ? '+' : '−') + C.eur(Math.abs(g));
    return h('span',{class:'num',style:`color:var(--${tone});font-weight:600`,title:g>0?"Plus cher que chez l'artisan":''}, txt);
  };
  const safeUrl = u => /^https:\/\//.test(String(u||'').trim()) ? String(u).trim() : null;

  /* ---------- Copie presse-papiers ---------- */
  function copyText(text, host){
    const fallback = () => {
      const ta = h('textarea',{readonly:true,style:'width:100%;min-height:90px;font-size:12px','aria-label':'Texte à copier'});
      ta.value = text;
      host.textContent = '';
      host.append(h('div',{class:'small muted'},'Copie automatique impossible : le texte est sélectionné, fais Cmd+C ou Ctrl+C.'), ta);
      ta.focus(); ta.select();
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(()=>C.toast('Titre + description copiés'), fallback);
      } else fallback();
    } catch(e){ fallback(); }
  }

  /* ---------- Bloc « Rédiger avec Claude » ---------- */
  function buildPrompt(p, a, lang, platform, price){
    const langName = C.label(LANGS, lang);
    const nr = 'non renseigné';
    const facts = [
      'Nom du produit : ' + (p.name || nr),
      'Catégorie : ' + (p.category || nr),
      'Poids emballé : ' + (C.num(p.weightG) ? C.num(p.weightG) + ' g' : nr),
      'Preuve de fabrication française : ' + ((p.mfProof||'').trim() || nr),
      "Ville de l'artisan : " + ((a && a.city) || nr),
      'Notes produit : ' + ((p.notes||'').trim() || nr),
      'Prix de vente : ' + (C.num(price) ? C.eur(C.num(price)) : nr)
    ].join('\n');
    return [
      `Rédige une annonce marketplace en ${langName} pour la plateforme ${C.label(C.PLATFORMS, platform)}.`,
      "Le produit est fabriqué par un artisan français et expédié directement par son atelier.",
      '',
      'Données réelles du produit (les seules que tu peux utiliser) :',
      facts,
      '',
      'Règles :',
      "- N'invente aucune caractéristique ; si une information manque, écris [À COMPLÉTER : …] en précisant l'information attendue.",
      '- Titre : 80 caractères maximum, mots-clés importants en tête.',
      '- Description : paragraphes courts, avec dans cet ordre caractéristiques, fabrication, entretien, livraison.',
      '- Mots-clés : entre 8 et 12, pertinents pour la recherche sur la plateforme.',
      `- Tout le texte en ${langName}.`,
      '',
      'Réponds uniquement avec un objet JSON de la forme :',
      '{"title": "…", "description": "…", "keywords": ["…", "…"]}'
    ].join('\n');
  }

  function aiBlock(initLang){
    const unavailable = () => h('p',{class:'small muted',style:'margin:0'},'IA indisponible ici.');
    if (C.isDemo() || !C.caps.sample) return unavailable();

    const wrap = h('div',{class:'card',style:'display:flex;flex-direction:column;gap:10px'});
    const langSel = h('select',{id:'ai_lang'}, LANGS.map(([v,l])=>h('option',{value:v},l)));
    langSel.value = initLang || 'fr';
    const state = h('div',{class:'small muted','aria-live':'polite'});
    const out = h('div',{style:'display:flex;flex-direction:column;gap:10px'});

    const go = h('button',{class:'btn primary sm',onclick:async()=>{
      const p = C.find('products', val('fld_productId'));
      if (!p){ state.textContent = "Choisis d'abord le produit dans le formulaire."; return; }
      const a = C.find('artisans', p.artisanId);
      const lang = langSel.value || 'fr';
      const platform = val('fld_platform') || p.platform || 'ebay_fr';
      const price = val('fld_price') || p.salePrice;
      go.disabled = true; state.textContent = 'Claude rédige…'; out.textContent = '';
      try {
        const r = await C.caps.sample.json(buildPrompt(p, a, lang, platform, price));
        if (!r || typeof r !== 'object') throw new Error('Réponse vide');
        state.textContent = 'Brouillon prêt : relis et corrige avant d’insérer.';
        showResult(r);
      } catch(e){
        if (e && e.code === 'not_granted'){ wrap.replaceWith(unavailable()); return; }
        state.textContent = 'La rédaction a échoué. Réessaie.';
      }
      go.disabled = false;
    }},'Rédiger');

    function showResult(r){
      const kw = Array.isArray(r.keywords) ? r.keywords.join(', ') : String(r.keywords||'');
      const tIn = h('input',{type:'text',id:'ai_title'}); tIn.value = String(r.title||'');
      const count = h('span',{class:'hint num'});
      const upd = () => { const n = tIn.value.length; count.textContent = n+' / 80 caractères'; count.style.color = n > 80 ? 'var(--bad)' : ''; count.style.fontWeight = n > 80 ? '600' : ''; };
      tIn.addEventListener('input', upd); upd();
      const dIn = h('textarea',{id:'ai_desc',style:'min-height:160px'}); dIn.value = String(r.description||'');
      const kIn = h('input',{type:'text',id:'ai_kw'}); kIn.value = kw;
      out.append(
        h('div',{class:'field'}, h('label',{for:'ai_title'},'Titre proposé'), tIn, count),
        h('div',{class:'field'}, h('label',{for:'ai_desc'},'Description proposée'), dIn),
        h('div',{class:'field'}, h('label',{for:'ai_kw'},'Mots-clés proposés'), kIn),
        h('div',{class:'row'}, h('button',{class:'btn sm',onclick:()=>{
          const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
          set('fld_title', tIn.value); set('fld_description', dIn.value); set('fld_keywords', kIn.value);
          C.toast('Inséré dans le formulaire : vérifie puis enregistre');
        }},'Insérer dans le formulaire')));
    }

    wrap.append(
      h('div',{class:'row between'}, h('h3',{style:'margin:0'},'Rédiger avec Claude'), h('span',{class:'small muted'},'Basé uniquement sur la fiche produit')),
      h('div',{class:'row'}, h('label',{for:'ai_lang',class:'small'},'Langue'), langSel, go),
      state, out);
    return wrap;
  }

  // Appelé par C.openForm avant l'insertion du formulaire dans la page : on lit rec/defaults, pas le DOM.
  const extraFor = defaults => rec => {
    defaults = defaults || {};
    const copyHost = h('div');
    const p = C.find('products', rec.productId || defaults.productId);
    const info = p && C.num(p.publicPrice) ? h('div',{class:'small muted'}, "Prix public chez l'artisan : ", h('b',{class:'num'},C.eur(C.num(p.publicPrice))), '. Évite un prix affiché supérieur.') : null;
    return h('div',{style:'display:flex;flex-direction:column;gap:12px'},
      info,
      h('div',{class:'row'}, h('button',{class:'btn sm',onclick:()=>{
        const t = val('fld_title').trim(), d = val('fld_description').trim();
        if (!t && !d){ C.toast('Titre et description vides'); return; }
        copyText([t, d].filter(Boolean).join('\n\n'), copyHost);
      }},'Copier titre + description')),
      copyHost,
      aiBlock(rec.lang || defaults.lang));
  };

  const openListing = l => C.openForm('listings', l, {extra:extraFor()});
  const newListing = (p, platform, onSaved) => {
    const defaults = p
      ? {productId:p.id, platform:platform||p.platform||'ebay_fr', price:p.salePrice, status:'brouillon', lang:'fr'}
      : {platform:platform||'ebay_fr', status:'brouillon', lang:'fr'};
    C.openForm('listings', null, {extra:extraFor(defaults), defaults, onSaved});
  };

  /* ---------- Rendu ---------- */
  C.register('annonces', { openRecord(id){const item=C.find('listings',id);if(item)openListing(item);}, newFor:newListing, edit:openListing, render(root){
    const q = C.query();
    const listings = C.list('listings');
    const products = C.list('products');

    if (!listings.length && !products.length){
      root.append(C.empty('Aucune annonce pour le moment', "Ajoute d'abord un produit validé, puis crée ses annonces par plateforme.", 'Aller aux produits', ()=>C.go('produits')));
      root.append(h('div',{class:'row',style:'justify-content:center'}, h('button',{class:'btn ghost sm',onclick:()=>C.setDemo(true)},'Voir avec des exemples')));
      return;
    }

    // Matrice produits × plateformes
    const used = new Set(listings.map(l=>l.platform).filter(Boolean)); used.add('ebay_fr');
    const plats = C.PLATFORMS.filter(([k])=>used.has(k));
    listings.forEach(l => { if (l.platform && !plats.some(x=>x[0]===l.platform)) plats.push([l.platform, l.platform]); });
    const mRows = products.filter(p => MATRIX_STATUS.includes(p.status) && (!q || C.match(p,q)));
    let matrix;
    if (!mRows.length){
      matrix = h('p',{class:'muted small',style:'margin:0'}, q ? `Aucun produit validé, publié ou en pause pour « ${q} ».` : 'Aucun produit validé, publié ou en pause. Valide un produit pour planifier ses annonces.');
    } else {
      const th = (t, extraStyle) => h('th',{style:extraStyle||''}, t);
      const head = h('tr',null, th('Produit','position:sticky;left:0;z-index:1'), plats.map(([,lab])=>th(lab,'text-align:center')));
      const tb = h('tbody');
      mRows.forEach(p => {
        tb.append(h('tr',null,
          h('td',{style:'position:sticky;left:0;background:var(--surface);min-width:160px'}, h('div',null, h('b',null,p.name||'—')), C.pill('products',p.status)),
          plats.map(([k,lab]) => {
            const ls = listings.filter(l=>l.productId===p.id && l.platform===k);
            if (!ls.length) return h('td',{style:'text-align:center'}, h('button',{class:'btn ghost sm',title:'Créer une annonce '+lab,'aria-label':`Créer une annonce ${lab} pour ${p.name||'ce produit'}`,onclick:()=>newListing(p,k)},'+'));
            return h('td',{style:'text-align:center;white-space:nowrap'}, ls.map(l => h('button',{class:'btn ghost sm',style:'padding:2px 4px',title:l.title||'Annonce','aria-label':'Ouvrir l’annonce '+(l.title||lab),onclick:()=>openListing(l)}, C.pill('listings',l.status))));
          })));
      });
      matrix = h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null,head), tb));
    }
    const views=C.segment([['list','Liste des annonces'],['matrix','Couverture par canal']],ui.view||'list',key=>{ui.view=key;C.rerender();},'Vues des annonces');
    const create=C.button('Nouvelle annonce',()=>newListing(null),{kind:'primary',icon:'plus'});
    root.append(h('div',{class:'toolbar'},views,create));
    if(ui.view==='matrix'){
      root.append(C.panel('Couverture par plateforme','Produits validés, publiés ou en pause. Le bouton + crée un brouillon.',null,h('div',{class:'panel-pad'},matrix)));
      return;
    }

    // Liste filtrable
    const rows = listings.filter(l =>
      (!ui.platform || l.platform===ui.platform) &&
      (!ui.status || l.status===ui.status) &&
      (!q || C.match(l,q) || C.match(productOf(l)||{}, q)));
    const platOpts = C.PLATFORMS.filter(([k])=>listings.some(l=>l.platform===k));
    const cols = [
      {t:'Titre', v:l=>h('span',{style:'display:inline-block;max-width:280px;white-space:normal'}, l.title || h('span',{class:'muted'},'Sans titre'))},
      {t:'Produit', v:l=>(productOf(l)||{}).name||'—'},
      {t:'Plateforme', v:l=>C.label(C.PLATFORMS,l.platform)},
      {t:'Langue', v:l=>l.lang ? l.lang.toUpperCase() : '—'},
      {t:'Prix', r:1, v:l=>C.eur(C.num(l.price)||null)},
      {t:'Écart / prix public', r:1, v:gapCell},
      {t:'Lien', v:l=>{ const u=safeUrl(l.url); return u ? h('a',{href:u,onclick:e=>e.stopPropagation()},'Ouvrir ↗') : h('span',{class:'muted'},'—'); }},
      {t:'Statut', v:l=>C.pill('listings',l.status)}
    ];
    const listBody = C.table(rows, cols, openListing) || (listings.length
      ? C.empty('Aucune annonce ne correspond', 'Change les filtres ou la recherche.', (ui.platform||ui.status)?'Effacer les filtres':null, ()=>{ ui.platform=''; ui.status=''; C.rerender(); })
      : C.empty('Aucune annonce', 'Crée une première annonce depuis la matrice ou avec le bouton ci-dessous.', 'Nouvelle annonce', ()=>newListing(null)));
    root.append(C.panel('Annonces par marketplace',rows.length+' résultat(s)',null,
      h('div',{class:'toolbar inset'},C.scopeSearch('Rechercher une annonce','Titre ou référence…'),
        C.filterBar(ui, [{k:'platform',label:'Toutes plateformes',options:platOpts},{k:'status',label:'Tous les statuts',options:C.STATUS.listings.map(x=>[x[0],x[1]])}]),
        h('span',{class:'small muted'}, rows.length+' annonce'+(rows.length>1?'s':''))),
      h('div',{class:'panel-pad'},listBody)));
  }});
})();

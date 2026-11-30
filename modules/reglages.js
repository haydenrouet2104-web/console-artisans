(function(){
  const C = window.C, h = C.h;
  let draft = null, dirty = false;
  const clone = o => JSON.parse(JSON.stringify(o));

  function num(path, label, hint, suffix){
    const get = () => path.reduce((o,k)=>o&&o[k], draft);
    const input = h('input',{type:'number',step:'any',id:'set_'+path.join('_'),value:get()??'',oninput:e=>{
      let o=draft; for (let i=0;i<path.length-1;i++){ o[path[i]]=o[path[i]]||{}; o=o[path[i]]; }
      o[path[path.length-1]] = e.target.value===''?'':C.num(e.target.value); dirty=true; mark(); }});
    return h('div',{class:'field'}, h('label',{for:input.id}, label+(suffix?' ('+suffix+')':'')), input, hint?h('div',{class:'hint'},hint):null);
  }
  function mark(){ const b=document.getElementById('setSave'); if(b){ b.disabled=!dirty; b.textContent=dirty?'Enregistrer les réglages':'Enregistré'; } }

  async function save(){
    const button=document.getElementById('setSave');
    button.disabled=true;
    try{await C.saveSettings(clone(draft));dirty=false;C.toast('Réglages enregistrés');void C.log('Réglages modifiés','decision');}
    catch{C.toast('Enregistrement impossible. Réessayez.');}
    finally{mark();}
  }

  C.register('reglages', { render(root){
    if (!draft || !dirty) draft = clone(C.settings());
    root.append(h('div',{class:'row between'},
      h('p',{class:'muted',style:'margin:0;max-width:70ch'},'Ces taux alimentent tous les calculs de marge. Vérifie-les à chaque changement de statut ou de grille tarifaire.'),
      h('div',{class:'row'},
        h('button',{class:'btn',onclick:()=>{ draft=clone(C.DEFAULT_SETTINGS); dirty=true; C.rerender(); mark(); }},'Valeurs par défaut'),
        h('button',{class:'btn primary',id:'setSave',disabled:!dirty,onclick:save}, dirty?'Enregistrer les réglages':'Enregistré'))));

    root.append(C.section('Coûts sur chaque vente', null, h('div',{class:'grid g3'},
      num(['cotisations'],'Cotisations sociales','Micro-entreprise vente de marchandises : 12,3 % (à vérifier). En SAS, remplace par ton taux réel.','% du CA'),
      num(['promoPct'],'Annonces sponsorisées','Budget de mise en avant moyen.','% du CA'),
      num(['returnsPct'],'Provision retours et casse',null,'% du CA'),
      num(['shipFR'],'Livraison France par défaut','Utilisé quand le produit n’a pas de coût propre.','€'))));

    root.append(C.section('Objectifs', null, h('div',{class:'grid g3'},
      num(['targetMargin'],'Marge cible','Seuil vert des produits et commandes.','%'),
      num(['monthlyTarget'],'Chiffre d’affaires mensuel visé',null,'€'),
      num(['targets','contacted'],'Artisans à contacter'),
      num(['targets','talks'],'Discussions visées'),
      num(['targets','signed'],'Partenariats visés'),
      num(['targets','products'],'Produits à publier'))));

    const fees = h('div',{class:'tablewrap'});
    const tb = h('tbody');
    C.PLATFORMS.forEach(([k,l])=>{
      draft.fees[k] = draft.fees[k] || {pct:0,fixed:0};
      const mk = (field) => h('input',{type:'number',step:'any',id:`fee_${k}_${field}`,'aria-label':l+' · '+(field==='pct'?'Commission en %':'Frais fixes en euros'),value:draft.fees[k][field]??'',style:'width:90px;background:var(--bg);border:1px solid var(--line-2);border-radius:6px;padding:4px 6px',
        oninput:e=>{ draft.fees[k][field]= e.target.value===''?'':C.num(e.target.value); dirty=true; mark(); }});
      tb.append(h('tr',null, h('td',null,l), h('td',{class:'r'},mk('pct')), h('td',{class:'r'},mk('fixed'))));
    });
    fees.append(h('table',{class:'t'}, h('thead',null,h('tr',null,h('th',null,'Plateforme'),h('th',{class:'r'},'Commission %'),h('th',{class:'r'},'Fixe par vente €'))), tb));
    root.append(C.section('Commissions des plateformes', null, h('p',{class:'small muted',style:'margin:0 0 10px'},'Estimations à vérifier sur les grilles officielles de chaque plateforme et catégorie.'), fees));

    const mq = h('input',{id:'set_mailQuery',value:draft.mailQuery||'',style:'width:100%;background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:7px 10px',oninput:e=>{ draft.mailQuery=e.target.value; dirty=true; mark(); }});
    root.append(C.section('Boîte mail', null, h('div',{class:'field'}, h('label',{for:'set_mailQuery'},'Recherche Gmail par défaut'), mq)));

    const appearance=h('select',{class:'btn',id:'appearance',onchange:e=>C.setTheme(e.target.value)},
      h('option',{value:'system'},'Comme l’appareil'),h('option',{value:'light'},'Clair'),h('option',{value:'dark'},'Sombre'));
    appearance.value=C.getTheme();
    root.append(C.panel('Apparence','Préférence enregistrée dans ce navigateur',null,
      h('div',{class:'panel-pad row'},h('label',{for:'appearance'},'Thème'),appearance)));
    root.append(C.section('Données d’exemple', null,
      h('p',{class:'small muted',style:'margin:0 0 10px'},"Le mode démo charge des commandes, produits et artisans fictifs en mémoire pour tester la console. Rien n'est enregistré."),
      h('button',{class:'btn',onclick:()=>C.setDemo(!C.isDemo())}, C.isDemo()?'Quitter le mode démo':'Activer le mode démo')));
  }});
})();

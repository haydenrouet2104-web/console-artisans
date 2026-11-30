(function(){
  const C = window.C, h = C.h;
  const PRESETS = [
    {platform:'eBay France (compte pro)', url:'https://www.ebay.fr/sh/ovw', clients:'France, Europe'},
    {platform:'eBay US', url:'https://www.ebay.com/sh/ovw', clients:'États-Unis'},
    {platform:'Amazon Seller Central', url:'https://sellercentral.amazon.fr', clients:'France, Europe'},
    {platform:'Cdiscount Marketplace', url:'https://seller.cdiscount.com', clients:'France'},
    {platform:'ManoMano', url:'https://www.manomano.fr', clients:'France, Espagne, Italie'},
    {platform:'Base (BaseLinker)', url:'https://base.com', clients:'Synchronisation multicanale'},
    {platform:'Gestionnaire de mots de passe', url:'https://bitwarden.com', clients:'Coffre partagé des associés'},
    {platform:'Boîte mail pro', url:'https://mail.google.com', clients:'Artisans, SAV'}
  ];

  function integrations(){
    const cap = (on, okText, offText) => on ? ['good','Branché', okText] : ['warn','Indisponible ici', offText];
    return [
      ['Base de données temps réel', ...cap(!!C.caps.db, 'Toutes les fiches sont partagées en direct entre associés.', 'Ouvre la console sur claude.ai connecté.')],
      ['Photos d’envoi', ...cap(!!C.caps.assets, 'Les photos des artisans sont stockées avec la console.', 'Réservé aux éditeurs de la console.')],
      ['IA Claude (annonces, SAV)', ...cap(!!C.caps.sample, 'Rédaction d’annonces et de réponses SAV, validées par toi.', 'Disponible sur claude.ai.')],
      ['Gmail (lecture)', ...cap(!!C.caps.mcp, 'Recherche et lecture des mails, création de tickets SAV.', 'Connecte Gmail à ton compte claude.ai.')],
      ['Export CSV','good','Disponible','Téléchargement des commandes, produits et artisans depuis cette console.'],
      ['Suivi transporteurs', 'info', 'Liens directs', 'Colissimo, Mondial Relay, Chronopost, DHL, UPS, FedEx : le numéro ouvre la page de suivi.'],
      ['eBay (API vendeur)', 'muted', 'À brancher', 'Nécessite le compte eBay pro et un accès développeur eBay. En attendant : saisie des commandes ici.'],
      ['Amazon (SP-API)', 'muted', 'À brancher', 'Nécessite un compte Seller Central professionnel validé.'],
      ['Base / BaseLinker', 'muted', 'Plus tard', 'Utile au-delà de deux plateformes pour synchroniser stocks et commandes.']
    ];
  }

  C.register('comptes', { render(root){
    root.append(h('div',{class:'banner'}, h('div',null,
      h('b',null,'Aucun mot de passe n’est stocké ici. '),
      "La console range l'identifiant, le lien de connexion, le titulaire et l'endroit où se trouve le mot de passe. Les mots de passe vont dans un gestionnaire (Bitwarden, 1Password) partagé entre associés, avec la double authentification activée.")));

    const ints = integrations();
    root.append(C.section('Connexions de la console', null,
      h('div',{class:'grid g3'}, ints.map(([name,tone,status,desc])=>h('div',{style:'border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:6px'},
        h('div',{class:'row between'}, h('b',null,name), h('span',{class:'pill '+tone},status)), h('div',{class:'small muted'},desc))))));

    const q = C.query();
    const rows = C.list('accounts').filter(a=>C.match(a,q)).sort((a,b)=>String(a.platform||'').localeCompare(String(b.platform||'')));
    const noFa = rows.filter(a=>a.status==='actif' && (!a.twofa || a.twofa==='non' || a.twofa==='sms'));
    if (noFa.length) root.append(h('div',{class:'banner warn'}, h('div',null, h('b',null,'Sécurité : '), noFa.length+' compte(s) actif(s) sans double authentification par application : '+noFa.map(a=>a.platform).join(', ')+'.')));

    const table = C.table(rows, [
      {t:'Plateforme / outil', v:a=>h('b',null,a.platform||'—'), csv:a=>a.platform},
      {t:'Statut', v:a=>C.pill('accounts',a.status), csv:a=>C.label(C.STATUS.accounts,a.status)},
      {t:'Identifiant', v:a=>h('span',{class:'mono'},a.login||'—'), csv:a=>a.login},
      {t:'Titulaire', v:a=>a.holder||'—', csv:a=>a.holder},
      {t:'Mot de passe rangé dans', v:a=>a.vault||h('span',{class:'pill warn'},'À préciser'), csv:a=>a.vault},
      {t:'2FA', v:a=>a.twofa==='app'||a.twofa==='cle' ? h('span',{class:'pill good'},'Oui') : a.twofa==='sms' ? h('span',{class:'pill warn'},'SMS') : h('span',{class:'pill bad'},'Non'), csv:a=>a.twofa},
      {t:'Clients / marchés', v:a=>a.clients||'—', csv:a=>a.clients},
      {t:'Lien', v:a=>a.url && /^https:\/\//.test(a.url) ? h('a',{href:a.url,onclick:e=>e.stopPropagation()},'Ouvrir') : '—', csv:a=>a.url}
    ], a=>C.openForm('accounts', a));
    root.append(C.section('Comptes et accès', [
      h('button',{class:'btn sm',onclick:()=>C.exportCSV('comptes', rows, [{t:'Plateforme',csv:a=>a.platform},{t:'Statut',csv:a=>a.status},{t:'Identifiant',csv:a=>a.login},{t:'Titulaire',csv:a=>a.holder},{t:'Coffre',csv:a=>a.vault},{t:'2FA',csv:a=>a.twofa},{t:'Lien',csv:a=>a.url}])}, 'Exporter CSV'),
      h('button',{class:'btn sm primary',onclick:()=>C.openForm('accounts', null, {defaults:{status:'a_creer',twofa:'non'}})},'Ajouter un compte')],
      h('div',{class:'row',style:'margin-bottom:9px'},C.scopeSearch('Rechercher un compte','Plateforme ou titulaire…')),
      table || C.empty('Aucun compte enregistré','Ajoute les plateformes au fur et à mesure de leur création. Utilise les raccourcis ci-dessous.')));

    const existing = new Set(C.list('accounts').map(a=>(a.platform||'').toLowerCase()));
    const missing = PRESETS.filter(p=>!existing.has(p.platform.toLowerCase()));
    if (missing.length) root.append(C.section('Raccourcis', null,
      h('div',{class:'row'}, missing.map(p=>h('button',{class:'btn sm',onclick:()=>C.openForm('accounts', null, {defaults:Object.assign({status:'a_creer',twofa:'non'}, p)})}, '+ '+p.platform)))));
  }});
})();

(function(){
  'use strict';
  const C=window.C, h=C.h;
  const config={
    etsy:{label:'Etsy',seller:'https://www.etsy.com/your/shops/me/stats',mark:'E',tone:'clay'},
    ebay_fr:{label:'eBay France',seller:'https://www.ebay.fr/sh/ovw',mark:'e',tone:'blue'},
    ebay_com:{label:'eBay US',seller:'https://www.ebay.com/sh/ovw',mark:'e',tone:'blue'},
    ebay_de:{label:'eBay Allemagne',seller:'https://www.ebay.de/sh/ovw',mark:'e',tone:'blue'},
    amazon_fr:{label:'Amazon France',seller:'https://sellercentral.amazon.fr/',mark:'a',tone:'sand'},
    cdiscount:{label:'Cdiscount',seller:'https://seller.cdiscount.com/',mark:'C',tone:'blue'},
    fnac:{label:'Fnac',mark:'F',tone:'sand'},manomano:{label:'ManoMano',mark:'M',tone:'blue'},autre:{label:'Autre',mark:'·',tone:'sand'}
  };
  const statsUrl='https://www.etsy.com/your/shops/me/stats';
  const liveStates=[['active','Actives'],['draft','Brouillons'],['inactive','Inactives'],['sold_out','Épuisées'],['expired','Expirées']];
  const format=new Intl.NumberFormat('fr-FR');
  const sum=(rows,fn)=>rows.reduce((acc,row)=>acc+fn(row),0);
  const product=o=>C.find('products',o.productId);
  const artisan=o=>C.find('artisans',product(o)?.artisanId);
  const artKey=o=>artisan(o)?.id||'a-classer';
  const qtyPrice=o=>C.num(o.price)*(C.num(o.qty)||1);
  const ongoing=o=>C.ACTIVE_ORDER.includes(o.status);
  const title=o=>o.title||product(o)?.name||'Annonce sans titre';
  const plural=(n,one,many=one+'s')=>format.format(n)+' '+(n===1?one:many);
  const route=(platform,shop,listing)=>C.marketPath(platform,shop,listing);
  const link=(text,platform,shop,listing,cls)=>h('a',{href:route(platform,shop,listing),class:cls},text);
  const money=(number,currency='EUR')=>{
    if(!Number.isFinite(number))return '—';
    try{return new Intl.NumberFormat('fr-FR',{style:'currency',currency}).format(number);}catch{return C.eur(number);}
  };
  const value=n=>Number.isFinite(n)?format.format(n):'—';
  const hasConnector=()=>!C.isDemo() && !location.hostname.endsWith('.github.io');
  const channelState=new Map();
  function stateFor(view){
    const id=[view.platform,view.shop].join('/');
    if(!channelState.has(id))channelState.set(id,{status:'',etsyState:'active',offset:0});
    return channelState.get(id);
  }

  const requests=new Map(), running=new Set();
  let refreshTimer, monitoredListing;
  function request(path,force=false){
    if(running.has(path)) return;
    if(requests.has(path)&&!force) return;
    const previous=requests.get(path)?.data;
    running.add(path);
    requests.set(path,{status:'loading',data:previous});
    if(force) C.rerender();
    const url=new URL('api/etsy/'+path,document.baseURI);
    fetch(url,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(25000)})
      .then(async response=>{
        const contentType=response.headers.get('content-type')||'';
        if(!contentType.includes('application/json'))throw new Error('unconfigured');
        const data=await response.json();
        if(!response.ok)throw new Error(data.message||'Etsy est temporairement indisponible.');
        requests.set(path,{status:'ready',data});
      })
      .catch(error=>{
        requests.set(path,{status:error.message==='unconfigured'?'unconfigured':'error',
          message:error.message==='unconfigured'?'Connecteur Etsy non activé sur cette instance.':error.message,
          data:previous});
      })
      .finally(()=>{running.delete(path);if(C.current()==='market')C.rerender();});
  }
  function useRequest(path){request(path);return requests.get(path);}
  function watchListing(path,view){
    if(monitoredListing===path&&refreshTimer)return;
    clearTimeout(refreshTimer);
    monitoredListing=path;
    const tick=()=>{
      const current=C.marketRoute();
      if(C.current()!=='market'||current.platform!==view.platform||current.shop!==view.shop||current.listing!==view.listing||!hasConnector()){
        refreshTimer=null;
        return;
      }
      if(document.visibilityState==='visible')request(path,true);
      refreshTimer=setTimeout(tick,60000);
    };
    refreshTimer=setTimeout(tick,60000);
  }
  function localShops(platform){
    const listings=C.list('listings').filter(l=>l.platform===platform);
    const orders=C.list('orders').filter(o=>o.platform===platform);
    const map=new Map();
    for(const a of C.list('artisans')){
      if(Array.isArray(a.marketPlatforms)&&a.marketPlatforms.includes(platform)){
        map.set(a.id,{id:a.id,name:a.name,meta:[a.specialty,a.city].filter(Boolean).join(' · '),listings:[],orders:[]});
      }
    }
    for(const record of [...listings,...orders]){
      const key=artKey(record), a=artisan(record);
      if(!map.has(key))map.set(key,{id:key,name:a?.name||'À classer',meta:a?[a.specialty,a.city].filter(Boolean).join(' · '):'Sans artisan lié',listings:[],orders:[]});
    }
    listings.forEach(l=>map.get(artKey(l)).listings.push(l));
    orders.forEach(o=>map.get(artKey(o)).orders.push(o));
    return [...map.values()].sort((a,b)=>(a.id==='a-classer')-(b.id==='a-classer')||a.name.localeCompare(b.name,'fr'));
  }
  function sourceLabel(cfg){
    return hasConnector()&&cfg.label==='Etsy'?'Console et boutiques connectées':C.isDemo()?'Démonstration':'Suivi de la console';
  }
  function crumb(cfg,view,shopName,listingTitle){
    const parts=[[cfg.label,link(cfg.label,view.platform)]];
    if(shopName)parts.push([shopName,listingTitle?link(shopName,view.platform,view.shop):null]);
    if(listingTitle)parts.push([listingTitle,null]);
    return h('nav',{class:'market-crumb','aria-label':'Fil d’Ariane de la plateforme'},h('ol',null,
      parts.map(([label,n],i)=>h('li',null,i?C.icon('chevron'):null,n||h('span',{'aria-current':i===parts.length-1?'page':null},label)))));
  }
  function header(cfg,view,headline,sub,shopName,listingTitle,actions=[]){
    return h('div',{class:'market-header'},
      crumb(cfg,view,shopName,listingTitle),
      h('div',{class:'market-heading'},
        h('span',{class:'market-identity','data-tone':cfg.tone,'aria-hidden':'true'},cfg.mark),
        h('div',{class:'market-heading-text'},h('h1',{tabindex:'-1'},headline),h('p',null,sub)),
        h('div',{class:'row'},actions)));
  }
  function metrics(items){
    return h('div',{class:'market-metrics'},items.map(([label,val,meta,icon])=>
      h('div',{class:'market-metric'},h('div',{class:'metric-top'},label,C.icon(icon)),
        h('strong',{class:'metric-value'},val),h('p',{class:'metric-meta'},meta))));
  }
  function createListing(view){
    const partner=view.shop&&view.shop!=='a-classer'?view.shop:'';
    const defaults={platform:view.platform,status:'brouillon',lang:'fr'};
    C.openForm('listings',null,{
      defaults,recordFilter:partner?{productId:p=>p.artisanId===partner}:undefined,
      submitCheck:data=>data.platform!==view.platform?'Sélectionnez la plateforme '+config[view.platform].label+'.':null,
      onSaved:id=>{
        const listing=C.find('listings',id);
        const target=listing?.platform||view.platform;
        window.location.hash=route(target,listing?artKey(listing):partner,id);
      }
    });
  }
  function addClient(view){
    const attached=new Set(localShops(view.platform).map(shop=>shop.id));
    const available=C.list('artisans').filter(a=>!attached.has(a.id));
    const openShop=id=>{window.location.hash=route(view.platform,id);};
    const select=h('select',{id:'marketPartner'},h('option',{value:''},'Choisir un artisan…'),
      available.map(a=>h('option',{value:a.id},a.name)));
    const attach=C.button('Rattacher le client',async ()=>{
      const partner=C.find('artisans',select.value);
      if(!partner){select.focus();return;}
      attach.disabled=true;
      try{
        const platforms=Array.isArray(partner.marketPlatforms)?partner.marketPlatforms:[];
        await C.patch('artisans',partner.id,{marketPlatforms:[...new Set([...platforms,view.platform])]});
        C.closeDrawer();
        openShop(partner.id);
      }catch{attach.disabled=false;}
    },{kind:'primary',disabled:!available.length});
    C.openDrawer('Ajouter un client sur '+config[view.platform].label,
      available.length?h('div',{class:'field'},h('label',{for:'marketPartner'},'Artisan à rattacher'),select):
        h('p',{class:'muted small'},'Aucun autre artisan à rattacher. Vous pouvez créer une nouvelle fiche.'),
      [attach,C.button('Créer un artisan',()=>C.openForm('artisans',null,{
        defaults:{stage:'a_contacter'},seed:{marketPlatforms:[view.platform]},onSaved:openShop
      }),{icon:'plus'}),C.button('Annuler',()=>C.closeDrawer(),{kind:'ghost'})]);
  }
  function external(text,url,cls='btn'){
    return url?h('a',{class:cls,href:url},text,C.icon('arrow')):null;
  }
  function sourceNote(cfg,connected=false){
    if(C.isDemo())return h('p',{class:'market-source'},'Démonstration · boutiques, annonces et chiffres fictifs.');
    if(connected)return h('p',{class:'market-source'},"The term 'Etsy' is a trademark of Etsy, Inc. This application uses the Etsy API but is not endorsed or certified by Etsy, Inc.");
    return h('p',{class:'market-source'},'Données saisies dans Atelier · '+cfg.label+' n’est pas synchronisé ici.');
  }
  function shopCard(cfg,view,shop,connected=false){
    const initials=shop.name.split(/\s+/).map(x=>x[0]||'').slice(0,2).join('').toUpperCase();
    return link(h('div',{class:'market-shop-inner'},
      h('div',{class:'market-shop-top'},h('span',{class:'market-shop-avatar','aria-hidden':'true','data-tone':cfg.tone},initials),
        h('span',{class:'pill '+(connected?'good':'muted')},connected?'Etsy connecté':C.isDemo()?'Exemple':'Console')),
      h('div',null,h('strong',null,shop.name),h('small',null,shop.meta|| (connected?'Boutique Etsy autorisée':'Client de la plateforme'))),
      h('div',{class:'market-shop-bottom'},h('span',null,connected?'Voir les annonces':plural(shop.listings.length,'annonce')),
        connected?null:h('span',null,plural(shop.orders.filter(ongoing).length,'commande en cours','commandes en cours')),C.icon('chevron'))
    ),view.platform,shop.id,null,'market-shop');
  }
  function rootView(root,cfg,view){
    const shops=localShops(view.platform);
    const listings=shops.flatMap(x=>x.listings), orders=shops.flatMap(x=>x.orders);
    const remote=view.platform==='etsy'&&hasConnector()?useRequest('shops'):null;
    const remoteShops=Array.isArray(remote?.data?.shops)?remote.data.shops:[];
    const q=C.query();
    const filter=x=>C.match({name:x.name,meta:x.meta},q);
    const showLocal=shops.filter(filter),showRemote=remoteShops.filter(filter);
    root.append(header(cfg,view,cfg.label,'Retrouvez vos clients et leurs annonces sur cette plateforme.',null,null,
      [C.button('Ajouter un client',()=>addClient(view),{kind:'primary',icon:'plus'}),
       C.button('Ajouter une annonce',()=>createListing(view),{icon:'tag',disabled:!C.list('products').length})]));
    root.append(metrics([
      ['Clients suivis',value(shops.filter(s=>s.id!=='a-classer').length),remoteShops.length?plural(remoteShops.length,'boutique Etsy connectée','boutiques Etsy connectées')+' à part':'Boutiques répertoriées','people'],
      ['Annonces saisies',value(listings.length),plural(listings.filter(l=>l.status==='en_ligne').length,'en ligne','en ligne')+' dans la console','tag'],
      ['Commandes de la console',value(orders.filter(ongoing).length),plural(orders.length,'commande saisie','commandes saisies'),'orders']
    ]));
    if(remote?.status==='loading'&&!remote.data)root.append(h('p',{class:'market-source',role:'status'},'Recherche des boutiques Etsy connectées…'));
    if(remote?.status==='error')root.append(h('div',{class:'banner warn',role:'status'},remote.message,C.button('Réessayer',()=>request('shops',true),{small:true})));
    if(remoteShops.length)root.append(C.panel('Boutiques Etsy connectées','Sélectionnez une boutique pour consulter ses annonces.',null,
      showRemote.length?h('div',{class:'market-shops'},showRemote.map(shop=>shopCard(cfg,view,shop,true))):C.empty('Aucune boutique trouvée','Ajoutez un autre terme de recherche.')));
    root.append(C.panel('Clients et boutiques',shops.length?sourceLabel(cfg):null,C.scopeSearch('Rechercher une boutique','Nom de client ou de boutique…'),
      showLocal.length?h('div',{class:'market-shops'},showLocal.map(shop=>shopCard(cfg,view,shop))):
        C.empty(q?'Aucun client trouvé':'Aucun client sur cette plateforme',
          q?'Essayez une autre recherche.':'Rattachez un artisan à la plateforme pour commencer son suivi.')));
    if(view.platform==='etsy'&&!C.isDemo()&&!remoteShops.length){
      root.append(h('div',{class:'market-integration'},C.icon('settings'),h('div',null,h('b',null,'Données Etsy non connectées'),
        h('p',null,'L’accès aux annonces privées et aux commandes demande une autorisation de chaque boutique.')),external('Statistiques Etsy',statsUrl,'btn sm')));
    }
  }
  function listingList(rows,view){
    return h('ul',{class:'market-listings'},rows.map(l=>h('li',null,
      link([
        h('span',{class:'market-listing-icon','aria-hidden':'true'},C.icon('tag')),
        h('span',{class:'market-listing-title'},h('strong',null,title(l)),h('small',null,product(l)?.name||l.externalId||'Annonce Etsy')),
        h('span',{class:'market-listing-price'},money(l.price??NaN,l.currency)),
        l.remote?h('span',{class:'pill '+(l.state==='active'?'good':l.state==='draft'?'muted':'warn')},liveStates.find(([key])=>key===l.state)?.[1]||l.state):C.pill('listings',l.status),C.icon('chevron')
      ],view.platform,view.shop,l.id,'market-listing'))));
  }
  function localShop(root,cfg,view,shop){
    const filters=stateFor(view);
    const q=C.query();
    const base=shop.listings.filter(l=>C.match({title:title(l),product:product(l)?.name,ref:l.externalId},q));
    const rows=base.filter(l=>!filters.status||filters.status===l.status);
    root.append(header(cfg,view,shop.name,shop.meta||'Client de '+cfg.label,shop.name,null,
      [C.button('Nouvelle annonce',()=>createListing(view),{kind:'primary',icon:'plus'})]));
    root.append(metrics([
      ['Annonces',value(shop.listings.length),'Sur '+cfg.label,'tag'],
      ['En ligne',value(shop.listings.filter(l=>l.status==='en_ligne').length),'Statut dans Atelier','check'],
      ['Commandes en cours',value(shop.orders.filter(ongoing).length),'Saisies dans Atelier','orders']
    ]));
    const controls=C.segment([['','Toutes',base.length],...C.STATUS.listings.map(([key,label])=>[key,label,base.filter(l=>l.status===key).length])],
      filters.status,key=>{filters.status=key;C.rerender();},'Filtrer les annonces');
    root.append(C.panel('Annonces sur '+cfg.label,plural(rows.length,'annonce affichée','annonces affichées'),C.scopeSearch('Rechercher une annonce','Titre, produit, identifiant…'),
      h('div',{class:'toolbar inset'},controls),
      rows.length?listingList(rows,view):C.empty('Aucune annonce dans cette vue','Modifiez la recherche ou sélectionnez un autre statut.')));
    root.append(sourceNote(cfg));
  }
  function orderList(rows){
    if(!rows.length)return h('p',{class:'panel-pad small muted'},'Aucune commande liée à cette annonce dans Atelier.');
    return h('ul',{class:'mini-list'},rows.map(o=>h('li',null,C.link([h('strong',null,o.ref||'Commande'),h('small',null,C.date(o.date)),C.pill('orders',o.status)],'commandes',o.id))));
  }
  function descriptionCard(listing){
    return C.panel('Contenu de l’annonce',null,null,h('div',{class:'panel-pad market-description'},
      h('p',null,listing.description||'Aucune description renseignée.'),
      listing.keywords?h('div',null,h('b',null,'Mots-clés'),h('p',null,listing.keywords)):null));
  }
  function listingInfo(cfg,listing){
    const p=product(listing);
    if(listing.remote&&listing.image){
      return C.panel('Annonce sur Etsy',null,null,h('div',{class:'market-preview'},h('img',{src:listing.image,alt:'Photo de l’annonce Etsy'})),
        h('div',{class:'panel-pad market-info'},
          h('div',null,h('span',null,'Prix affiché'),h('strong',null,money(listing.price,listing.currency))),
          h('div',null,h('span',null,'Identifiant Etsy'),h('strong',null,listing.externalId))));
    }
    return C.panel('Informations de l’annonce',null,null,h('div',{class:'panel-pad market-info'},
      h('div',null,h('span',null,'Prix affiché'),h('strong',null,money(listing.price??NaN,listing.currency))),
      h('div',null,h('span',null,'Identifiant '+cfg.label),h('strong',null,listing.externalId||'Non renseigné')),
      p?h('div',null,h('span',null,'Référence liée'),C.link(p.name,'produits',p.id)):null));
  }
  function addOrder(view,listing){
    C.openForm('orders',null,{defaults:{status:'recue',qty:1,platform:view.platform,productId:listing.productId,listingId:listing.id,price:listing.price},onSaved:()=>C.rerender()});
  }
  function localDetail(root,cfg,view,shop,listing){
    const rows=shop.orders.filter(x=>x.listingId===listing.id);
    const unlinked=shop.orders.filter(x=>!x.listingId&&x.productId===listing.productId).length;
    const demo=C.isDemo(), simulated=demo?listing.demoStats:{};
    const netSales=sum(rows.filter(o=>C.REVENUE_ORDER.includes(o.status)),qtyPrice);
    root.append(header(cfg,view,title(listing),shop.name+' · '+cfg.label,shop.name,title(listing),
      [external('Voir sur '+cfg.label,listing.url),C.button('Modifier la fiche',()=>C.modules.annonces.edit(listing),{kind:'primary'})]));
    root.append(h('div',{class:'market-statusline'},C.pill('listings',listing.status),sourceNote(cfg)));
    root.append(metrics([
      ['Vues',value(simulated?.views),demo&&Number.isFinite(simulated?.views)?'Exemple fictif':view.platform==='etsy'?(demo?'Aucun exemple pour cette annonce':'Disponible dans la boutique Etsy connectée'):'Plateforme non connectée','chart'],
      ['Favoris',value(simulated?.favorites),demo&&Number.isFinite(simulated?.favorites)?'Exemple fictif':demo?'Aucun exemple pour cette annonce':'Plateforme non connectée','tag'],
      ['Commandes en cours',value(rows.filter(ongoing).length),'Liées à cette annonce dans Atelier','orders'],
      ['Ventes enregistrées',C.eur(netSales),'Commandes liées dans Atelier','chart']
    ]));
    root.append(h('div',{class:'market-detail-grid'},h('div',{class:'grid'},
      descriptionCard(listing),
      C.panel('Commandes liées',unlinked?plural(unlinked,'commande sans annonce','commandes sans annonce')+' pour cette référence.':null,
        C.button('Ajouter une commande',()=>addOrder(view,listing),{icon:'plus',small:true}),orderList(rows))),
      h('div',{class:'grid'},listingInfo(cfg,listing),
        view.platform==='etsy'?C.panel('Statistiques vendeur Etsy','Les vues Etsy sont calculées quotidiennement. Le rapport complet est dans le Gestionnaire de boutique.',null,
          h('div',{class:'panel-pad'},external('Ouvrir les statistiques',statsUrl,'btn sm'))):null)));
  }

  function remoteState(cfg,view,shop,root){
    const state=stateFor(view);
    const path='shops/'+shop.shopId+'/listings?'+new URLSearchParams({state:state.etsyState,offset:state.offset});
    const requestState=useRequest(path), rows=requestState.data?.listings||[];
    const matches=rows.filter(l=>C.match({title:l.title,ref:l.externalId},C.query()));
    const tools=C.segment(liveStates,state.etsyState,key=>{state.etsyState=key;state.offset=0;C.rerender();},'Statuts Etsy');
    root.append(header(cfg,view,shop.name,'Annonces de votre boutique Etsy autorisée.',shop.name,null,
      [external('Ouvrir la boutique Etsy',shop.url),C.button('Actualiser',()=>request(path,true),{disabled:requestState.status==='loading'})]));
    if(requestState.status==='error')root.append(h('div',{class:'banner warn',role:'alert'},requestState.message));
    root.append(C.panel('Annonces Etsy',plural(requestState.data?.count||0,'annonce signalée','annonces signalées'),C.scopeSearch('Rechercher sur cette page','Titre ou identifiant…'),
      h('div',{class:'toolbar inset'},tools),
      requestState.status==='loading'&&!rows.length?h('p',{class:'panel-pad muted',role:'status'},'Chargement des annonces Etsy…'):
      matches.length?listingList(matches,view):C.empty('Aucune annonce à afficher','Changez de statut ou ajustez la recherche.'),
      requestState.data?.nextOffset!=null||state.offset>0?h('div',{class:'toolbar inset market-pagination'},
        C.button('Page précédente',()=>{state.offset=Math.max(0,state.offset-25);C.rerender();},{disabled:state.offset===0}),
        h('span',{class:'small muted'},'Page '+(state.offset/25+1)),C.button('Page suivante',()=>{state.offset=requestState.data.nextOffset;C.rerender();},{disabled:requestState.data?.nextOffset==null})):null));
    root.append(sourceNote(cfg,true));
  }
  function remoteDetail(cfg,view,shop,root){
    const id=view.listing.replace(/^etsy-/,'');
    if(!/^\d+$/.test(id)){
      root.append(C.empty('Annonce inconnue','Cet identifiant d’annonce est introuvable.'));
      return;
    }
    const path='shops/'+shop.shopId+'/listings/'+id;
    const data=useRequest(path),listing=data.data?.listing;
    watchListing(path,view);
    root.append(header(cfg,view,listing?.title||'Annonce Etsy',shop.name+' · Etsy',shop.name,listing?.title||'Annonce',
      [external('Voir sur Etsy',listing?.url),C.button('Actualiser',()=>request(path,true),{disabled:data.status==='loading'})]));
    if(data.status==='error')root.append(h('div',{class:'banner warn',role:'alert'},data.message));
    if(!listing){if(data.status==='loading')root.append(h('p',{class:'market-source',role:'status'},'Chargement de cette annonce…'));return;}
    const stats=data.data.stats||{};
    root.append(h('div',{class:'market-statusline'},h('span',{class:'pill good'},'Source : Etsy'),
      h('p',{class:'market-source',role:'status'},data.status==='loading'?'Actualisation en cours…':'Dernière lecture · '+C.dateTime(data.data.fetchedAt))));
    root.append(metrics([
      ['Vues Etsy',Number.isFinite(listing.views)&&listing.views>0?value(listing.views):'—','Calculées par Etsy une fois par jour','chart'],
      ['Favoris',value(listing.favorites),'Valeur renvoyée par Etsy','tag'],
      ['Commandes à expédier',value(stats.openOrders),'Payées, non expédiées · cette annonce','orders'],
      ['Quantité disponible',value(listing.quantity),'Déclarée par la boutique sur Etsy','box']
    ]));
    if(stats.warning)root.append(h('div',{class:'banner warn'},stats.warning));
    root.append(h('div',{class:'market-detail-grid'},descriptionCard(listing),listingInfo(cfg,listing)),
      C.panel('Rapport Etsy complet','Consultez les visites, les sources de trafic et la conversion dans le Gestionnaire de boutique Etsy.',null,
        h('div',{class:'panel-pad'},external('Ouvrir les statistiques Etsy',statsUrl,'btn sm'))),sourceNote(cfg,true));
  }
  C.register('market',{render(root){
    const view=C.marketRoute(), cfg=config[view.platform]||config.etsy;
    if(!view.shop){rootView(root,cfg,view);return;}
    if(view.platform==='etsy'&&view.shop.startsWith('etsy-')&&hasConnector()){
      const state=useRequest('shops'),shop=state.data?.shops?.find(x=>x.id===view.shop);
      if(!shop){
        root.append(header(cfg,view,'Boutique Etsy','Accès à un compte vendeur.'));
        root.append(state.status==='loading'?h('p',{class:'market-source',role:'status'},'Vérification de la boutique…'):
          C.empty('Boutique Etsy indisponible',state.message||'Cette boutique ne figure pas parmi les comptes autorisés.'));
        return;
      }
      if(view.listing)remoteDetail(cfg,view,shop,root);else remoteState(cfg,view,shop,root);
      return;
    }
    const shop=localShops(view.platform).find(x=>x.id===view.shop);
    if(!shop){
      root.append(header(cfg,view,'Boutique introuvable',cfg.label));
      root.append(C.empty('Cette boutique n’est pas répertoriée sur la plateforme','Retournez à la liste des clients.','Voir les boutiques',()=>{location.hash=route(view.platform);}));
      return;
    }
    if(!view.listing){localShop(root,cfg,view,shop);return;}
    const listing=shop.listings.find(x=>x.id===view.listing);
    if(listing){localDetail(root,cfg,view,shop,listing);return;}
    root.append(header(cfg,view,'Annonce introuvable',shop.name,shop.name,'Annonce'));
    root.append(C.empty('Annonce indisponible','Revenez à la boutique pour voir les annonces accessibles.','Voir les annonces',()=>{location.hash=route(view.platform,shop.id);}));
  }});
})();

(function(){
"use strict";
const C = window.C = {};

/* ---------- DOM ---------- */
C.h = function h(tag, props, ...kids){
  const el = document.createElement(tag);
  if(tag==='button') el.type='button';
  if (props) for (const [k,v] of Object.entries(props)){
    if (v==null || v===false) continue;
    if (k==='class') el.className=v;
    else if (k==='style') el.style.cssText=v;
    else if (k.startsWith('on') && typeof v==='function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k==='value'){ el.value=v; if(tag==='option') el.setAttribute('value',v); }
    else if (k==='checked') el.checked=!!v;
    else if (k==='href'){ if (/^https:\/\//.test(v) || /^#/.test(v) || /^\/_blob\//.test(v) || (tag==='a' && props.download && /^blob:/.test(v))) el.setAttribute('href',v); }
    else if (k==='src'){ if (/^assets\/[-\w]+\.(?:jpg|webp|png)$/.test(v) || /^https:\/\//.test(v) || /^\/_blob\//.test(v) || /^blob:/.test(v) || /^data:image\//.test(v)) el.setAttribute('src',v); }
    else el.setAttribute(k, v===true ? '' : v);
  }
  for (const c of kids.flat(Infinity)){ if (c==null || c===false) continue; el.append(c instanceof Node ? c : String(c)); }
  if (tag==='a' && el.getAttribute('href') && /^https:/.test(el.getAttribute('href'))){ el.target='_blank'; el.rel='noopener'; }
  return el;
};
const h = C.h;

/* ---------- Format ---------- */
const eurF = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
C.eur = n => (n==null || isNaN(n)) ? '—' : eurF.format(n);
C.pct = n => (n==null || !isFinite(n)) ? '—' : (n*100).toFixed(1).replace('.',',')+' %';
C.num = v => { const n = parseFloat(String(v??'').replace(',','.')); return isNaN(n) ? 0 : n; };
C.date = d => { if(!d) return '—'; const x=new Date(/^\d{4}-\d\d-\d\d$/.test(d)?d+'T12:00:00':d); return isNaN(x)?'—':x.toLocaleDateString('fr-FR',{day:'2-digit',month:'short'}); };
C.dateTime = d => { if(!d) return '—'; const x=new Date(d); return isNaN(x)?'—':x.toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}); };
C.dayKey = x => [x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-');
C.today = () => C.dayKey(new Date());
C.daysSince = d => d ? Math.floor((Date.now()-new Date(d).getTime())/86400000) : 0;
C.uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- Référentiels ---------- */
C.PLATFORMS = [
  ['ebay_fr','eBay France'],['ebay_com','eBay US'],['ebay_de','eBay Allemagne'],['amazon_fr','Amazon France'],
  ['cdiscount','Cdiscount'],['fnac','Fnac'],['manomano','ManoMano'],['etsy','Etsy'],['autre','Autre']
];
C.CARRIERS = [
  ['colissimo','Colissimo'],['lettre_suivie','Lettre suivie La Poste'],['mondial_relay','Mondial Relay'],['chronopost','Chronopost'],
  ['dhl','DHL'],['ups','UPS'],['fedex','FedEx'],['autre','Autre']
];
C.STATUS = {
  orders:[['recue','Reçue','info'],['transmise',"Transmise à l'artisan",'brass'],['expediee','Expédiée','accent'],['livree','Livrée','good'],['litige','Litige','bad'],['retour','Retour','warn'],['remboursee','Remboursée','bad'],['annulee','Annulée','muted']],
  products:[['idee','Idée','muted'],['a_valider','À valider','warn'],['valide','Validé','info'],['publie','Publié','good'],['pause','En pause','brass'],['abandonne','Abandonné','muted']],
  listings:[['brouillon','Brouillon','muted'],['en_ligne','En ligne','good'],['pause','En pause','brass'],['terminee','Terminée','muted']],
  artisans:[['a_contacter','À contacter','muted'],['contacte','Contacté','info'],['discussion','En discussion','brass'],['signe','Signé','good'],['refuse','Refusé','bad']],
  tickets:[['ouvert','Ouvert','bad'],['attente_client','Attente client','warn'],['attente_artisan','Attente artisan','brass'],['resolu','Résolu','good']],
  accounts:[['a_creer','À créer','muted'],['en_cours','En cours','warn'],['actif','Actif','good'],['suspendu','Suspendu','bad']],
  tasks:[['a_faire','À faire','muted'],['en_cours','En cours','warn'],['fait','Fait','good']]
};
C.label = (list,k) => (list.find(x=>x[0]===k)||[k,k||'—'])[1];
C.pill = (col,k) => { const s=(C.STATUS[col]||[]).find(x=>x[0]===k); return h('span',{class:'pill '+(s?s[2]:'muted')}, s?s[1]:(k||'—')); };
C.ACTIVE_ORDER = ['recue','transmise','expediee','litige','retour'];
C.REVENUE_ORDER = ['recue','transmise','expediee','livree','litige','retour'];
C.trackingUrl = (carrier, code) => {
  if (!code) return null; const c = encodeURIComponent(code.trim());
  return ({
    colissimo:'https://www.laposte.fr/outils/suivre-vos-envois?code='+c,
    lettre_suivie:'https://www.laposte.fr/outils/suivre-vos-envois?code='+c,
    mondial_relay:'https://www.mondialrelay.fr/suivi-de-colis/?NumeroExpedition='+c,
    chronopost:'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT='+c,
    dhl:'https://www.dhl.com/fr-fr/home/suivi.html?tracking-id='+c,
    ups:'https://www.ups.com/track?tracknum='+c,
    fedex:'https://www.fedex.com/fedextrack/?trknbr='+c
  })[carrier] || null;
};

/* ---------- Réglages par défaut (modifiables dans Réglages) ---------- */
C.DEFAULT_SETTINGS = {
  cotisations:12.3, promoPct:3, returnsPct:2, shipFR:6, targetMargin:22, monthlyTarget:5000,
  fees:{ebay_fr:{pct:11,fixed:0.35},ebay_com:{pct:13.6,fixed:0.40},ebay_de:{pct:11,fixed:0.35},amazon_fr:{pct:15,fixed:0},cdiscount:{pct:14,fixed:0},fnac:{pct:15,fixed:0},manomano:{pct:15,fixed:0},etsy:{pct:0,fixed:0},autre:{pct:12,fixed:0}},
  targets:{contacted:100,talks:20,signed:5,products:30},
  mailQuery:'in:inbox -category:promotions -category:social newer_than:30d'
};

/* ---------- Calculs ---------- */
C.calc = {
  fee(platform, price){ const f=(C.settings().fees||{})[platform]||C.settings().fees.autre||{pct:12,fixed:0}; return price*C.num(f.pct)/100 + C.num(f.fixed); },
  breakdown({price, buy, ship, platform, qty=1}){
    const s=C.settings(); price=C.num(price)*qty; buy=C.num(buy)*qty; ship=C.num(ship);
    const fee=C.calc.fee(platform||'ebay_fr', price), cot=price*C.num(s.cotisations)/100, promo=price*C.num(s.promoPct)/100, ret=price*C.num(s.returnsPct)/100;
    const net=price-buy-ship-fee-cot-promo-ret;
    return {price,buy,ship,fee,cot,promo,ret,net,margin: price? net/price : 0};
  },
  product(p){ return C.calc.breakdown({price:p.salePrice, buy:p.buyPrice, ship:(p.shipCost===''||p.shipCost==null)?C.settings().shipFR:p.shipCost, platform:p.platform||'ebay_fr'}); },
  order(o){ const p=C.find('products',o.productId)||{}; return C.calc.breakdown({price:o.price, buy:(o.buy===''||o.buy==null)?p.buyPrice:o.buy, ship:(o.shipCost===''||o.shipCost==null)?(p.shipCost===''||p.shipCost==null?C.settings().shipFR:p.shipCost):o.shipCost, platform:o.platform, qty:C.num(o.qty)||1}); },
  checks(p){
    const s=C.settings(), b=C.calc.product(p), out=[];
    const sale=C.num(p.salePrice), pub=C.num(p.publicPrice), buy=C.num(p.buyPrice), w=C.num(p.weightG);
    out.push({ok: sale>=120 && sale<=300, label:'Prix de vente entre 120 et 300 €', value:C.eur(sale)});
    out.push({ok: !pub || sale<=pub, label:"Pas plus cher que l'artisan", value: pub? C.eur(pub)+' chez l’artisan':'prix public inconnu'});
    out.push({ok: pub>0 && buy>0 && buy<=pub*0.5, label:'Achat ≤ 50 % du prix public', value: pub&&buy? Math.round(buy/pub*100)+' %':'—'});
    out.push({ok: b.margin*100>=C.num(s.targetMargin), label:'Marge ≥ '+s.targetMargin+' %', value:C.pct(b.margin)});
    out.push({ok: w>0 && w<2000, label:'Poids < 2 kg', value: w? w+' g':'—'});
    out.push({ok: !!(p.mfProof||'').trim(), label:'Fabrication française prouvée', value:(p.mfProof||'').trim()?'oui':'à documenter'});
    out.push({ok: p.fragile!=='oui', label:'Faible risque de casse', value:p.fragile||'—'});
    return out;
  },
  score(p){ const c=C.calc.checks(p); return Math.round(c.filter(x=>x.ok).length/c.length*100); }
};

/* ---------- Schémas des fiches ---------- */
const sel = (col) => C.STATUS[col].map(x=>[x[0],x[1]]);
C.schemas = {
  orders:{title:'Commande', fields:[
    {k:'ref',label:'N° de commande marketplace',req:1},{k:'date',label:'Date',type:'date'},
    {k:'platform',label:'Plateforme',type:'select',options:C.PLATFORMS},{k:'status',label:'Statut',type:'select',options:sel('orders')},
    {k:'productId',label:'Produit',type:'ref',ref:'products'},{k:'listingId',label:'Annonce associée (facultatif)',type:'ref',ref:'listings',hint:'Relie la commande à cette annonce dans la console.'},{k:'qty',label:'Quantité',type:'number'},
    {k:'price',label:'Prix payé par le client (€ TTC, unité)',type:'number'},{k:'buy',label:"Prix d'achat artisan (€, unité)",type:'number',hint:'Vide = prix du produit'},
    {k:'shipCost',label:'Coût réel de livraison (€)',type:'number',hint:'Vide = coût du produit'},{k:'country',label:'Pays de livraison'},
    {k:'customer',label:'Client (nom ou pseudo)'},{k:'carrier',label:'Transporteur',type:'select',options:C.CARRIERS},
    {k:'tracking',label:'N° de suivi'},{k:'shippedAt',label:"Date d'expédition",type:'date'},
    {k:'deliveredAt',label:'Date de livraison',type:'date'},{k:'notes',label:'Notes',type:'textarea',wide:1}]},
  products:{title:'Produit', fields:[
    {k:'name',label:'Nom du produit',req:1,wide:1},{k:'artisanId',label:'Artisan',type:'ref',ref:'artisans'},{k:'category',label:'Catégorie'},
    {k:'status',label:'Statut',type:'select',options:sel('products')},{k:'platform',label:'Plateforme principale',type:'select',options:C.PLATFORMS},
    {k:'publicPrice',label:"Prix public chez l'artisan (€)",type:'number'},{k:'buyPrice',label:"Prix d'achat négocié (€)",type:'number'},
    {k:'salePrice',label:'Notre prix de vente (€)',type:'number'},{k:'shipCost',label:'Coût de livraison (€)',type:'number'},
    {k:'weightG',label:'Poids emballé (g)',type:'number'},{k:'fragile',label:'Fragile ?',type:'select',options:[['non','Non'],['oui','Oui']]},
    {k:'intl',label:"Vente à l'international",type:'select',options:[['a_verifier','À vérifier'],['oui','Oui'],['non','Non']]},
    {k:'mfProof',label:'Preuve de fabrication française',wide:1,hint:'Ex. atelier visité, mention sur facture, IG'},
    {k:'demand',label:'Demande observée (données réelles)',type:'textarea',wide:1,hint:'Ventes eBay/Terapeak, sources. Pas de volumes de recherche seuls.'},
    {k:'notes',label:'Notes',type:'textarea',wide:1}]},
  listings:{title:'Annonce', fields:[
    {k:'productId',label:'Produit',type:'ref',ref:'products',req:1},{k:'platform',label:'Plateforme',type:'select',options:C.PLATFORMS},
    {k:'status',label:'Statut',type:'select',options:sel('listings')},{k:'lang',label:'Langue',type:'select',options:[['fr','Français'],['en','Anglais'],['de','Allemand']]},
    {k:'price',label:'Prix affiché (€)',type:'number'},{k:'url',label:"Lien de l'annonce (https)"},
    {k:'externalId',label:'Identifiant de l’annonce sur la plateforme',hint:'Facultatif. Sert à identifier une annonce importée.'},{k:'title',label:'Titre',wide:1},{k:'description',label:'Description',type:'textarea',wide:1},{k:'keywords',label:'Mots-clés',wide:1}]},
  artisans:{title:'Artisan', fields:[
    {k:'name',label:'Nom',req:1},{k:'company',label:'Atelier / entreprise'},{k:'specialty',label:'Spécialité'},
    {k:'stage',label:'Étape',type:'select',options:sel('artisans')},{k:'city',label:'Ville'},{k:'region',label:'Région'},
    {k:'website',label:'Site (https)'},{k:'email',label:'E-mail'},{k:'phone',label:'Téléphone'},
    {k:'discount',label:'Remise obtenue (% du prix public)',type:'number'},{k:'delayDays',label:'Délai de préparation (jours)',type:'number'},
    {k:'capacity',label:'Capacité de production'},{k:'nextAction',label:'Prochaine action'},{k:'nextDate',label:'Date prochaine action',type:'date'},
    {k:'notes',label:'Notes',type:'textarea',wide:1}]},
  tickets:{title:'Ticket SAV', fields:[
    {k:'subject',label:'Objet',req:1,wide:1},{k:'orderId',label:'Commande liée',type:'ref',ref:'orders'},
    {k:'platform',label:'Plateforme',type:'select',options:C.PLATFORMS},{k:'status',label:'Statut',type:'select',options:sel('tickets')},
    {k:'priority',label:'Priorité',type:'select',options:[['haute','Haute'],['normale','Normale'],['basse','Basse']]},{k:'customer',label:'Client'}]},
  accounts:{title:'Compte', fields:[
    {k:'platform',label:'Plateforme ou outil',req:1},{k:'status',label:'Statut',type:'select',options:sel('accounts')},
    {k:'url',label:'Lien de connexion (https)'},{k:'login',label:'Identifiant (e-mail ou pseudo)',hint:'Jamais de mot de passe ici'},
    {k:'holder',label:'Titulaire'},{k:'vault',label:'Où est le mot de passe',hint:'Ex. Bitwarden › Pro › eBay'},
    {k:'twofa',label:'Double authentification',type:'select',options:[['non','Non activée'],['sms','SMS'],['app','Application'],['cle','Clé physique']]},
    {k:'clients',label:'Clients / marchés couverts'},{k:'notes',label:'Notes',type:'textarea',wide:1}]},
  tasks:{title:'Tâche', fields:[
    {k:'title',label:'Tâche',req:1,wide:1},{k:'area',label:'Domaine',type:'select',options:[['juridique','Juridique'],['associe','Associé'],['produits','Produits'],['plateformes','Plateformes'],['artisans','Artisans'],['outils','Outils']]},
    {k:'status',label:'Statut',type:'select',options:sel('tasks')},{k:'due',label:'Échéance',type:'date'},{k:'owner',label:'Responsable'},{k:'notes',label:'Notes',type:'textarea',wide:1}]}
};
C.titleOf = (col, r) => !r ? '—' : ({orders:r.ref, products:r.name, listings:r.title||C.titleOf('products',C.find('products',r.productId)), artisans:r.name, tickets:r.subject, accounts:r.platform, tasks:r.title})[col] || r.name || r.id;

/* ---------- Données ---------- */
C.COLS = ['orders','products','listings','artisans','tickets','accounts','tasks','journal'];
const live = {settings:null}; C.COLS.forEach(c=>live[c]=[]);
let demo = null;
C.data = () => demo || live;
C.list = col => C.data()[col] || [];
C.find = (col,id) => id ? C.list(col).find(r=>r.id===id) : null;
C.settings = () => { const s=C.data().settings||{}; return Object.assign({}, C.DEFAULT_SETTINGS, s, {fees:Object.assign({},C.DEFAULT_SETTINGS.fees,s.fees||{}), targets:Object.assign({},C.DEFAULT_SETTINGS.targets,s.targets||{})}); };
C.isDemo = () => !!demo;
C.caps = {db:null,user:null,assets:null,sample:null,mcp:null,downloads:null};
C.loaded = false;

C.save = async function(col, id, data){
  const body = Object.assign({}, data, {updatedAt:new Date().toISOString()});
  if (!id){ id=C.uid(); body.createdAt=body.updatedAt; }
  if (demo || !C.caps.db){
    const arr=C.data()[col]; const i=arr.findIndex(r=>r.id===id);
    const rec=Object.assign({}, i>=0?arr[i]:{}, body, {id}); if(i>=0) arr[i]=rec; else arr.unshift(rec);
    C.rerender(); return id;
  }
  const clean = Object.assign({}, body); delete clean.id;
  try { await C.caps.db.collection(col).doc(id).set(clean); }
  catch(e){ C.toast(e && e.code==='quota_exceeded' ? 'Base pleine : supprime des éléments anciens.' : "Enregistrement refusé : vérifie ton accès d'édition."); throw e; }
  return id;
};
C.patch = async (col,id,partial) => { const r=C.find(col,id)||{}; const merged=Object.assign({},r,partial); delete merged.id; return C.save(col,id,merged); };
C.remove = async function(col,id){
  if (demo || !C.caps.db){ const arr=C.data()[col]; const i=arr.findIndex(r=>r.id===id); if(i>=0) arr.splice(i,1); C.rerender(); return; }
  await C.caps.db.collection(col).doc(id).delete();
};
C.saveSettings = async function(s){
  if (demo || !C.caps.db){ C.data().settings=s; C.rerender(); return; }
  await C.caps.db.doc('config/settings').set(s);
};
C.log = async function(text, tag){ try{ await C.save('journal', null, {text, tag:tag||'note', at:new Date().toISOString(), author: C.me||null}); }catch(e){} };

/* ---------- Mode démo (exemples en mémoire, jamais enregistrés) ---------- */
C.demoData = function(){
  const offset=days=>{const date=new Date();date.setDate(date.getDate()-days);return C.dayKey(date);};
  const artisans=[
    {id:'a1',name:'Atelier Terre Claire',specialty:'Céramique',city:'Limoges',stage:'signe',discount:50,delayDays:2,nextAction:'Demander les visuels du prochain lot'},
    {id:'a2',name:'Les Étoffes du Nord',specialty:'Linge de maison',city:'Lille',stage:'discussion',nextAction:'Valider le tarif des nappes',nextDate:offset(0)},
    {id:'a3',name:'Maison Grain de Bois',specialty:'Objets en bois',city:'Annecy',stage:'contacte',nextAction:'Relancer après l’envoi du dossier',nextDate:offset(-4)},
    {id:'a4',name:'L’Atelier des Brumes',specialty:'Verre soufflé',city:'Nantes',stage:'a_contacter'},
    {id:'a5',name:'Fabrique du Rivage',specialty:'Arts de la table',city:'Biarritz',stage:'signe',discount:54,delayDays:3},
    {id:'a6',name:'Studio Papier Tissé',specialty:'Papeterie',city:'Lyon',stage:'refuse'}
  ];
  const products=[
    {id:'p1',name:'Vase en grès Dune',artisanId:'a1',category:'Céramique',status:'publie',platform:'ebay_fr',publicPrice:150,buyPrice:75,salePrice:150,shipCost:9,weightG:780,fragile:'oui',intl:'a_verifier',mfProof:'Exemple fictif',notes:'Envisager un double emballage.'},
    {id:'p2',name:'Service de table Sable',artisanId:'a5',category:'Arts de la table',status:'publie',platform:'ebay_fr',publicPrice:240,buyPrice:110,salePrice:240,shipCost:12,weightG:1680,fragile:'oui',mfProof:'Exemple fictif'},
    {id:'p3',name:'Nappe en lin Sauge',artisanId:'a2',category:'Textile',status:'a_valider',platform:'cdiscount',publicPrice:165,buyPrice:72,salePrice:165,shipCost:7,weightG:620,fragile:'non'},
    {id:'p4',name:'Plateau en chêne Aube',artisanId:'a3',category:'Objets en bois',status:'idee',platform:'ebay_fr',publicPrice:145,weightG:570},
    {id:'p5',name:'Duo de grands bols Falaise',artisanId:'a5',category:'Arts de la table',status:'valide',platform:'ebay_fr',publicPrice:130,buyPrice:51,salePrice:130,shipCost:9,weightG:900,fragile:'oui',mfProof:'Exemple fictif'}
  ];
  const orderSpecs=[
    [0,'recue','p1','ebay_fr'],[5,'transmise','p2','ebay_fr'],[2,'expediee','p1','ebay_de'],[3,'expediee','p2','amazon_fr'],
    [8,'livree','p2','ebay_fr'],[9,'livree','p1','ebay_de'],[3,'litige','p2','amazon_fr'],[13,'livree','p2','ebay_fr'],
    [16,'livree','p1','ebay_de'],[19,'livree','p2','ebay_fr'],[23,'livree','p2','ebay_fr'],[27,'remboursee','p1','ebay_de'],
    [36,'livree','p1','ebay_fr'],[44,'livree','p2','ebay_fr'],[59,'livree','p1','ebay_fr'],[76,'livree','p2','ebay_de']
  ];
  const orders=orderSpecs.map(([day,status,productId,platform],i)=>{
    const ref=products.find(p=>p.id===productId);
    const dispatched=['expediee','livree','litige'].includes(status);
    return {id:'o'+(i+1),ref:'EX-'+(1001+i),date:offset(day),status,productId,platform,qty:1,price:ref.salePrice,
      country:platform==='ebay_de'?'Allemagne':'France',customer:'Client fictif '+(i+1),
      carrier:dispatched?'colissimo':'',tracking:dispatched&&i!==3?'DEMO000'+(1001+i):'',
      transmittedAt:status==='recue'?'':offset(day),shippedAt:dispatched?offset(Math.max(0,day-1)):'',
      deliveredAt:status==='livree'?offset(Math.max(0,day-4)):''};
  });
  const tickets=[
    {id:'t1',subject:'Vérifier la réception du colis',orderId:'o3',platform:'ebay_de',status:'ouvert',priority:'haute',customer:'Client fictif 3',messages:[{at:offset(1),from:'client',text:'Bonjour, la date estimée est passée. Pouvez-vous vérifier mon suivi ?'}]},
    {id:'t2',subject:'Vérifier l’état du service reçu',orderId:'o7',platform:'amazon_fr',status:'attente_artisan',priority:'normale',messages:[{at:offset(2),from:'client',text:'Une pièce est arrivée ébréchée.'},{at:offset(1),from:'nous',text:'Merci, nous vérifions avec l’atelier.'}]}
  ];
  const listings=[
    {id:'l1',productId:'p1',platform:'ebay_fr',status:'en_ligne',lang:'fr',price:150,title:'Vase en grès Dune'},
    {id:'l2',productId:'p2',platform:'amazon_fr',status:'en_ligne',lang:'fr',price:240,title:'Service de table Sable'},
    {id:'l3',productId:'p1',platform:'ebay_de',status:'brouillon',lang:'de',price:150,title:'Steinzeugvase Dune'},
    {id:'l4',productId:'p5',platform:'ebay_fr',status:'brouillon',lang:'fr',price:130,title:'Duo de grands bols Falaise'}
  ];
  listings.push(
    {id:'le1',productId:'p1',platform:'etsy',status:'en_ligne',lang:'fr',price:150,title:'Vase Dune · Grès tourné à la main',description:'Grès émaillé, silhouette sculpturale et finition mate. Fiche de démonstration.',externalId:'DEMO-ETSY-01',demoStats:{views:624,favorites:37}},
    {id:'le2',productId:'p2',platform:'etsy',status:'en_ligne',lang:'fr',price:240,title:'Service Sable · Assiettes en grès',description:'Service de table en grès aux nuances de sable.',externalId:'DEMO-ETSY-02',demoStats:{views:391,favorites:24}},
    {id:'le3',productId:'p5',platform:'etsy',status:'brouillon',lang:'fr',price:130,title:'Duo de bols Falaise',description:'Duo de bols préparé pour la prochaine collection.',externalId:'DEMO-ETSY-03'},
    {id:'le4',productId:'p3',platform:'etsy',status:'en_ligne',lang:'fr',price:165,title:'Nappe Sauge · Lin lavé',description:'Linge de table en lin lavé, coloris sauge.',externalId:'DEMO-ETSY-04',demoStats:{views:215,favorites:18}},
    {id:'le5',productId:'p1',platform:'etsy',status:'pause',lang:'fr',price:150,title:'Vase Dune · Édition cadeau',description:'Annonce distincte pour illustrer une offre cadeau.',externalId:'DEMO-ETSY-05',demoStats:{favorites:9}}
  );
  orders.unshift(...[
    ['oe1','EX-ET-304','le1','recue',0],['oe2','EX-ET-303','le1','transmise',1],['oe3','EX-ET-302','le2','transmise',2],['oe4','EX-ET-301','le4','livree',5]
  ].map(([id,ref,listingId,status,days],i)=>{
    const listing=listings.find(l=>l.id===listingId);
    return {id,ref,listingId,status,date:offset(days),platform:'etsy',productId:listing.productId,price:listing.price,qty:1,country:'France',customer:'Acheteur fictif Etsy '+(i+1)};
  }));
  const accounts=[{id:'ac1',platform:'eBay (exemple)',status:'en_cours',vault:'Gestionnaire de mots de passe'}];
  const tasks=[
    {id:'tk1',title:'Valider le parcours de transmission avec l’atelier pilote',area:'artisans',status:'en_cours',due:offset(-2)},
    {id:'tk2',title:'Vérifier les conditions d’expédition des références fragiles',area:'produits',status:'a_faire',due:offset(0)},
    {id:'tk3',title:'Préparer les fiches des trois premières références',area:'produits',status:'fait'}
  ];
  const journal=[
    {id:'j1',text:'EX-1002 : délai de préparation à vérifier.',at:offset(0),tag:'orders'},
    {id:'j2',text:'Duo Falaise : brouillon eBay préparé.',at:offset(1),tag:'products'},
    {id:'j3',text:'Fabrique du Rivage : fiche partenaire ajoutée.',at:offset(2),tag:'artisans'}
  ];
  return {settings:null,orders,products,listings,artisans,tickets,accounts,tasks,journal};
};
C.setDemo = on => {
  demo = on ? (demo || C.demoData()) : null;
  C.closeDrawer(false);
  document.getElementById('q').value='';
  if(current==='market'&&routeParts.length>1){
    routeParts=routeParts.slice(0,1);
    history.replaceState(null,'',C.marketPath(routeParts[0]));
  }else if(recordId){
    recordId='';
    history.replaceState(null,'','#'+current);
  }
  if(C.loaded&&!C.caps.db) setLive(demo?'':'warn',demo?'Démonstration':'Session locale');
  C.rerender(true);
};


/* ---------- Navigation et rendu ---------- */
C.modules = {};
C.register = (key, mod) => { C.modules[key] = mod; };
C.workspaces = [
  { title:'Vue d’ensemble', icon:'home', views:[['apercu','Vue d’ensemble']] },
  { title:'Ventes', icon:'orders', views:[['commandes','Commandes'],['livraisons','Expéditions'],['sav','Service après-vente']] },
  { title:'Artisans', icon:'people', views:[['artisans','Artisans']] },
  { title:'Catalogue', icon:'box', views:[['produits','Références'],['annonces','Annonces']] },
  { title:'Pilotage', icon:'chart', views:[['performance','Performance'],['calcul','Simulateur de marge']] },
  { title:'Organisation', icon:'settings', secondary:true, views:[['lancement','Plan de lancement'],['fil','Journal interne'],['mails','Messagerie'],['comptes','Comptes et accès'],['reglages','Réglages']] }
];
const titles = Object.fromEntries(C.workspaces.flatMap(group => group.views));
titles.market='Plateformes';
const descriptions = {
  commandes:'Préparez la transmission à l’artisan, suivez les colis et gérez les incidents.',
  livraisons:'Suivi des transporteurs, dates d’expédition et preuves d’envoi.',
  sav:'Retrouvez les échanges et suivez les demandes liées à vos ventes.',
  artisans:'Gérez les prises de contact, les relances et les partenariats.',
  produits:'Sélectionnez les références, validez leur marge et préparez leur mise en vente.',
  annonces:'Gérez les fiches par plateforme et contrôlez la couverture de votre catalogue.',
  performance:'Analysez les ventes enregistrées, le résultat estimé et les canaux.',
  calcul:'Estimez le résultat d’une vente avant de décider de son prix.',
  lancement:'Organisez les démarches et le suivi du lancement.',
  fil:'Consignez les décisions, actions et notes d’équipe.',
  mails:'Consultez les conversations si votre messagerie est connectée.',
  comptes:'Retrouvez les accès marketplace et l’état des intégrations.',
  reglages:'Définissez les hypothèses de calcul et vos objectifs.'
};
const iconPaths = {
  home:'M3 10 12 3l9 7v10h-6v-6H9v6H3Z',
  orders:'M6 7V4h12v3m-14 0h16l1 13H3l1-13Zm4 4v1m8-1v1',
  people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-7-7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm5-3a3.5 3.5 0 0 1 0 7',
  box:'M3 7 12 2l9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M7.5 4.5l9 5',
  chart:'M4 4v16h16M8 15l4-4 3 2 5-6',
  settings:'M5 6h14M5 12h14M5 18h14M9 4v4m6 2v4m-5 2v4',
  search:'M19.5 19.5l-4-4m2-4a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  plus:'M12 5v14M5 12h14', arrow:'M4 12h15m-6-6 6 6-6 6',
  chevron:'m9 6 6 6-6 6', menu:'M4 6h16M4 12h16M4 18h16', close:'m6 6 12 12M18 6 6 18',
  alert:'M12 8v5m0 3v.1M10.4 4.4 2.8 18a1.4 1.4 0 0 0 1.2 2h16a1.4 1.4 0 0 0 1.2-2L13.6 4.4a1.8 1.8 0 0 0-3.2 0Z',
  message:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z',
  truck:'M3 5h12v11H3zm12 4h4l3 4v3h-7M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  calendar:'M4 6h16v15H4Zm0 5h16M8 3v5m8-5v5',
  check:'m5 12 4 4L19 6', download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
  tag:'M20 13 12 21l-9-9V3h9l8 8a1.4 1.4 0 0 1 0 2ZM7.5 7.5h.01',
  list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'
};
C.icon = function(name){
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  for (const [key,value] of Object.entries({viewBox:'0 0 24 24',class:'ico',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,value);
  const path = document.createElementNS(ns,'path');
  path.setAttribute('d',iconPaths[name] || iconPaths.list);
  svg.append(path);
  return svg;
};
C.button = (label, fn, {kind='',icon,small=false,disabled=false}={}) => h('button',{class:['btn',kind,small?'sm':''].filter(Boolean).join(' '),type:'button',onclick:fn,disabled},icon?C.icon(icon):null,label);
C.link = (label, view, id, cls='') => h('a',{class:cls,href:'#'+view+(id?'/'+encodeURIComponent(id):'')},label);
C.panel = (title, meta, action, ...body) => h('section',{class:'panel'},h('header',{class:'panel-head'},h('div',null,h('h2',{tabindex:'-1'},title),meta?h('p',null,meta):null),action),body);
C.segment = (items, value, onChange, label) => h('div',{class:'segments',role:'group','aria-label':label},items.map(([key,name,count])=>
  h('button',{class:'segment',type:'button','data-focus-key':label+'-'+key,'aria-pressed':String(value===key),onclick:()=>onChange(key)},name,count==null?null:h('span',{class:'segment-count'},count))));
C.scopeSearch = (label, placeholder=label) => {
  const input=h('input',{type:'search',class:'control',placeholder,'aria-label':label,value:C.query(),oninput:e=>{const q=document.getElementById('q');q.value=e.target.value;q.dispatchEvent(new Event('input'));}});
  input.dataset.focusKey='scope';
  return input;
};
C.lateOrders = () => C.list('orders').filter(o=>{
  if (!['recue','transmise'].includes(o.status)) return false;
  const artisan = C.find('artisans', C.find('products',o.productId)?.artisanId);
  return C.daysSince(o.date) > (C.num(artisan?.delayDays)||3);
});
let current = 'apercu', recordId = '', routeParts = [], lastKey;
C.marketPath=(platform,shop,listing)=>'#market/'+[platform,shop,listing].filter(Boolean).map(encodeURIComponent).join('/');
C.marketRoute=()=>({platform:routeParts[0]||'etsy',shop:routeParts[1]||'',listing:routeParts[2]||''});
C.current = () => current;
C.recordId = () => recordId;
C.go = (key, id) => {
  const hash = '#'+key+(id?'/'+encodeURIComponent(id):'');
  if (hash===location.hash){ if (id) C.modules[key]?.openRecord?.(id); return; }
  location.hash = hash;
};
function closeMenu(restore=false){
  const rail=document.getElementById('rail');
  rail.classList.remove('on');
  document.getElementById('mobileScrim').hidden=true;
  const menu=document.getElementById('menuBtn');
  menu.setAttribute('aria-expanded','false');
  if(restore) menu.focus();
}
function renderNavigation(){
  const active = C.workspaces.find(g=>g.views.some(([key])=>key===current));
  const nav = document.getElementById('nav'), admin = document.getElementById('adminNav');
  const signature=C.list('orders').filter(o=>o.status==='recue').length;
  nav.replaceChildren(); admin.replaceChildren();
  for (const group of C.workspaces){
    const here = group===active;
    const target=group.secondary?admin:nav;
    const link=h('a',{class:'nav-item'+(here?' on':''),href:'#'+group.views[0][0],onclick:e=>{if(e.currentTarget.hash===location.hash&&document.getElementById('rail').classList.contains('on'))closeMenu(true);},'aria-current':here?'location':null},
      C.icon(group.icon),h('span',null,group.title),
      group.icon==='orders' && signature?h('span',{class:'nav-count',title:'Commandes à transmettre'},signature):null);
    target.append(link);
  }
  const platform=C.marketRoute().platform;
  const marketNav=document.getElementById('marketNav');
  const marks={etsy:'E',ebay_fr:'e',ebay_com:'e',ebay_de:'e',amazon_fr:'a',cdiscount:'C',fnac:'F',manomano:'M',autre:'·'};
  const channels=[...C.PLATFORMS].sort(([a],[b])=>Number(b==='etsy')-Number(a==='etsy'));
  marketNav.replaceChildren(...channels.map(([key,name])=>{
    const here=current==='market'&&key===platform;
    return h('a',{class:'nav-item market-nav-link'+(here?' on':''),href:C.marketPath(key),'aria-current':here?'location':null,
      onclick:e=>{if(e.currentTarget.hash===location.hash&&document.getElementById('rail').classList.contains('on'))closeMenu(true);}},
      h('span',{class:'market-mark','data-platform':key,'aria-hidden':'true'},marks[key]),name);
  }));
  const sub=document.getElementById('subNav');
  sub.hidden=!active||active.views.length<2;
  sub.replaceChildren(...(active?.views||[]).map(([key,title])=>h('a',{href:'#'+key,'aria-current':key===current?'page':null},title)));
  document.getElementById('breadcrumb').textContent=active?.title||C.label(C.PLATFORMS,platform);
}
function renderMode(){
  const mode=document.getElementById('modeBar');
  mode.replaceChildren();
  if(!C.loaded && !demo) return;
  if(demo){
    mode.append(h('div',{class:'mode-banner'},h('div',null,h('strong',null,'Mode démo'),h('span',null,'Données fictives · modifications temporaires')),
      C.button('Quitter la démo',()=>C.setDemo(false),{kind:'ghost',small:true})));
  }else if(!C.caps.db){
    mode.append(h('div',{class:'mode-banner local'},h('div',null,h('strong',null,'Session temporaire'),h('span',null,'Les saisies disparaissent au rechargement')),
      C.button('Activer la démo',()=>C.setDemo(true),{kind:'ghost',small:true})));
  }
}
C.rerender = function(force=false){
  if (!C.ready) return;
  const root=document.getElementById('content');
  const active=document.activeElement;
  const focusKey=root.contains(active)?active.dataset?.focusKey:null;
  const selection=focusKey?[active.selectionStart,active.selectionEnd]:null;
  const scroll = window.scrollY;
  const title=document.getElementById('viewTitle');
  title.textContent=titles[current];
  const desc=document.getElementById('viewDescription');
  desc.textContent=descriptions[current]||'';
  document.getElementById('viewHead').hidden=['apercu','market'].includes(current);
  renderNavigation(); renderMode();
  root.replaceChildren();
  root.dataset.view=current;
  const host = h('div',{class:'workspace'+(force||lastKey!==current?' enter':'')});
  root.append(host);
  const mod=C.modules[current];
  if(C.loadError && !demo){
    host.append(C.empty('Données indisponibles','La console n’a pas pu se connecter à la base.','Recharger',()=>location.reload()));
  }else if(!C.loaded && !demo){
    host.append(h('div',{class:'panel loading',role:'status'},'Chargement de la console…'));
  }else if(mod){
    try{ mod.render(host); }catch(e){
      console.error(e); host.replaceChildren(C.empty('Écran indisponible','Rechargez la page pour réessayer.','Recharger',()=>location.reload()));
    }
  }else{
    host.append(C.empty('Écran indisponible','Le fichier de cet écran n’a pas pu être chargé.','Recharger',()=>location.reload()));
  }
  if(!force && lastKey===current){
    const next=focusKey&&Array.from(root.querySelectorAll('[data-focus-key]')).find(el=>el.dataset.focusKey===focusKey);
    if(next){next.focus({preventScroll:true});if(selection[0]!=null && next.setSelectionRange) next.setSelectionRange(...selection);}
    window.scrollTo(0,scroll);
  }
  lastKey=current;
};
function route(){
  const [key,...encoded]=location.hash.slice(1).split('/');
  const id=encoded[0];
  const next=Object.hasOwn(titles,key)?key:'apercu';
  let nextId='';
  try{ nextId=decodeURIComponent(id||''); }catch{}
  const nextParts=encoded.slice(0,3).map(part=>{try{return decodeURIComponent(part);}catch{return '';}});
  const marketChanged=next==='market'&&nextParts.join('/')!==routeParts.join('/');
  const changed=current!==next;
  const recordChanged=recordId!==nextId;
  if (next==='market'&&!C.PLATFORMS.some(([k])=>k===nextParts[0])) nextParts.splice(0,nextParts.length,'etsy');
  current=next; recordId=next==='market'?'':nextId; routeParts=nextParts;
  if(changed||marketChanged) document.getElementById('q').value='';
  closeMenu();
  C.closeDrawer(false);
  C.rerender(true);
  if(changed||marketChanged){
    window.scrollTo(0,0);
    (['apercu','market'].includes(current)?document.querySelector('#content h1'):document.getElementById('viewTitle'))?.focus({preventScroll:true});
  }
  if(recordId && (C.loaded||demo)) C.modules[current]?.openRecord?.(recordId);
  else if(recordChanged&&!changed && next==='commandes') document.querySelector('.order-list-shell h2')?.focus({preventScroll:true});
}
window.addEventListener('hashchange',route);


/* ---------- Composants ---------- */
C.toast = (msg) => { const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('on'),2400); };
C.empty = (title, text, actionLabel, fn) => h('div',{class:'empty'}, h('b',null,title), h('p',null,text), actionLabel? h('button',{class:'btn primary',onclick:fn},actionLabel):null);
C.section = (title, actions, ...body) => h('section',{class:'card'}, h('div',{class:'row between',style:'margin-bottom:10px'}, h('h2',{style:'margin:0'},title), h('div',{class:'row'},actions||null)), body);
C.kpi = (label, value, sub, tone) => h('div',{class:'card kpi'}, h('div',{class:'eyebrow'},label), h('div',{class:'v',style: tone?`color:var(--${tone})`:''},value), sub? h('div',{class:'s'},sub):null);
C.table = function(rows, cols, onClick){
  if (!rows.length) return null;
  const tb=h('tbody');
  rows.forEach(r=>tb.append(h('tr',{class:onClick?'click':'',onclick:onClick?()=>onClick(r):null},cols.map((c,i)=>{
    const value=c.v(r);
    return h('td',{class:c.r?'r num':''},i===0&&onClick? h('button',{class:'row-link',type:'button',onclick:e=>{e.stopPropagation();onClick(r);}},value):value);
  }))));
  return h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('thead',null,h('tr',null,cols.map(c=>h('th',{class:c.r?'r':'',scope:'col'},c.t)))), tb));
};
C.filterBar = function(state, opts){ // opts: [{k,label,options}] + search
  const bar=h('div',{class:'row'});
  opts.forEach(o=>{ const s=h('select',{class:'btn',id:'f_'+o.k,'aria-label':o.label,onchange:e=>{state[o.k]=e.target.value; C.rerender();}}, h('option',{value:''},o.label), o.options.map(([v,l])=>h('option',{value:v},l))); s.value=state[o.k]||''; bar.append(s); });
  return bar;
};
C.normalize = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
C.match = (r,q) => !q || C.normalize(JSON.stringify(r)).includes(C.normalize(q));
C.query = () => (document.getElementById('q').value||'').trim();

/* ---------- Tiroir & formulaires ---------- */
const drawer=document.getElementById('drawer'), scrim=document.getElementById('scrim');
let drawerReturnFocus=null;
C.closeDrawer = (restore = true) => {
  const wasOpen=drawer.classList.contains('on');
  drawer.classList.remove('on'); scrim.classList.remove('on'); drawer.setAttribute('aria-hidden','true'); drawer.inert=true;
  if(restore && wasOpen && drawerReturnFocus && drawerReturnFocus.isConnected) drawerReturnFocus.focus();
};
scrim.onclick = C.closeDrawer; document.getElementById('dClose').onclick=C.closeDrawer;
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && drawer.classList.contains('on')) C.closeDrawer(); });
C.openDrawer = function(title, bodyNodes, footNodes){
  if(!drawer.classList.contains('on')) drawerReturnFocus=document.activeElement;
  document.getElementById('dTitle').textContent=title;
  const b=document.getElementById('dBody'), f=document.getElementById('dFoot'); b.textContent=''; f.textContent='';
  b.append(...[].concat(bodyNodes).filter(Boolean)); f.append(...[].concat(footNodes||[]).filter(Boolean));
  drawer.classList.add('on'); scrim.classList.add('on'); drawer.setAttribute('aria-hidden','false'); drawer.inert=false;
  requestAnimationFrame(()=>{if(drawer.classList.contains('on')) (b.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])')||document.getElementById('dClose')).focus();});
};
drawer.addEventListener('keydown',e=>{
  if(e.key!=='Tab') return;
  const items=[...drawer.querySelectorAll('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')].filter(el=>el.getClientRects().length>0);
  if(!items.length) return;
  const first=items[0], last=items[items.length-1];
  if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
});
C.fieldInput = function(f, val, allowed){
  const id='fld_'+f.k;
  let input;
  if (f.type==='select'){ input=h('select',{id}, h('option',{value:''},'—'), f.options.map(([v,l])=>h('option',{value:v},l))); input.value=val??''; }
  else if (f.type==='ref'){ input=h('select',{id}, h('option',{value:''},'—'), C.list(f.ref).filter(r=>!allowed||allowed(r)).map(r=>h('option',{value:r.id},C.titleOf(f.ref,r)))); input.value=val??''; }
  else if (f.type==='textarea'){ input=h('textarea',{id}); input.value=val??''; }
  else { input=h('input',{id,type:f.type==='number'?'number':f.type==='date'?'date':'text',step:f.type==='number'?'any':null}); input.value=val??''; }
  if(f.req) input.setAttribute('aria-required','true');
  if(f.hint) input.setAttribute('aria-describedby',id+'_hint');
  return h('div',{class:'field',style:f.wide?'grid-column:1/-1':''}, h('label',{for:id},f.label+(f.req?' *':'')), input, f.hint? h('div',{class:'hint',id:id+'_hint'},f.hint):null);
};
C.readForm = function(fields){ const out={}; fields.forEach(f=>{ const el=document.getElementById('fld_'+f.k); if(!el) return; out[f.k]= f.type==='number' ? (el.value===''?'':C.num(el.value)) : el.value; }); return out; };
const formGroups={
  orders:[
    ['Identification',['ref','date','platform','status']],
    ['Article et prix',['productId','listingId','qty','price','buy','shipCost']],
    ['Livraison',['country','customer','carrier','tracking','shippedAt','deliveredAt','notes']]
  ],
  artisans:[
    ['Atelier et contact',['name','company','specialty','stage','city','region','website','email','phone']],
    ['Conditions du partenariat',['discount','delayDays','capacity']],
    ['Suivi',['nextAction','nextDate','notes']]
  ],
  products:[
    ['Fiche de référence',['name','artisanId','category','status','platform']],
    ['Prix et expédition',['publicPrice','buyPrice','salePrice','shipCost','weightG','fragile','intl']],
    ['Critères et observations',['mfProof','demand','notes']]
  ],
  listings:[
    ['Canal et conditions',['productId','platform','status','lang','price','url','externalId']],
    ['Contenu de l’annonce',['title','description','keywords']]
  ]
};
C.openForm = function(col, rec, opts={}){
  const schema=C.schemas[col];
  rec=rec||opts.seed||{};
  const defaults=opts.defaults||{};
  const field=f=>C.fieldInput(f,rec[f.k]??defaults[f.k]??(f.type==='date'&&f.k==='date'?C.today():''),opts.recordFilter?.[f.k]);
  const groups=formGroups[col];
  const form=h('form',{id:'recordForm',class:'record-form',novalidate:true},
    groups?groups.map(([title,keys])=>h('fieldset',{class:'form-group'},h('legend',null,title),
      h('div',{class:'fields2'},keys.map(k=>field(schema.fields.find(f=>f.k===k)))))):
      h('div',{class:'fields2'},schema.fields.map(field)),
    opts.extra?opts.extra(rec):null);
  const save=h('button',{type:'submit',form:'recordForm',class:'btn primary'},'Enregistrer');
  const message=h('p',{class:'small muted form-note',role:'status'},C.isDemo()?'Mode démo. Les modifications sont temporaires.':'Les champs marqués d’un astérisque sont obligatoires.');
  form.prepend(message);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(save.disabled) return;
    form.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
    const data={...rec,...C.readForm(schema.fields)};
    delete data.id;
    const missing=schema.fields.find(f=>f.req&&!String(data[f.k]??'').trim());
    const outOfRange=col==='orders'&&data.qty!==''&&(!Number.isInteger(data.qty)||data.qty<1);
    const selectedListing=col==='orders'&&data.listingId?C.find('listings',data.listingId):null;
    if(selectedListing){ data.platform ||= selectedListing.platform; data.productId ||= selectedListing.productId; }
    const mismatch=col==='orders'&&data.listingId&&(!selectedListing||data.platform!==selectedListing.platform||data.productId!==selectedListing.productId);
    const contextError=opts.submitCheck?.(data);
    if(contextError){ message.textContent=contextError; C.toast(contextError); return; }
    if(missing||outOfRange||mismatch){
      const input=document.getElementById('fld_'+(missing?.k||(mismatch?'listingId':'qty')));
      input.setAttribute('aria-invalid','true');input.focus();
      const error=missing?'Champ requis : '+missing.label:mismatch?'L’annonce doit correspondre au produit et à la plateforme.':'La quantité doit être un entier positif.';
      message.textContent=error;C.toast(error);
      return;
    }
    save.disabled=true;
    try{
      const id=await C.save(col,rec.id||null,data);
      if(!rec.id) void C.log(schema.title+' · '+C.titleOf(col,{id,...data}),col);
      C.toast('Enregistré');C.closeDrawer();opts.onSaved?.(id);
    }catch{save.disabled=false;}
  });
  let remove=null;
  if(rec.id){
    let armed=false;
    remove=C.button('Supprimer',async ()=>{
      if(!armed){
        armed=true;remove.textContent='Confirmer la suppression';
        setTimeout(()=>{armed=false;remove.textContent='Supprimer';},3500);
        return;
      }
      remove.disabled=true;
      try{await C.remove(col,rec.id);C.toast('Supprimé');C.closeDrawer();}
      catch{C.toast('Suppression refusée. Réessayez.');remove.disabled=false;}
    },{kind:'danger'});
  }
  C.openDrawer((rec.id?'Modifier · ':'Créer · ')+schema.title,[form],[save,C.button('Annuler',()=>C.closeDrawer()), remove]);
};

/* ---------- Photos (stockage) ---------- */
C.uploadPhotos = async function(files){
  const a=demo?null:C.caps.assets; const out=[];
  if (!a){ C.toast("Le stockage de photos n'est pas disponible ici."); return out; }
  for (const f of files){ if(!/^image\//.test(f.type)){ C.toast('Seules les images sont acceptées'); continue; }
    try{ const r=await a.upload(f); out.push({id:r.id,url:r.url,at:new Date().toISOString(),name:f.name}); }catch(e){ C.toast('Envoi refusé : '+(e&&e.message||'erreur')); } }
  return out;
};

/* ---------- Export CSV ---------- */
C.exportCSV = async function(name, rows, cols){
  const esc=v=>{ const raw=String(v??''); const s=/^[=+@\t\r]|^-(?![0-9])/.test(raw)?String.fromCharCode(39)+raw:raw; return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; };
  const csv='﻿'+[cols.map(c=>esc(c.t)).join(';'), ...rows.map(r=>cols.map(c=>esc(c.csv?c.csv(r):'')).join(';'))].join('\n');
  if (demo || !C.caps.downloads){
    try{ const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}), url=URL.createObjectURL(blob), a=h('a',{href:url,download:name+'-'+C.today()+'.csv'}); document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); C.toast('Export téléchargé'); }
    catch(e){ C.toast('Export indisponible dans ce navigateur'); }
    return;
  }
  try{ await C.caps.downloads.save({filename:name+'-'+C.today()+'.csv', data:csv}); }catch(e){ if(e && e.code!=='cancelled') C.toast('Export annulé'); }
};


/* ---------- Outils communs ---------- */
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();document.getElementById('viewMain').focus();});
C.getTheme = () => document.documentElement.dataset.theme||'system';
C.setTheme = theme => {
  if(!['system','light','dark'].includes(theme)) return;
  if(theme==='system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=theme;
  try{localStorage.setItem('atelier-theme',theme);}catch{}
};
try{C.setTheme(localStorage.getItem('atelier-theme')||'system');}catch{}
const finder=document.getElementById('finder');
const finderInput=document.getElementById('finderInput');
const results=document.getElementById('finderResults');
const recordSources=[
  ['orders','commandes','Commande',o=>[o.ref,o.customer,C.find('products',o.productId)?.name]],
  ['artisans','artisans','Artisan',a=>[a.name,a.company,a.city,a.specialty]],
  ['products','produits','Référence',p=>[p.name,p.category,C.find('artisans',p.artisanId)?.name]],
  ['listings','annonces','Annonce',a=>[C.titleOf('listings',a),C.label(C.PLATFORMS,a.platform)]],
  ['tickets','sav','Ticket SAV',t=>[t.subject,t.customer]]
];
function searchResults(){
  const raw = finderInput.value.trim();
  const terms=C.normalize(raw).split(/\s+/).filter(Boolean);
  const match=text=>terms.every(t=>C.normalize(text).includes(t));
  const pages=Object.entries(titles).filter(([key,label])=>match(label+' '+(descriptions[key]||''))).map(([key,label])=>[key,'',label,'Écran']);
  if(raw) pages.unshift(...C.PLATFORMS.filter(([,label])=>match(label)).map(([key,label])=>['market',key,label,'Plateforme']));
  const records=raw?recordSources.flatMap(([col,key,type,fields])=>C.list(col).filter(r=>match(fields(r).join(' '))).slice(0,4).map(r=>[key,r.id,C.titleOf(col,r),type])):[];
  const hits=[...records,...pages].slice(0,12);
  results.replaceChildren(...hits.map(([view,id,label,type])=>
    C.link(h('span',null,h('strong',null,label),h('small',null,type),C.icon('arrow')),view,id,'finder-item')));
  if(!hits.length) results.append(h('p',{class:'muted'},'Aucun résultat pour « '+raw+' ».'));
}
document.getElementById('searchBtn').onclick=()=>{
  finderInput.value=''; searchResults(); finder.showModal(); finderInput.focus();
};
finderInput.addEventListener('input',searchResults);
finderInput.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key==='ArrowDown')&&results.querySelector('a')){
    e.preventDefault();
    if(e.key==='Enter') results.querySelector('a').click(); else results.querySelector('a').focus();
  }
});
results.addEventListener('click',e=>{
  const link=e.target.closest('a');
  if(!link) return;
  finder.close();
  if(link.hash===location.hash){
    e.preventDefault();
    if(recordId) C.modules[current]?.openRecord?.(recordId);
  }
});
document.getElementById('finderClose').onclick=()=>finder.close();
document.getElementById('menuBtn').onclick=()=>{
  const rail=document.getElementById('rail');
  if(rail.classList.contains('on')){ closeMenu(true); return; }
  rail.classList.add('on');
  document.getElementById('mobileScrim').hidden=false;
  document.getElementById('menuBtn').setAttribute('aria-expanded','true');
  document.getElementById('railClose').focus();
};
document.getElementById('railClose').onclick=()=>closeMenu(true);
document.getElementById('mobileScrim').onclick=()=>closeMenu(true);
const focusable='a[href],button:not([disabled])';
document.getElementById('rail').addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!e.currentTarget.classList.contains('on')) return;
  const elements=Array.from(e.currentTarget.querySelectorAll(focusable)).filter(el=>el.getClientRects().length);
  if(e.shiftKey&&document.activeElement===elements[0]){e.preventDefault();elements.at(-1)?.focus();}
  if(!e.shiftKey&&document.activeElement===elements.at(-1)){e.preventDefault();elements[0]?.focus();}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.getElementById('rail').classList.contains('on')) closeMenu(true);
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!drawer.classList.contains('on')){
    e.preventDefault();
    if(finder.open) finder.close(); else document.getElementById('searchBtn').click();
  }
});
document.getElementById('createBtn').onclick=()=>{
  const items=[
    ['orders','Commande','orders','commandes',{status:'recue',qty:1}],
    ['artisans','Artisan','people','artisans',{stage:'a_contacter'}],
    ['products','Référence','box','produits',{status:'idee'}],
    ['listings','Annonce','tag','annonces',{status:'brouillon',lang:'fr',platform:'ebay_fr'}],
    ['tickets','Ticket SAV','message','sav',{status:'ouvert',priority:'normale'}],
    ['tasks','Tâche','list','lancement',{status:'a_faire'}]
  ];
  C.openDrawer('Créer une fiche',h('div',{class:'quick-create'},items.map(([col,label,icon,view,defaults])=>
    C.button(label,()=>{
      const onSaved=id=>C.go(view,view==='lancement'?null:id);
      if(col==='listings'&&C.modules.annonces?.newFor) C.modules.annonces.newFor(null,defaults.platform,onSaved);
      else C.openForm(col,null,{defaults,onSaved});
    },{icon}))));
};
let qTimer;
document.getElementById('q').addEventListener('input',()=>{
  clearTimeout(qTimer); qTimer=setTimeout(()=>C.rerender(),100);
});
function setLive(kind,text){
  const live=document.getElementById('live');
  live.className='live '+kind;
  live.querySelector('span').textContent=text;
}
C.setLive=setLive;


async function boot(){
  if (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).get('demo')==='1') demo=C.demoData();
  C.ready=true; route();
  const use = typeof window.claude?.use==='function' ? async n=>{try{return await window.claude.use(n);}catch{return null;}} : async()=>null;
  const [db,user,assets,sample,mcp,downloads] = await Promise.all(['db','user','assets','sample','mcp','downloads'].map(use));
  Object.assign(C.caps,{db,user,assets,sample,mcp,downloads});
  if (user){ try{ C.me = await user.id(); }catch(e){} }
  if (!db){ C.loaded=true; setLive(demo?'':'warn',demo?'Démonstration':'Session locale'); route(); return; }
  setLive('', 'Synchronisation…');
  let pending = new Set([...C.COLS,'settings']);
  const timer=setTimeout(()=>{ if(pending.size){ C.loadError=true; C.loaded=true; setLive('warn','Données injoignables'); C.rerender(); } },10000);
  const done = k => { pending.delete(k); if(!pending.size){ clearTimeout(timer); C.loadError=false; setLive('ok','En direct'); } };
  const onErr = k => e => { console.warn(k,e); C.loadError=true; C.loaded=true; setLive('warn','Données indisponibles'); C.rerender(); };
  let rT; const soon=()=>{ clearTimeout(rT); rT=setTimeout(()=>{ C.loaded=true; C.rerender(); },40); };
  C.COLS.forEach(col=>{
    db.collection(col).onSnapshot(snap=>{ live[col]=snap.docs.map(d=>Object.assign({id:d.id}, d.data())).sort((a,b)=>String(b.date||b.at||b.updatedAt||'').localeCompare(String(a.date||a.at||a.updatedAt||''))); if(!snap.metadata.fromCache) done(col); soon(); }, onErr(col));
  });
  db.doc('config/settings').onSnapshot(s=>{ live.settings = s.exists ? s.data() : null; if(!s.metadata.fromCache) done('settings'); soon(); }, onErr('settings'));
}
if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot,0);
})();

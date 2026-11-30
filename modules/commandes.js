(function(){
  'use strict';
  const C=window.C, h=C.h;
  const ui={view:'all',platform:'',status:''};
  const product=o=>C.find('products',o.productId);
  const artisan=o=>C.find('artisans',product(o)?.artisanId);
  const label=o=>o.ref||'Commande sans référence';
  const productName=o=>product(o)?.name||'Référence non renseignée';
  const status=o=>o.status||'recue';
  const phases=[
    ['recue','Reçue'],['transmise','Chez l’artisan'],['expediee','Expédiée'],['livree','Livrée']
  ];
  const views=[
    ['all','Toutes',()=>true],
    ['to-send','À transmettre',o=>status(o)==='recue'],
    ['with-artisan','Chez l’artisan',o=>status(o)==='transmise'],
    ['in-transit','En transit',o=>status(o)==='expediee'],
    ['incident','Incidents',o=>['litige','retour'].includes(status(o))],
    ['closed','Clôturées',o=>['livree','annulee','remboursee'].includes(status(o))]
  ];
  const start=()=>C.openForm('orders',null,{defaults:{status:'recue',qty:1},onSaved:id=>C.go('commandes',id)});
  const orderLink=(title,id,cls='')=>C.link(title,'commandes',id,cls);
  const stamp=(o,key)=>o[key]?C.date(o[key]):'—';
  function tracking(o){
    const url=C.isDemo()?null:C.trackingUrl(o.carrier,o.tracking);
    return url?h('a',{href:url},o.tracking):o.tracking||'—';
  }
  function dataFields(fields){
    return h('dl',{class:'order-fields'},fields.map(([term,value])=>h('div',null,h('dt',null,term),h('dd',null,value||'—'))));
  }
  function block(title,...children){return h('section',{class:'order-section'},h('h3',null,title),children);}
  function message(o){
    const address=o.country?o.country:'[pays à renseigner]';
    return ['Bonjour,','','Voici une commande à préparer.','Référence : '+label(o),'Produit : '+productName(o),'Quantité : '+(C.num(o.qty)||1),'Pays de livraison : '+address,'Adresse et coordonnées de livraison : [à compléter avant envoi]','','Merci de nous confirmer la prise en charge, puis de nous transmettre le transporteur et le numéro de suivi.','Merci !'].join('\n');
  }
  async function copy(text, preview){
    try{await navigator.clipboard.writeText(text);C.toast('Message copié');}
    catch{preview.open=true;const range=document.createRange();range.selectNodeContents(preview.querySelector('pre'));window.getSelection()?.removeAllRanges();window.getSelection()?.addRange(range);C.toast('Sélection prête à être copiée');}
  }
  async function changeStatus(o,next,extra={}){
    const partial={...extra,status:next};
    if(next==='transmise'&&!o.transmittedAt) partial.transmittedAt=C.today();
    if(next==='expediee'&&!o.shippedAt&&!partial.shippedAt) partial.shippedAt=C.today();
    if(next==='livree'&&!o.deliveredAt) partial.deliveredAt=C.today();
    try{
      await C.patch('orders',o.id,partial);
      void C.log('Commande '+label(o)+' : '+C.label(C.STATUS.orders,next),'orders');
      C.toast('Statut mis à jour');
      return true;
    }catch{return false;}
  }
  function withButton(label,fn,options={}){
    return C.button(label,async e=>{
      const button=e.currentTarget;
      button.disabled=true;
      try{await fn();}finally{button.disabled=false;}
    },options);
  }
  function ship(o){
    const transport=h('select',{id:'shipCarrier'},C.CARRIERS.map(([key,name])=>h('option',{value:key},name)));
    transport.value=o.carrier||'colissimo';
    const number=h('input',{id:'shipNumber',value:o.tracking||'',autocomplete:'off'});
    const date=h('input',{id:'shipDate',type:'date',value:o.shippedAt||C.today()});
    const field=(id,name,control)=>h('div',{class:'field'},h('label',{for:id},name),control);
    C.openDrawer('Enregistrer l’expédition',[
      h('p',{class:'muted'},label(o)+' · '+productName(o)),
      field('shipCarrier','Transporteur',transport),
      field('shipNumber','Numéro de suivi',number),
      field('shipDate','Date d’expédition',date)
    ],[withButton('Marquer comme expédiée',async ()=>{
      if(!number.value.trim()){C.toast('Saisissez le numéro de suivi.');number.focus();return;}
      if(await changeStatus(o,'expediee',{carrier:transport.value,tracking:number.value.trim(),shippedAt:date.value||C.today()}))C.closeDrawer();
    },{kind:'primary'}),C.button('Annuler',()=>C.closeDrawer())]);
  }
  function incident(o){
    C.openForm('tickets',null,{defaults:{orderId:o.id,platform:o.platform,customer:o.customer,status:'ouvert',priority:'normale'},onSaved:id=>C.go('sav',id)});
  }
  function nextAction(o, late){
    const stage=status(o), content=[];
    let title, body;
    if(stage==='recue'){
      const draft=message(o);
      const preview=h('details',null,h('summary',null,'Voir le message à transmettre'),h('pre',null,draft));
      title='Transmettre la commande';
      body=artisan(o)?'Préparez le message pour '+artisan(o).name+' et envoyez-le dans votre canal habituel.':'L’artisan n’est pas renseigné. Associez un produit et son atelier, ou complétez le message avant de l’envoyer.';
      content.push(h('div',{class:'row'},
        C.button('Copier le message',()=>copy(draft,preview),{kind:'primary',icon:'message'}),
        withButton('Marquer comme transmise',()=>changeStatus(o,'transmise'))),preview);
    }else if(stage==='transmise'){
      title=late?'Relancer l’artisan':'Attendre l’expédition de l’atelier';
      body=late?'Le délai de préparation est dépassé. Vérifiez la situation avec l’atelier.':'Dès réception du numéro de suivi, renseignez les informations d’expédition.';
      content.push(C.button('Saisir l’expédition',()=>ship(o),{kind:'primary',icon:'truck'}));
    }else if(stage==='expediee'){
      title='Suivre la livraison';
      body=o.tracking?'Vérifiez le statut chez le transporteur, puis confirmez la livraison ici.':'Ce colis n’a pas de numéro de suivi. Complétez-le ou confirmez une livraison déjà vérifiée.';
      content.push(h('div',{class:'row'},withButton('Marquer comme livrée',()=>changeStatus(o,'livree'),{kind:'primary',icon:'check'}),
        C.button('Modifier le suivi',()=>ship(o),{icon:'truck'})));
    }else if(['litige','retour'].includes(stage)){
      title='Suivre l’incident';
      body='Consultez les tickets liés à cette commande ou ajoutez un échange dans le SAV.';
      content.push(C.button('Créer un ticket SAV',()=>incident(o),{kind:'primary',icon:'message'}));
    }else{
      title='Commande clôturée';
      body='Les informations et les tickets associés restent consultables.';
    }
    return h('section',{class:'detail-action'},h('h3',null,title),h('p',null,body),content);
  }
  function timeline(o){
    const current=phases.findIndex(([key])=>status(o)===key);
    if(current<0) return null;
    const date=[o.date,o.transmittedAt,o.shippedAt,o.deliveredAt];
    return h('ol',{class:'order-steps','aria-label':'Étapes de la commande'},phases.map(([,name],i)=>
      h('li',{'data-step':i===current?'current':i<current?'past':'future','aria-current':i===current?'step':null},name,date[i]?h('div',{class:'small muted'},C.date(date[i])):null)));
  }
  function margin(o){
    const b=C.calc.order(o);
    const complete=String(o.price??'').trim()!=='' && String((o.buy!==''&&o.buy!=null?o.buy:product(o)?.buyPrice)??'').trim()!=='';
    const color=b.net<0?'var(--bad)':b.margin*100<C.settings().targetMargin?'var(--warn)':'var(--good)';
    const amount=(label,value,style)=>h('div',null,h('small',null,label),h('strong',{style},value));
    const breakdown=[['Achat auprès de l’artisan',b.buy],['Livraison',b.ship],['Commission plateforme',b.fee],['Cotisations',b.cot],['Promotion',b.promo],['Provision retours',b.ret]];
    return block('Économie de la vente',
      h('div',{class:'order-amount'},amount('Montant',C.eur(b.price)),amount('Résultat estimé',complete?C.eur(b.net):'—',complete?'color:'+color:null),amount('Marge estimée',complete?C.pct(b.margin):'—')),
      complete?h('details',null,h('summary',{class:'small'},'Voir le détail des coûts'),dataFields(breakdown.map(([key,val])=>[key,C.eur(val)]))):h('p',{class:'small muted'},'Renseignez le prix de vente et le prix d’achat pour calculer la marge.'));
  }
  function service(o){
    const tickets=C.list('tickets').filter(t=>t.orderId===o.id);
    const photos=Array.isArray(o.photos)?o.photos:[];
    return block('SAV et preuves d’envoi',h('div',{class:'row'},
      C.button('Créer un ticket SAV',()=>incident(o),{icon:'message',small:true}),
      C.link('Gérer les expéditions','livraisons',o.id,'btn sm')),
      tickets.length?h('ul',{class:'mini-list'},tickets.map(t=>h('li',null,C.link([h('strong',null,t.subject),C.pill('tickets',t.status)],'sav',t.id)))):h('p',{class:'small muted'},'Aucun ticket lié à cette commande.'),
      photos.length?h('div',{class:'row'},photos.map(ph=>h('a',{href:ph.url},ph.name||'Photo du colis'))):null);
  }
  function detail(o,late){
    const partner=artisan(o), ref=product(o), listing=C.find('listings',o.listingId);
    return h('article',{class:'panel order-detail','aria-labelledby':'orderHeading'},
      h('div',{class:'order-mobile-back'},orderLink('← Liste des commandes',null,'btn ghost')),
      h('header',{class:'panel-head'},
        h('div',null,h('p',null,C.label(C.PLATFORMS,o.platform)+' · '+stamp(o,'date')),h('h2',{id:'orderHeading',tabindex:'-1'},label(o))),
        h('div',{class:'row'},C.pill('orders',status(o)),late?h('span',{class:'pill bad'},'Délai dépassé'):null,C.button('Modifier',()=>C.openForm('orders',C.find('orders',o.id)||o),{small:true}))),
      h('div',{class:'detail-body'},
        timeline(o),nextAction(o,late),
        block('Commande et expédition',dataFields([
          ['Référence',ref?C.link(ref.name,'produits',ref.id):productName(o)],
          ['Artisan',partner?C.link(partner.name,'artisans',partner.id):'—'],
          ...(listing?[['Annonce',h('a',{href:C.marketPath(listing.platform,partner?.id||'a-classer',listing.id)},C.titleOf('listings',listing))]]:[]),
          ['Client',o.customer],['Pays de livraison',o.country],['Quantité',String(C.num(o.qty)||1)],
          ['Transporteur',o.carrier?C.label(C.CARRIERS,o.carrier):'—'],['N° de suivi',tracking(o)],['Expédiée le',stamp(o,'shippedAt')]
        ]),o.notes?h('p',{class:'small muted',style:'white-space:pre-wrap'},o.notes):null),
        margin(o),service(o),
        h('details',null,h('summary',{class:'small'},'Changer le statut manuellement'),
          h('div',{class:'row',style:'margin-top:8px'},C.STATUS.orders.map(([key,name])=>withButton(name,()=>changeStatus(o,key),{small:true,disabled:status(o)===key}))))));
  }
  const cols=[
    {t:'Référence',csv:o=>o.ref},{t:'Date',csv:o=>o.date},{t:'Produit',csv:o=>product(o)?.name},
    {t:'Artisan',csv:o=>artisan(o)?.name},{t:'Plateforme',csv:o=>C.label(C.PLATFORMS,o.platform)},
    {t:'Pays',csv:o=>o.country},{t:'Montant',csv:o=>C.calc.order(o).price.toFixed(2).replace('.',',')},
    {t:'Résultat estimé',csv:o=>C.calc.order(o).net.toFixed(2).replace('.',',')},
    {t:'Statut',csv:o=>C.label(C.STATUS.orders,status(o))},{t:'Suivi',csv:o=>o.tracking}
  ];
  function select(label,value,options,onchange){
    const el=h('select',{class:'btn','aria-label':label,onchange:e=>onchange(e.target.value)},options.map(([key,text])=>h('option',{value:key},text)));
    el.value=value;
    return el;
  }
  function orderList(rows,selected,late){
    return h('div',{class:'order-results'},rows.map(o=>
      h('a',{class:'order-result',href:'#commandes/'+encodeURIComponent(o.id),'aria-current':selected?.id===o.id?'true':null},
        h('div',null,h('strong',null,label(o)),h('span',{class:'small muted'},productName(o))),
        h('b',{class:'order-cost'},C.eur(C.calc.order(o).price)),
        h('span',{class:'small muted'},[C.label(C.PLATFORMS,o.platform),C.date(o.date)].join(' · ')),
        h('span',{class:'order-pill'},late.has(o.id)?h('span',{class:'pill bad'},'En retard'):C.pill('orders',status(o))))));
  }
  C.register('commandes',{
    openRecord(id){if(C.find('orders',id))document.getElementById('orderHeading')?.focus({preventScroll:true});},
    render(root){
      const orders=C.list('orders'), late=new Set(C.lateOrders().map(o=>o.id));
      if(!orders.length){
        root.append(C.empty('Aucune commande enregistrée','Ajoutez une vente reçue sur une marketplace pour la transmettre à son artisan.','Nouvelle commande',start));
        return;
      }
      const q=C.query();
      const base=orders.filter(o=>(!ui.platform||o.platform===ui.platform)&&(!ui.status||status(o)===ui.status)
        && (!q||C.match(o,q)||C.match(product(o)||{},q)||C.match(artisan(o)||{},q)));
      const visible=base.filter((views.find(x=>x[0]===ui.view)||views[0])[2]);
      const requested=C.find('orders',C.recordId());
      const selected=requested||visible[0];
      const toolbar=h('div',{class:'orders-filter'},
        C.scopeSearch('Rechercher dans les commandes','Référence, client, artisan…'),
        C.segment(views.map(([key,name,fn])=>[key,name,base.filter(fn).length]),ui.view,key=>{ui.view=key;C.rerender();},'Vues de commandes'),
        h('div',{class:'row'},
          select('Filtrer par canal',ui.platform,[['','Tous les canaux'],...C.PLATFORMS],value=>{ui.platform=value;C.rerender();}),
          select('Filtrer par statut',ui.status,[['','Tous les statuts'],...C.STATUS.orders],value=>{ui.status=value;ui.view='all';C.rerender();})));
      const list=C.panel('Liste des commandes',visible.length+' affichée'+(visible.length===1?'':'s'),null,toolbar,
        visible.length?orderList(visible,selected,late):C.empty('Aucune commande trouvée','Ajustez la recherche ou les filtres.','Réinitialiser les filtres',()=>{
          ui.status='';ui.view='all';ui.platform='';document.getElementById('q').value='';C.rerender();
        }));
      list.classList.add('order-list-shell');
      root.append(h('div',{class:'toolbar'},
        h('span',{class:'small muted'},orders.length+' enregistrées · '+late.size+' en retard'),
        h('div',{class:'row'},C.button('Exporter CSV',()=>C.exportCSV('commandes',visible,cols),{icon:'download',disabled:!visible.length}),C.button('Nouvelle commande',start,{kind:'primary',icon:'plus'}))),
        h('div',{class:'workbench','data-record':String(!!requested)},list,selected?detail(selected,late.has(selected.id)):C.empty('Aucune commande sélectionnée','Les fiches apparaissent lorsque vous sélectionnez une commande.')));
    }
  });
})();

(function(){
  'use strict';
  const C=window.C, h=C.h;
  const home={filter:'all',expanded:false};
  const performance={days:30};
  const shortMoney=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0});
  const dateLabel=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  const money=(value)=>shortMoney.format(value);
  const product=o=>C.find('products',o.productId);
  const artisan=o=>C.find('artisans',product(o)?.artisanId);
  const eligibleOrders=()=>C.list('orders').filter(o=>C.REVENUE_ORDER.includes(o.status));
  const revenue=o=>C.num(o.price)*(C.num(o.qty)||1);
  const total=rows=>rows.reduce((n,o)=>n+revenue(o),0);
  const estimate=rows=>rows.reduce((n,o)=>n+C.calc.order(o).net,0);

  function priorityItems(){
    const rows=[];
    const late=new Set(C.lateOrders().map(o=>o.id));
    for(const o of C.list('orders')){
      const common={id:o.id,view:'commandes',group:'ventes',meta:[o.ref,artisan(o)?.name].filter(Boolean).join(' · '),icon:'orders'};
      if(late.has(o.id)) rows.push({...common,title:o.status==='recue'?'Transmettre la commande en retard':'Relancer l’artisan pour l’expédition',rank:0,tone:'bad',tag:'En retard',icon:'alert'});
      else if(o.status==='recue') rows.push({...common,title:'Préparer la transmission à l’artisan',rank:2,tone:'warn',tag:'À transmettre'});
      else if(o.status==='expediee' && !o.tracking) rows.push({...common,title:'Compléter le numéro de suivi',rank:3,tone:'warn',tag:'Suivi manquant',icon:'truck'});
      else if(o.status==='expediee' && o.shippedAt && C.daysSince(o.shippedAt)>7) rows.push({...common,title:'Vérifier ce colis en transit',rank:2,tone:'warn',tag:'Transit long',icon:'truck'});
      else if(['litige','retour'].includes(o.status)) rows.push({...common,title:'Suivre le dossier de la commande',rank:3,tone:'warn',tag:C.label(C.STATUS.orders,o.status),icon:'message'});
    }
    for(const t of C.list('tickets')){
      if(t.status!=='ouvert') continue;
      rows.push({id:t.id,view:'sav',group:'ventes',title:t.subject||'Ticket ouvert',meta:C.find('orders',t.orderId)?.ref||'Service après-vente',icon:'message',rank:t.priority==='haute'?1:3,tone:t.priority==='haute'?'bad':'warn',tag:t.priority==='haute'?'Priorité haute':'SAV'});
    }
    for(const a of C.list('artisans')){
      if(!a.nextDate || a.nextDate>C.today() || a.stage==='refuse') continue;
      rows.push({id:a.id,view:'artisans',group:'catalogue',title:a.nextAction||'Reprendre contact',meta:a.name+' · '+C.date(a.nextDate),icon:'people',rank:3,tone:'warn',tag:'Relance'});
    }
    for(const p of C.list('products')){
      if(p.status!=='a_valider') continue;
      rows.push({id:p.id,view:'produits',group:'catalogue',title:'Valider '+p.name,meta:'Marge estimée '+C.pct(C.calc.product(p).margin),icon:'box',rank:4,tone:'info',tag:'À valider'});
    }
    for(const t of C.list('tasks')){
      if(t.status==='fait' || !t.due || t.due>C.today()) continue;
      rows.push({view:'lancement',group:'catalogue',title:t.title,meta:'Échéance · '+C.date(t.due),icon:'calendar',rank:4,tone:'info',tag:'Tâche'});
    }
    return rows.sort((a,b)=>a.rank-b.rank);
  }
  function paintQueue(items, host){
    const filtered=items.filter(x=>home.filter==='all'||x.group===home.filter);
    host.replaceChildren(C.segment([['all','Tout',items.length],['ventes','Ventes',items.filter(x=>x.group==='ventes').length],['catalogue','Partenaires et catalogue',items.filter(x=>x.group==='catalogue').length]],home.filter,
      key=>{home.filter=key;home.expanded=false; paintQueue(items,host); host.querySelector('[aria-pressed=true]')?.focus();},'Filtrer les priorités'));
    if(!filtered.length){
      host.append(h('div',{class:'queue-foot muted small'},'Aucune action à traiter dans cette vue.'));
      return;
    }
    const shown=home.expanded?filtered:filtered.slice(0,8);
    host.append(h('ul',{class:'queue-list'},shown.map(x=>
      h('li',{class:'queue-item'},C.link([
        h('span',{class:'queue-symbol','data-tone':x.tone},C.icon(x.icon)),
        h('span',{class:'queue-copy'},h('strong',null,x.title),h('small',null,x.meta)),
        h('span',{class:'pill '+x.tone},x.tag),C.icon('chevron')
      ],x.view,x.id)))));
    if(filtered.length>8) host.append(h('div',{class:'queue-foot'},C.button(home.expanded?'Afficher moins':'Afficher les '+(filtered.length-8)+' autres',()=>{
      home.expanded=!home.expanded;paintQueue(items,host);host.querySelector('.queue-foot .btn')?.focus();
    },{kind:'ghost',small:true})));
  }
  function queue(items){
    const tools=h('div',{class:'queue-container'});
    paintQueue(items,tools);
    return C.panel('Priorités du jour',items.length?items.length+' actions à examiner':'Vous êtes à jour',null,tools);
  }
  function metrics(items){
    const orders=C.list('orders'), month=C.today().slice(0,7);
    const monthOrders=eligibleOrders().filter(o=>String(o.date||'').startsWith(month));
    const amount=total(monthOrders), net=estimate(monthOrders);
    const active=orders.filter(o=>C.ACTIVE_ORDER.includes(o.status)).length;
    const partners=C.list('artisans').filter(a=>a.stage==='signe').length;
    const stats=[
      ['Commandes actives',active,items.filter(x=>x.tone==='bad').length+' priorités urgentes','commandes','orders',items.some(x=>x.tone==='bad')?'bad':null],
      ['Ventes ce mois',money(amount),monthOrders.length+' commandes comptabilisées','performance','chart'],
      ['Résultat estimé',money(net),amount?C.pct(net/amount)+' de marge':'Pas de vente ce mois','performance','chart'],
      ['Partenaires signés',partners,C.list('artisans').length+' artisans dans le réseau','artisans','people']
    ];
    return h('div',{class:'overview-metrics'},stats.map(([label,value,meta,view,icon,tone])=>
      C.link([h('span',{class:'metric-top'},label,C.icon(icon)),h('strong',{class:'metric-value'},value),h('span',{class:'metric-meta','data-tone':tone},meta)],view,null,'overview-metric')));
  }
  function pathways(){
    const refs=C.list('products'), listings=C.list('listings');
    const entries=[
      ['Artisans',C.list('artisans').filter(a=>a.stage==='discussion').length+' en discussion','artisans','people'],
      ['Références',refs.filter(p=>p.status==='publie').length+' publiées','produits','box'],
      ['Annonces',listings.filter(l=>l.status==='en_ligne').length+' en ligne','annonces','tag']
    ];
    return C.panel('Développement du réseau',null,null,h('ul',{class:'route-list'},entries.map(([label,meta,view,icon])=>
      h('li',null,C.link([h('span',{class:'route-symbol'},C.icon(icon)),h('strong',null,label),h('small',null,meta),C.icon('chevron')],view)))));
  }
  function activity(){
    const rows=C.list('journal').slice(0,4);
    return C.panel('Activité récente',null,C.link('Journal','fil',null,'btn sm ghost'),
      rows.length?h('ul',{class:'activity-list'},rows.map(entry=>h('li',{class:'activity-item'},h('time',null,C.date(entry.at||entry.updatedAt)),h('span',null,entry.text)))):h('div',{class:'panel-pad small muted'},'Les nouvelles saisies apparaîtront ici.'));
  }
  function hero(){
    const date=dateLabel.format(new Date());
    const img=h('img',{class:'hero-art',src:'assets/atelier.jpg',alt:'',width:1000,height:600});
    return h('section',{class:'hero'},img,h('div',{class:'hero-content'},
      h('div',{class:'eyebrow'},C.icon('calendar'),date.charAt(0).toUpperCase()+date.slice(1)),
      h('h1',{tabindex:'-1'},'Vue d’ensemble'),
      h('p',null,'Les commandes, les relances et les chiffres à suivre aujourd’hui.'),
      C.list('orders').length
        ? C.link(['Gérer les commandes',C.icon('arrow')],'commandes',null,'btn')
        : C.button('Ajouter une commande',()=>C.openForm('orders',null,{defaults:{status:'recue',qty:1},onSaved:id=>C.go('commandes',id)}),{icon:'plus'})));
  }
  function progress(ratio){
    const width=Math.round(Math.max(0,Math.min(1,ratio))*100);
    return h('div',{class:'progress','aria-hidden':'true'},h('span',{style:'width:'+width+'%'}));
  }
  function groupsOf(orders){
    const sums=new Map();
    for(const o of orders){
      const key=o.platform||'autre';
      sums.set(key,(sums.get(key)||0)+revenue(o));
    }
    return [...sums].sort((a,b)=>b[1]-a[1]);
  }
  function chart(buckets){
    const ns='http://www.w3.org/2000/svg';
    const s=(tag,attrs,child)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(child!=null)el.textContent=child;return el;};
    const max=Math.max(0,...buckets.map(d=>d.value));
    if(!max) return C.empty('Aucune vente sur cette période','Les commandes comptabilisées alimenteront le graphique.');
    const step=590/buckets.length, ceiling=Math.ceil(max/100)*100 || 100;
    const svg=s('svg',{viewBox:'0 0 650 215',role:'img','aria-label':'Chiffre d’affaires par période'});
    for(let i=0;i<4;i++){
      const y=181-i*52;
      svg.append(s('line',{x1:55,x2:645,y1:y,y2:y,stroke:'var(--line)'}),s('text',{x:49,y:y+3,'text-anchor':'end','font-size':10,fill:'var(--fg-3)'},money(ceiling*i/3)));
    }
    buckets.forEach(({label,value},i)=>{
      const size=value/ceiling*156;
      const rect=s('rect',{x:55+i*step+step*.18,y:181-size,width:step*.64,height:size,rx:Math.min(4,step*.16),fill:'var(--accent)'});
      rect.append(s('title',{},label+' : '+C.eur(value)));
      svg.append(rect);
      const interval=Math.ceil(buckets.length/6);
      if(i%interval===0||i===buckets.length-1&&i%interval>interval/2)svg.append(s('text',{x:55+i*step+step/2,y:200,'text-anchor':'middle','font-size':10,fill:'var(--fg-3)'},label));
    });
    return h('div',{class:'chart'},svg,h('details',null,h('summary',{class:'small muted'},'Voir les valeurs du graphique'),
      h('dl',{class:'order-fields'},buckets.map(x=>h('div',null,h('dt',null,x.label),h('dd',null,C.eur(x.value)))))));
  }
  function rolling(days, orders){
    const start=new Date();start.setHours(12,0,0,0);start.setDate(start.getDate()-days+1);
    const width=days===7?1:days===30?3:7;
    const periods=[];
    const map=new Map();
    for(let i=0;i<days;i++){
      const date=new Date(start);date.setDate(start.getDate()+i);
      const dateKey=C.dayKey(date), index=Math.floor(i/width);
      if(!periods[index]) periods[index]={label:C.date(dateKey),value:0};
      map.set(dateKey,index);
    }
    const rows=orders.filter(o=>map.has(String(o.date||'').slice(0,10)));
    for(const row of rows) periods[map.get(row.date.slice(0,10))].value+=revenue(row);
    return {rows,periods};
  }
  C.register('apercu',{render(root){
    const items=priorityItems();
    root.append(hero(),metrics(items),h('div',{class:'overview-grid'},queue(items),h('aside',{class:'overview-aside'},pathways(),activity())));
  }});
  C.register('performance',{render(root){
    const orders=eligibleOrders(), {rows,periods}=rolling(performance.days,orders);
    const amount=total(rows), net=estimate(rows);
    const monthly=total(orders.filter(o=>String(o.date||'').startsWith(C.today().slice(0,7))));
    const goal=C.num(C.settings().monthlyTarget);
    const controls=C.segment([[7,'7 jours'],[30,'30 jours'],[90,'90 jours']],performance.days,
      days=>{performance.days=days;C.rerender();},'Période du rapport');
    root.append(h('div',{class:'toolbar'},controls,C.link('Simuler une marge','calcul',null,'btn')),
      h('div',{class:'grid g4'},
        C.kpi('Ventes enregistrées',C.eur(amount),rows.length+' commandes'),
        C.kpi('Résultat estimé',C.eur(net),'Après les coûts paramétrés',net<0?'bad':null),
        C.kpi('Marge estimée',amount?C.pct(net/amount):'—','Cible '+C.settings().targetMargin+' %'),
        C.kpi('Panier moyen',rows.length?C.eur(amount/rows.length):'—','Sur la période')),
      h('div',{class:'performance-grid'},
        C.panel('Évolution des ventes',performance.days+' derniers jours',null,chart(periods)),
        h('div',{class:'grid'},
          C.panel('Répartition par canal','Cumul sur la période',null,groupsOf(rows).length
            ? h('div',{class:'channel-list'},groupsOf(rows).map(([key,val])=>h('div',null,
              h('div',{class:'row between'},h('b',null,C.label(C.PLATFORMS,key)),h('span',{class:'num'},C.eur(val))),
              progress(amount?val/amount:0))))
            :h('div',{class:'panel-pad small muted'},'Aucune vente à répartir.')),
          C.panel('Objectif mensuel',goal?C.eur(monthly)+' sur '+C.eur(goal):'Aucun objectif configuré',C.link('Réglages','reglages',null,'btn ghost sm'),
            h('div',{class:'panel-pad'},progress(goal?monthly/goal:0))))),
      h('p',{class:'small muted'},'Les commandes annulées ou remboursées sont exclues. Le résultat utilise les hypothèses de frais et de coûts enregistrées dans la console.'));
  }});
})();

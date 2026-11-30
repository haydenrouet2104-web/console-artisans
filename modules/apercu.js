(function(){
  "use strict";
  const C = window.C, h = C.h;
  const NS = 'http://www.w3.org/2000/svg';

  function s(tag, attrs, text){
    const el = document.createElementNS(NS, tag);
    if (attrs) for (const [k,v] of Object.entries(attrs)) if (v!=null) el.setAttribute(k, String(v));
    if (text!=null) el.textContent = String(text);
    return el;
  }
  const isoDay = d => d.toISOString().slice(0,10);
  const dayKey = v => { if (!v) return ''; const x = new Date(v); return isNaN(x) ? '' : isoDay(x); };
  const revenueOf = o => C.num(o.price) * (C.num(o.qty) || 1);

  function niceStep(max){
    const raw = max / 3, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  function bar(ratio, color){
    const w = Math.max(0, Math.min(1, ratio || 0)) * 100;
    return h('div',{style:'height:8px;border-radius:999px;background:var(--surface-2);overflow:hidden'},
      h('div',{style:`height:100%;width:${w.toFixed(1)}%;background:${color||'var(--accent)'};border-radius:999px`}));
  }

  /* ---------- Graphique CA / jour (30 jours) ---------- */
  function chart30(orders){
    const days = [], now = new Date();
    for (let i = 29; i >= 0; i--) days.push(isoDay(new Date(now.getTime() - i*86400000)));
    const byDay = Object.fromEntries(days.map(d => [d, 0]));
    orders.forEach(o => { const k = dayKey(o.date); if (k in byDay) byDay[k] += revenueOf(o); });
    const vals = days.map(d => byDay[d]);
    const total = vals.reduce((a,b) => a+b, 0);
    if (!total) return h('div',{class:'empty'}, h('b',null,'Aucune vente sur 30 jours'), h('p',null,'Le graphique se remplira dès la première commande enregistrée.'));

    const W = 640, H = 220, mL = 52, mR = 10, mT = 12, mB = 28;
    const pw = W - mL - mR, ph = H - mT - mB;
    const step = niceStep(Math.max(...vals)), top = step * 3;
    const svg = s('svg',{viewBox:`0 0 ${W} ${H}`, width:'100%', role:'img', 'aria-label':'Chiffre d’affaires par jour sur 30 jours', style:'display:block;max-width:100%;height:auto'});
    for (let i = 0; i <= 3; i++){
      const v = step * i, y = mT + ph - (v / top) * ph;
      svg.append(s('line',{x1:mL, x2:W-mR, y1:y, y2:y, stroke:'var(--line)', 'stroke-width':1}));
      svg.append(s('text',{x:mL-6, y:y+4, 'text-anchor':'end', 'font-size':11, fill:'var(--fg-3)'}, Math.round(v).toLocaleString('fr-FR')+' €'));
    }
    const slot = pw / days.length, bw = Math.max(2, slot * 0.68);
    days.forEach((d, i) => {
      const v = vals[i], x = mL + i*slot + (slot-bw)/2;
      if (v > 0){
        const bh = Math.max(1, (v/top) * ph);
        const r = s('rect',{x, y:mT+ph-bh, width:bw, height:bh, rx:2, fill:'var(--accent)'});
        r.append(s('title',null, `${C.date(d)} : ${C.eur(v)}`));
        svg.append(r);
      }
      if ((29 - i) % 7 === 0) svg.append(s('text',{x:x+bw/2, y:H-8, 'text-anchor':'middle', 'font-size':11, fill:'var(--fg-3)'}, C.date(d)));
    });
    svg.append(s('line',{x1:mL, x2:W-mR, y1:mT+ph, y2:mT+ph, stroke:'var(--line-2)', 'stroke-width':1}));
    return h('div',null, svg, h('div',{class:'small muted', style:'margin-top:6px'}, `Total 30 jours : ${C.eur(total)}`));
  }

  /* ---------- À traiter maintenant ---------- */
  function todo(){
    const items = [], today = C.today();
    C.lateOrders().forEach(o => items.push({p:0, tone:'bad', go:'commandes', t:`Commande ${o.ref||'sans réf.'} en retard`, s:`${C.daysSince(o.date)} j depuis la commande`}));
    C.list('tickets').filter(t => t.status==='ouvert').forEach(t => items.push({p:1, tone:'bad', go:'sav', t:`SAV : ${t.subject||'sans objet'}`, s: t.priority==='haute' ? 'Priorité haute' : 'Ticket ouvert'}));
    C.list('orders').filter(o => o.status==='litige' || o.status==='retour').forEach(o => items.push({p:2, tone:'warn', go:'commandes', t:`Commande ${o.ref||'sans réf.'} : ${C.label(C.STATUS.orders, o.status)}`, s:C.eur(revenueOf(o))}));
    C.list('artisans').filter(a => a.nextDate && a.nextDate <= today && a.stage!=='refuse').forEach(a => items.push({p:3, tone:'brass', go:'artisans', t:`${a.name} : ${a.nextAction||'action prévue'}`, s: a.nextDate===today ? "Aujourd'hui" : `Prévu le ${C.date(a.nextDate)}`}));
    C.list('products').filter(p => p.status==='a_valider').forEach(p => items.push({p:4, tone:'info', go:'produits', t:`Produit à valider : ${p.name||'sans nom'}`, s:`Score ${C.calc.score(p)} / 100`}));
    items.sort((a,b) => a.p - b.p);
    if (!items.length) return h('div',{class:'banner', style:'background:var(--good-soft);border-color:transparent'}, h('div',null, h('b',{style:'color:var(--good)'},'Rien d’urgent. '), 'Tout est à jour.'));
    const shown = items.slice(0, 10);
    const list = h('div',{style:'display:flex;flex-direction:column;gap:6px'},
      shown.map(it => h('button',{class:'btn', style:'justify-content:flex-start;white-space:normal;text-align:left;width:100%;font-weight:500', onclick:() => C.go(it.go)},
        h('span',{style:`width:8px;height:8px;border-radius:50%;flex:none;background:var(--${it.tone})`}),
        h('span',{style:'flex:1;min-width:0'}, it.t),
        h('span',{class:'small muted'}, it.s))));
    return h('div',null, list, items.length > shown.length ? h('div',{class:'small muted', style:'margin-top:6px'}, `+ ${items.length - shown.length} autre(s)`) : null);
  }

  /* ---------- Entonnoir ---------- */
  function funnel(){
    const a = C.list('artisans'), t = C.settings().targets;
    const rows = [
      ['Contactés', a.filter(x => x.stage && x.stage!=='a_contacter').length, C.num(t.contacted)],
      ['En discussion ou signés', a.filter(x => x.stage==='discussion' || x.stage==='signe').length, C.num(t.talks)],
      ['Signés', a.filter(x => x.stage==='signe').length, C.num(t.signed)]
    ];
    return h('div',{style:'display:flex;flex-direction:column;gap:10px'},
      rows.map(([l, n, goal]) => h('div',null,
        h('div',{class:'row between small'}, h('span',null,l), h('span',{class:'num'}, `${n} / ${goal||'—'}`)),
        bar(goal ? n/goal : 0, n >= goal && goal ? 'var(--good)' : 'var(--accent)'))),
      h('button',{class:'btn sm ghost', style:'align-self:flex-start', onclick:() => C.go('artisans')}, 'Ouvrir les artisans'));
  }

  /* ---------- CA par plateforme ---------- */
  function byPlatform(orders){
    const m = {};
    orders.forEach(o => { const k = o.platform||'autre'; m[k] = (m[k]||0) + revenueOf(o); });
    const rows = Object.entries(m).filter(([,v]) => v > 0).sort((a,b) => b[1]-a[1]);
    if (!rows.length) return h('p',{class:'muted small', style:'margin:0'}, 'Aucun chiffre d’affaires enregistré.');
    const max = rows[0][1], tot = rows.reduce((a,[,v]) => a+v, 0);
    return h('div',{style:'display:flex;flex-direction:column;gap:10px'},
      rows.map(([k, v]) => h('div',null,
        h('div',{class:'row between small'}, h('span',null, C.label(C.PLATFORMS, k)), h('span',{class:'num'}, `${C.eur(v)} · ${C.pct(v/tot)}`)),
        bar(v/max, 'var(--brass)'))),
      h('div',{class:'small muted'}, 'Toutes les commandes facturées.'));
  }

  /* ---------- Journal ---------- */
  function journal(){
    const j = C.list('journal').slice(0, 8);
    if (!j.length) return h('p',{class:'muted small', style:'margin:0'}, 'Aucune activité pour l’instant.');
    return h('div',{style:'display:flex;flex-direction:column'},
      j.map(e => h('div',{class:'row', style:'gap:8px;padding:6px 0;border-bottom:1px solid var(--line);flex-wrap:nowrap;align-items:flex-start'},
        h('span',{class:'small muted num', style:'flex:none;width:92px'}, C.dateTime(e.at||e.updatedAt)),
        h('span',{style:'flex:1;min-width:0;overflow-wrap:anywhere'}, e.text||''),
        e.tag ? h('span',{class:'pill muted', style:'flex:none'}, e.tag) : null)));
  }

  /* ---------- Accueil vide ---------- */
  function welcome(){
    return h('section',{class:'card', style:'padding:clamp(20px,4vw,36px);border-top:4px solid var(--accent)'},
      h('div',{class:'eyebrow'}, 'Bienvenue'),
      h('h2',{style:'font-size:clamp(24px,3vw,34px);line-height:1.12;margin:8px 0 10px;max-width:22ch'}, 'Votre atelier de distribution, au même endroit.'),
      h('p',{class:'muted', style:'margin:0 0 22px;max-width:66ch'}, 'Suivez les ventes marketplace, transmettez chaque commande au bon artisan, puis gardez la main sur l’expédition et la marge. La console ne détient pas de stock.'),
      h('div',{class:'grid g3', style:'margin-bottom:20px'},
        [['01','Préparer le lancement','Plateformes, démarches et organisation de départ.','lancement','Consulter la checklist'],
         ['02','Construire le réseau','Répertoriez les ateliers et planifiez les prises de contact.','artisans','Ouvrir le carnet artisans'],
         ['03','Valider le catalogue','Documentez les références puis vérifiez leur rentabilité.','produits','Créer une fiche produit']]
        .map(([n,t,d,k,l]) => h('div',{class:'card', style:'background:var(--surface-2);border-color:transparent'},
          h('div',{class:'eyebrow'}, 'Étape '+n), h('h3',{style:'margin:6px 0'}, t), h('p',{class:'small muted', style:'margin:0 0 12px'}, d),
          h('button',{class:'btn sm', onclick:() => C.go(k)}, l)))),
      h('div',{class:'row'},
        h('button',{class:'btn primary', onclick:() => C.go('lancement')}, 'Voir les prochaines étapes'),
        h('button',{class:'btn ghost', onclick:() => C.setDemo(true)}, 'Explorer des exemples fictifs')));
  }

  C.register('apercu', { render(root){
    const orders = C.list('orders'), products = C.list('products'), artisans = C.list('artisans');
    if (!orders.length && !products.length && !artisans.length){ root.append(welcome()); return; }

    const st = C.settings(), month = C.today().slice(0,7);
    const rev = orders.filter(o => C.REVENUE_ORDER.includes(o.status));
    const monthRev = rev.filter(o => dayKey(o.date).slice(0,7) === month);
    const ca = monthRev.reduce((a,o) => a + revenueOf(o), 0);
    const net = monthRev.reduce((a,o) => a + C.calc.order(o).net, 0);
    const margin = ca ? net/ca : null;
    const tgt = C.num(st.targetMargin);
    const active = orders.filter(o => C.ACTIVE_ORDER.includes(o.status)).length;
    const late = C.lateOrders().length;
    const openT = C.list('tickets').filter(t => t.status!=='resolu').length;
    const signed = artisans.filter(a => a.stage==='signe').length;
    const published = products.filter(p => p.status==='publie').length;

    root.append(h('div',{class:'grid g4'},
      C.kpi('CA du mois', C.eur(ca), `${monthRev.length} commande(s) facturée(s)`),
      C.kpi('Résultat estimé du mois', C.eur(net), margin==null ? 'Marge —' : `Marge ${C.pct(margin)} · cible ${tgt} %`, margin==null ? null : margin*100 >= tgt ? 'good' : net < 0 ? 'bad' : 'warn'),
      C.kpi('Commandes à suivre', String(active), 'Ventes pas encore clôturées'),
      C.kpi('En retard', String(late), late ? 'À vérifier avec l’artisan' : 'Aucun délai dépassé', late ? 'bad' : null)));

    root.append(h('div',{class:'grid g2'},
      C.section('Priorités opérationnelles', [h('button',{class:'btn sm ghost',onclick:()=>C.go('commandes')},'Toutes les commandes')], todo()),
      h('section',{class:'card',style:'background:var(--accent);color:#fff;border-color:transparent'},
        h('div',{class:'eyebrow',style:'color:rgba(255,255,255,.72)'},'Réseau & catalogue'),
        h('div',{class:'grid g2',style:'gap:18px;margin-top:10px'},
          h('div',null,h('div',{class:'small',style:'color:rgba(255,255,255,.76)'},'Artisans signés'),h('div',{style:'font:700 25px var(--f-display)'},`${signed} / ${st.targets.signed}`),h('button',{class:'btn sm',style:'margin-top:8px',onclick:()=>C.go('artisans')},'Suivre la prospection')),
          h('div',null,h('div',{class:'small',style:'color:rgba(255,255,255,.76)'},'Références publiées'),h('div',{style:'font:700 25px var(--f-display)'},`${published} / ${st.targets.products}`),h('button',{class:'btn sm',style:'margin-top:8px',onclick:()=>C.go('produits')},'Voir le catalogue'))))));

    const goal = C.num(st.monthlyTarget);
    root.append(h('div',{class:'grid g2'},
      C.section('Objectif du mois', [h('button',{class:'btn sm ghost', onclick:() => C.go('reglages')}, 'Modifier l’objectif')],
        h('div',{class:'row between small', style:'margin-bottom:6px'},
          h('span',{class:'num'}, `${C.eur(ca)} sur ${C.eur(goal)}`),
          h('span',{class:'num muted'}, goal ? C.pct(ca/goal) : '—')),
        bar(goal ? ca/goal : 0, goal && ca >= goal ? 'var(--good)' : 'var(--accent)')),
      C.section('Chiffre d’affaires par jour', [h('span',{class:'small muted'}, '30 derniers jours')], chart30(rev))));

    root.append(h('div',{class:'grid g3'},
      C.section('CA par plateforme', null, byPlatform(rev)),
      C.section('Prospection artisans', null, funnel()),
      C.section('SAV à suivre', [h('button',{class:'btn sm ghost',onclick:()=>C.go('sav')},'Ouvrir le SAV')],
        openT ? h('div',{class:'row between'}, h('span',null,openT+' ticket(s) non résolu(s)'), h('span',{class:'pill warn'},'À suivre')) : h('div',{class:'small muted'},'Aucun ticket ouvert.')),
      C.section('Activité récente', null, journal())));
  }});
})();

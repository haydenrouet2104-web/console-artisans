(function(){
  const C = window.C, h = C.h;
  const ui = { tab: 'all', platform: '' };

  const STATUS_LABEL = k => C.label(C.STATUS.orders, k);
  const productOf = o => C.find('products', o.productId);
  const productName = o => { const p = productOf(o); return p ? C.titleOf('products', p) : '—'; };

  function marginTone(b){
    if (b.net < 0) return 'bad';
    if (b.margin * 100 < C.num(C.settings().targetMargin)) return 'warn';
    return 'good';
  }

  function trackingNode(o){
    if (!o.tracking) return h('span', {class:'muted'}, '—');
    const url = C.trackingUrl(o.carrier, o.tracking);
    if (!url) return h('span', {class:'mono'}, o.tracking);
    return h('a', {href:url, class:'mono', onclick:e=>e.stopPropagation(), title:'Ouvrir la page de suivi du transporteur'}, o.tracking);
  }

  function filtered(){
    const q = C.query();
    return C.list('orders').filter(o => !q || C.match(o, q) || C.match(productOf(o) || {}, q));
  }

  /* ---------- Message pour l'artisan ---------- */
  function artisanMessage(o){
    const qty = C.num(o.qty) || 1;
    return [
      'Bonjour,',
      '',
      'Nouvelle commande à préparer :',
      '- Produit : ' + productName(o),
      '- Quantité : ' + qty,
      '- Pays de livraison : ' + (o.country || '[À COMPLÉTER : pays]'),
      '- Référence commande : ' + (o.ref || '—'),
      '',
      "Merci de nous envoyer le transporteur, le numéro de suivi et une photo du colis dès l'expédition.",
      '',
      'Merci beaucoup !'
    ].join('\n');
  }

  function copyText(text, fallbackHost){
    const fallback = () => {
      const ta = h('textarea', {style:'width:100%;min-height:150px;font-family:var(--f-mono);font-size:12px;background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:8px', readonly:true});
      ta.value = text;
      fallbackHost.textContent = '';
      fallbackHost.append(h('div', {class:'small muted'}, 'Copie automatique impossible : le texte est sélectionné, copie-le avec Ctrl/Cmd + C.'), ta);
      ta.focus(); ta.select();
      try { if (document.execCommand && document.execCommand('copy')) C.toast('Message copié'); } catch(e){}
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(() => C.toast('Message copié'), fallback);
        return;
      }
    } catch(e){}
    fallback();
  }

  /* ---------- Avancement du statut ---------- */
  async function setStatus(o, status){
    const partial = {status};
    const today = C.today();
    if (status === 'transmise' && !o.transmittedAt) partial.transmittedAt = today;
    if (status === 'expediee' && !o.shippedAt) partial.shippedAt = today;
    if (status === 'livree'){ if (!o.deliveredAt) partial.deliveredAt = today; if (!o.shippedAt) partial.shippedAt = today; }
    try {
      await C.patch('orders', o.id, partial);
      C.log(`Commande ${o.ref || o.id} : ${STATUS_LABEL(status)}`, 'orders');
      C.toast('Statut : ' + STATUS_LABEL(status));
      openDetail(Object.assign({}, o, partial));
    } catch(e){ /* le noyau affiche déjà l'erreur */ }
  }

  /* ---------- Tiroir détaillé ---------- */
  function line(label, value){
    return h('div', {class:'row between', style:'padding:5px 0;border-bottom:1px solid var(--line);gap:12px'},
      h('span', {class:'muted small'}, label), h('span', {class:'num', style:'text-align:right;min-width:0;overflow-wrap:anywhere'}, value));
  }

  function openDetail(o){
    const fresh = Object.assign({}, C.find('orders', o.id) || {}, o);
    o = fresh;
    const b = C.calc.order(o);
    const p = productOf(o);
    const a = p ? C.find('artisans', p.artisanId) : null;
    const late = C.lateOrders().some(x => x.id === o.id);
    const tone = marginTone(b);

    const summary = h('div', {class:'card'},
      h('div', {class:'row between', style:'margin-bottom:8px'},
        h('div', null, h('div', {class:'eyebrow'}, 'Commande'), h('b', {class:'mono'}, o.ref || '—')),
        h('div', {class:'row'}, C.pill('orders', o.status), late ? h('span', {class:'pill bad'}, 'En retard') : null)),
      line('Produit', productName(o)),
      line('Artisan', a ? C.titleOf('artisans', a) : '—'),
      line('Date', C.date(o.date)),
      line('Plateforme', C.label(C.PLATFORMS, o.platform)),
      line('Client', o.customer || '—'),
      line('Pays de livraison', o.country || '—'),
      line('Quantité', String(C.num(o.qty) || 1)),
      line('Transporteur', o.carrier ? C.label(C.CARRIERS, o.carrier) : '—'),
      line('N° de suivi', trackingNode(o)),
      line('Expédiée le', C.date(o.shippedAt)),
      line('Livrée le', C.date(o.deliveredAt)),
      o.notes ? h('p', {class:'small', style:'margin:8px 0 0;white-space:pre-wrap'}, o.notes) : null);

    const neg = v => C.eur(-v);
    const breakdown = h('div', {class:'card'},
      h('h3', null, 'Décomposition de la marge'),
      line("Chiffre d'affaires (prix payé)", C.eur(b.price)),
      line('Achat artisan', neg(b.buy)),
      line('Livraison', neg(b.ship)),
      line('Frais plateforme', neg(b.fee)),
      line('Cotisations', neg(b.cot)),
      line('Promotions', neg(b.promo)),
      line('Provision retours', neg(b.ret)),
      h('div', {class:'row between', style:'padding-top:8px'},
        h('b', null, 'Résultat estimé'),
        h('b', {class:'num', style:`color:var(--${tone})`}, C.eur(b.net) + ' · ' + C.pct(b.margin))),
      h('div', {class:'small muted'}, 'Marge cible : ' + C.settings().targetMargin + ' %. Estimation selon les réglages.'));

    const flow = [['transmise', "Transmise à l'artisan"], ['expediee', 'Expédiée'], ['livree', 'Livrée']];
    const side = [['litige', 'Litige'], ['retour', 'Retour'], ['remboursee', 'Remboursée'], ['annulee', 'Annulée']];
    const stBtn = ([k, l], primary) => h('button', {class:'btn sm' + (primary ? ' primary' : ''), disabled: o.status === k, onclick: () => setStatus(o, k)}, l);
    const order = C.STATUS.orders.map(x => x[0]);
    const nextIdx = flow.findIndex(([k]) => order.indexOf(k) > order.indexOf(o.status));
    const statusCard = h('div', {class:'card'},
      h('h3', null, 'Avancer le statut'),
      h('div', {class:'row', style:'margin-bottom:8px'}, flow.map((f, i) => stBtn(f, i === nextIdx && ['recue','transmise','expediee'].includes(o.status)))),
      h('div', {class:'row'}, side.map(s => stBtn(s, false))),
      h('div', {class:'small muted', style:'margin-top:6px'}, "Les dates d'expédition et de livraison sont posées à aujourd'hui si elles sont vides."));

    const copyHost = h('div', {class:'grid', style:'gap:6px'});
    const msg = artisanMessage(o);
    const copyCard = h('div', {class:'card'},
      h('div', {class:'row between'}, h('h3', {style:'margin:0'}, "Message pour l'artisan"),
        h('button', {class:'btn sm', onclick: () => copyText(msg, copyHost)}, "Copier le message pour l'artisan")),
      h('pre', {class:'mono small', style:'white-space:pre-wrap;margin:8px 0 0;background:var(--surface-2);padding:8px;border-radius:8px'}, msg),
      copyHost);

    const photos = Array.isArray(o.photos) ? o.photos : [];
    const gallery = h('div', {class:'card'},
      h('h3', null, "Photos d'envoi (" + photos.length + ')'),
      photos.length
        ? h('div', {style:'display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(110px,1fr))'},
            photos.map(ph => h('a', {href: ph.url, title: (ph.name || 'Photo') + ' · ' + C.dateTime(ph.at), style:'display:block'},
              h('img', {src: ph.url, alt: ph.name || "Photo d'envoi", loading:'lazy', style:'width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--line);display:block'}),
              h('div', {class:'small muted'}, C.date(ph.at)))))
        : h('div', {class:'small muted'}, "Aucune photo. Ajoute-les depuis « Livraisons & photos »."));

    C.openDrawer('Commande ' + (o.ref || ''), [summary, statusCard, breakdown, copyCard, gallery], [
      h('button', {class:'btn primary', onclick: () => C.openForm('orders', C.find('orders', o.id) || o)}, 'Modifier'),
      h('button', {class:'btn', onclick: () => C.openForm('tickets', null, {defaults:{orderId:o.id, platform:o.platform, customer:o.customer, status:'ouvert', priority:'normale'}})}, 'Ouvrir un ticket SAV'),
      h('div', {style:'flex:1'}),
      h('button', {class:'btn ghost', onclick: C.closeDrawer}, 'Fermer')
    ]);
  }

  /* ---------- Colonnes ---------- */
  function columns(lateIds){
    return [
      {t:'Réf.', v:o => h('span', {class:'mono'}, o.ref || '—'), csv:o => o.ref || ''},
      {t:'Date', v:o => C.date(o.date), csv:o => o.date || ''},
      {t:'Produit', v:o => productName(o), csv:o => productName(o)},
      {t:'Plateforme', v:o => C.label(C.PLATFORMS, o.platform), csv:o => C.label(C.PLATFORMS, o.platform)},
      {t:'Pays', v:o => o.country || '—', csv:o => o.country || ''},
      {t:'Montant', r:true, v:o => C.eur(C.calc.order(o).price), csv:o => C.calc.order(o).price.toFixed(2).replace('.', ',')},
      {t:'Résultat estimé', r:true, v:o => { const b = C.calc.order(o); return h('span', {style:`color:var(--${marginTone(b)});font-weight:600`}, C.eur(b.net)); }, csv:o => C.calc.order(o).net.toFixed(2).replace('.', ',')},
      {t:'Statut', v:o => h('span', {class:'row', style:'gap:4px;flex-wrap:nowrap'}, C.pill('orders', o.status), lateIds.has(o.id) ? h('span', {class:'pill bad'}, 'En retard') : null), csv:o => STATUS_LABEL(o.status) + (lateIds.has(o.id) ? ' (en retard)' : '')},
      {t:'Suivi', v:o => trackingNode(o), csv:o => o.tracking || ''}
    ];
  }

  function emptyState(){
    return h('div', {class:'grid'},
      C.empty('Aucune commande pour le moment',
        "Ici tu suis chaque vente marketplace : statut, transmission à l'artisan, suivi du colis et résultat estimé. Ajoute ta première commande dès qu'elle tombe.",
        'Ajouter une commande', () => C.openForm('orders')),
      h('div', {class:'row', style:'justify-content:center'}, h('button', {class:'btn ghost', onclick: () => C.setDemo(true)}, 'Voir avec des exemples')));
  }

  C.register('commandes', {
    render(root){
      const all = C.list('orders');
      const lateIds = new Set(C.lateOrders().map(o => o.id));
      const cols = columns(lateIds);
      let rows = [];

      const head = h('div', {class:'row between'},
        h('div', {class:'muted small'}, all.length + ' commande' + (all.length > 1 ? 's' : '') + (lateIds.size ? ' · ' + lateIds.size + ' en retard' : '')),
        h('div', {class:'row'},
          h('button', {class:'btn', onclick: () => C.exportCSV('commandes', rows, cols)}, 'Exporter CSV'),
          h('button', {class:'btn primary', onclick: () => C.openForm('orders')}, 'Nouvelle commande')));
      root.append(head);

      if (!all.length){ root.append(emptyState()); return; }

      const base = filtered().filter(o => !ui.platform || o.platform === ui.platform);
      const tabs = [
        ['all', 'Toutes', () => true],
        ['active', 'En cours', o => C.ACTIVE_ORDER.includes(o.status)],
        ['transmission', 'À transmettre', o => o.status === 'recue'],
        ['artisan', 'Chez l’artisan', o => o.status === 'transmise'],
        ['shipping', 'Expédiées', o => o.status === 'expediee'],
        ['exceptions', 'Litiges & retours', o => ['litige','retour'].includes(o.status)]
      ];
      const current = tabs.find(t => t[0] === ui.tab) || (C.STATUS.orders.some(x=>x[0]===ui.tab)
        ? [ui.tab, C.label(C.STATUS.orders,ui.tab), o=>o.status===ui.tab]
        : tabs[0]);
      rows = base.filter(current[2]);

      const tabBar = h('div', {class:'row order-tabs', style:'gap:6px'},
        tabs.map(([k, l, f]) => {
          const n = base.filter(f).length;
          return h('button', {class:'btn sm' + (k === current[0] ? ' primary' : ''), 'aria-pressed': String(k === current[0]),
            onclick: () => { ui.tab = k; C.rerender(); }}, l, h('span', {class:'num', style:'opacity:.75'}, String(n)));
        }));
      const platSel = h('select', {class:'btn sm', 'aria-label':'Filtrer par plateforme', onchange: e => { ui.platform = e.target.value; C.rerender(); }},
        h('option', {value:''}, 'Toutes les plateformes'), C.PLATFORMS.map(([v, l]) => h('option', {value:v}, l)));
      platSel.value = ui.platform;
      const statusSel = h('select', {class:'btn sm', 'aria-label':'Filtrer par statut précis', onchange:e=>{ui.tab=e.target.value||'all';C.rerender();}},
        h('option',{value:''},'Statut précis · tous'), C.STATUS.orders.map(([k,l])=>h('option',{value:k},l)));
      statusSel.value = C.STATUS.orders.some(x=>x[0]===ui.tab) ? ui.tab : '';

      const table = C.table(rows, cols, o => openDetail(o));
      const q = C.query();
      root.append(h('section', {class:'card'},
        h('div', {class:'grid', style:'gap:10px;margin-bottom:12px'},
          tabBar,
          h('div',{class:'row'},platSel,statusSel)),
        table || h('div', {class:'empty'}, h('b', null, 'Aucune commande ne correspond'),
          h('p', null, q ? `Rien pour « ${q} » avec ces filtres.` : 'Aucune commande dans cet onglet avec ce filtre.'),
          (ui.tab !== 'all' || ui.platform) ? h('button', {class:'btn', onclick: () => { ui.tab = 'all'; ui.platform = ''; C.rerender(); }}, 'Réinitialiser les filtres') : null)));
    }
  });
})();

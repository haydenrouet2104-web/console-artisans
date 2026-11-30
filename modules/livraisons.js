(function(){
  const C = window.C, h = C.h;
  const ui = { view:'transmise', photoOrder: '', quick: { orderId: '', carrier: 'colissimo', tracking: '' } };
  const canUpload=()=>!C.isDemo()&&!!C.caps.assets;
  const TRANSIT_ALERT_DAYS = 7;

  const productOf = o => C.find('products', o.productId);
  const productName = o => { const p = productOf(o); return p ? C.titleOf('products', p) : '—'; };
  const photosOf = o => Array.isArray(o.photos) ? o.photos : [];
  const plural = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');

  function trackingLink(o){
    if (!o.tracking) return h('span', {class:'muted small'}, 'Pas de n° de suivi');
    const url = C.isDemo()?null:C.trackingUrl(o.carrier, o.tracking);
    return url ? h('a', {href:url, class:'mono', title:'Ouvre la page du transporteur', onclick: e => e.stopPropagation()}, o.tracking) : h('span', {class:'mono'}, o.tracking);
  }

  /* ---------- Écritures (sur action uniquement) ---------- */
  async function setStatus(o, status, extra){
    const partial = Object.assign({status}, extra || {});
    const today = C.today();
    if (status === 'transmise' && !o.transmittedAt) partial.transmittedAt = today;
    if (status === 'expediee' && !partial.shippedAt && !o.shippedAt) partial.shippedAt = today;
    if (status === 'livree' && !o.deliveredAt) partial.deliveredAt = today;
    try {
      await C.patch('orders', o.id, partial);
      C.log(`Commande ${o.ref || o.id} : ${C.label(C.STATUS.orders, status)}`, 'orders');
      C.toast('Statut : ' + C.label(C.STATUS.orders, status));
      return true;
    } catch(e){ return false; }
  }

  async function addPhotos(orderId, files, btn){
    if (!canUpload() || !files || !files.length) return;
    const label = btn ? btn.textContent : '';
    if (btn){ btn.disabled = true; btn.textContent = 'Envoi…'; }
    try {
      const added = await C.uploadPhotos(files);
      if (added.length){
        const o = C.find('orders', orderId);
        if (!o){ C.toast('Commande introuvable'); return; }
        await C.patch('orders', orderId, {photos: [...photosOf(o), ...added]});
        C.log(`${plural(added.length, 'photo')} d'envoi ajoutée${added.length > 1 ? 's' : ''} · ${o.ref || o.id}`, 'orders');
        C.toast(plural(added.length, 'photo') + ' ajoutée' + (added.length > 1 ? 's' : ''));
      }
    } catch(e){}
    finally { if (btn && btn.isConnected){ btn.disabled = false; btn.textContent = label; } }
  }

  function photoButton(orderId, opts){
    opts = opts || {};
    const label = opts.label || "Ajouter des photos d'envoi";
    if (!canUpload()){
      return h('button', {class:'btn sm', disabled:true, title:"Stockage de photos indisponible : ouvre la console depuis claude.ai."}, label);
    }
    const input = h('input', {type:'file', accept:'image/*', multiple:true, style:'display:none', onclick: e => e.stopPropagation()});
    const btn = h('button', {class:'btn sm' + (opts.primary ? ' primary' : ''), disabled: !orderId && !opts.getId,
      onclick: e => { e.stopPropagation(); input.click(); }}, label);
    input.addEventListener('change', () => {
      const id = opts.getId ? opts.getId() : orderId;
      if (!id){ C.toast("Choisis d'abord une commande"); return; }
      addPhotos(id, Array.from(input.files || []), btn);
      input.value = '';
    });
    return h('span', null, input, btn);
  }

  /* ---------- Tiroir simple ---------- */
  function openOrder(o, photo){
    o = C.find('orders', o.id) || o;
    const photos = photosOf(o);
    const big = photo || photos[photos.length - 1];
    const row = (l, v) => h('div', {class:'row between', style:'padding:5px 0;border-bottom:1px solid var(--line)'}, h('span', {class:'muted small'}, l), h('span', {style:'text-align:right;overflow-wrap:anywhere;min-width:0'}, v));
    const body = [
      big ? h('figure', {style:'margin:0'},
        h('img', {src:big.url, alt:big.name || "Photo d'envoi", style:'width:100%;max-height:60vh;object-fit:contain;border-radius:var(--r);background:var(--surface-2);border:1px solid var(--line);display:block'}),
        h('figcaption', {class:'small muted', style:'margin-top:4px'}, (big.name || 'Photo') + ' · ' + C.dateTime(big.at))) : null,
      h('div', {class:'card'},
        h('div', {class:'row between', style:'margin-bottom:6px'}, h('b', {class:'mono'}, o.ref || '—'), C.pill('orders', o.status)),
        row('Produit', productName(o)),
        row('Pays', o.country || '—'),
        row('Transporteur', o.carrier ? C.label(C.CARRIERS, o.carrier) : '—'),
        row('Suivi', trackingLink(o)),
        row('Expédiée le', C.date(o.shippedAt))),
      photos.length > 1 ? h('div', {style:'display:grid;gap:6px;grid-template-columns:repeat(auto-fill,minmax(72px,1fr))'},
        photos.map(ph => h('button', {class:'btn ghost', style:'padding:0;display:block' + (big && ph.id === big.id ? ';outline:2px solid var(--accent)' : ''), 'aria-label':'Afficher ' + (ph.name || 'la photo'), onclick: () => openOrder(o, ph)},
          h('img', {src:ph.url, alt:'', style:'width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;display:block'})))) : null,
      !big ? h('div', {class:'small muted'}, "Aucune photo d'envoi pour cette commande.") : null
    ];
    C.openDrawer('Commande ' + (o.ref || ''), body, [
      photoButton(o.id, {label:'Ajouter des photos'}),
      h('button', {class:'btn', onclick: () => C.openForm('orders', C.find('orders', o.id) || o)}, 'Modifier'),
      h('div', {style:'flex:1'}),
      h('button', {class:'btn ghost', onclick: C.closeDrawer}, 'Fermer')
    ]);
  }

  /* ---------- Expédition rapide depuis une carte ---------- */
  function openShipForm(o){
    const carrier = h('select', {id:'lv_carrier'}, C.CARRIERS.map(([v, l]) => h('option', {value:v}, l)));
    carrier.value = o.carrier || 'colissimo';
    const num = h('input', {id:'lv_tracking', type:'text', value:o.tracking || '', placeholder:'Ex. 6A12345678901'});
    const date = h('input', {id:'lv_date', type:'date', value:o.shippedAt || C.today()});
    const save = h('button', {class:'btn primary', onclick: async () => {
      if (!num.value.trim()){ C.toast('Saisis le numéro de suivi'); return; }
      save.disabled = true;
      if(await setStatus(o, 'expediee', {carrier:carrier.value, tracking:num.value.trim(), shippedAt:date.value || C.today()})) C.closeDrawer();
      else save.disabled=false;
    }}, 'Marquer expédiée');
    C.openDrawer('Expédition · ' + (o.ref || ''), [
      h('div', {class:'small muted'}, productName(o) + ' · ' + (o.country || 'pays inconnu')),
      h('div', {class:'field'}, h('label', {for:'lv_carrier'}, 'Transporteur'), carrier),
      h('div', {class:'field'}, h('label', {for:'lv_tracking'}, 'N° de suivi'), num),
      h('div', {class:'field'}, h('label', {for:'lv_date'}, "Date d'expédition"), date)
    ], [save, h('button', {class:'btn', onclick: C.closeDrawer}, 'Annuler')]);
  }

  /* ---------- Kanban ---------- */
  function card(o, kind, lateIds){
    const n = photosOf(o).length;
    const meta = [];
    let alert = null;
    if (kind === 'transmise'){
      const d = C.daysSince(o.transmittedAt || o.date);
      meta.push(h('span', {class:'small muted'}, plural(d, 'jour') + " chez l'artisan"));
      if (lateIds.has(o.id)) alert = h('span', {class:'pill bad'}, 'En retard');
    }
    if (kind === 'recue' && lateIds.has(o.id)) alert = h('span', {class:'pill bad'}, 'En retard');
    if (kind === 'expediee'){
      const d = o.shippedAt ? C.daysSince(o.shippedAt) : null;
      meta.push(trackingLink(o));
      meta.push(h('span', {class:'small muted'}, d == null ? "Date d'expédition inconnue" : 'Expédiée il y a ' + plural(d, 'jour')));
      if (d != null && d > TRANSIT_ALERT_DAYS) alert = h('span', {class:'pill warn'}, '+ de ' + TRANSIT_ALERT_DAYS + ' j');
    }
    if (kind === 'incident') meta.push(C.pill('orders', o.status));

    const next = {
      recue: h('button', {class:'btn sm primary', onclick: e => { e.stopPropagation(); C.go('commandes',o.id); }}, 'Préparer la transmission'),
      transmise: h('button', {class:'btn sm primary', onclick: e => { e.stopPropagation(); openShipForm(o); }}, "Saisir l'expédition"),
      expediee: h('button', {class:'btn sm primary', onclick: e => { e.stopPropagation(); setStatus(o, 'livree'); }}, 'Marquer livrée'),
      incident: h('button', {class:'btn sm', onclick: e => { e.stopPropagation(); C.go('sav'); }}, 'Voir le SAV')
    }[kind];

    return h('div', {class:'card', style:'padding:12px;display:flex;flex-direction:column;gap:6px;cursor:pointer', onclick: () => openOrder(o)},
      h('div', {class:'row between', style:'gap:6px'}, C.link(o.ref||'Commande','commandes',o.id,'partner-title mono'), alert),
      h('div', {style:'font-weight:600;overflow-wrap:anywhere'}, productName(o)),
      h('div', {class:'small muted'}, [o.country || 'Pays ?', o.carrier ? C.label(C.CARRIERS, o.carrier) : 'Transporteur ?', plural(n, 'photo')].join(' · ')),
      meta,
      h('div', {class:'row', style:'gap:6px;margin-top:2px'}, next, photoButton(o.id, {label:'Photos'})));
  }

  /* ---------- Sections ---------- */
  function recentPhotos(orders){
    const all = [];
    orders.forEach(o => photosOf(o).forEach(ph => all.push({o, ph})));
    all.sort((a, b) => String(b.ph.at || '').localeCompare(String(a.ph.at || '')));
    const top = all.slice(0, 24);
    return C.section("Photos d'envoi récentes", null,
      top.length
        ? h('div', {style:'display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(100%,120px),1fr))'},
            top.map(({o, ph}) => h('button', {class:'btn ghost', style:'padding:0;display:flex;flex-direction:column;align-items:stretch;gap:2px;white-space:normal;text-align:left', 'aria-label':'Ouvrir la commande ' + (o.ref || ''), onclick: () => openOrder(o, ph)},
              h('img', {src:ph.url, alt:ph.name || "Photo d'envoi", loading:'lazy', style:'width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--line);display:block'}),
              h('span', {class:'mono', style:'font-size:11.5px'}, o.ref || '—'),
              h('span', {class:'small muted'}, C.date(ph.at)))))
        : h('div', {class:'small muted'}, "Aucune photo pour l'instant. Demande aux artisans une photo du colis avant envoi : c'est ta preuve en cas de litige."));
  }

  function uploadSection(orders){
    const candidates = orders.filter(o => o.status !== 'annulee').slice(0, 200);
    if (ui.photoOrder && !candidates.some(o => o.id === ui.photoOrder)) ui.photoOrder = '';
    const sel = h('select', {class:'btn', style:'min-width:0;max-width:100%', 'aria-label':'Commande', onchange: e => { ui.photoOrder = e.target.value; }},
      h('option', {value:''}, 'Choisir une commande…'),
      candidates.map(o => h('option', {value:o.id}, (o.ref || o.id) + ' · ' + productName(o) + ' · ' + C.label(C.STATUS.orders, o.status))));
    sel.value = ui.photoOrder;
    return C.section("Ajouter des photos d'envoi", null,
      h('p', {class:'small muted', style:'margin:0 0 10px'}, "Photos du colis envoyées par l'artisan (emballage, étiquette, contenu). Elles restent attachées à la commande."),
      canUpload()
        ? h('div', {class:'row'}, sel, photoButton(null, {primary:true, getId: () => ui.photoOrder}))
        : h('div', {class:'banner warn'}, h('div', null, h('b', null, 'Stockage de photos indisponible. '), "Ouvre la console depuis claude.ai pour envoyer des photos."),
            h('div', {style:'flex:1'}), h('button', {class:'btn sm', disabled:true}, "Ajouter des photos d'envoi")));
  }

  function quickTracking(orders){
    const q = ui.quick;
    const transmitted = orders.filter(o => o.status === 'transmise');
    if (q.orderId && !transmitted.some(o => o.id === q.orderId)) q.orderId = '';
    const sel = h('select', {id:'lvq_order', onchange: e => { q.orderId = e.target.value; }},
      h('option', {value:''}, transmitted.length ? 'Choisir…' : 'Aucune commande transmise'),
      transmitted.map(o => h('option', {value:o.id}, (o.ref || o.id) + ' · ' + productName(o))));
    sel.value = q.orderId;
    const car = h('select', {id:'lvq_carrier', onchange: e => { q.carrier = e.target.value; }}, C.CARRIERS.map(([v, l]) => h('option', {value:v}, l)));
    car.value = q.carrier;
    const num = h('input', {id:'lvq_tracking', type:'text', value:q.tracking, placeholder:'N° de suivi', oninput: e => { q.tracking = e.target.value; }});
    const go = h('button', {class:'btn primary', disabled: !transmitted.length, onclick: async () => {
      const o = C.find('orders', q.orderId);
      if (!o){ C.toast('Choisis une commande transmise'); return; }
      if (!q.tracking.trim()){ C.toast('Saisis le numéro de suivi'); return; }
      go.disabled = true;
      const tracking = q.tracking.trim();
      q.tracking = ''; q.orderId = '';
      await setStatus(o, 'expediee', {carrier:q.carrier, tracking, shippedAt:C.today()});
    }}, 'Marquer expédiée');
    return C.section('Saisie rapide du suivi', null,
      h('div', {class:'fields2'},
        h('div', {class:'field', style:'grid-column:1/-1'}, h('label', {for:'lvq_order'}, 'Commande transmise'), sel),
        h('div', {class:'field'}, h('label', {for:'lvq_carrier'}, 'Transporteur'), car),
        h('div', {class:'field'}, h('label', {for:'lvq_tracking'}, 'N° de suivi'), num)),
      h('div', {class:'row between', style:'margin-top:10px'},
        h('span', {class:'small muted'}, "Passe la commande en « Expédiée » avec la date d'aujourd'hui."), go));
  }

  C.register('livraisons',{
    openRecord(id){const order=C.find('orders',id);if(order)openOrder(order);},
    render(root){
      const all=C.list('orders');
      if(!all.length){
        root.append(C.empty('Aucune expédition à suivre','Les commandes reçues apparaissent ici avant leur envoi par l’atelier.','Ouvrir les commandes',()=>C.go('commandes')));
        return;
      }
      const q=C.query();
      const orders=all.filter(o=>!q||C.match(o,q)||C.match(productOf(o)||{},q));
      const late=new Set(C.lateOrders().map(o=>o.id));
      const groups=[
        ['recue','À transmettre',orders.filter(o=>o.status==='recue')],
        ['transmise','Préparation',orders.filter(o=>o.status==='transmise')],
        ['expediee','En transit',orders.filter(o=>o.status==='expediee').sort((a,b)=>String(a.shippedAt||'').localeCompare(String(b.shippedAt||'')))],
        ['incident','Incidents',orders.filter(o=>['litige','retour'].includes(o.status))],
        ['photos','Preuves d’envoi',orders.filter(o=>photosOf(o).length)]
      ];
      const [key,title,rows]=groups.find(x=>x[0]===ui.view)||groups[0];
      const tabs=C.segment(groups.map(([key,name,rows])=>[key,name,rows.length]),ui.view,key=>{ui.view=key;C.rerender();},'Vues des expéditions');
      root.append(h('div',{class:'toolbar'},tabs,C.scopeSearch('Rechercher une expédition','Commande, suivi, produit…')));
      if(key==='photos'){
        root.append(h('div',{class:'grid g2'},recentPhotos(orders),uploadSection(all)));
      }else{
        root.append(h('div',{class:'performance-grid'},
          C.panel(title,rows.length+' commande'+(rows.length===1?'':'s'),null,rows.length?
            h('div',{class:'shipment-list'},rows.map(o=>card(o,key,late))):
            C.empty('Aucune expédition dans cette vue','Changez d’étape ou ajustez la recherche.')),
          quickTracking(all)));
      }
      root.append(h('p',{class:'small muted'},'Le transporteur assure le suivi externe. Les statuts de la console sont mis à jour manuellement.'));
    }
  });
})();

(function(){
  const C = window.C, h = C.h;
  const ui = {
    sel:null,            // id du ticket ouvert
    status:'actifs',     // filtre de statut
    draft:'', from:'nous', focus:null,
    ai:{tid:null, busy:false, text:''}, aiOff:false, aiEl:null
  };
  const NARROW = '(max-width:760px)';
  const narrow = () => !!(window.matchMedia && window.matchMedia(NARROW).matches);
  if (window.matchMedia){
    const mq = window.matchMedia(NARROW);
    const onChange = () => { if (C.current && C.current()==='sav') C.rerender(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  const PRIO = {haute:0, normale:1, basse:2};
  const FROM = [['client','Client'],['nous','Nous'],['artisan','Artisan'],['note','Note interne']];
  const BUBBLE = {
    client:'align-self:flex-start;background:var(--surface-2);border:1px solid var(--line)',
    nous:'align-self:flex-end;background:var(--accent-soft);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)',
    artisan:'align-self:flex-start;background:var(--brass-soft);border:1px solid color-mix(in srgb,var(--brass) 30%,transparent)',
    note:'align-self:stretch;background:var(--warn-soft);border:1px dashed var(--warn)'
  };
  const startOf = t => t.createdAt || (t.messages && t.messages[0] && t.messages[0].at) || t.updatedAt || null;
  const lastOf = t => { const m=t.messages||[]; return (m.length && m[m.length-1].at) || t.updatedAt || startOf(t) || ''; };

  async function copy(text){
    try { await navigator.clipboard.writeText(text); C.toast('Copié'); }
    catch(e){ C.toast('Copie impossible : sélectionne le texte'); }
  }
  function keepFocus(el, key){
    el.addEventListener('focus',()=>{ ui.focus=key; });
    el.addEventListener('blur',e=>{ if (e.target.isConnected && ui.focus===key) ui.focus=null; });
    return el;
  }
  function vars(t){
    const o = C.find('orders', t.orderId) || {};
    const url = C.trackingUrl(o.carrier, o.tracking);
    return {
      client: (t.customer || o.customer || '').trim() || 'Madame, Monsieur',
      ref: o.ref || '[À COMPLÉTER : n° de commande]',
      suivi: o.tracking ? (url || o.tracking) : '[À COMPLÉTER : numéro de suivi]'
    };
  }
  const TEMPLATES = [
    ['Retard de livraison', "Bonjour {client},\n\nMerci pour votre message au sujet de la commande {ref}. Votre article est préparé et expédié directement par l'atelier artisan. Nous vérifions dès maintenant avec lui où en est l'envoi et revenons vers vous rapidement.\n\nSuivi actuel : {suivi}\n\nBien cordialement"],
    ['Photo du défaut', "Bonjour {client},\n\nNous sommes désolés que votre article (commande {ref}) ne vous donne pas satisfaction. Pourriez-vous nous envoyer une ou deux photos du défaut, ainsi qu'une photo de l'emballage ? Nous les transmettrons à l'atelier pour trouver la meilleure solution.\n\nBien cordialement"],
    ['Retour accepté (procédure)', "Bonjour {client},\n\nVotre demande de retour pour la commande {ref} est acceptée. Voici la marche à suivre :\n1. Remballez l'article soigneusement dans son emballage d'origine si possible.\n2. Ouvrez le retour depuis votre compte sur la plateforme pour obtenir l'adresse et l'étiquette.\n3. Envoyez-nous le numéro de suivi du colis retour.\n\nLe remboursement suit les conditions de la plateforme dès réception par l'atelier.\n\nBien cordialement"],
    ['Produit fait main', "Bonjour {client},\n\nMerci pour votre message au sujet de la commande {ref}. Chaque pièce est fabriquée à la main en France par l'atelier : de petites variations de teinte, de veinage ou de finition d'un exemplaire à l'autre sont normales et font le caractère de l'objet. Si vous pensez qu'il s'agit d'un défaut, envoyez-nous une photo et nous vérifierons avec l'artisan.\n\nBien cordialement"],
    ['Numéro de suivi', "Bonjour {client},\n\nVotre commande {ref} a bien été expédiée par l'atelier. Vous pouvez suivre le colis ici : {suivi}\n\nBien cordialement"]
  ];
  const fill = (tpl, v) => tpl.replace(/\{(client|ref|suivi)\}/g, (_,k)=>v[k]);

  async function addMessage(t, from, text){
    text = String(text||'').trim();
    if (!text){ C.toast('Le message est vide'); return false; }
    const messages = (t.messages||[]).concat([{at:new Date().toISOString(), from, text}]);
    try {
      await C.patch('tickets', t.id, {messages});
      C.log(`SAV « ${t.subject||'ticket'} » : ${from==='note'?'note interne':'message '+C.label(FROM,from).toLowerCase()} ajouté`, 'sav');
      return true;
    } catch(e){ return false; }
  }
  async function setStatus(t, status){
    try {
      await C.patch('tickets', t.id, {status});
      C.log(`SAV « ${t.subject||'ticket'} » → ${C.label(C.STATUS.tickets, status)}`, 'sav');
      C.toast('Statut : '+C.label(C.STATUS.tickets, status));
    } catch(e){}
  }

  function buildPrompt(t){
    const o = C.find('orders', t.orderId);
    const p = o ? C.find('products', o.productId) : null;
    const a = p ? C.find('artisans', p.artisanId) : null;
    const lines = [];
    lines.push("Tu rédiges la prochaine réponse du service client d'une boutique qui vend sur les marketplaces des produits d'artisans français. L'artisan fabrique et expédie lui-même le colis.");
    lines.push('');
    lines.push('RÈGLES :');
    lines.push('- Réponds dans la langue du client (celle de ses messages).');
    lines.push('- Sois poli, chaleureux et bref (5 à 8 lignes maximum).');
    lines.push("- Ne promets rien d'autre que ce qui figure dans les données ci-dessous : pas de remboursement, pas de geste commercial, pas de date de livraison inventée.");
    lines.push("- Si une vérification est nécessaire, propose de vérifier auprès de l'atelier et de revenir vers le client.");
    lines.push("- N'invente aucune caractéristique ; si une info manque écris [À COMPLÉTER : …].");
    lines.push('- Rends uniquement le texte du message, sans objet ni commentaire.');
    lines.push('');
    lines.push('TICKET :');
    lines.push(`Objet : ${t.subject||'—'}`);
    lines.push(`Plateforme : ${C.label(C.PLATFORMS, t.platform)}`);
    lines.push(`Client : ${t.customer || (o&&o.customer) || 'inconnu'}`);
    lines.push(`Statut du ticket : ${C.label(C.STATUS.tickets, t.status)}`);
    lines.push('');
    if (o){
      lines.push('COMMANDE :');
      lines.push(`Référence : ${o.ref||'—'}`);
      lines.push(`Produit : ${p ? p.name : 'inconnu'}${o.qty ? ' × '+o.qty : ''}`);
      lines.push(`Statut : ${C.label(C.STATUS.orders, o.status)}`);
      lines.push(`Date de commande : ${o.date||'inconnue'}`);
      lines.push(`Date d'expédition : ${o.shippedAt||'pas encore expédiée'}`);
      lines.push(`Date de livraison : ${o.deliveredAt||'non confirmée'}`);
      lines.push(`Transporteur : ${o.carrier ? C.label(C.CARRIERS, o.carrier) : 'inconnu'}`);
      lines.push(`Numéro de suivi : ${o.tracking||'aucun'}${C.trackingUrl(o.carrier,o.tracking) ? ' ('+C.trackingUrl(o.carrier,o.tracking)+')' : ''}`);
      lines.push(`Pays de livraison : ${o.country||'inconnu'}`);
      if (a && a.delayDays) lines.push(`Délai de préparation habituel de l'atelier : ${a.delayDays} jours`);
    } else lines.push('COMMANDE : aucune commande liée.');
    lines.push('');
    lines.push('FIL DE LA CONVERSATION (du plus ancien au plus récent) :');
    const msgs = t.messages||[];
    if (!msgs.length) lines.push('(aucun message)');
    msgs.forEach(m=>lines.push(`[${m.at||''}] ${({client:'CLIENT',nous:'NOUS',artisan:'ARTISAN',note:'NOTE INTERNE (ne pas citer au client)'})[m.from]||m.from} : ${m.text||''}`));
    lines.push('');
    lines.push('Rédige maintenant la réponse à envoyer au client.');
    return lines.join('\n');
  }

  async function propose(t){
    if (C.isDemo() || !C.caps.sample || ui.aiOff || ui.ai.busy) return;
    ui.ai = {tid:t.id, busy:true, text:''};
    C.rerender();
    try {
      const r = await C.caps.sample(buildPrompt(t), {onText:({text})=>{
        if (typeof text!=='string') return;
        const prev = ui.ai.text;
        ui.ai.text = (text.length>=prev.length && text.startsWith(prev)) ? text : prev + text;
        if (ui.aiEl && ui.aiEl.isConnected) ui.aiEl.value = ui.ai.text;
      }});
      if (r && typeof r.text==='string' && r.text.trim()) ui.ai.text = r.text;
    } catch(e){
      if (e && e.code==='not_granted') ui.aiOff = true;
      else C.toast("Claude n'a pas pu proposer de réponse");
    }
    ui.ai.busy = false;
    C.rerender();
  }

  function ticketItem(t, on){
    const age = C.daysSince(startOf(t));
    return h('button',{class:'card',style:'text-align:left;cursor:pointer;padding:10px 12px;display:flex;flex-direction:column;gap:4px;width:100%;'+(on?'border-color:var(--accent);background:var(--accent-soft)':''),
      'aria-current': on ? 'true' : null,
      onclick:()=>{ if (ui.sel!==t.id){ ui.sel=t.id; ui.draft=''; ui.focus=null; } C.rerender(); }},
      h('div',{class:'row between',style:'gap:6px;flex-wrap:nowrap'},
        h('b',{style:'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0'}, t.subject||'Sans objet'),
        t.priority==='haute' ? h('span',{class:'pill bad',title:'Priorité haute'},'Haute') : null),
      h('div',{class:'muted small'}, [t.customer||'Client inconnu', C.label(C.PLATFORMS,t.platform)].join(' · ')),
      h('div',{class:'row between small'}, C.pill('tickets', t.status), h('span',{class:'num muted'}, startOf(t) ? (age===0?"aujourd'hui":age+' j') : '—')));
  }

  function conversation(t){
    const o = C.find('orders', t.orderId);
    const p = o ? C.find('products', o.productId) : null;
    const wrap = h('div',{style:'display:flex;flex-direction:column;gap:12px;min-width:0'});
    const isNarrow = narrow();

    // En-tête
    const turl = o ? C.trackingUrl(o.carrier, o.tracking) : null;
    wrap.append(h('div',{class:'card',style:'display:flex;flex-direction:column;gap:8px'},
      isNarrow ? h('div',null, h('button',{class:'btn sm ghost',onclick:()=>{ ui.sel=null; ui.focus=null; C.rerender(); }},'← Retour aux tickets')) : null,
      h('div',{class:'row between'}, h('h2',{style:'margin:0;font-size:16px;font-family:var(--f-display)'}, t.subject||'Sans objet'),
        h('div',{class:'row',style:'gap:6px'}, t.priority==='haute'?h('span',{class:'pill bad'},'Priorité haute'):null, C.pill('tickets',t.status),
          h('button',{class:'btn sm',onclick:()=>C.openForm('tickets', C.find('tickets',t.id)||t)},'Modifier'))),
      h('div',{class:'muted small'}, [t.customer||'Client inconnu', C.label(C.PLATFORMS,t.platform), 'ouvert le '+C.date(startOf(t))].join(' · ')),
      o ? h('div',{class:'row small',style:'background:var(--surface-2);border-radius:8px;padding:8px 10px'},
            h('span',null,'Commande ', h('b',{class:'mono'},o.ref||'—')), C.pill('orders',o.status),
            p ? h('span',{class:'muted'}, p.name) : null,
            o.carrier ? h('span',{class:'muted'}, C.label(C.CARRIERS,o.carrier)) : null,
            o.tracking ? (turl ? h('a',{href:turl}, 'Suivi '+o.tracking) : h('span',{class:'mono'}, o.tracking)) : h('span',{class:'muted'},'Pas de suivi'))
        : h('div',{class:'muted small'},'Aucune commande liée. Utilise « Modifier » pour en associer une.')));

    // Fil
    const msgs = t.messages||[];
    wrap.append(h('div',{class:'card',style:'display:flex;flex-direction:column;gap:10px'},
      msgs.length ? msgs.map(m=>h('div',{style:'max-width:min(560px,88%);border-radius:10px;padding:8px 12px;'+(BUBBLE[m.from]||BUBBLE.client)+(m.from==='note'?';max-width:100%':'')},
        h('div',{class:'small',style:'color:var(--fg-3);margin-bottom:2px'}, C.label(FROM,m.from), ' · ', C.dateTime(m.at)),
        h('div',{style:'white-space:pre-wrap;word-break:break-word'}, m.text||'')))
      : h('div',{class:'muted small'},'Aucun message. Colle le premier message du client ci-dessous.')));

    // Statut
    wrap.append(h('div',{class:'row'},
      h('button',{class:'btn sm',disabled:t.status==='attente_client',onclick:()=>setStatus(t,'attente_client')},'Attente client'),
      h('button',{class:'btn sm',disabled:t.status==='attente_artisan',onclick:()=>setStatus(t,'attente_artisan')},'Attente artisan'),
      h('button',{class:'btn sm',disabled:t.status==='resolu',onclick:()=>setStatus(t,'resolu')},'Résolu'),
      h('button',{class:'btn sm',disabled:t.status==='ouvert',onclick:()=>setStatus(t,'ouvert')},'Rouvrir')));

    // Claude
    if (!C.isDemo() && C.caps.sample && !ui.aiOff){
      const mine = ui.ai.tid===t.id;
      const aiBox = h('div',{class:'card',style:'display:flex;flex-direction:column;gap:8px;border-color:color-mix(in srgb,var(--accent) 35%,var(--line))'});
      aiBox.append(h('div',{class:'row between'}, h('h3',{style:'margin:0'},'Réponse proposée'),
        h('button',{class:'btn sm primary',disabled:ui.ai.busy,onclick:()=>propose(t)}, mine && ui.ai.text ? 'Proposer une autre réponse' : 'Proposer une réponse avec Claude')));
      if (mine && (ui.ai.busy || ui.ai.text)){
        if (ui.ai.busy) aiBox.append(h('div',{class:'small',style:'color:var(--accent)'},'Claude rédige…'));
        const ta = keepFocus(h('textarea',{rows:'8','aria-label':'Réponse proposée, modifiable',style:'background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:8px 10px;width:100%;min-height:140px;resize:vertical',
          oninput:e=>{ ui.ai.text=e.target.value; }}), 'ai');
        ta.value = ui.ai.text; ui.aiEl = ta;
        aiBox.append(ta, h('div',{class:'small muted'},'Relis et corrige avant envoi : Claude peut se tromper.'),
          h('div',{class:'row'},
            h('button',{class:'btn sm',disabled:ui.ai.busy,onclick:()=>copy(ui.ai.text)},'Copier'),
            h('button',{class:'btn sm primary',disabled:ui.ai.busy,onclick:async()=>{ if (await addMessage(t,'nous',ui.ai.text)){ ui.ai={tid:null,busy:false,text:''}; C.toast('Ajouté au fil'); C.rerender(); } }},'Ajouter au fil comme envoyé')));
        if (ui.focus==='ai') ta.focus();
      }
      wrap.append(aiBox);
    }

    // Saisie
    const v = vars(t);
    const fromSel = h('select',{'aria-label':'Auteur du message',style:'background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:6px 8px',onchange:e=>{ui.from=e.target.value;}},
      FROM.map(([k,l])=>h('option',{value:k}, k==='note'?'Note interne':l)));
    fromSel.value = ui.from;
    const box = keepFocus(h('textarea',{placeholder:'Colle le message du client ou écris notre réponse…','aria-label':'Message',
      style:'background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:8px 10px;width:100%;min-height:110px;resize:vertical',
      oninput:e=>{ ui.draft=e.target.value; }}), 'composer');
    box.value = ui.draft;
    const addBtn = h('button',{class:'btn primary',onclick:async()=>{
      addBtn.disabled = true;
      if (await addMessage(t, ui.from, ui.draft)){ ui.draft=''; C.toast('Message ajouté'); C.rerender(); } else addBtn.disabled = false;
    }},'Ajouter');
    wrap.append(h('div',{class:'card',style:'display:flex;flex-direction:column;gap:8px'},
      h('div',{class:'eyebrow'},'Réponses rapides'),
      h('div',{class:'row',style:'gap:6px'}, TEMPLATES.map(([l,tpl])=>h('button',{class:'btn sm',onclick:()=>{ ui.draft=fill(tpl,v); ui.from='nous'; ui.focus='composer'; C.rerender(); }}, l))),
      box,
      h('div',{class:'row between'}, h('label',{class:'row small',style:'gap:6px'}, 'De :', fromSel), addBtn)));
    if (ui.focus==='composer') box.focus();
    return wrap;
  }

  C.register('sav', { openRecord(id){const ticket=C.find('tickets',id);if(ticket && ui.sel!==id){ui.sel=id;ui.draft='';ui.focus=null;C.rerender();}}, render(root){
    const all = C.list('tickets');
    const q = C.query();
    const newTicket = () => C.openForm('tickets', null, {defaults:{status:'ouvert', priority:'normale'}, onSaved:id=>{ ui.sel=id; ui.draft=''; C.rerender(); }});

    const filter = h('select',{class:'btn','aria-label':'Filtrer par statut',onchange:e=>{ ui.status=e.target.value; C.rerender(); }},
      h('option',{value:'actifs'},'Non résolus'), h('option',{value:''},'Tous les tickets'),
      C.STATUS.tickets.map(([k,l])=>h('option',{value:k},l)));
    filter.value = ui.status;
    const openCount = all.filter(t=>t.status!=='resolu').length;
    root.append(h('div',{class:'row between'},
      h('div',{class:'row'}, C.scopeSearch('Rechercher un ticket','Objet, client…'), filter), C.button('Nouveau ticket',newTicket,{kind:'primary',icon:'plus'}),
      h('span',{class:'small muted num'}, `${openCount} ticket(s) non résolu(s) · ${all.filter(t=>t.status==='ouvert').length} ouvert(s)`)));

    if (!all.length){
      const e = C.empty('Aucun ticket SAV', 'Crée un ticket pour chaque demande client : retard, défaut, retour. Le fil garde tout l’historique, y compris les échanges avec l’atelier.', 'Nouveau ticket', newTicket);
      e.append(h('button',{class:'btn ghost sm',onclick:()=>C.setDemo(true)},'Voir avec des exemples'));
      root.append(e); return;
    }

    const rows = all.filter(t=>C.match(t,q))
      .filter(t=> ui.status==='actifs' ? t.status!=='resolu' : (!ui.status || t.status===ui.status))
      .sort((a,b)=> ((PRIO[a.priority]??1)-(PRIO[b.priority]??1)) || String(lastOf(b)).localeCompare(String(lastOf(a))));

    const isNarrow = narrow();
    const selected = C.find('tickets', ui.sel) || (!isNarrow && rows[0]) || null;

    const list = h('div',{style:'display:flex;flex-direction:column;gap:8px;min-width:0'},
      rows.length ? rows.map(t=>ticketItem(t, selected && t.id===selected.id))
        : h('div',{class:'empty'}, h('b',null,'Aucun ticket'), h('p',null, q ? `Rien ne correspond à « ${q} » avec ce filtre.` : 'Aucun ticket avec ce statut.')));

    if (isNarrow){
      root.append(selected && ui.sel ? conversation(selected) : list);
      return;
    }
    root.append(h('div',{style:'display:grid;grid-template-columns:minmax(240px,330px) minmax(0,1fr);gap:14px;align-items:start'},
      list,
      selected ? conversation(selected) : h('div',{class:'empty'}, h('b',null,'Choisis un ticket'), h('p',null,'Sélectionne un ticket à gauche pour voir la conversation.'))));
  }});
})();

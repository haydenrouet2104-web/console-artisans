(function(){
  const C = window.C, h = C.h;
  const PRESETS = [
    ['Boîte de réception', null],
    ['eBay', 'from:(ebay.com OR ebay.fr OR ebay.de) newer_than:60d'],
    ['Amazon', 'from:(amazon.fr OR amazon.com) newer_than:60d'],
    ['Artisans', 'label:artisans'],
    ['Non lus', 'is:unread in:inbox -category:promotions -category:social']
  ];
  const ui = { query:null, threads:null, loading:false, error:null, openId:null, thread:null, threadLoading:false, next:null };

  const decode = s => { try { return new DOMParser().parseFromString(String(s||''),'text/html').documentElement.textContent || ''; } catch(e){ return String(s||''); } };
  const errText = e => {
    const c = e && e.code;
    if (c==='not_granted' || c==='denied') return "Accès à Gmail refusé. Autorise Gmail pour cette console depuis le menu Autorisations de la page.";
    if (c==='server_not_connected') return "Gmail n'est pas connecté à ton compte claude.ai. Connecte-le dans les connecteurs de claude.ai.";
    return "Gmail n'a pas répondu" + (e && e.message ? ' : '+e.message : '.');
  };

  async function search(more){
    const mcp = C.caps.mcp; if (!mcp) return;
    ui.loading = true; ui.error = null; if (!more){ ui.threads = null; ui.next = null; } C.rerender();
    try {
      const input = {query: ui.query || C.settings().mailQuery, pageSize: 25, view: 'THREAD_VIEW_SUMMARY'};
      if (more && ui.next) input.pageToken = ui.next;
      const res = await mcp.callTool('Gmail', 'search_threads', input, {cache:false});
      const p = res && res.payload || {};
      const list = Array.isArray(p.threads) ? p.threads : [];
      ui.threads = (more && ui.threads ? ui.threads : []).concat(list);
      ui.next = p.nextPageToken || null;
    } catch(e){ ui.error = errText(e); }
    ui.loading = false; C.rerender();
  }
  async function openThread(id){
    const mcp = C.caps.mcp; if (!mcp) return;
    ui.openId = id; ui.thread = null; ui.threadLoading = true; C.rerender();
    try {
      const res = await mcp.callTool('Gmail', 'get_thread', {threadId: id, messageFormat: 'PLAIN_TEXT'}, {cache:false});
      ui.thread = res && res.payload || null;
    } catch(e){ ui.error = errText(e); ui.openId = null; }
    ui.threadLoading = false; C.rerender();
  }

  function senderOf(m){
    const d = (m.addressDisplayNames||[]).find(x=>x.emailAddress===m.sender);
    return d && d.displayName ? d.displayName : (m.sender || '—');
  }

  async function toTicket(){
    const t = ui.thread; if (!t) return;
    const msgs = (t.messages||[]);
    const first = msgs[0] || {};
    const id = await C.save('tickets', null, {
      subject: decode(first.subject) || 'Message Gmail',
      status: 'ouvert', priority: 'normale', customer: senderOf(first), platform: 'autre',
      source: 'gmail', gmailThreadId: t.id || ui.openId,
      messages: msgs.slice(-10).map(m=>({at: m.date || new Date().toISOString(), from: 'client', text: (m.plaintextBody || decode(m.snippet) || '').slice(0, 4000)}))
    });
    C.log('Ticket SAV créé depuis Gmail : ' + (decode(first.subject)||''), 'sav');
    C.toast('Ticket SAV créé'); C.go('sav');
    return id;
  }

  function threadView(){
    if (!ui.openId) return null;
    const t = ui.thread;
    const box = h('section',{class:'card'});
    box.append(h('div',{class:'row between',style:'margin-bottom:10px'},
      h('button',{class:'btn sm',onclick:()=>{ ui.openId=null; ui.thread=null; C.rerender(); }},'← Retour à la liste'),
      h('div',{class:'row'},
        t ? h('button',{class:'btn sm primary',onclick:toTicket},'Créer un ticket SAV') : null,
        t && t.viewUrl ? h('a',{class:'btn sm',href:t.viewUrl},'Ouvrir dans Gmail') : null)));
    if (ui.threadLoading){ box.append(h('p',{class:'muted'},'Chargement de la conversation…')); return box; }
    if (!t){ box.append(h('p',{class:'muted'},'Conversation introuvable.')); return box; }
    const msgs = t.messages || [];
    box.append(h('h2',null, decode((msgs[0]||{}).subject) || '(sans objet)'));
    msgs.forEach(m=>{
      box.append(h('div',{style:'border-top:1px solid var(--line);padding:12px 0;display:flex;flex-direction:column;gap:6px'},
        h('div',{class:'row between'}, h('b',null, senderOf(m)), h('span',{class:'small muted'}, C.dateTime(m.date))),
        h('div',{style:'white-space:pre-wrap;overflow-wrap:anywhere;color:var(--fg-2);max-width:80ch'}, (m.plaintextBody || decode(m.snippet) || '').slice(0, 8000))));
    });
    box.append(h('p',{class:'small muted'},"Lecture seule : la console n'envoie aucun e-mail. Réponds depuis Gmail ou la messagerie de la plateforme."));
    return box;
  }

  C.register('mails', { render(root){
    if (C.isDemo() || !C.caps.mcp){
      root.append(C.empty('Gmail non disponible ici',
        "La boîte mail s'affiche quand la console est ouverte sur claude.ai, connecté au compte où Gmail est branché. Les autres modules fonctionnent sans."));
      return;
    }
    const tv = threadView(); if (tv){ root.append(tv); return; }

    const qInput = h('input',{id:'mailq',value: ui.query ?? C.settings().mailQuery, style:'flex:1;min-width:0;background:var(--bg);border:1px solid var(--line-2);border-radius:8px;padding:7px 10px',
      onkeydown:e=>{ if(e.key==='Enter'){ ui.query=e.target.value; search(); } }});
    root.append(h('section',{class:'card'},
      h('div',{class:'row',style:'margin-bottom:10px'}, PRESETS.map(([l,q])=>h('button',{class:'btn sm'+(((q||C.settings().mailQuery)===(ui.query||C.settings().mailQuery))?' primary':''),onclick:()=>{ ui.query=q; search(); }},l))),
      h('div',{class:'row'}, qInput, h('button',{class:'btn primary',disabled:ui.loading,onclick:()=>{ ui.query=document.getElementById('mailq').value; search(); }}, ui.loading?'Recherche…':'Rechercher')),
      h('p',{class:'small muted',style:'margin:8px 0 0'},"Recherche Gmail standard (from:, label:, is:unread…). La première recherche demande ton autorisation. Crée un libellé « artisans » dans Gmail pour isoler leurs échanges.")));

    if (ui.error) root.append(h('div',{class:'banner warn'}, ui.error));
    if (ui.threads == null){
      if (!ui.loading) root.append(C.empty('Ta boîte mail, ici','Lance une recherche pour afficher tes conversations. Transforme un mail client en ticket SAV en un clic.','Afficher la boîte de réception',()=>{ ui.query=null; search(); }));
      return;
    }
    const q = C.query();
    const rows = ui.threads.filter(t=>C.match(t,q));
    if (!rows.length){ root.append(C.empty('Aucune conversation','Aucun mail ne correspond à cette recherche.')); return; }
    const list = h('div',{class:'tablewrap'});
    rows.forEach(t=>{
      const m = (t.messages||[])[0] || {};
      const unread = (m.labelIds||[]).includes('UNREAD');
      list.append(h('div',{class:'click',role:'button',tabindex:'0',style:'display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr) auto;gap:12px;padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer;align-items:baseline',
        onclick:()=>openThread(t.id), onkeydown:e=>{ if(e.key==='Enter') openThread(t.id); }},
        h('span',{style:'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:'+(unread?'700':'500')}, senderOf(m)),
        h('span',{style:'overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}, h('span',{style:'font-weight:'+(unread?'700':'500')}, decode(m.subject)||'(sans objet)'), h('span',{class:'muted'},' — '+decode(m.snippet))),
        h('span',{class:'small muted num',style:'white-space:nowrap'}, (t.messageCount>1? t.messageCount+' · ':'') + C.date(m.date))));
    });
    root.append(list);
    if (ui.next) root.append(h('div',{class:'row'}, h('button',{class:'btn',disabled:ui.loading,onclick:()=>search(true)}, ui.loading?'Chargement…':'Charger plus')));
  }});
})();

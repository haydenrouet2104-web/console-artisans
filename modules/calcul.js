(function(){
  "use strict";
  const C = window.C, h = C.h;
  const ui = { publicPrice:150, buyPrice:75, salePrice:150, shipCost:null, platform:'ebay_fr', qty:1 };

  const ship = () => ui.shipCost==null || ui.shipCost==='' ? C.num(C.settings().shipFR) : C.num(ui.shipCost);
  const qty = () => Math.max(1, Math.round(C.num(ui.qty)) || 1);
  const toneOf = (m, tgt) => m*100 >= tgt ? 'good' : m*100 >= tgt/2 ? 'warn' : 'bad';

  /* Prix unitaire P tel que net / CA = cible.
     net = qP − buy·q − ship − (pct·qP + fixed) − (cot+promo+ret)·qP  ⇒  qP = (buy·q + ship + fixed) / (1 − pct − cot − promo − ret − cible) */
  function minPrice(){
    const s = C.settings(), f = (s.fees||{})[ui.platform] || s.fees.autre || {pct:12, fixed:0};
    const q = qty();
    const denom = 1 - (C.num(f.pct) + C.num(s.cotisations) + C.num(s.promoPct) + C.num(s.returnsPct) + C.num(s.targetMargin)) / 100;
    if (denom <= 0) return null;
    return (C.num(ui.buyPrice)*q + ship() + C.num(f.fixed)) / denom / q;
  }

  function result(){
    const s = C.settings(), tgt = C.num(s.targetMargin);
    const b = C.calc.breakdown({price:ui.salePrice, buy:ui.buyPrice, ship:ship(), platform:ui.platform, qty:qty()});
    const tone = toneOf(b.margin, tgt);
    const line = (label, v, opt) => h('tr',null, h('td',{style:opt&&opt.b?'font-weight:600':''}, label),
      h('td',{class:'r num', style:(opt&&opt.color?`color:var(--${opt.color});`:'')+(opt&&opt.b?'font-weight:700':'')}, v));
    const neg = v => v ? '− '+C.eur(v) : C.eur(0);
    const table = h('div',{class:'tablewrap'}, h('table',{class:'t'}, h('tbody',null,
      line('Chiffre d’affaires', C.eur(b.price), {b:1}),
      line('Achat artisan', neg(b.buy)),
      line('Commission plateforme', neg(b.fee)),
      line(`Cotisations (${s.cotisations} %)`, neg(b.cot)),
      line(`Sponsoring (${s.promoPct} %)`, neg(b.promo)),
      line(`Provision retours (${s.returnsPct} %)`, neg(b.ret)),
      line('Livraison', neg(b.ship)),
      line('Résultat estimé', C.eur(b.net), {b:1, color:b.net < 0 ? 'bad' : tone}),
      line('Marge', C.pct(b.margin), {b:1, color:tone}))));

    const verdict = h('div',{class:'banner', style:`background:var(--${tone}-soft);border-color:transparent`},
      h('div',null, h('b',{style:`color:var(--${tone})`}, tone==='good' ? 'Cible atteinte. ' : tone==='warn' ? 'Sous la cible. ' : 'Marge insuffisante. '),
        `Cible : ${tgt} % de marge.`));

    const mp = minPrice(), pub = C.num(ui.publicPrice);
    let minBlock;
    if (mp==null) minBlock = h('p',{class:'small', style:'margin:0;color:var(--bad)'}, 'Cible impossible : les frais en pourcentage dépassent 100 % du prix.');
    else {
      const gap = pub ? mp - pub : null;
      minBlock = h('div',null,
        h('div',{class:'eyebrow'}, 'Prix minimum pour atteindre la cible'),
        h('div',{class:'kpi'}, h('div',{class:'v'}, C.eur(mp))),
        h('div',{class:'small', style: gap==null ? '' : `color:var(--${gap > 0 ? 'bad' : 'good'})`},
          gap==null ? 'Renseigne le prix public pour comparer.'
          : gap > 0 ? `${C.eur(gap)} au-dessus du prix public : il faut un meilleur prix d’achat.`
          : `${C.eur(-gap)} sous le prix public : vendre au prix public est rentable.`));
    }

    const create = h('button',{class:'btn primary', onclick:() => C.openForm('products', null, {defaults:{
      publicPrice:C.num(ui.publicPrice), buyPrice:C.num(ui.buyPrice), salePrice:C.num(ui.salePrice), shipCost:ship(), platform:ui.platform, status:'a_valider'}})},
      'Créer un produit avec ces chiffres');

    return h('div',{style:'display:flex;flex-direction:column;gap:12px'}, verdict, table, minBlock, h('div',{class:'row'}, create));
  }

  function sensitivity(){
    const tgt = C.num(C.settings().targetMargin);
    const rows = [60,90,120,150,200,250,300].map(p => ({p, b:C.calc.breakdown({price:p, buy:p*0.5, ship:ship(), platform:ui.platform, qty:1})}));
    return C.table(rows, [
      {t:'Prix de vente', v:r => C.eur(r.p), r:true},
      {t:'Achat (50 %)', v:r => C.eur(r.b.buy), r:true},
      {t:'Résultat', v:r => C.eur(r.b.net), r:true},
      {t:'Marge', v:r => h('span',{style:`color:var(--${toneOf(r.b.margin, tgt)});font-weight:600`}, C.pct(r.b.margin)), r:true}
    ]);
  }

  function hypotheses(){
    const s = C.settings(), f = (s.fees||{})[ui.platform] || s.fees.autre || {};
    return h('div',{class:'banner'}, h('div',{class:'small'},
      h('b',null,'Hypothèses. '),
      `Cotisations ${s.cotisations} %, sponsoring ${s.promoPct} %, retours ${s.returnsPct} % du CA. Commission ${C.label(C.PLATFORMS, ui.platform)} : ${C.num(f.pct)} % + ${C.eur(C.num(f.fixed))}. Cible ${s.targetMargin} %. `,
      h('button',{class:'btn sm ghost', type:'button', onclick:() => C.go('reglages')}, 'Modifier dans Réglages')));
  }

  C.register('calcul', { render(root){
    const s = C.settings();
    const out = h('div'), sensOut = h('div'), hypOut = h('div');
    const refresh = () => {
      out.textContent = ''; out.append(result());
      sensOut.textContent = ''; sensOut.append(sensitivity());
      hypOut.textContent = ''; hypOut.append(hypotheses());
    };
    let saleInput, buyInput;
    const num = (k, label, extra, hint) => {
      const id = 'calc_'+k;
      const inp = h('input',{id, type:'number', step:'any', min:'0', inputmode:'decimal',
        value: ui[k]==null ? '' : String(ui[k]),
        oninput:e => { ui[k] = e.target.value==='' ? (k==='shipCost' ? null : '') : C.num(e.target.value); refresh(); }});
      return [inp, h('div',{class:'field'}, h('label',{for:id}, label), inp, extra ? h('div',{class:'row', style:'gap:6px'}, extra) : null, hint ? h('div',{class:'hint'}, hint) : null)];
    };
    const [, pubField] = num('publicPrice', 'Prix public chez l’artisan (€)');
    let buyField; [buyInput, buyField] = num('buyPrice', 'Prix d’achat (€)',
      [45,50,55].map(p => h('button',{class:'btn sm', type:'button', onclick:() => { ui.buyPrice = Math.round(C.num(ui.publicPrice)*p)/100; buyInput.value = String(ui.buyPrice); refresh(); }}, p+' %')),
      'Raccourcis : % du prix public.');
    let saleField; [saleInput, saleField] = num('salePrice', 'Prix de vente (€, unité)',
      [h('button',{class:'btn sm', type:'button', onclick:() => { ui.salePrice = C.num(ui.publicPrice); saleInput.value = String(ui.salePrice); refresh(); }}, '= prix public')]);
    const [, shipField] = num('shipCost', 'Livraison (€)', null, `Vide = ${C.eur(C.num(s.shipFR))} (réglage par défaut).`);
    const [, qtyField] = num('qty', 'Quantité');
    const plat = h('select',{id:'calc_platform', onchange:e => { ui.platform = e.target.value; refresh(); }}, C.PLATFORMS.map(([k,l]) => h('option',{value:k}, l)));
    plat.value = ui.platform;

    const form = h('div',{class:'fields2'}, pubField, buyField, saleField, shipField,
      h('div',{class:'field'}, h('label',{for:'calc_platform'}, 'Plateforme'), plat), qtyField);

    refresh();
    root.append(h('div',{class:'grid g2'},
      C.section('Hypothèses de la vente', null, form),
      C.section('Résultat', null, out)));

    root.append(C.section('Sensibilité au prix', [h('span',{class:'small muted'}, 'Achat à 50 % du prix, plateforme et livraison ci-dessus')], sensOut));
    root.append(hypOut);
  }});
})();

// Painel do Cardápio Santíssima (/admin)
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl=v=>'R$ '+Number(v||0).toFixed(2).replace('.',',');
let V=null,aberto=null,recuperar=false;

async function api(action,data={}){
 const r=await fetch('/api/cardapio',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...data}),credentials:'same-origin'});
 const j=await r.json().catch(()=>({error:'Erro de conexão.'}));
 if(!r.ok){if(r.status===401&&action!=='login'){mostra('login')}throw new Error(j.error||'Erro.')}
 return j;
}
function aviso(t,tipo='err'){const m=$('msg');m.textContent=t;m.className='msg '+tipo;m.hidden=!t;if(t&&tipo==='ok')setTimeout(()=>{if(m.textContent===t)m.hidden=true},2500);if(t)window.scrollTo({top:0,behavior:'smooth'})}
function mostra(v){['vLogin','vSetup','vPainel'].forEach(x=>$(x).hidden=x!=='v'+v[0].toUpperCase()+v.slice(1));const p=v==='painel';$('sair').hidden=!p;$('ver').hidden=!p}

async function inicio(){
 try{const s=await api('status');if(!s.ativado){recuperar=false;setupTexto();return mostra('setup')}if(!s.logado)return mostra('login');await carrega()}catch(e){aviso(e.message)}
}
function setupTexto(){$('stTit').textContent=recuperar?'Trocar senha do admin':'Ativar o painel';$('stTxt').textContent=recuperar?'Use a chave de recuperação (o mesmo SETUP_TOKEN da Netlify) e crie uma nova senha.':'Primeiro acesso. Use a chave de ativação (SETUP_TOKEN) configurada na Netlify e crie a senha do admin.';$('stVoltar').hidden=!recuperar}
async function carrega(){V=await api('ver');mostra('painel');desenha();diaCarrega()}

// ---------- Painel do dia: caixa, estoque e faturamento do cardápio ----------
let DIA=null,FIL='todos';
const hm=t=>t?new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
async function diaCarrega(){try{DIA=await api('dia');diaDesenha()}catch(e){aviso(e.message)}}
async function diaFaz(action,data,okMsg){try{DIA=await api(action,data);diaDesenha();if(okMsg)aviso(okMsg,'ok');V=await api('ver');desenha()}catch(e){aviso(e.message)}}
function ativos(){return V?V.menu.pratos.filter(p=>p.tem):[]}
function diaDesenha(){
 if(!V)return;const adm=V.user.role==='admin',A=ativos(),todos=V.menu.pratos,pa=todos.length-A.length;
 const cx=DIA?.caixa||{aberto:false},E=DIA?.estoque||{},VD=DIA?.vendidos||{},lanc=A.filter(p=>E[p.id]!=null).length,estOk=A.length>0&&lanc===A.length;
 // menu de seções
 $('nCard').textContent=A.length+'/'+todos.length;$('nEst').textContent=lanc+'/'+A.length;$('nEst').className=estOk?'ok':'';$('nCx').className='dot'+(cx.aberto?' ok':'');
 ['nFat','nBai','nUsr','nPed'].forEach(x=>$(x).hidden=!adm);$('bKpi').hidden=!adm;$('bFat').hidden=!adm;
 $('nCard').className=pa?'':'ok';
 $('hoje').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).replace(/^./,c=>c.toUpperCase());
 $('pill').className='pill'+(cx.aberto?' ok':'');$('pillDot').className='dot'+(cx.aberto?' ok':'');$('pillTx').textContent=cx.aberto?'Caixa aberto':'Caixa fechado';
 $('qCx').textContent=cx.aberto?'Caixa aberto':'Abrir caixa';$('qCxS').textContent=cx.aberto?'Desde '+hm(cx.abertoEm)+' · sangria e fechamento':'Troco e responsável';
 $('qEstS').textContent=lanc+' de '+A.length+' itens lançados';$('qPausS').textContent=A.length+' ativos · '+pa+' pausados';
 $('tk1').className='tarefa k1'+(cx.aberto?' feito':'');$('tk2').className='tarefa k2'+(estOk?' feito':'');$('tk3').className='tarefa k3'+(pa?'':' feito');$('t2b').hidden=estOk;
 // o que fazer agora
 const set=(n,ok,num)=>{$(n).textContent=ok?'✓':num;$(n).className='n'+(ok?' ok':'')};
 set('t1n',cx.aberto,'1');$('t1t').textContent=cx.aberto?'Caixa aberto':'Abrir o caixa';$('t1p').textContent=cx.aberto?'Aberto às '+hm(cx.abertoEm)+' · '+(cx.responsavel||''):'Registre o troco inicial e o responsável do dia.';$('t1b').hidden=!!cx.aberto;
 set('t2n',estOk,'2');$('t2t').textContent=estOk?'Estoque lançado':'Lançar o estoque';$('t2p').textContent=lanc+' de '+A.length+' itens ativos com porções informadas.';
 set('t3n',pa===0,'!');$('t3t').textContent=pa?pa+(pa===1?' item pausado':' itens pausados'):'Nenhum item pausado';$('t3p').hidden=!pa;$('t3b').hidden=!pa;
 const pend=(cx.aberto?0:1)+(estOk?0:1)+(pa?1:0);$('pend').textContent=pend?pend+' de 3 pendentes':'Tudo em dia';
 // números
 const f=DIA?.fat;if(f){$('kTot').textContent=brl(f.total);$('kPed').textContent=f.pedidos;$('kTic').textContent=brl(f.ticket);$('fPed').textContent=f.pedidos;$('fTot').textContent=brl(f.total);$('fTic').textContent=brl(f.ticket);$('fPg').textContent='Pix '+brl(f.pix)+' · Cartão '+brl(f.cartao)}
 $('kDisp').textContent=A.length+' de '+todos.length;
 // caixa
 $('cxSt').textContent=cx.aberto?'Caixa aberto':(cx.fechadoEm?'Fechado às '+hm(cx.fechadoEm):'Caixa fechado');$('cxSt').style.color=cx.aberto?'var(--ok)':'var(--red)';
 $('fCxAbrir').hidden=!!cx.aberto;$('cxAberto').hidden=!cx.aberto;
 if(cx.aberto){$('cxInfo').innerHTML=`Aberto às <b>${esc(hm(cx.abertoEm))}</b> · troco ${esc(brl(cx.troco))} · ${esc(cx.responsavel||'')}`;
  $('cxMovs').innerHTML=(cx.movs||[]).map(m=>`<div>${esc(hm(m.at))} · ${m.tipo==='sangria'?'Sangria':'Suprimento'} ${esc(brl(m.valor))} · ${esc(m.quem)}</div>`).join('')}
 // estoque
 $('estSt').textContent=lanc+' de '+A.length+' lançados';$('estSt').style.color=estOk?'var(--ok)':'var(--red)';
 const foco=document.activeElement?.dataset?.eq;
 if(!foco)$('estq').innerHTML=A.map(p=>{const q=E[p.id],v=VD[p.nome]||0;return`<label><span>${esc(p.nome)}</span><small>${q!=null?'vend. '+v+' · restam '+Math.max(0,q-v):(v?'vend. '+v:'')}</small><input type="number" min="0" max="999" inputmode="numeric" placeholder="—" data-eq="${p.id}" value="${q??''}" aria-label="Porções de ${esc(p.nome)}"></label>`}).join('')||'<p class="hint">Nenhum item ativo.</p>';
}
document.addEventListener('change',e=>{const i=e.target.closest('[data-eq]');if(!i)return;diaFaz('estoque',{id:i.dataset.eq,qtd:i.value===''?null:i.value})});
document.addEventListener('focusout',e=>{if(e.target.closest?.('[data-eq]'))setTimeout(diaDesenha,0)});

function linha(p){
 const adm=V.user.role==='admin',nv=p.id==='novidade';
 const foto=p.foto?`<img src="${esc(p.foto)}" alt="">`:'<div class="nofoto"></div>';
 const estado=p.tem?'':(p.voltaAmanha?'<span class="tag">volta amanhã</span>':'');
 const tog=`<button class="tog ${p.tem?'on':'off'}" data-t="${p.id}">${p.tem?'Tem':'Não tem'}</button>`;
 return`<div class="item${p.tem?'':' off'}">${foto}<div>
 ${nv?`<span class="badge">DESTAQUE DO TOPO: ${({novidade:'NOVIDADE DA SEMANA',oferta:'OFERTA',destaque:'DESTAQUE'})[p.selo||'novidade']} · ${p.ativo?'ligado':'desligado'}</span>`:''}
 <div class="row"><div class="grow"><div class="nm">${esc(p.nome||'(sem nome)')}${estado}${({acompanhamento:'Acompanhamento',bebida:'Bebida',sobremesa:'Sobremesa'})[p.tipo]?` <span class="tag">${({acompanhamento:'Acompanhamento',bebida:'Bebida',sobremesa:'Sobremesa'})[p.tipo]}</span>`:''}${!nv&&p.selo?` <span class="tag">${({novidade:'Novidade',oferta:'Oferta',destaque:'Destaque'})[p.selo]||''}</span>`:''}</div><div class="pr">${brl(p.preco)}${p.peso_g?' · '+p.peso_g+' g':''}</div></div>${tog}</div>
 <div class="acts">${p.tem?`<button class="btn sm sec" data-h="${p.id}">Acabou hoje</button>`:''}
 ${adm?`<button class="btn sm sec" data-e="${p.id}">Editar</button>`:''}
 ${adm&&nv?`<button class="btn sm sec" data-nv="${p.ativo?0:1}">${p.ativo?'Desligar destaque':'Ligar destaque'}</button>`:''}
 ${adm&&!nv?`<button class="btn sm sec" data-u="${p.id}" aria-label="Subir">↑</button><button class="btn sm sec" data-d="${p.id}" aria-label="Descer">↓</button>`:''}</div>
 </div>${aberto===p.id?form(p):''}</div>`;
}
function form(p){
 const nv=p.id==='novidade';
 return`<form class="edit" data-f="${p.id}">
 ${nv?'':`<label>Tipo</label><select name="tipo" class="sel">${[['prato','Prato'],['acompanhamento','Acompanhamento'],['bebida','Bebida'],['sobremesa','Sobremesa']].map(([v,t])=>`<option value="${v}"${(p.tipo||'prato')===v?' selected':''}>${t}</option>`).join('')}</select>`}
 <label>Nome</label><input name="nome" value="${esc(p.nome)}" maxlength="60" required>
 <div class="row"><div class="grow"><label>Preço (R$)</label><input name="preco" inputmode="decimal" value="${p.preco?String(p.preco).replace('.',','):''}" required></div>
 <div class="grow"><label>Peso em gramas (0 = não mostra)</label><input name="peso_g" inputmode="numeric" value="${p.peso_g||0}"></div></div>
 ${p.id!=='novo'?`<label>${nv?'Tipo do destaque (primeiro do cardápio)':'Selo no prato (opcional)'}</label><select name="selo">${(nv?[['novidade','Novidade da semana'],['oferta','Oferta'],['destaque','Destaque']]:[['','Sem selo'],['novidade','Novidade'],['oferta','Oferta'],['destaque','Destaque']]).map(([v,t])=>`<option value="${v}"${(p.selo||(nv?'novidade':''))===v?' selected':''}>${t}</option>`).join('')}</select>`:''}
 <label>Descrição</label><textarea name="descricao" maxlength="240">${esc(p.descricao)}</textarea>
 ${p.id!=='novo'?`<label>Foto (tira do celular ou escolhe da galeria)</label><input type="file" name="foto" accept="image/*">`:'<p class="hint">Depois de salvar, clique em Editar para pôr a foto.</p>'}
 <p class="row"><button class="btn">Salvar</button><button type="button" class="btn sec" data-x="1">Cancelar</button>
 ${p.id!=='novo'&&!nv?`<button type="button" class="btn sm ghost" data-r="${p.id}" style="margin-left:auto">Remover prato</button>`:''}</p>
 ${nv?'<p class="hint">O destaque aparece em primeiro no cardápio quando está ligado, com o selo escolhido (Novidade da semana, Oferta ou Destaque).</p>':''}
 </form>`;
}
function desenha(){
 const m=V.menu,adm=V.user.role==='admin';
 const vis=p=>FIL==='todos'||(FIL==='on'?p.tem:!p.tem);
 $('lista').innerHTML=(aberto==='novo'?`<div class="item">${form({id:'novo',nome:'',preco:'',peso_g:0,descricao:''})}</div>`:'')+(m.semSlot||!vis(m.novidade)?'':linha(m.novidade))+(m.pratos.filter(vis).map(linha).join('')||(FIL==='off'?'<p class="hint">Nenhum item pausado.</p>':''));
 $('addWrap').hidden=!adm;$('add').disabled=m.pratos.length>=V.max;$('cont').textContent=`${m.pratos.length} de ${V.max} pratos`;
 $('bUsers').hidden=!adm;$('bPed').hidden=!adm;$('bBai').hidden=!adm;$('bBan').hidden=!adm;if(adm&&!banEd)banDesenha(V.banner||{modo:'padrao'});if(adm&&!baiEd)baiDesenha(V.bairros||[]);if(adm&&!pedOk){pedOk=true;pedCarrega()}
 $('users').innerHTML=V.users.map(u=>`<div class="row" style="padding:4px 0"><span class="grow">${esc(u.email)} · ${u.role==='admin'?'admin':'equipe'}</span>${u.role==='admin'?'':`<button class="btn sm ghost" data-du="${u.id}">Remover</button>`}</div>`).join('');
 document.querySelectorAll('[data-fl]').forEach(b=>{b.classList.toggle('on',b.dataset.fl===FIL);b.setAttribute('aria-pressed',b.dataset.fl===FIL)});
 diaDesenha();
 $('log').innerHTML=V.log.map(l=>`<div>${new Date(l.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})} · ${esc(l.text)}${l.quem?' · '+esc(l.quem):''}</div>`).join('')||'<div>Sem alterações ainda.</div>';
}
const acha=pid=>pid==='novidade'?V.menu.novidade:V.menu.pratos.find(x=>x.id===pid);
async function faz(action,data,okMsg){try{V=await api(action,data);desenha();if(okMsg)aviso(okMsg,'ok')}catch(e){aviso(e.message)}}

// Banner do topo: colagem padrão, imagem própria (16:9, 1280 x 720) ou desligado.
let banEd=false,banData='';
function banDesenha(b){document.querySelectorAll('input[name=banModo]').forEach(r=>r.checked=r.value===b.modo);$('banArq').hidden=b.modo!=='foto';
 const src=b.modo==='foto'&&b.foto?b.foto:b.modo==='padrao'?'/banner.webp':'';$('banPrev').hidden=!src;if(src)$('banPrev').src=src}
function reduzBanner(file){return new Promise((ok,no)=>{const img=new Image();img.onload=()=>{const W=1280,H=720,r=Math.max(W/img.width,H/img.height),w=img.width*r,h=img.height*r;
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#0c1f1b';x.fillRect(0,0,W,H);x.drawImage(img,(W-w)/2,(H-h)/2,w,h);URL.revokeObjectURL(img.src);
 let d=c.toDataURL('image/webp',0.8);if(!d.startsWith('data:image/webp'))d=c.toDataURL('image/jpeg',0.82);ok(d)};img.onerror=()=>no(new Error('Não consegui abrir essa imagem.'));img.src=URL.createObjectURL(file)})}
document.addEventListener('change',async e=>{if(e.target.name==='banModo'){banEd=true;$('banArq').hidden=e.target.value!=='foto';const src=e.target.value==='padrao'?'/banner.webp':e.target.value==='foto'?(banData||V.banner?.foto||''):'';$('banPrev').hidden=!src;if(src)$('banPrev').src=src}
 if(e.target.id==='banFile'){const f=e.target.files?.[0];if(!f)return;banEd=true;try{banData=await reduzBanner(f);$('banPrev').src=banData;$('banPrev').hidden=false}catch(err){aviso(err.message)}}});
$('banSal').addEventListener('click',async()=>{const modo=document.querySelector('input[name=banModo]:checked')?.value;if(!modo)return aviso('Escolha como o banner aparece.');
 const btn=$('banSal');btn.disabled=true;btn.textContent=banData&&modo==='foto'?'Enviando imagem…':'Salvando…';
 try{V=await api('banner',{modo,...(modo==='foto'&&banData?{data:banData}:{})});banEd=false;banData='';$('banFile').value='';desenha();aviso('Banner salvo.','ok')}catch(err){aviso(err.message)}finally{btn.disabled=false;btn.textContent='Salvar banner'}});

// Reduz a foto no celular: recorte 4:3, 720 x 540, WEBP (ou JPEG se o navegador não gerar WEBP).
function reduz(file){return new Promise((ok,no)=>{const img=new Image();img.onload=()=>{const W=720,H=540,r=Math.max(W/img.width,H/img.height),w=img.width*r,h=img.height*r;
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#f5e1d2';x.fillRect(0,0,W,H);x.drawImage(img,(W-w)/2,(H-h)/2,w,h);URL.revokeObjectURL(img.src);
 let d=c.toDataURL('image/webp',0.82);if(!d.startsWith('data:image/webp'))d=c.toDataURL('image/jpeg',0.85);ok(d)};img.onerror=()=>no(new Error('Não consegui abrir essa foto.'));img.src=URL.createObjectURL(file)})}

document.addEventListener('click',async ev=>{
 const t=ev.target.closest('button,a');if(!t)return;const d=t.dataset;
 if(t.id==='aRec'){ev.preventDefault();recuperar=true;setupTexto();return mostra('setup')}
 if(t.id==='stVoltar'){recuperar=false;return mostra('login')}
 if(t.id==='sair'){try{await api('logout')}catch{}V=null;return mostra('login')}
 if(t.id==='tudo')return faz('tudo-disp',{},'Tudo disponível.');
 if(d.fl){FIL=d.fl;return desenha()}
 if(t.id==='t3b'){FIL='off';desenha();return}
 if(t.id==='qNovo'){if(V.user.role!=='admin')return aviso('Só o administrador cadastra itens.');aberto='novo';desenha();$('bCard').scrollIntoView({behavior:'smooth'});return}
 if(t.id==='cxFechar'){if(confirm('Fechar o caixa de hoje?'))return diaFaz('caixa',{op:'fechar'},'Caixa fechado.');return}
 if(t.id==='add'){aberto='novo';return desenha()}
 if(d.t){const p=acha(d.t);return faz('disp',{id:d.t,valor:!p.tem},p.tem?p.nome+': não tem.':p.nome+': tem.')}
 if(d.h){const p=acha(d.h);return faz('disp',{id:d.h,valor:'hoje'},p.nome+': acabou hoje, volta amanhã.')}
 if(d.e){aberto=aberto===d.e?null:d.e;return desenha()}
 if(d.x){aberto=null;return desenha()}
 if(d.nv)return faz('novidade-ativa',{ativo:d.nv==='1'},d.nv==='1'?'Destaque ligado.':'Destaque desligado.');
 if(d.u)return faz('mover',{id:d.u,dir:-1});
 if(d.d)return faz('mover',{id:d.d,dir:1});
 if(d.r){const p=acha(d.r);if(confirm('Remover "'+p.nome+'" do cardápio?')){aberto=null;return faz('remover',{id:d.r},'Prato removido.')}return}
 if(d.du){if(confirm('Remover este acesso?'))return faz('del-user',{id:d.du},'Acesso removido.')}
});
document.addEventListener('submit',async ev=>{
 const f=ev.target;ev.preventDefault();aviso('');
 try{
  if(f.id==='fLogin'){await api('login',{email:$('le').value,password:$('lp').value});$('lp').value='';return carrega()}
  if(f.id==='fSetup'){await api(recuperar?'recover-admin':'setup',{setupToken:$('sk').value,password:$('sp').value});$('sk').value=$('sp').value='';if(recuperar){recuperar=false;aviso('Senha trocada. Entre com a nova senha.','ok');return mostra('login')}return carrega()}
  if(f.id==='fCxAbrir'){await diaFaz('caixa',{op:'abrir',troco:$('cxTroco').value,responsavel:$('cxResp').value},'Caixa aberto.');$('cxTroco').value='';return}
  if(f.id==='fCxMov'){if(!$('cxValor').value)return aviso('Informe o valor.');await diaFaz('caixa',{op:'mov',tipo:$('cxTipo').value,valor:$('cxValor').value},'Registrado.');$('cxValor').value='';return}
  if(f.id==='fUser'){V=await api('add-user',{email:$('ue').value,password:$('up').value});$('ue').value=$('up').value='';desenha();return aviso('Acesso criado.','ok')}
  if(f.dataset.f){const pid=f.dataset.f,fd=new FormData(f);const btn=f.querySelector('button');btn.disabled=true;btn.textContent='Salvando…';
   try{V=await api('salvar',{id:pid,nome:fd.get('nome'),preco:fd.get('preco'),peso_g:fd.get('peso_g')||0,descricao:fd.get('descricao'),...(fd.has('selo')?{selo:fd.get('selo')}:{}),...(fd.has('tipo')?{tipo:fd.get('tipo')}:{})});
    const file=f.querySelector('input[type=file]')?.files?.[0];if(file){btn.textContent='Enviando foto…';V=await api('foto',{id:pid,data:await reduz(file)})}
    aberto=null;desenha();aviso('Salvo. Já está no cardápio.','ok')}finally{btn.disabled=false;btn.textContent='Salvar'}}
 }catch(e){aviso(e.message)}
});
inicio();

// ---------- Pedidos do cardápio (só admin) ----------
let PED=[];
const dDia=iso=>new Date(new Date(iso).getTime()-3*3600e3).toISOString().slice(0,10);
function pedFiltro(){const de=$('pDe').value,ate=$('pAte').value;return PED.filter(p=>{const d=dDia(p.at);return(!de||d>=de)&&(!ate||d<=ate)})}
function pedDesenha(){const l=pedFiltro(),tot=l.reduce((s,p)=>s+p.total,0);
 $('pRes').textContent=l.length?`${l.length} pedido(s) · ${brl(tot)} em pratos · ${l.filter(p=>p.fid).length} pediram para usar a Fidelidade`:'Nenhum pedido no período.';
 $('peds').innerHTML=l.slice(0,300).map(p=>`<div style="padding:8px 0;border-bottom:1px solid #0001"><div class="row"><b class="grow">${new Date(p.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})} · ${esc(p.nome)} · ${esc(p.fone)}</b><b>${brl(p.total)}${p.frete?' + frete '+brl(p.frete):p.frete===0?' · entrega grátis':''}</b>${p.conf?`<span class="tag">✓ ${({historico:'Histórico do CRM (não vai para a Fidelidade)',lancado:'Confirmado · lançado na Fidelidade',pendente:'Confirmado · cliente sem cadastro (ver Pendentes na Fidelidade)',repetido:'Já estava lançado'})[p.conf.st]||'Confirmado'}${p.conf.resgate?' · saldo '+brl(p.conf.resgate)+' usado':''}</span>`:`<button class="btn sm" data-cp="${p.id}">Confirmar pedido</button>`}<button class="btn sm ghost" data-dp="${p.id}">Apagar</button></div>
 <div>${p.itens.length?p.itens.map(i=>`${i.qtd}x ${esc(i.nome)}`).join(', '):(p.origem==='historico'?'Venda do histórico (CRM)'+(p.desc?' · '+esc(p.desc):''):'')}</div>
 <div class="hint">${p.origem==='historico'?(p.bairro?esc(p.bairro):''):p.cond?'Condomínio: '+esc(p.condominio)+' – '+esc(p.apto):esc(p.rua)+' – '+esc(p.bairro)+(p.compl?' · '+esc(p.compl):'')} · ${p.pg==='cartao'?'Cartão':'Pix'}${p.conf&&p.conf.aviso?`<div style="color:#b42318">${esc(p.conf.aviso)}</div>`:''}${p.fid?' · <b>quer usar a Fidelidade</b>'+(p.fidDesc?` (saldo ${brl(p.fidDesc)} descontado no site · a pagar ${brl(p.total-p.fidDesc)})`:''):''}</div></div>`).join('');}
async function pedCarrega(){try{PED=(await api('pedidos')).pedidos||[];pedDesenha()}catch(e){aviso(e.message)}}
let pedOk=false;
$('pAtu').addEventListener('click',pedCarrega);$('pDe').addEventListener('change',pedDesenha);$('pAte').addEventListener('change',pedDesenha);
$('peds').addEventListener('click',async e=>{const c=e.target.closest('[data-cp]');if(c){c.disabled=true;c.textContent='Lançando…';try{const r=await api('confirmar-pedido',{id:c.dataset.cp});PED=PED.map(x=>x.id===r.pedido.id?r.pedido:x);pedDesenha();aviso(r.pedido.conf.aviso||'Pedido confirmado na Fidelidade.',r.pedido.conf.aviso?'err':'ok')}catch(err){aviso(err.message);c.disabled=false;c.textContent='Confirmar pedido'}return}
 const b=e.target.closest('[data-dp]');if(!b)return;if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Confirmar';setTimeout(()=>{b.dataset.ok='';b.textContent='Apagar'},4000);return}
 try{await api('del-pedido',{id:b.dataset.dp});PED=PED.filter(p=>p.id!==b.dataset.dp);pedDesenha()}catch(err){aviso(err.message)}});
$('pCsv').addEventListener('click',()=>{const l=pedFiltro().filter(p=>!p.conf);if(!l.length)return aviso('Nenhum pedido no período.');
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['Data','Pedido','Nome','Telefone','Valor'].join(';'),...l.map(p=>{const d=dDia(p.at).split('-');return[`${d[2]}/${d[1]}/${d[0]}`,p.id,q(p.nome),p.fone,(p.total-(p.fidDesc||0)).toFixed(2).replace('.',',')].join(';')})];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv'}));a.download=`pedidos-cardapio-${$('pDe').value||'inicio'}-a-${$('pAte').value||'hoje'}.csv`;document.body.appendChild(a);a.click();a.remove()});

// ---------- Exportar para a Central (Vendas): total por dia e canal ----------
$('pCentral').addEventListener('click',()=>{if(!$('pDe').value||!$('pAte').value)return aviso('Preencha De e Até antes de exportar para a Central.');const l=pedFiltro();if(!l.length)return aviso('Nenhum pedido no período.');
 const canal=p=>p.origem==='historico'?'WhatsApp direto':p.cond?'Condomínio / grupo':'Cardápio digital',G={};
 l.forEach(p=>{const d=dDia(p.at),c=canal(p),k=d+'|'+c;const g=G[k]||(G[k]={d,c,n:0,v:0});g.n++;g.v+=Number(p.total||0)-Number(p.fidDesc||0)});
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"',L=Object.values(G).sort((a,b)=>a.d.localeCompare(b.d)||a.c.localeCompare(b.c));
 const rows=['data;unidade;canal;pedidos;valor;obs;ref',...L.map(g=>[g.d,'Santíssima',q(g.c),g.n,g.v.toFixed(2).replace('.',','),q('Importado do cardápio'),q('cardapio_'+g.d+'_'+g.c.normalize('NFD').replace(/[^\w]+/g,'-'))].join(';'))];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+rows.join('\r\n')],{type:'text/csv'}));a.download=`vendas-central-${$('pDe').value||'inicio'}-a-${$('pAte').value||'hoje'}.csv`;document.body.appendChild(a);a.click();a.remove();
 aviso(`${l.length} pedidos em ${L.length} linhas (dia e canal). Importe em Vendas na Central.`,'ok')});

// ---------- Bairros e taxa de entrega (só admin) ----------
let baiEd=false;
function baiDesenha(l){$('bais').innerHTML=l.map((b,i)=>`<div class="row bai" style="margin:4px 0"><input class="grow bn" maxlength="50" value="${esc(b.nome)}" placeholder="Bairro"><input class="bt" inputmode="decimal" style="max-width:120px" value="${b.taxa==null?'':String(b.taxa).replace('.',',')}" placeholder="a confirmar"><button type="button" class="btn sm ghost" data-bx="${i}">Remover</button></div>`).join('')||'<p class="hint">Nenhum bairro. Clique em + Bairro.</p>'}
const baiLe=()=>[...document.querySelectorAll('#bais .bai')].map(r=>({nome:r.querySelector('.bn').value.trim(),taxa:r.querySelector('.bt').value.trim()}));
$('bais').addEventListener('input',()=>{baiEd=true});
$('bais').addEventListener('click',e=>{const b=e.target.closest('[data-bx]');if(!b)return;const l=baiLe();l.splice(+b.dataset.bx,1);baiEd=true;baiDesenha(l)});
$('baiAdd').addEventListener('click',()=>{const l=baiLe();l.push({nome:'',taxa:''});baiEd=true;baiDesenha(l);const ins=document.querySelectorAll('#bais .bn');ins[ins.length-1].focus()});
$('baiSal').addEventListener('click',async()=>{const btn=$('baiSal');btn.disabled=true;try{V=await api('bairros',{lista:baiLe().filter(x=>x.nome)});baiEd=false;desenha();aviso('Bairros salvos. Já está no cardápio.','ok')}catch(e){aviso(e.message)}finally{btn.disabled=false}});

// ---------- Importar histórico de vendas (CSV exportado do CRM) ----------
function csvLe(t){const R=[];let r=[],c='',q=false;t=t.replace(/^\ufeff/,'').replace(/\r/g,'');const sep=(t.split('\n')[0].match(/;/g)||[]).length>=(t.split('\n')[0].match(/,/g)||[]).length?';':',';
 for(const ch of t+'\n'){if(q){if(ch==='"')q=false;else c+=ch}else if(ch==='"')q=true;else if(ch===sep){r.push(c);c=''}else if(ch==='\n'){r.push(c);c='';if(r.some(x=>x.trim()))R.push(r);r=[]}else c+=ch}return R}
$('pHist').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const R=csvLe(await f.text());const H=(R.shift()||[]).map(x=>x.trim().toLowerCase());const ix=k=>H.indexOf(k);
  if(ix('data')<0||ix('valor')<0||ix('ref')<0)return aviso('CSV não reconhecido. Use o botão "Exportar p/ cardápio" do CRM (aba Faturamento).');
  const lista=R.map(r=>({data:r[ix('data')],nome:r[ix('nome')],whatsapp:r[ix('whatsapp')],bairro:r[ix('bairro')],valor:r[ix('valor')],descricao:r[ix('descricao')],ref:r[ix('ref')]}));
  const x=await api('importar-historico',{lista});aviso(`Histórico importado: ${x.add} vendas novas${x.rep?`, ${x.rep} já existiam`:''}${x.ignoradas?`, ${x.ignoradas} linhas ignoradas`:''}. Elas não vão para a Fidelidade.`,'ok');pedCarrega()}
 catch(err){aviso(err.message)}});

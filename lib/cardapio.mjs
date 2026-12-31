// Painel do Cardápio Santíssima — servidor.
// GET  /api/cardapio            -> cardápio público (mesmo formato do pratos.json)
// GET  /api/cardapio/foto/<id>  -> foto enviada pelo painel
// POST /api/cardapio {action}   -> login e ações do painel (/admin)
import {randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCallback);
const COOKIE='__Host-santissima_cardapio';
// Frete grátis a partir deste valor em pratos, nos bairros da lista (mesmo valor em index.html).
export const FRETE_GRATIS_MIN=60;
export const MAX_PRATOS=24;
const MAX_FOTO=600*1024;
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
const digest=s=>createHash('sha256').update(s).digest('hex');
const clean=(v,n=200)=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,n):'';
const email=v=>clean(v,180).toLowerCase();
const validEmail=v=>/^\S+@\S+\.\S+$/.test(v);
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const money=v=>{const n=typeof v==='number'?v:Number(String(v??'').replace(/[^\d,.-]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));return Number.isFinite(n)?Math.round(n*100)/100:NaN};
const brl=v=>'R$ '+Number(v).toFixed(2).replace('.',',');
const id=p=>p+randomBytes(5).toString('hex');
export async function hashPassword(password){if(typeof password!=='string'||password.length<10||password.length>128)throw bad('Use uma senha entre 10 e 128 caracteres.');const salt=randomBytes(16).toString('hex');const h=await scrypt(password,salt,64);return salt+':'+h.toString('hex');}
async function checkPassword(password,stored){if(typeof password!=='string'||password.length>128)return false;const [salt,expected]=(stored||'00:00').split(':');const h=await scrypt(password,salt,64);return equal(h.toString('hex'),expected);}
export async function mutate(store,key,fn,initial){for(let i=0;i<8;i++){const old=await store.getWithMetadata(key,{type:'json',consistency:'strong'});const data=old?.data||initial();const result=await fn(data);const w=await store.setJSON(key,data,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});if(w.modified)return result;}throw bad('Outra alteração está sendo salva. Tente de novo.',409);}
const emptyState=()=>({users:[],menu:null,log:[]});

// Converte o pratos.json (formato antigo) para o formato do painel.
export function fromSeed(seed){
 const item=(p,extra={})=>({id:id('p'),nome:clean(p.nome,60),preco:money(p.preco)||0,peso_g:Math.max(0,parseInt(p.peso_g)||0),descricao:clean(p.descricao,240),foto:clean(p.foto,200),disponivel:p.disponivel!==false,volta:'',...extra});
 const n=seed?.novidade_da_semana||{};
 return{novidade:{...item(n),id:'novidade',ativo:!!n.ativo},pratos:(seed?.pratos||[]).slice(0,MAX_PRATOS).map(p=>item(p))};
}

export function createApp({store,env={},now=()=>Date.now(),seed=async()=>null}){
const iso=()=>new Date(now()).toISOString();
const hoje=()=>new Date(now()-3*3600e3).toISOString().slice(0,10); // Brasília
const amanha=()=>new Date(now()-3*3600e3+864e5).toISOString().slice(0,10);
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const read=async()=>await store.get('cardapio',{type:'json',consistency:'strong'})||emptyState();
const core=fn=>mutate(store,'cardapio',fn,emptyState);
const cookie=(token,age=14*86400)=>`${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const tem=p=>p.disponivel||(!!p.volta&&hoje()>=p.volta);
async function session(req,state){
 const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
 const row=await store.get('session/'+digest(token),{type:'json',consistency:'strong'});
 if(!row||row.expires<=now())return null;
 const u=state.users.find(x=>x.id===row.userId);if(!u||u.epoch!==row.epoch)return null;
 return {...u,sessionKey:'session/'+digest(token)};
}
async function loginSession(u){const token=randomBytes(32).toString('hex');await store.setJSON('session/'+digest(token),{userId:u.id,epoch:u.epoch,expires:now()+14*864e5});return cookie(token);}
async function limit(req,scope,max=10){const ip=req.headers.get('x-nf-client-connection-ip')||'unknown';const key='limit/'+digest(ip+'|'+scope);
 const n=await mutate(store,key,d=>{if(d.expires<=now()){d.n=0;d.expires=now()+15*60e3}d.n++;return d.n},()=>({n:0,expires:0}));if(n>max)throw bad('Muitas tentativas. Aguarde 15 minutos.',429);}
const addLog=(d,u,text)=>{d.log.unshift({at:iso(),quem:u?.email||'',text});d.log=d.log.slice(0,150)};

const BAIRROS0=[{nome:'Pituba',taxa:0},...['Itaigara','Caminho das Árvores','Iguatemi','Costa Azul','Aquarius','Cidade Jardim','Rio Vermelho','Amaralina','Júlio César'].map(nome=>({nome,taxa:null}))];
const bairrosDe=s=>Array.isArray(s?.bairros)?s.bairros:BAIRROS0;
// Banner do topo: 'padrao' = /banner.webp (colagem das fotos dos pratos), 'foto' = imagem enviada no admin, 'off' = sem banner.
const bannerDe=s=>{const b=s?.banner||{};const modo=['padrao','foto','off'].includes(b.modo)?b.modo:'padrao';return{modo,foto:b.foto||''}};
const bannerPub=b=>b.modo==='off'?{ativo:false,foto:''}:b.modo==='foto'&&b.foto?{ativo:true,foto:b.foto}:{ativo:true,foto:'/banner.webp'};
function publico(menu,bairros=BAIRROS0,banner={modo:'padrao',foto:''}){
 const out=p=>({selo:p.selo||'',tipo:p.tipo||'prato',nome:p.nome,preco:p.preco,peso_g:p.peso_g,descricao:p.descricao,foto:p.foto,disponivel:tem(p)});
 return{atualizado_em:hoje(),novidade_da_semana:{ativo:!!menu.novidade.ativo,...out(menu.novidade)},pratos:menu.pratos.map(out),bairros:bairros.map(b=>({nome:b.nome,taxa:b.taxa})),banner:bannerPub(banner)};
}
function view(s,u){
 const st=p=>({...p,tem:tem(p),voltaAmanha:!p.disponivel&&!!p.volta&&hoje()<p.volta});
 return{user:{email:u.email,role:u.role},max:MAX_PRATOS,hoje:hoje(),
  menu:s.menu?{semSlot:!!s.menu.semSlot,novidade:st(s.menu.novidade),pratos:s.menu.pratos.map(st)}:null,
  users:u.role==='admin'?s.users.map(x=>({id:x.id,email:x.email,role:x.role})):[],
  bairros:bairrosDe(s),
  banner:bannerDe(s),
  log:s.log.slice(0,40)};
}
async function ensureMenu(){
 const s=await read();if(s.menu)return;const sd=await seed();if(!sd)throw bad('Não encontrei o pratos.json para iniciar o painel.',503);
 await core(d=>{if(!d.menu)d.menu=fromSeed(sd)});
}
const find=(d,pid)=>{if(!d.menu)throw bad('Cardápio ainda não iniciado.',409);if(pid==='novidade')return d.menu.novidade;const p=d.menu.pratos.find(x=>x.id===pid);if(!p)throw bad('Prato não encontrado.',404);return p;};

async function handle(req){try{
 const url=new URL(req.url),origin=url.origin,path=url.pathname.replace(/\/+$/,'');
 // ---------- Público ----------
 if(req.method==='GET'){
  const m=path.match(/\/api\/cardapio\/foto\/(f[a-f0-9]{10})$/);
  if(m){const r=await store.getWithMetadata('foto/'+m[1],{type:'arrayBuffer'});if(!r)return new Response('Não encontrada',{status:404});
   return new Response(r.data,{headers:{'Content-Type':r.metadata?.type||'image/webp','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});}
  const s=await read();
  if(s.menu)return json(publico(s.menu,bairrosDe(s),bannerDe(s)));
  const sd=await seed();if(!sd)throw bad('Cardápio indisponível.',503);return json(publico(fromSeed(sd)));
 }
 if(req.method!=='POST')throw bad('Método inválido.',405);
 if(env.APP_ORIGIN&&!String(env.APP_ORIGIN).split(',').map(o=>o.trim()).includes(origin))throw bad('Acesse pelo endereço do cardápio.',403);
 if(req.headers.get('origin')!==origin)throw bad('Origem de solicitação inválida.',403);
 if(Number(req.headers.get('content-length')||0)>1024*1024)throw bad('Arquivo grande demais.',413);
 let b;try{b=await req.json()}catch{throw bad('Pedido inválido.')}
 const action=clean(b.action,30);
 const state=await read();const u=await session(req,state);

 // ---------- Acesso ----------
 if(['login','setup','recover-admin'].includes(action))await limit(req,action);
 if(action==='status')return json({ativado:state.users.length>0,logado:!!u});
 // ---------- Pedido enviado pelo cardápio (público) ----------
 if(action==='pedido'){
  await limit(req,'pedido',20);
  const menu=state.menu||fromSeed(await seed()||{pratos:[]});
  const todos=[menu.novidade,...menu.pratos].filter(p=>p&&p.nome);
  const itens=(Array.isArray(b.itens)?b.itens:[]).slice(0,40).map(x=>{const nome=clean(x?.nome,100),qtd=Math.max(0,Math.min(99,Math.floor(Number(x?.qtd)||0)));const p=todos.find(y=>y.nome===nome);return p&&qtd?{nome,qtd,preco:p.preco}:null}).filter(Boolean);
  if(!itens.length)throw bad('Pedido vazio.');
  const f=String(b.fone||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
  if(!/^\d{10,11}$/.test(f))throw bad('WhatsApp inválido.');
  const ped={id:'p'+randomBytes(5).toString('hex'),at:iso(),nome:clean(b.nome,60),fone:f,cond:!!b.cond,condominio:clean(b.condominio,80),apto:clean(b.apto,40),bairro:clean(b.bairro,60),rua:clean(b.rua,120),compl:clean(b.compl,120),pg:b.pg==='cc'?'cartao':'pix',fid:!!b.fid,itens,total:Math.round(itens.reduce((t,x)=>t+x.preco*x.qtd,0)*100)/100};
  // Não há mais condomínio parceiro: b.cond (página antiga aberta) só guarda o endereço, nunca muda o frete
  {const bl=bairrosDe(state),bb=!b.outro&&bl.find(x=>x.nome===clean(b.bairro,60));ped.frete=bb&&ped.total>=FRETE_GRATIS_MIN?0:(bb&&bb.taxa!=null?bb.taxa:null)}
ped.fidDesc=Math.max(0,Math.min(ped.total,Math.round((Number(b.fidDesc)||0)*100)/100));
  if(!ped.nome)throw bad('Informe o nome.');
  await mutate(store,'pedidos',d=>{d.lista.unshift(ped);d.lista=d.lista.slice(0,3000)},()=>({lista:[]}));
  return json({ok:true});
 }
 if(action==='setup'){
  if(state.users.length)throw bad('Painel já ativado.',403);
  if(!validEmail(email(env.ADMIN_EMAIL))||!env.SETUP_TOKEN||env.SETUP_TOKEN.length<32)throw bad('Configure ADMIN_EMAIL e SETUP_TOKEN no Netlify antes de ativar.',503);
  if(!equal(clean(b.setupToken,256),env.SETUP_TOKEN))throw bad('Chave de ativação inválida.',403);
  const admin={id:randomUUID(),email:email(env.ADMIN_EMAIL),password:await hashPassword(b.password),epoch:0,role:'admin'};
  await core(d=>{if(d.users.length)throw bad('Painel já ativado.',403);d.users.push(admin);addLog(d,admin,'Painel ativado')});
  await ensureMenu();
  return json({ok:true},200,{'Set-Cookie':await loginSession(admin)});
 }
 if(action==='recover-admin'){
  if(!env.SETUP_TOKEN||env.SETUP_TOKEN.length<32||!equal(clean(b.setupToken,256),env.SETUP_TOKEN))throw bad('Chave de recuperação inválida.',403);
  const password=await hashPassword(b.password);
  await core(d=>{const a=d.users.find(x=>x.role==='admin');if(!a)throw bad('Painel ainda não ativado.');a.password=password;a.epoch++;addLog(d,a,'Senha do admin trocada pela chave de recuperação')});return json({ok:true});
 }
 if(action==='login'){
  const user=state.users.find(x=>x.email===email(b.email));const valid=await checkPassword(b.password,user?.password);
  if(!user||!valid)throw bad('E-mail ou senha inválidos.',401);
  return json({ok:true},200,{'Set-Cookie':await loginSession(user)});
 }
 if(!u)throw bad('Faça login para continuar.',401);
 if(action==='logout'){await store.delete(u.sessionKey);return json({ok:true},200,{'Set-Cookie':cookie('',0)});}
 await ensureMenu();
 const ok=async()=>json(view(await read(),u));
 if(action==='ver'){if(state.menu&&!state.menu.semSlot)await core(d=>{if(!d.menu||d.menu.semSlot)return;const n=d.menu.novidade||{};
   if(n.nome&&n.preco>0){if(d.menu.pratos.length>=MAX_PRATOS)return;const {ativo,id:_i,...resto}=n;d.menu.pratos.unshift({...resto,id:id('p'),selo:ativo?(n.selo||'novidade'):(n.selo||'')});addLog(d,u,'Destaque do topo virou prato normal: '+n.nome)}
   d.menu.novidade={id:'novidade',nome:'',preco:0,peso_g:0,descricao:'',foto:'',disponivel:true,volta:'',ativo:false};d.menu.semSlot=true});return ok();}

 // ---------- Disponibilidade (admin e equipe) ----------
 if(action==='disp'){
  const v=b.valor;if(![true,false,'hoje'].includes(v))throw bad('Valor inválido.');
  await core(d=>{const p=find(d,b.id);p.disponivel=v===true;p.volta=v==='hoje'?amanha():'';
   addLog(d,u,(v===true?'Disponível: ':v==='hoje'?'Acabou hoje (volta amanhã): ':'Indisponível: ')+p.nome)});return ok();
 }
 if(action==='tudo-disp'){await core(d=>{if(!d.menu)return;[d.menu.novidade,...d.menu.pratos].forEach(p=>{p.disponivel=true;p.volta=''});addLog(d,u,'Todos os pratos disponíveis')});return ok();}

 // ---------- Painel do dia: caixa, estoque manual e faturamento do cardápio (admin e equipe; faturamento só admin) ----------
 if(['dia','caixa','estoque'].includes(action)){
  const dia=hoje(),kc='caixa/'+dia,ke='estoque/'+dia;
  if(action==='caixa'){
   if(b.op==='abrir'){
    const troco=b.troco===''||b.troco==null?0:money(b.troco);if(!(troco>=0&&troco<=100000))throw bad('Troco inválido.');
    const resp=clean(b.responsavel,60)||u.email;
    await mutate(store,kc,d=>{if(d.aberto)throw bad('O caixa já está aberto.',409);Object.assign(d,{aberto:true,abertoEm:iso(),troco,responsavel:resp,fechadoEm:'',movs:d.movs||[]})},()=>({}));
    await core(d=>addLog(d,u,'Caixa aberto · troco '+brl(troco)+' · '+resp));
   }else if(b.op==='fechar'){
    await mutate(store,kc,d=>{if(!d.aberto)throw bad('O caixa não está aberto.',409);d.aberto=false;d.fechadoEm=iso()},()=>({}));
    await core(d=>addLog(d,u,'Caixa fechado'));
   }else if(b.op==='mov'){
    const tipo=b.tipo==='sangria'?'sangria':'suprimento',valor=money(b.valor);if(!(valor>0&&valor<=100000))throw bad('Valor inválido.');
    await mutate(store,kc,d=>{if(!d.aberto)throw bad('Abra o caixa primeiro.',409);(d.movs=d.movs||[]).push({tipo,valor,at:iso(),quem:u.email,obs:clean(b.obs,80)})},()=>({}));
    await core(d=>addLog(d,u,(tipo==='sangria'?'Sangria ':'Suprimento ')+brl(valor)));
   }else throw bad('Operação inválida.');
  }
  if(action==='estoque'){
   find(await read(),b.id);
   let q=b.qtd;q=q===''||q==null?null:Math.floor(Number(q));if(q!==null&&!(q>=0&&q<=999))throw bad('Quantidade inválida (0 a 999).');
   await mutate(store,ke,d=>{d.q=d.q||{};if(q===null)delete d.q[b.id];else d.q[b.id]=q},()=>({q:{}}));
  }
  const cx=await store.get(kc,{type:'json',consistency:'strong'})||{aberto:false};
  const es=await store.get(ke,{type:'json',consistency:'strong'})||{q:{}};
  const pd=await store.get('pedidos',{type:'json',consistency:'strong'})||{lista:[]};
  const doDia=pd.lista.filter(p=>p.origem!=='historico'&&new Date(new Date(p.at).getTime()-3*3600e3).toISOString().slice(0,10)===dia);
  const vendidos={};doDia.forEach(p=>(p.itens||[]).forEach(i=>{vendidos[i.nome]=(vendidos[i.nome]||0)+i.qtd}));
  const r2=v=>Math.round(v*100)/100,tot=r2(doDia.reduce((t,p)=>t+(p.total||0),0)),pix=r2(doDia.filter(p=>p.pg!=='cartao').reduce((t,p)=>t+(p.total||0),0));
  return json({dia,caixa:cx,estoque:es.q||{},vendidos,
   fat:u.role==='admin'?{pedidos:doDia.length,total:tot,pix,cartao:r2(tot-pix),ticket:doDia.length?r2(tot/doDia.length):0}:null});
 }

 // ---------- Só admin ----------
 if(u.role!=='admin')throw bad('Só o administrador pode fazer isso.',403);
 if(action==='pedidos'){const d=await store.get('pedidos',{type:'json',consistency:'strong'})||{lista:[]};return json({pedidos:d.lista});}
 if(action==='confirmar-pedido'){
  if(!env.FID_KEY)throw bad('Falta a chave FID_KEY na Netlify (cardápio e fidelidade).',503);
  const d0=await store.get('pedidos',{type:'json',consistency:'strong'})||{lista:[]};const p=d0.lista.find(x=>x.id===b.id);if(!p)throw bad('Pedido não encontrado.',404);
  if(p.conf)return json({pedido:p});
  const dia=new Date(new Date(p.at).getTime()-3*3600e3).toISOString().slice(0,10);const desc=p.fid?(p.fidDesc||0):0;
  let r,j;try{r=await fetch(env.FID_URL||'https://fidelidade.santissimapasta.com.br/api/fidelidade',{method:'POST',headers:{'content-type':'application/json','x-fid-key':env.FID_KEY},body:JSON.stringify({action:'cardapio-pedido',ref:p.id,data:dia,valor:Math.round((p.total-desc)*100)/100,desconto:desc,fone:p.fone,nome:p.nome})});j=await r.json()}catch{throw bad('Não consegui falar com a Fidelidade. Tente de novo.',502)}
  if(!r.ok)throw bad('Fidelidade: '+(j?.error||'erro'),502);
  let out;await mutate(store,'pedidos',d=>{const x=d.lista.find(y=>y.id===b.id);if(x){x.conf={st:j.st,resgate:j.resgate||0,aviso:j.aviso||'',em:iso(),por:u.email};out=x}},()=>({lista:[]}));
  return json({pedido:out});
 }
 if(action==='importar-historico'){
  if(!Array.isArray(b.lista)||!b.lista.length||b.lista.length>1000)throw bad('Lista inválida (1 a 1000 vendas).');
  const novos=[];for(const x of b.lista){const data=clean(x?.data,10),ref=clean(x?.ref,40);if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||!ref)continue;
   const total=Math.round(Number(String(x?.valor??'').replace(/\./g,'').replace(',','.'))*100)/100;if(!(total>0&&total<100000))continue;
   const f=String(x?.whatsapp||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
   novos.push({id:'h-'+ref,at:data+'T15:00:00.000Z',nome:clean(x?.nome,60)||'Cliente',fone:/^\d{10,11}$/.test(f)?f:'',cond:false,condominio:'',apto:'',bairro:clean(x?.bairro,60),rua:'',compl:'',pg:'',fid:false,itens:[],total,frete:null,fidDesc:0,desc:clean(x?.descricao,120),origem:'historico',conf:{st:'historico',em:iso(),por:u.email}})}
  let add=0,rep=0;await mutate(store,'pedidos',d=>{const ids=new Set(d.lista.map(p=>p.id));for(const n of novos){if(ids.has(n.id)){rep++;continue}d.lista.push(n);add++}d.lista.sort((a,b)=>b.at.localeCompare(a.at));d.lista=d.lista.slice(0,5000)},()=>({lista:[]}));
  await core(d=>addLog(d,u,`Histórico importado: ${add} vendas (${rep} repetidas ignoradas)`));
  return json({ok:true,add,rep,ignoradas:b.lista.length-novos.length});
 }
 if(action==='del-pedido'){await mutate(store,'pedidos',d=>{d.lista=d.lista.filter(x=>x.id!==b.id)},()=>({lista:[]}));return json({ok:true});}
 if(action==='salvar'){
  const nome=clean(b.nome,60),descricao=clean(b.descricao,240),preco=money(b.preco),peso=parseInt(b.peso_g??0);
  if(nome.length<2)throw bad('Informe o nome do prato.');if(!(preco>0&&preco<=1000))throw bad('Preço inválido.');
  if(!(peso>=0&&peso<=5000))throw bad('Peso inválido (use 0 para não mostrar).');
  await core(d=>{if(!d.menu)throw bad('Cardápio ainda não iniciado.',409);
   const tipo=['acompanhamento','bebida','sobremesa'].includes(b.tipo)?b.tipo:'prato',TN={prato:'Prato',acompanhamento:'Acompanhamento',bebida:'Bebida',sobremesa:'Sobremesa'};
   if(b.id==='novo'){if(d.menu.pratos.length>=MAX_PRATOS)throw bad(`O cardápio aceita até ${MAX_PRATOS} itens.`);
    d.menu.pratos.push({id:id('p'),nome,preco,peso_g:peso,descricao,foto:'',disponivel:true,volta:'',tipo});addLog(d,u,TN[tipo]+' novo: '+nome+' '+brl(preco));return;}
   const p=find(d,b.id);const antes=p.preco;Object.assign(p,{nome,preco,peso_g:peso,descricao});if(b.tipo&&p.id!=='novidade')p.tipo=tipo;if(['','novidade','oferta','destaque'].includes(b.selo))p.selo=b.selo;
   if(p.id==='novidade'&&typeof b.ativo==='boolean')p.ativo=b.ativo;
   addLog(d,u,'Editado: '+nome+(antes!==preco?` (preço ${brl(antes)} → ${brl(preco)})`:'')+(p.id==='novidade'?(p.ativo?' · novidade ligada':' · novidade desligada'):''));});
  return ok();
 }
 if(action==='novidade-ativa'){await core(d=>{const n=find(d,'novidade');if(b.ativo&&!(n.nome&&n.preco>0))throw bad('Preencha nome e preço da novidade antes de ligar.');n.ativo=!!b.ativo;addLog(d,u,'Novidade da Semana '+(n.ativo?'ligada: '+n.nome:'desligada'))});return ok();}
 if(action==='foto'){
  const m=/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(typeof b.data==='string'?b.data:'');
  if(!m)throw bad('Envie a foto em JPG, PNG ou WEBP.');const buf=Buffer.from(m[2],'base64');if(!buf.length||buf.length>MAX_FOTO)throw bad('Foto grande demais.');
  const fid=id('f');await store.set('foto/'+fid,buf,{metadata:{type:m[1]}});let velha='';
  await core(d=>{const p=find(d,b.id);velha=p.foto;p.foto='/api/cardapio/foto/'+fid;addLog(d,u,'Foto trocada: '+p.nome)});
  const vm=/\/api\/cardapio\/foto\/(f[a-f0-9]{10})$/.exec(velha||'');if(vm)await store.delete('foto/'+vm[1]);
  return ok();
 }
 if(action==='remover'){
  let velha='';await core(d=>{if(b.id==='novidade')throw bad('A novidade não é removida; desligue-a.');const p=find(d,b.id);velha=p.foto;d.menu.pratos=d.menu.pratos.filter(x=>x.id!==p.id);addLog(d,u,'Removido: '+p.nome)});
  const vm=/\/api\/cardapio\/foto\/(f[a-f0-9]{10})$/.exec(velha||'');if(vm)await store.delete('foto/'+vm[1]);return ok();
 }
 if(action==='banner'){
  const modo=['padrao','foto','off'].includes(b.modo)?b.modo:'';if(!modo)throw bad('Escolha como o banner aparece.');
  let nova='';if(typeof b.data==='string'&&b.data){const m=/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(b.data);
   if(!m)throw bad('Envie o banner em JPG, PNG ou WEBP.');const buf=Buffer.from(m[2],'base64');if(!buf.length||buf.length>MAX_FOTO)throw bad('Imagem grande demais.');
   const fid=id('f');await store.set('foto/'+fid,buf,{metadata:{type:m[1]}});nova='/api/cardapio/foto/'+fid}
  let velha='';await core(d=>{const at=bannerDe(d);if(modo==='foto'&&!nova&&!at.foto)throw bad('Escolha a imagem do banner.');
   if(nova){velha=at.foto;at.foto=nova}at.modo=modo;d.banner=at;addLog(d,u,'Banner: '+({padrao:'colagem padrão',foto:'imagem própria',off:'desligado'})[modo])});
  const vm=/\/api\/cardapio\/foto\/(f[a-f0-9]{10})$/.exec(velha||'');if(vm)await store.delete('foto/'+vm[1]);return ok();
 }
 if(action==='bairros'){
  if(!Array.isArray(b.lista)||b.lista.length>40)throw bad('Lista de bairros inválida (até 40).');
  const lista=[];for(const x of b.lista){const nome=clean(x?.nome,50);if(!nome)continue;let taxa=x?.taxa;
   if(taxa===''||taxa==null)taxa=null;else{taxa=Math.round(Number(String(taxa).replace(',','.'))*100)/100;if(!(taxa>=0&&taxa<=200))throw bad('Taxa inválida em '+nome+'.')}
   if(lista.some(y=>y.nome.toLowerCase()===nome.toLowerCase()))throw bad('Bairro repetido: '+nome+'.');lista.push({nome,taxa})}
  await core(d=>{d.bairros=lista;addLog(d,u,'Bairros e taxas de entrega atualizados')});return ok();}
 if(action==='mover'){
  await core(d=>{const L=d.menu.pratos,i=L.findIndex(x=>x.id===b.id);if(i<0)throw bad('Prato não encontrado.',404);const j=i+(b.dir<0?-1:1);if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]]});return ok();
 }
 if(action==='add-user'){
  const e=email(b.email);if(!validEmail(e))throw bad('E-mail inválido.');const password=await hashPassword(b.password);
  await core(d=>{if(d.users.some(x=>x.email===e))throw bad('Esse e-mail já tem acesso.');if(d.users.length>=10)throw bad('Limite de 10 acessos.');d.users.push({id:randomUUID(),email:e,password,epoch:0,role:'equipe'});addLog(d,u,'Acesso de equipe criado: '+e)});return ok();
 }
 if(action==='del-user'){
  await core(d=>{const x=d.users.find(y=>y.id===b.id);if(!x)throw bad('Acesso não encontrado.',404);if(x.role==='admin')throw bad('O admin não pode ser removido.');d.users=d.users.filter(y=>y.id!==x.id);addLog(d,u,'Acesso removido: '+x.email)});return ok();
 }
 throw bad('Ação inválida.');
}catch(e){return json({error:e.status?e.message:'Erro interno.'},e.status||500);}}
return {handle};
}

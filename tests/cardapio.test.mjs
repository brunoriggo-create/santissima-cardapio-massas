import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createApp,MAX_PRATOS,FRETE_GRATIS_MIN} from '../lib/cardapio.mjs';
class MemoryStore{m=new Map();n=0;async get(k){return structuredClone(this.m.get(k)?.data??null)}async getWithMetadata(k){return structuredClone(this.m.get(k)||null)}
 async setJSON(k,d,o={}){const old=this.m.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return{modified:false};const etag=String(++this.n);this.m.set(k,{data:structuredClone(d),etag});return{modified:true,etag}}
 async set(k,d,o={}){this.m.set(k,{data:d,metadata:o.metadata||{},etag:String(++this.n)});return{modified:true}}async delete(k){this.m.delete(k)}}
const O='https://cardapio.test';const seed=JSON.parse(readFileSync(new URL('../pratos.json',import.meta.url)));
function setup(t0=Date.parse('2026-12-04T15:00:00Z')){let t=t0;const store=new MemoryStore();const app=createApp({store,env:{ADMIN_EMAIL:'adm@x.com',SETUP_TOKEN:'s'.repeat(40)},now:()=>t,seed:async()=>structuredClone(seed)});
 const jar={};const call=async(body,who='adm')=>{const r=await app.handle(new Request(O+'/api/cardapio',{method:'POST',headers:{'content-type':'application/json',origin:O,...(jar[who]?{cookie:jar[who]}:{})},body:JSON.stringify(body)}));const c=r.headers.get('set-cookie');if(c)jar[who]=c.split(';')[0];return{status:r.status,body:await r.json()}};
 const pub=async()=>(await app.handle(new Request(O+'/api/cardapio'))).json();
 return{call,pub,store,app,setNow:v=>t=v};}

test('antes de ativar, o público vê o pratos.json',async()=>{const {pub}=setup();const m=await pub();assert.equal(m.pratos.length,seed.pratos.length);assert.equal(m.pratos[0].nome,seed.pratos[0].nome);});

test('fluxo: ativar, desligar, acabou hoje volta amanhã, editar preço, novidade',async()=>{
 const {call,pub,setNow}=setup();
 assert.equal((await call({action:'setup',setupToken:'x'.repeat(40),password:'senha-forte-1'})).status,403);
 assert.equal((await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'})).status,200);
 let v=(await call({action:'ver'})).body;const p0=v.menu.pratos[0],p1=v.menu.pratos[1];
 await call({action:'disp',id:p0.id,valor:false});let m=await pub();assert.equal(m.pratos[0].disponivel,false);
 await call({action:'disp',id:p1.id,valor:'hoje'});m=await pub();assert.equal(m.pratos[1].disponivel,false);
 setNow(Date.parse('2026-12-05T10:00:00Z'));m=await pub();assert.equal(m.pratos[1].disponivel,true);assert.equal(m.pratos[0].disponivel,false);
 await call({action:'salvar',id:p0.id,nome:p0.nome,preco:'24,50',peso_g:500,descricao:p0.descricao});m=await pub();assert.equal(m.pratos[0].preco,24.5);
 await call({action:'tudo-disp'});m=await pub();assert.ok(m.pratos.every(p=>p.disponivel));
 await call({action:'novidade-ativa',ativo:false});m=await pub();assert.equal(m.novidade_da_semana.ativo,false);
 v=(await call({action:'ver'})).body;assert.match(v.log.map(l=>l.text).join('|'),/→ R\$ 24,50/);
});

test('limite de 16 pratos, mover e remover',async()=>{
 const {call,pub}=setup();await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 let v=(await call({action:'ver'})).body;
 for(let i=v.menu.pratos.length;i<MAX_PRATOS;i++)assert.equal((await call({action:'salvar',id:'novo',nome:'Prato '+i,preco:10,peso_g:0,descricao:''})).status,200);
 assert.equal((await call({action:'salvar',id:'novo',nome:'Demais',preco:10})).status,400);
 v=(await call({action:'ver'})).body;const a=v.menu.pratos[0],b=v.menu.pratos[1];
 await call({action:'mover',id:b.id,dir:-1});let m=await pub();assert.equal(m.pratos[0].nome,b.nome);
 await call({action:'remover',id:a.id});m=await pub();assert.equal(m.pratos.length,MAX_PRATOS-1);assert.ok(!m.pratos.some(p=>p.nome===a.nome));
});

test('equipe só liga e desliga; foto enviada é servida',async()=>{
 const {call,app}=setup();await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 await call({action:'add-user',email:'cozinha@x.com',password:'senha-cozinha1'});
 assert.equal((await call({action:'login',email:'cozinha@x.com',password:'senha-cozinha1'},'eq')).status,200);
 let v=(await call({action:'ver'},'eq')).body;const p=v.menu.pratos[0];assert.equal(v.users.length,0);
 assert.equal((await call({action:'disp',id:p.id,valor:false},'eq')).status,200);
 assert.equal((await call({action:'salvar',id:p.id,nome:'X',preco:1},'eq')).status,403);
 assert.equal((await call({action:'login',email:'cozinha@x.com',password:'errada-errada'},'z')).status,401);
 const png='data:image/png;base64,'+Buffer.from('fake-image').toString('base64');
 v=(await call({action:'foto',id:p.id,data:png})).body;const url=v.menu.pratos[0].foto;assert.match(url,/^\/api\/cardapio\/foto\/f[a-f0-9]{10}$/);
 const r=await app.handle(new Request(O+url));assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/png');
});

test('POST de outra origem é recusado',async()=>{const {app}=setup();const r=await app.handle(new Request(O+'/api/cardapio',{method:'POST',headers:{'content-type':'application/json',origin:'https://mal.example'},body:'{"action":"status"}'}));assert.equal(r.status,403);});

test('pedido do cardápio fica guardado e só o admin vê', async()=>{
 const {createApp}=await import('../lib/cardapio.mjs');
 class M{m=new Map();n=0;async get(k){return structuredClone(this.m.get(k)?.data??null)}async getWithMetadata(k){return structuredClone(this.m.get(k)||null)}async setJSON(k,d,o={}){const old=this.m.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return{modified:false};const etag=String(++this.n);this.m.set(k,{data:structuredClone(d),etag});return{modified:true,etag}}async delete(k){this.m.delete(k)}}
 const app=createApp({store:new M(),env:{},seed:async()=>({novidade_da_semana:{ativo:false},pratos:[{nome:'Lasanha',preco:29,peso_g:500,descricao:'x',foto:''}]})});const O='https://c.test';
 const call=async b=>{const r=await app.handle(new Request(O+'/api/cardapio',{method:'POST',headers:{'content-type':'application/json',origin:O},body:JSON.stringify(b)}));return{status:r.status,body:await r.json()}};
 let r=await call({action:'pedido',nome:'Ana',fone:'71 99999-0000',itens:[{nome:'Lasanha',qtd:2},{nome:'Falso',qtd:1}],fid:true});assert.equal(r.status,200);
 r=await call({action:'pedido',nome:'Ana',fone:'123',itens:[{nome:'Lasanha',qtd:1}]});assert.equal(r.status,400);
 r=await call({action:'pedidos'});assert.equal(r.status,401);
});

test('admin lista e apaga pedidos; preço vem do cardápio',async()=>{const {call}=setup();
 assert.equal((await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'})).status,200);
 const nome=seed.pratos[0].nome,preco=seed.pratos[0].preco;
 assert.equal((await call({action:'pedido',nome:'Bia',fone:'5571988887777',itens:[{nome,qtd:3}],cond:true,condominio:'Jardim',apto:'B 301',pg:'cc'},'cli')).status,200);
 const l=(await call({action:'pedidos'})).body.pedidos;assert.equal(l.length,1);assert.equal(l[0].total,preco*3);assert.equal(l[0].fone,'71988887777');assert.equal(l[0].pg,'cartao');
 assert.equal((await call({action:'del-pedido',id:l[0].id})).status,200);assert.equal((await call({action:'pedidos'})).body.pedidos.length,0);});

test('destaque do topo vira prato normal com selo, sem espaço duplicado',async()=>{const {call,pub}=setup();
 assert.equal((await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'})).status,200);
 let v=(await call({action:'ver'})).body;
 if(!v.menu.semSlot){} 
 assert.equal(v.menu.semSlot,true);
 const m=await pub();assert.equal(m.novidade_da_semana.ativo,false);
 const n=seed.novidade_da_semana;if(n&&n.nome){assert.equal(m.pratos[0].nome,n.nome);assert.equal(m.pratos[0].selo,n.ativo?'novidade':'')}
 assert.equal(m.pratos.length,seed.pratos.length+(n&&n.nome&&n.preco>0?1:0));
});

test('confirmar pedido manda para a Fidelidade e marca como confirmado',async()=>{
 const t0=Date.parse('2026-12-04T15:00:00Z');const store=new MemoryStore();
 const app=createApp({store,env:{ADMIN_EMAIL:'adm@x.com',SETUP_TOKEN:'s'.repeat(40),FID_KEY:'k'.repeat(40)},now:()=>t0,seed:async()=>structuredClone(seed)});
 const jar={};const call=async(body,who='adm')=>{const r=await app.handle(new Request(O+'/api/cardapio',{method:'POST',headers:{'content-type':'application/json',origin:O,...(jar[who]?{cookie:jar[who]}:{})},body:JSON.stringify(body)}));const c=r.headers.get('set-cookie');if(c)jar[who]=c.split(';')[0];return{status:r.status,body:await r.json()}};
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 const nome=seed.pratos[0].nome,preco=seed.pratos[0].preco;
 await call({action:'pedido',nome:'Ana',fone:'71981112222',itens:[{nome,qtd:2}],fid:true,fidDesc:12},'cli');
 const id=(await call({action:'pedidos'})).body.pedidos[0].id;
 let sent;const of=globalThis.fetch;globalThis.fetch=async(u,o)=>{sent={u,h:o.headers,b:JSON.parse(o.body)};return new Response(JSON.stringify({ok:true,st:'lancado',resgate:12}),{status:200})};
 try{const r=await call({action:'confirmar-pedido',id});assert.equal(r.status,200);assert.equal(r.body.pedido.conf.st,'lancado');
  assert.equal(sent.h['x-fid-key'],'k'.repeat(40));assert.equal(sent.b.valor,preco*2-12);assert.equal(sent.b.desconto,12);assert.equal(sent.b.ref,id);
  const again=await call({action:'confirmar-pedido',id});assert.equal(again.body.pedido.conf.st,'lancado');
 }finally{globalThis.fetch=of}
});

test('bairros com taxa: admin salva, cardápio mostra e pedido guarda o frete',async()=>{const {call,pub}=setup();
 assert.equal((await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'})).status,200);
 let m=await pub();assert.equal(m.bairros[0].nome,'Pituba');assert.equal(m.bairros[0].taxa,0);
 assert.equal((await call({action:'bairros',lista:[{nome:'Pituba',taxa:'0'},{nome:'Itaigara',taxa:'6,50'},{nome:'Imbuí',taxa:''}]})).status,200);
 m=await pub();assert.deepEqual(m.bairros,[{nome:'Pituba',taxa:0},{nome:'Itaigara',taxa:6.5},{nome:'Imbuí',taxa:null}]);
 assert.equal((await call({action:'bairros',lista:[{nome:'A',taxa:'-1'}]})).status,400);
 const nome=seed.pratos[0].nome;
 await call({action:'pedido',nome:'Bia',fone:'71988887777',itens:[{nome,qtd:1}],bairro:'Itaigara',rua:'R 1'},'cli');
 const l=(await call({action:'pedidos'})).body.pedidos;assert.equal(l[0].frete,6.5);
});

test('frete grátis a partir de R$ 60 em pratos, só em bairro da lista',async()=>{const {call}=setup();
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 await call({action:'bairros',lista:[{nome:'Itaigara',taxa:'10'},{nome:'Imbuí',taxa:''}]});
 const [a,b]=(await call({action:'ver'})).body.menu.pratos;
 const preco=(p,v)=>call({action:'salvar',id:p.id,nome:p.nome,preco:v,peso_g:450,descricao:p.descricao});
 await preco(a,'59,99');await preco(b,'60');
 const frete=async(p,extra)=>{assert.equal((await call({action:'pedido',nome:'Bia',fone:'71988887777',itens:[{nome:p.nome,qtd:1}],rua:'R 1',...extra},'cli')).status,200);return(await call({action:'pedidos'})).body.pedidos[0].frete};
 assert.equal(await frete(a,{bairro:'Itaigara'}),10);
 assert.equal(await frete(b,{bairro:'Itaigara'}),0);
 assert.equal(await frete(a,{bairro:'Imbuí'}),null);
 assert.equal(await frete(b,{bairro:'Imbuí'}),0);
 assert.equal(await frete(b,{bairro:'Piatã',outro:true}),null);
 assert.equal(await frete(b,{bairro:'Itaigara',outro:true}),null);
});

test('marca antiga de condomínio não dá frete grátis: vale a regra do bairro',async()=>{const {call}=setup();
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 await call({action:'bairros',lista:[{nome:'Pituba',taxa:'0'},{nome:'Itaigara',taxa:'10'},{nome:'Imbuí',taxa:''}]});
 const p=(await call({action:'ver'})).body.menu.pratos[0];
 await call({action:'salvar',id:p.id,nome:p.nome,preco:'30',peso_g:450,descricao:p.descricao});
 const pedido=async(qtd,extra)=>{assert.equal((await call({action:'pedido',nome:'Bia',fone:'71988887777',itens:[{nome:p.nome,qtd}],cond:true,condominio:'Jardim',apto:'B 301',...extra},'cli')).status,200);return(await call({action:'pedidos'})).body.pedidos[0]};
 const semBairro=await pedido(1,{});assert.equal(semBairro.frete,null);assert.equal(semBairro.condominio,'Jardim');
 assert.equal((await pedido(2,{})).frete,null);
 assert.equal((await pedido(1,{bairro:'Itaigara'})).frete,10);
 assert.equal((await pedido(2,{bairro:'Itaigara'})).frete,0);
 assert.equal((await pedido(1,{bairro:'Pituba'})).frete,0);
 assert.equal((await pedido(1,{bairro:'Imbuí'})).frete,null);
 assert.equal((await pedido(2,{bairro:'Piatã',outro:true})).frete,null);
});

test('página não tem mais condomínio parceiro',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/Sou morador de condomínio|Condomínio parceiro:|id="f[kqa]"|cond\(\)/);
 assert.match(html,/para ver o frete\. Moradores da Pituba têm frete grátis\./);
 assert.match(html,/<b>Santíssima Pasta<\/b>/);assert.match(html,/<span class="tag">Preço de grupo<\/span>/);
 assert.match(html,/<span class="tag fg"><svg [^>]*aria-hidden="true">.*?<\/svg>Frete grátis na Pituba<\/span>/);
});

test('valor do frete grátis é o mesmo na página e no servidor',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.equal(Number(html.match(/FRETE_GRATIS_MIN=(\d+)/)[1]),FRETE_GRATIS_MIN);
});

test('importa histórico do CRM sem duplicar e sem mandar para a Fidelidade',async()=>{const {call}=setup();
 assert.equal((await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'})).status,200);
 const lista=[{data:'2026-11-12',nome:'Ana',whatsapp:'55 71 9401-7844',bairro:'Pituba',valor:'25,00',descricao:'',ref:'f1'},{data:'2026-11-13',nome:'Bia',whatsapp:'71991361565',bairro:'Pituba',valor:'54',ref:'f2'},{data:'x',valor:'1',ref:'f3'}];
 let r=await call({action:'importar-historico',lista});assert.equal(r.body.add,2);assert.equal(r.body.ignoradas,1);
 r=await call({action:'importar-historico',lista});assert.equal(r.body.add,0);assert.equal(r.body.rep,2);
 const l=(await call({action:'pedidos'})).body.pedidos;assert.equal(l.length,2);assert.equal(l.find(p=>p.nome==='Ana').fone,'7194017844');assert.equal(l[0].conf.st,'historico');
});

test('painel do dia: caixa, estoque manual e faturamento só do cardápio',async()=>{const {call,setNow}=setup();
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 let v=(await call({action:'ver'})).body;const p0=v.menu.pratos.find(p=>p.tem);
 let d=(await call({action:'dia'})).body;assert.equal(d.caixa.aberto,false);assert.equal(d.fat.pedidos,0);
 assert.equal((await call({action:'caixa',op:'fechar'})).status,409);
 d=(await call({action:'caixa',op:'abrir',troco:'50,00',responsavel:'Bruno'})).body;assert.equal(d.caixa.aberto,true);assert.equal(d.caixa.troco,50);
 assert.equal((await call({action:'caixa',op:'abrir'})).status,409);
 d=(await call({action:'caixa',op:'mov',tipo:'sangria',valor:'20'})).body;assert.equal(d.caixa.movs.length,1);
 d=(await call({action:'estoque',id:p0.id,qtd:10})).body;assert.equal(d.estoque[p0.id],10);
 assert.equal((await call({action:'estoque',id:p0.id,qtd:5000})).status,400);
 await call({action:'pedido',nome:'Ana',fone:'71999998888',bairro:'Pituba',rua:'R',pg:'cc',itens:[{nome:p0.nome,qtd:2}]},'cli');
 await call({action:'importar-historico',lista:[{data:'2026-12-04',ref:'x1',valor:'100',nome:'Hist'}]});
 d=(await call({action:'dia'})).body;assert.equal(d.fat.pedidos,1);assert.equal(d.fat.total,p0.preco*2);assert.equal(d.fat.cartao,p0.preco*2);assert.equal(d.fat.pix,0);assert.equal(d.vendidos[p0.nome],2);
 d=(await call({action:'caixa',op:'fechar'})).body;assert.equal(d.caixa.aberto,false);
 setNow(Date.parse('2026-12-05T15:00:00Z'));d=(await call({action:'dia'})).body;assert.equal(d.caixa.aberto,false);assert.deepEqual(d.estoque,{});assert.equal(d.fat.pedidos,0);
});

test('equipe abre caixa e lança estoque, mas não vê faturamento; acompanhamento salvo com tipo',async()=>{const {call,pub}=setup();
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 await call({action:'add-user',email:'eq@x.com',password:'senha-equipe-1'});
 await call({action:'login',email:'eq@x.com',password:'senha-equipe-1'},'eq');
 const d=(await call({action:'caixa',op:'abrir',troco:'0'},'eq')).body;assert.equal(d.caixa.aberto,true);assert.equal(d.fat,null);
 assert.equal((await call({action:'salvar',id:'novo',nome:'Pão de alho',preco:'8',tipo:'acompanhamento'})).status,200);
 const m=await pub();const a=m.pratos.find(p=>p.nome==='Pão de alho');assert.equal(a.tipo,'acompanhamento');assert.equal(m.pratos[0].tipo,'prato');
});

test('bebida e sobremesa salvas com tipo; banner padrão, desligado e imagem própria (só admin)',async()=>{const {call,pub}=setup();
 await call({action:'setup',setupToken:'s'.repeat(40),password:'senha-forte-1'});
 assert.equal((await call({action:'salvar',id:'novo',nome:'Coca-Cola lata',preco:'6',tipo:'bebida'})).status,200);
 assert.equal((await call({action:'salvar',id:'novo',nome:'Mousse de Limão',preco:'7',tipo:'sobremesa'})).status,200);
 let m=await pub();assert.equal(m.pratos.find(p=>p.nome==='Coca-Cola lata').tipo,'bebida');assert.equal(m.pratos.find(p=>p.nome==='Mousse de Limão').tipo,'sobremesa');
 assert.deepEqual(m.banner,{ativo:true,foto:'/banner.webp'});
 assert.equal((await call({action:'banner',modo:'off'})).status,200);m=await pub();assert.equal(m.banner.ativo,false);
 assert.equal((await call({action:'banner',modo:'foto'})).status,400);
 const png='data:image/png;base64,'+Buffer.from('fake-png').toString('base64');
 assert.equal((await call({action:'banner',modo:'foto',data:png})).status,200);m=await pub();assert.equal(m.banner.ativo,true);assert.match(m.banner.foto,/^\/api\/cardapio\/foto\/f[a-f0-9]{10}$/);
 await call({action:'add-user',email:'eq@x.com',password:'senha-equipe-1'});await call({action:'login',email:'eq@x.com',password:'senha-equipe-1'},'eq');
 assert.equal((await call({action:'banner',modo:'off'},'eq')).status,403);
});

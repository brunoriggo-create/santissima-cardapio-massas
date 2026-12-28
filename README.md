# Cardápio de grupo – Massas Santíssima

Página única para o cliente escolher os pratos e mandar o pedido pronto pelo WhatsApp (71) 98156-8965.
Pedidos e dados de clientes não são salvos no site. Pagamento: Pix (chave telefone) ou cartão de crédito (link enviado na conversa).

## Arquivos
- `index.html` – a página (não precisa mexer para trocar prato, preço ou disponibilidade).
- `admin.html`, `admin.js` – painel do cardápio.
- `lib/cardapio.mjs`, `netlify/functions/cardapio.mjs` – servidor do painel (API /api/cardapio).
- `pratos.json` – carga inicial e reserva do cardápio.
- `img/` – fotos dos pratos (.webp).

## Painel do cardápio (/admin)

Endereço: https://cardapio.santissimapasta.com.br/admin

O painel é quem manda no cardápio. Tudo o que muda lá aparece na hora no cardápio, sem publicar nada:
- botão **Tem / Não tem** (vermelho / cinza) e **Acabou hoje** (volta sozinho no dia seguinte);
- editar nome, preço, peso, descrição e foto (a foto é reduzida no celular antes de subir);
- ligar e desligar a **Novidade da Semana**, que sempre aparece em primeiro;
- novo prato (até 24, incluindo bebidas), subir e descer na lista, remover;
- **Painel do dia** no topo: "O que fazer agora" (abrir caixa, lançar estoque, revisar pausados), atalhos por seção e números do dia;
- **Caixa**: abrir com troco e responsável, sangria/suprimento e fechar (um registro por dia);
- **Estoque do dia (manual)**: porções por item ativo; os pedidos do cardápio descontam do restante; zera no dia seguinte;
- **Faturamento do dia**: só pedidos feitos pelo cardápio (pratos, sem frete), com Pix e cartão. WhatsApp e outros canais ficam na Central;
- filtros Todos / Ativos / Pausados e tipo **Prato** ou **Acompanhamento** (Bebidas, Sobremesas e Combos virão depois);
- acessos de **equipe**, que ligam e desligam pratos, abrem o caixa e lançam estoque (sem ver faturamento);
- histórico de quem mudou o quê.

Os dados ficam no Netlify Blobs (loja `santissima-cardapio-v1`). Nenhum dado de cliente é guardado.

**Frete grátis:** pedidos a partir de R$ 60,00 em pratos têm frete grátis nos bairros da lista ("Outro bairro" segue a confirmar). O valor mínimo é `FRETE_GRATIS_MIN`, em `index.html` e em `lib/cardapio.mjs`; mude nos dois.

### Ativação (uma vez)
Na Netlify, em Project configuration > Environment variables, crie:
- `ADMIN_EMAIL` = e-mail do admin;
- `SETUP_TOKEN` = chave longa e aleatória (mínimo 32 caracteres), guardada só com o Bruno.

Faça um novo deploy, abra /admin, informe a chave e crie a senha. Na ativação o painel copia o `pratos.json`.
"Esqueci a senha do admin" usa a mesma chave.

## pratos.json
Depois que o painel é ativado, o `pratos.json` serve **só de reserva** (se o painel falhar, o cardápio mostra ele).
Mudanças de prato, preço ou disponibilidade são feitas **no painel**, não neste arquivo.

## Instruções para o agente da Netlify
- Não altere `pratos.json` para mudar disponibilidade ou preço: isso é feito no painel /admin pelo Bruno.
- Não mexa em `lib/`, `netlify/` e `admin.*` sem pedido explícito.
- Não invente pratos, preços ou descrições.

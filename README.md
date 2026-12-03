# Cardápio de grupo – Massas Santíssima

Página única para o cliente escolher os pratos e mandar o pedido pronto pelo WhatsApp (71) 98156-8965.
Nada é salvo no site. Pagamento: Pix (chave telefone) ou cartão de crédito (link enviado na conversa).

## Arquivos
- `index.html` – a página (não precisa mexer para trocar prato, preço ou disponibilidade).
- `pratos.json` – **lista dos pratos**: nome, preço, peso, descrição, foto e se está disponível.
- `img/` – fotos dos pratos (.webp).

## Instruções para o agente da Netlify

Quando o Bruno pedir para mudar o cardápio, altere **somente o arquivo `pratos.json`**. Não mexa em `index.html`.

- **"Acabou o prato X" / "X indisponível" / "não tem X hoje"** → no prato X, troque `"disponivel": true` por `"disponivel": false`.
  O botão do prato fica cinza com "Indisponível hoje" e a foto fica em preto e branco.
- **"Voltou o prato X" / "X disponível"** → troque para `"disponivel": true`. O botão volta a ser vermelho ("Quero").
- **"Tudo disponível"** → coloque `"disponivel": true` em todos.
- **Mudar preço** → altere só o número em `"preco"` (sem R$, use ponto para centavos: 27.5).
- **Novidade da Semana** (card em destaque no topo, com selo vermelho) → preencha o bloco `"novidade_da_semana"`:
  `"nome"`, `"preco"`, `"peso_g"` (use 0 para não mostrar o peso), `"descricao"` e, se tiver, `"foto"` (ex.: `"img/nome-da-foto.webp"`, arquivo enviado para a pasta `img/`). Depois troque `"ativo": false` por `"ativo": true`.
  Sem foto, o card mostra um quadro vermelho escrito "Novidade da Semana". Para tirar a novidade, volte `"ativo"` para `false`.
  O card só aparece se `"ativo"` for `true`, com nome e preço preenchidos.
- Atualize `"atualizado_em"` com a data de hoje (AAAA-MM-DD).
- Mantenha o JSON válido (vírgulas e aspas) e o nome do prato exatamente como está, para achar o prato certo.
- Não invente pratos, preços ou descrições. Prato novo só se o Bruno passar nome, preço, peso, descrição e foto.

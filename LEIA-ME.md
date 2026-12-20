# Tez Agência

Agenda, link de agendamento e ficha de anamnese para clínicas de estética, micropigmentação, tatuagem e body piercing.

## O que tem aqui

| Pasta | O que é |
|---|---|
| `public/` | O site inteiro. O Cloudflare publica esta pasta. |
| `public/inicio.html`, `clinica.html`, `micro.html`, `tatuagem.html`, `piercing.html` | Entrada do site e as páginas de cada área. |
| `public/app/` | O app: cadastro do dono, painel, link de agendamento do cliente e ficha. |
| `public/prototipo/` | Protótipo clicável de todas as telas desenhadas, com dados de exemplo. |
| `banco/` | Tabelas e regras do banco, em ordem (01, 02...). Todos já estão aplicados no projeto Supabase `tez`. |
| `wrangler.jsonc` | Configuração do Cloudflare. |

## Endereços do site

| Endereço | Tela |
|---|---|
| `/` ou `/inicio` | Escolha da área |
| `/clinica`, `/micro`, `/tatuagem`, `/piercing` | Página de cada área |
| `/entrar` | Criar conta ou entrar |
| `/painel` | Painel do dono: primeira configuração, agenda, link, serviços, horários e dados |
| `/e/nome-do-negocio` | Link de agendamento que o dono manda para os clientes |
| `/a/codigo` | Horário do cliente: ficha de anamnese e confirmação |
| `/prototipo/` | Protótipo clicável |

## Ver no ar agora: GitHub Pages

Enquanto o Cloudflare não entra, o site roda de graça no GitHub Pages em **https://klayton-wj.github.io/tez/**. Cada envio para a branch `main` publica sozinho (arquivo `.github/workflows/pages.yml`).

Para ligar (uma vez só):
1. No GitHub, abra o repositório **tez** e vá em **Settings → Pages**.
2. Em **Build and deployment → Source**, escolha **GitHub Actions**.
3. Vá na aba **Actions**, abra **Publicar no GitHub Pages** e clique em **Run workflow**. Em 1 ou 2 minutos o site está no ar.
4. No Supabase, em **Authentication → URL Configuration**:
   - **Site URL:** `https://klayton-wj.github.io/tez`
   - **Redirect URLs:** adicione `https://klayton-wj.github.io/tez/**`

O app percebe sozinho quando está no GitHub Pages (endereço com `/tez`). Quando mudar para o Cloudflare ou para um domínio próprio, nada no código precisa mudar: só troque os endereços no Supabase.

## Colocar no ar no Cloudflare (depois)

### 1. Cloudflare

1. Abra o painel do Cloudflare e vá em **Workers & Pages → Create → Import a repository**.
2. Escolha o repositório **klayton-wj/tez**.
3. Deixe o **Build command** vazio. O **Deploy command** fica `npx wrangler deploy`.
4. Clique em **Deploy**. O endereço vai ser parecido com `https://tez.SEU-USUARIO.workers.dev`.

Depois disso, cada atualização enviada para o GitHub vai ao ar sozinha.

### 2. Supabase: endereço de volta do e-mail

Sem este passo, o link de confirmação do e-mail leva para um endereço errado.

1. No Supabase, abra o projeto **tez** e vá em **Authentication → URL Configuration**.
2. Em **Site URL**, coloque o endereço do Cloudflare, por exemplo `https://tez.SEU-USUARIO.workers.dev`.
3. Em **Redirect URLs**, adicione o mesmo endereço com `/**` no fim, por exemplo `https://tez.SEU-USUARIO.workers.dev/**`.

O plano grátis do Supabase manda poucos e-mails por hora. Para testar mais rápido, você pode desligar a confirmação em **Authentication → Sign In / Providers → Email → Confirm email**. Ligue de novo antes de abrir para clientes de verdade.

### 3. Teste do começo ao fim

1. Abra `/tatuagem` (ou outra área) e toque em **Começar 14 dias grátis**.
2. Crie a conta, configure o negócio em 3 passos e veja o seu link.
3. Abra o link em outro aparelho ou numa aba anônima. Agende como cliente, preencha a ficha e assine.
4. Volte ao painel: o horário aparece na agenda com a ficha assinada.

## Cadastro com código e senha forte

- Ao criar a conta, a pessoa recebe um **código de 6 números** no e-mail e digita no app para confirmar. Pode pedir outro código depois de 60 segundos.
- **Esqueci a senha:** a pessoa recebe outro código de 6 números, digita e cria uma senha nova.
- A senha precisa ter 8 ou mais caracteres, com maiúscula, minúscula e número. O app mostra a força da senha enquanto a pessoa digita e tem um botão de olho para ver o que foi digitado.
- O app recusa senhas fáceis (sequências, repetições, partes do e-mail) e senhas que já apareceram em vazamentos, consultando o serviço gratuito **Have I Been Pwned**. Só os 5 primeiros caracteres de um código da senha saem do aparelho; a senha em si nunca é enviada.

Para ligar no Supabase (projeto **tez**), uma vez só:

1. **Authentication → Sign In / Providers → Email:**
   - **Confirm email:** ligado.
   - **Email OTP length:** 6.
   - **Minimum password length:** 8.
   - **Password requirements:** "Lowercase, uppercase letters and digits".
2. **Authentication → Emails → Templates:**
   - Em **Confirm signup**, troque o assunto para `Seu código da Tez Agência` e cole o conteúdo de `supabase-emails/confirmar-cadastro.html`.
   - Em **Reset password**, troque o assunto para `Seu código para criar uma senha nova` e cole o conteúdo de `supabase-emails/recuperar-senha.html`.
3. **Authentication → Emails → SMTP Settings:** o envio padrão do Supabase só entrega e-mails para os membros da sua equipe no Supabase e manda poucos por hora. Para clientes de verdade, ligue um serviço de e-mail (Resend ou Brevo têm plano grátis) e preencha os dados de SMTP dele aqui.

## Equipe

- O dono adiciona pessoas na aba **Equipe**: nome, cor, função, comissão, serviços que faz e, se quiser, um e-mail.
- Com e-mail, a pessoa cria a conta em `/entrar?convite=1` usando esse mesmo e-mail e entra direto na equipe.
- **Profissional** vê só a própria agenda e as fichas dos próprios clientes. **Recepção** vê a agenda de todos. Só o **dono** mexe em equipe, serviços, horários e dados.
- Cada profissional tem os próprios horários. No link, o cliente escolhe com quem quer agendar ou deixa "Qualquer profissional".
- Dois profissionais podem atender no mesmo horário; o mesmo profissional nunca fica com dois horários sobrepostos.

## Cliente: remarcar, cancelar e cuidados

- No link do horário (`/a/codigo`), o cliente remarca ou cancela sozinho até o limite que o dono escolhe na aba **Horários** (padrão: 24 horas antes). Depois disso, só falando com o negócio.
- O cliente pode remarcar o mesmo horário até 3 vezes. A agenda do dono mostra "Remarcado" e "Cancelado pelo cliente".
- O dono e a recepção remarcam qualquer horário pela agenda, sem limite de prazo.
- Depois do atendimento, o mesmo link mostra os cuidados. Cada serviço pode ter os seus cuidados (aba **Serviços**); sem texto, valem os cuidados padrão da área.
- O link de um horário também lista os outros horários do mesmo cliente naquele negócio.

## Financeiro e estoque

- **Concluir atendimento:** na agenda, ao mudar o status para "Concluído", o app pergunta o valor cobrado (vem preenchido com o preço do serviço) e a forma de pagamento.
- **Financeiro** (só o dono): faturamento do mês, lucro, ticket médio, despesas, taxa de faltas, entradas por semana, comissões a repassar por profissional e lançamentos manuais (aluguel, contas, vendas).
- **Estoque** (dono e recepção): materiais com lote, validade e estoque mínimo, com avisos de vencido, vencendo em 30 dias e estoque baixo. Ao registrar uma compra, o custo pode virar despesa no financeiro.
- **Material da sessão:** na agenda, o botão "Material" dá baixa de um lote ligado àquele cliente. Em "Ver usos" do lote dá para ver em quais clientes ele foi usado. O profissional só dá baixa nos próprios atendimentos.

## Planos e cobrança (Stripe)

| Plano | Mensal | Anual | O que libera |
|---|---|---|---|
| Teste grátis | 14 dias | | Tudo do Estúdio |
| Solo | R$ 49 | R$ 490 | 1 profissional atendendo, agenda, link, ficha, financeiro (sem estoque) |
| Estúdio | R$ 129 | R$ 1.290 | Até 5 profissionais, comissões, estoque, recepção |
| Parceiro | R$ 249 | R$ 2.490 | Profissionais sem limite e tudo do Estúdio |

- O dono assina na aba **Plano** do painel. Quem assina durante o teste só é cobrado quando o teste acaba.
- Trocar de plano ajusta a mesma assinatura; o Stripe calcula a diferença.
- Se o teste acabar sem assinatura, ou se a assinatura for encerrada, o link de agendamento sai do ar. Os dados continuam guardados.
- Os limites valem no banco: o Solo não adiciona uma segunda pessoa atendendo nem usa o estoque.

As funções de cobrança (`assinar`, `portal` e `stripe-webhook`) **já estão instaladas no Supabase**. O código delas não fica no GitHub: ele vem num arquivo separado (`tez-funcoes.zip`). Os preços no Stripe são criados sozinhos na primeira assinatura.

Para ligar a cobrança (uma vez só):

1. **Chave do Stripe:** no Stripe, vá em **Developers → API keys** e copie a **Secret key** (comece com a de teste, `sk_test_`). No Supabase, abra o projeto **tez** e vá em **Edge Functions → Secrets**. Crie `STRIPE_SECRET_KEY` com essa chave. Não cole essa chave em nenhum chat.
2. **Webhook:** no Stripe, vá em **Developers → Webhooks → Add endpoint**.
   - URL: `https://pegqaumiebuinhlpnlcz.supabase.co/functions/v1/stripe-webhook`
   - Eventos: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
   - Copie o **Signing secret** (`whsec_...`) e crie no Supabase o secret `STRIPE_WEBHOOK_SECRET`.
3. **Portal do cliente:** no Stripe, vá em **Settings → Billing → Customer portal** e salve a configuração. É o que abre o botão "Cartão, faturas e cancelamento".
4. **Opcional, depois do Cloudflare:** crie o secret `SITE_URL` com o endereço do site, para o Stripe sempre voltar para ele depois do pagamento.
5. **Teste:** assine com o cartão de teste `4242 4242 4242 4242`, qualquer data futura e qualquer CVC. Em alguns segundos o plano aparece na aba **Plano**.

## Para crescer: sinal, lembretes, orçamentos e mais

| Recurso | Onde fica | Como funciona |
|---|---|---|
| **Sinal por Pix** | Painel → **Página** | O dono escolhe a porcentagem (10% a 100%) e a chave Pix. Ao agendar, o cliente vê o QR Code e o "copia e cola" com o valor certo. Quando o dinheiro cair, o dono toca em **Sinal pago** na agenda. |
| **Lembrete de amanhã** | Painel → **Agenda** (topo) | Lista quem tem horário amanhã. Um toque abre o WhatsApp com a mensagem pronta e o link onde o cliente confirma, remarca, paga o sinal ou cancela. |
| **Confirmar presença** | Link do horário do cliente | Botão "Confirmo que vou". A agenda mostra "Confirmou presença". |
| **Lista de espera** | Link do cliente e topo da Agenda | Dia lotado: o cliente entra na lista. Quando alguém cancelar, o dono toca em **Avisar** e manda o link no WhatsApp. |
| **Trabalhos (portfólio)** | Painel → **Página** | Fotos com estilo e profissional. Aparecem na aba "Trabalhos" do link e na vitrine. |
| **Pedir orçamento** | Aba "Pedir orçamento" do link e painel → **Orçamentos** | O cliente manda descrição, local, tamanho e até 3 fotos de referência (só a equipe vê as fotos). O dono responde com valor e sessões; o cliente vê a resposta em `/o/codigo`. |
| **Retorno** | Painel → **Serviços** (prazo) e **Clientes → Retornos** | Ex.: retoque da micro em 30 dias. O app lista quem já devia voltar e não marcou, com botão para chamar. |
| **Avaliações** | Link do horário depois do atendimento | Nota de 1 a 5 e comentário. Média e comentários aparecem na página do negócio. O dono pode esconder uma avaliação em **Página**. |
| **Pacotes** | **Clientes → Pacotes** | Ex.: 10 sessões de drenagem. Ao concluir um atendimento do mesmo serviço, o app oferece usar uma sessão. |
| **Vale-presente** | **Clientes → Vale-presente** | Gera um código. Ao concluir um atendimento, digite o código para descontar do valor. |
| **Relatórios** | **Clientes → Sumidos / Relatórios** | Clientes que não voltam há 90 dias, serviços que mais rendem, taxa de volta e mapa dos horários mais procurados. |
| **Vitrine** | `/vitrine` | Negócios do plano Parceiro, por área e cidade, com nota e foto. |

O lembrete por WhatsApp também pode ser **automático** (veja a etapa 7 abaixo).

## Etapa 7: painel em 4 grupos, 5 designs e recursos novos

O painel agora tem só 4 grupos no topo: **Agenda** (agenda, orçamentos, projetos, flash day, meu link), **Clientes**, **Dinheiro** (resumo, equipe e cadeiras, estoque, plano) e **Minha página** (página, design, serviços, horários, equipe, dados, conexões).

| Recurso | Onde fica | Como funciona |
|---|---|---|
| **5 designs** | Minha página → **Design** | Sálvia, Rosé, Noite, Grafite e Cobalto (novo, azul com títulos em serifa). Vale para o link do cliente, a ficha e o painel, independente da área. |
| **Projetos em várias sessões** | Agenda → **Projetos** | Valor total, sessões previstas, quanto já foi pago e quanto falta. Cada horário da agenda pode ser ligado ao projeto ("Ligar a projeto"). Orçamento aceito vira projeto com 1 toque. O cliente vê "Sessão 2 de 4" no link. |
| **Retoque grátis** | Minha página → **Serviços** (Cuidados, retorno e retoque) | Ex.: sobrancelha com retoque grátis em 30 dias. O cliente recebe o link `/r/codigo`, escolhe o horário e marca sem pagar e sem preencher cadastro de novo. Vale até 30 dias depois do prazo e só uma vez. |
| **Fotos antes e depois** | Botão **Fotos** na agenda e em Clientes → Todos | Ficam guardadas em área privada (bucket `fotos`). A ficha agora pergunta se o cliente autoriza o uso das fotos; com autorização, dá para pôr a foto nos trabalhos com 1 toque. |
| **Equipe e cadeiras** | Dinheiro → **Equipe e cadeiras** | Comissão de cada pessoa menos o aluguel de cadeira do mês: mostra quem recebe e quem paga. Profissional convidado (guest) some do link sozinho depois da data. |
| **Flash day** | Agenda → **Flash day** (tatuagem e piercing) | Dia com desenhos prontos, preço e tempo. Desenho único sai da lista quando alguém escolhe. O cliente marca pela aba "Flash day" do link. |
| **Joias** | Dinheiro → **Joias e estoque** (piercing) | Metal, bitola, tamanho e preço de venda. O estoque agora pode ser desligado em Minha página → Dados. |
| **Importar clientes** | Clientes → **Importar** | Planilha CSV (nome, whatsapp, email, nascimento) ou contatos do celular (.vcf). |
| **Faltas no Resumo** | Dinheiro → **Resumo** | Quanto você deixou de ganhar com faltas no mês. |
| **Google Agenda** | Minha página → **Conexões** | Link secreto da agenda para assinar no Google Agenda ou no iPhone. Dá para trocar o link se vazar. |
| **App e avisos** | Minha página → **Conexões** | Instalar o painel como app no celular e receber aviso de agendamento novo. |
| **WhatsApp automático** | Minha página → **Conexões** | Lembrete 24 h antes, link do retoque no prazo e pedido de avaliação no dia seguinte, das 8h às 21h. |
| **Pix automático** | Minha página → **Conexões** | O dono conecta a conta do Mercado Pago dele. O cliente gera o Pix na hora e o sinal é confirmado sozinho. Opção de liberar o horário se o sinal não for pago no prazo. |
| **IA** | Orçamentos ("Pedir sugestão da IA") e link do horário ("Ficou com dúvida sobre os cuidados?") | Sugere valor, sessões e mensagem olhando as fotos e os preços do negócio. Responde dúvidas de cuidados com base no que o negócio escreveu. Limite de 60 usos por dia por negócio. |
| **Vitrine** | `/vitrine` | Fica em "em breve" até ter 30 parceiros. |

### O que ligar no Supabase (Edge Functions → Secrets)

As funções novas já estão instaladas: `agenda-ics`, `lembretes`, `pix-mp`, `mp-conectar`, `mp-webhook`, `ia` e `tez-status`. A tarefa automática roda a cada 10 minutos (pg_cron). Faltam só os segredos, que você coloca no painel do Supabase e **nunca** no chat ou no GitHub:

- **WhatsApp automático (Z-API):** `ZAPI_INSTANCIA`, `ZAPI_TOKEN` e `ZAPI_CLIENT_TOKEN`. Crie a instância em z-api.io, conecte o número da Tez lendo o QR Code e copie os 3 valores do painel da Z-API.
- **IA (Gemini):** `GEMINI_API_KEY`, criada em aistudio.google.com → Get API key.
- **Endereço do site:** `SITE_URL` (opcional). Sem ele, os links das mensagens usam `https://klayton-wj.github.io/tez`. Troque quando mudar para o domínio próprio.

O Pix automático não precisa de segredo da Tez: cada negócio conecta o próprio Mercado Pago na aba Conexões. O token fica numa tabela que o app não consegue ler.

## Segurança

- A chave em `public/app/config.js` é a chave **pública** do Supabase. Ela pode ficar no site, porque o banco só deixa cada dono ver o próprio negócio.
- Nunca coloque no site nem no GitHub a chave `service_role` ou outra chave secreta.
- O cliente do link não acessa as tabelas. Ele só usa 5 funções públicas: ver o negócio, ver horários livres, agendar, ver o próprio horário pelo código e enviar a ficha.
- Dois clientes não conseguem marcar o mesmo horário, nem ao mesmo tempo: o banco recusa a sobreposição.
- Menores de 18 anos não conseguem agendar pelo link.
- Cada ficha registra data, hora, IP e aparelho da assinatura, e só pode ser enviada uma vez.

## O que ainda não está nesta etapa

- Nota fiscal de serviço (NFS-e).
- Assinatura recorrente para clientes (clube mensal).
- Mensagens automáticas com modelos aprovados pela Meta (a Z-API usa um número comum de WhatsApp).

## Observação sobre o Supabase

Para criar o projeto `tez`, o projeto **zerograu** foi pausado, porque o plano grátis permite só 2 projetos ativos. Para religar o zerograu, abra o projeto no Supabase e clique em **Restore project**. Para isso, antes é preciso pausar outro projeto ou passar para o plano Pro.

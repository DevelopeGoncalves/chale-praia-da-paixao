# Pousada Encanto do Sol

Site de apresentação + reservas online + painel administrativo.
HTML/CSS/JS puro (sem build) + Firebase (Firestore e Authentication). Publicação: GitHub (privado) → Netlify.

```
index.html        página principal (apresentação, chalés, reserva online)
admin.html        painel de controle das reservas (login)
js/config.js      <- COLE AQUI as chaves do Firebase e os dados de contato
js/db.js          camada de dados (Firebase ou modo demonstração)
firestore.rules   regras de segurança para colar no console do Firebase
```

## Testar agora (modo demonstração)
Enquanto `js/config.js` estiver com `apiKey` vazio, tudo funciona com dados de exemplo salvos no navegador.
Abra `index.html` por um servidor local (módulos ES não funcionam em `file://`):

```
npx serve .          # ou: python -m http.server 8080
```
Painel: `/admin.html` — qualquer e-mail, senha `demo123`.

## Ligar o Firebase
1. Console Firebase → crie o projeto → **Build → Firestore Database** (modo produção, região `southamerica-east1`).
2. **Build → Authentication → Sign-in method** → ative **E-mail/senha**. Em *Users*, crie o seu usuário admin.
3. O usuário **master** é o e-mail em `MASTER_EMAIL` (`js/config.js`) e em `firestore.rules`. Crie a conta dele em *Users* (**Add user**).
   Os demais administradores são criados no painel, aba **Usuários** (o master ou qualquer admin pode criar; o master nunca aparece para os admins).
4. **Firestore → Regras**: cole o conteúdo de `firestore.rules` e publique.
5. **Configurações do projeto → Seus apps → Web (`</>`)**: copie o `firebaseConfig` para `js/config.js`.
6. **Authentication → Settings → Authorized domains**: adicione o domínio do Netlify (`seusite.netlify.app`).
7. Abra `/admin.html`, entre e cadastre os chalés na aba **Chalés**.

### Coleções
| Coleção | Conteúdo | Quem acessa |
|---|---|---|
| `chales` | nome, descrição, capacidade, quartos, preço, fotos, comodidades, ativo, ordem | leitura pública; escrita admin |
| `reservas` | dados completos do hóspede | público só cria; admin lê/edita |
| `ocupacao` | só chalé + datas + status (mesmo ID da reserva) | leitura pública (calendário) |
| `admins` | administradores (nome, e-mail, ativo). O master não fica aqui | master e admins |

## Publicar (GitHub privado + Netlify)
```
git init && git add . && git commit -m "site chales"
# crie o repositório PRIVADO no GitHub e faça o push
```
Netlify → **Add new site → Import from Git** → escolha o repositório. Build command: vazio. Publish directory: `.`
(o `netlify.toml` já está pronto).

## Observações
- Duas pessoas reservando o mesmo período no mesmo segundo: o site confere a disponibilidade antes de gravar, mas o Firestore não impede conflito simultâneo. Todas as reservas entram **pendentes** e você confirma — se houver duplicidade, cancele uma no painel.
- Fotos: na edição do chalé, clique em **Escolher fotos** (do celular ou computador). Elas são reduzidas automaticamente e guardadas na coleção `fotos` do Firestore (não precisa do Firebase Storage). Links `https://` também funcionam.
- O pagamento do sinal é combinado pelo WhatsApp (o % está em `SITE.sinalPercent`).

## Segurança
O que já está protegido:
- **Regras do Firestore** (`firestore.rules`): visitante só lê chalés/fotos/calendário e só cria pré-reserva **pendente**, com valor, nome do chalé, capacidade, datas (sem passado, até 2 anos, máx. 30 noites) e telefone/e-mail conferidos no servidor. Datas no calendário só são marcadas junto com uma pré-reserva. Dados dos hóspedes: só admins leem.
- **Admins**: o master (`MASTER_EMAIL`) nunca aparece para os outros e não pode ser criado/alterado/removido por eles; ninguém bloqueia ou remove a si mesmo; admin bloqueado perde o acesso na hora; conta criada fora do painel não entra.
- **Site**: cabeçalhos de segurança (CSP, HSTS, anti-iframe) no `netlify.toml`; arquivos internos (README, regras, testes) não são publicados; campo isca + limite de envios contra robôs simples; todo texto digitado é escapado (sem injeção de código).
- **Painel**: senha forte (8+ com letras e números) para novos admins, "Minha senha" para trocar a própria, saída automática após 2 h sem uso.

Testes automáticos das regras (88 casos, incluindo tentativas de ataque):
```
cd tests && npm install && npm test
```

### Recomendado no console (não dá para fazer pelo código)
1. **Firebase → Authentication → Settings → Password policy**: exigir 8+ caracteres com letras e números.
2. **App Check (contra robôs/scripts)**: crie uma chave reCAPTCHA v3 em https://www.google.com/recaptcha/admin com o domínio do site, cole a "chave do site" em `SITE.appCheckSiteKey` (`js/config.js`), publique, registre o app em **Firebase → App Check** com a "chave secreta" e, depois de ver as requisições como "verificadas", clique em **Aplicar (Enforce)** no Firestore.
3. **Plano Blaze com alerta de orçamento**: no plano grátis o Firestore para de responder ao passar de 50 mil leituras/dia (o site ficaria sem chalés). Com tráfego pago, ative o Blaze e crie um alerta de orçamento baixo (Google Cloud → Faturamento → Orçamentos).

## Preços e temporadas
- Cada chalé tem a **diária padrão** (aba Chalés) e pode ter **temporadas** (aba **Preços**): período + valor por noite. A noite que cai na temporada usa o valor dela; as outras usam a padrão. O total é somado noite a noite.
- A aba Preços aplica a diária padrão a todos os chalés de uma vez e cria/edita/exclui temporadas para todos ou só alguns chalés (sem sobreposição no mesmo chalé).
- O Firestore confere o total da pré-reserva dentro da faixa (noites × menor diária) a (noites × maior diária) de cada chalé (`precoMin`/`precoMax`, gravados pelo painel). O painel recalcula o valor exato e marca com ⚠ as pré-reservas pendentes cujo total não bate com a tabela.

## Detalhes do chalé (destaques e categorias)
No painel, em **Chalés → Editar**: **Destaques com ícone** (lista no topo dos detalhes, ex.: Wi-Fi grátis, 30 m²) e **Comodidades por categoria** (Banheiro, Entretenimento…, um item por linha). Sem ícone escolhido, o sistema escolhe pelo texto. Marque "Aplicar aos outros chalés" para copiar para todos.

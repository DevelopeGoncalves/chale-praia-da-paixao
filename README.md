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

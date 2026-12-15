# Pousada Encanto do Sol

Site de apresentação + reservas online + painel administrativo instalável (app no celular com aviso de cada reserva).
**React + Vite** no front-end, **Supabase** (Postgres, Auth, Storage, Realtime e Edge Functions) no back-end. Publicação: GitHub → Netlify.

```
index.html                 página do site (carrega src/site)
admin/index.html           painel (carrega src/admin) — endereço /admin/
src/lib/config.js          <- dados de contato, regras de reserva e chaves PÚBLICAS do Supabase
src/lib/db.js              camada de dados (todas as leituras/gravações no Supabase)
src/site/                  site público (chalés, calendário, pré-reserva)
src/admin/                 painel (reservas, calendário, chalés, preços, usuários, notificações)
src/components/            calendário, seletor de hóspedes, janelas, avisos, ícones
public/admin/              app instalável: manifesto, ícones e service worker (notificações)
supabase/migrations/       banco: tabelas, regras de acesso (RLS), funções e gatilhos
supabase/functions/        funções do servidor: notificar-reserva (push) e admin-usuarios
scripts/migrar-firebase.mjs  cópia dos dados do Firebase para o Supabase
tests/supabase.test.mjs    testes automáticos do banco e das regras de segurança
```

## Rodar no computador
```
npm install
npm run dev
```
- Site: http://localhost:5173/
- Painel: http://localhost:5173/admin/ (login com o e-mail master ou um administrador)

Outros comandos:
```
npm run build      # gera a pasta dist/ (o que vai para o ar)
npm run preview    # abre o build em http://localhost:4173
npm test           # testes do banco (cria dados de TESTE e apaga no final)
npm run migrar     # copia de novo os dados do Firebase (ver abaixo)
```

## Arquivos secretos (NUNCA vão para o GitHub — estão no .gitignore)
- `.env` — chave secreta do Supabase, token de acesso, senha do banco, chaves das notificações.
- `firebase-admin.json` — chave do Firebase (só para a migração; apague depois de desligar o Firebase).
- `backup-firebase/` — cópia de segurança completa do Firestore, feita na migração.

O que fica no código (`src/lib/config.js`) é só a chave **pública** do Supabase. Quem protege os dados são as regras do banco.

## Banco de dados (Supabase)
| Tabela | Conteúdo | Quem acessa |
|---|---|---|
| `chales` | nome, descrição, capacidade, camas, preço, temporadas, fotos, destaques… | todos leem; só admin altera |
| `reservas` | reservas e bloqueios com os dados do hóspede | só admin (o site cria pela função `criar_pre_reserva`) |
| `admins` | administradores do painel (o master NÃO fica aqui) | admin |
| `push_subscriptions` | aparelhos que recebem notificação | cada um vê os seus |

- **Fotos**: Supabase Storage, bucket `fotos` (público). No chalé aparecem como `foto:<arquivo>.jpg`; links `https://` também valem.
- **Calendário público**: função `ocupacao()` (só chalé + datas, sem dados pessoais).
- **Pré-reserva**: função `criar_pre_reserva()` confere TUDO no servidor (chalé visível, datas sem passado / até 2 anos / máx. 30 noites, capacidade, crianças, telefone, e-mail) e **calcula o valor noite a noite** com as temporadas. Limite de 3 envios por telefone por hora.
- **Sem reserva dupla**: o banco recusa duas reservas ativas no mesmo chalé com noites em comum (até se chegarem no mesmo segundo).

Para mudar o banco, crie um novo arquivo em `supabase/migrations/` e aplique no SQL Editor do Supabase.

## Usuários
- **Master**: `alexgoncalves_21@hotmail.com` (definido em `src/lib/config.js`, no banco e nas funções). Não aparece para os outros e ninguém consegue bloqueá-lo ou removê-lo.
- **Administradores**: criados no painel, aba **Usuários** (o master ou qualquer admin pode criar). Bloquear corta o acesso na hora; remover apaga também a conta de login.
- Cadastro público está **desligado**: ninguém cria conta sozinho.
- Não há "Esqueci minha senha": cada um troca a própria senha em **Minha senha**. Se um administrador esquecer, remova e crie de novo na aba Usuários.

## App do painel + notificações
1. No celular, abra `https://SEU-SITE/admin/` e entre.
   - **Android (Chrome)**: botão **Instalar app** no topo (ou menu ⋮ → Instalar app).
   - **iPhone (Safari, iOS 16.4+)**: Compartilhar → **Adicionar à Tela de Início**. No iPhone a notificação só funciona com o app instalado.
2. Abra o app pelo ícone, toque em **Avisos → Ativar notificações** e permita.
   - No iPhone, confira em **Ajustes → Notificações → Painel Pousada**: Permitir Notificações, Tela Bloqueada, Central e Faixas ligados. Modo Foco/Não Perturbe esconde os avisos.
3. Use **Enviar notificação de teste** para conferir.

A cada pré-reserva feita no site, o banco chama a função `notificar-reserva`, que envia o aviso para todos os aparelhos ativados (do master e dos admins ativos). Tocar no aviso abre o painel já na reserva. Com o painel aberto, a lista também atualiza sozinha (tempo real).

## Publicar (Netlify)
O `netlify.toml` já está pronto: o Netlify roda `npm run build` e publica a pasta `dist`.
Se o site já existe no Netlify, basta enviar para o GitHub. Em **Site configuration → Build & deploy**, confira: Build command `npm run build`, Publish directory `dist`.

## Migração do Firebase
Feita em 26/11/2026 (`npm run migrar`): 5 chalés, 20 fotos (+20 miniaturas) e 0 reservas. Os usuários do Firebase não foram migrados (crie de novo na aba Usuários).
Se o site antigo receber reservas antes de o novo ir ao ar, rode **antes de apagar o Firebase**:
```
npm run migrar -- --so-reservas
```
(traz só as reservas novas, sem desfazer o que você editou nos chalés pelo painel novo).

## Limites do plano grátis do Supabase
- Projeto grátis **pausa após 7 dias sem nenhum acesso** (o site com visitas já conta como acesso).
- Proteção contra senhas vazadas (HaveIBeenPwned) só no plano Pro.

## Publicação no GitHub Pages (domínio do Registro.br)
O site é publicado por `.github/workflows/pages.yml` a cada envio para o `main` (roda `npm run build` e publica `dist/`).
1. Repositório **público** (Settings → General → Danger Zone → Change visibility). O Pages grátis exige isso.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Em Pages → **Custom domain**: `pousadaencantodosol.com.br` (o arquivo `public/CNAME` já informa isso). Marque **Enforce HTTPS** quando liberar.
4. DNS no Registro.br (zona do domínio): 4 registros **A** para o domínio sem nome (`@`): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`; e um **CNAME** `www` apontando para `developegoncalves.github.io`. Apague os registros antigos do Netlify.
5. Os cabeçalhos de segurança do `netlify.toml` não existem no Pages: a regra de conteúdo (CSP) agora é embutida nas páginas pelo `vite.config.js`. `X-Frame-Options`/HSTS não dá para definir; o Pages já força HTTPS.

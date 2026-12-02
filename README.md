# MeuBlock — sem login automático

Extensão do Chrome (Manifest V3) que bloqueia tentativas de login automático:
o prompt "Fazer login com o Google" que aparece sozinho e os redirecionamentos
automáticos para telas de login, que prendem o botão "Voltar".

Login por clique continua funcionando. A extensão só barra o que acontece sem
você pedir.

## O problema

Sites como o InfoMoney carregam o Google One Tap com `auto_select: true`. Com
uma conta Google logada no Chrome, o fluxo é:

1. A página de notícia chama a API FedCM (`navigator.credentials.get`) em modo
   passivo, e o Chrome tenta entrar com a sua conta sem clique nenhum.
2. O site redireciona para o provedor de login (no InfoMoney,
   `login.infomoney.com.br/authorize`, um Auth0), que leva à tela cheia de
   escolha de conta do Google.
3. "Voltar" cai de novo na cadeia de redirecionamentos, e a página original
   fica inalcançável.

## O que a extensão faz

| Camada | Arquivo | Como |
| --- | --- | --- |
| Prompt automático (FedCM / One Tap) | `main.js` | Roda no contexto da página e rejeita pedidos FedCM passivos, de qualquer provedor. Pedidos em modo `active` (clique num botão de login) passam. |
| Redirecionamento para login sem clique | `guard.js` | Usa a Navigation API para cancelar navegações iniciadas por script, sem gesto do usuário, cujo destino parece uma página de login. Mostra um aviso com "Ir para o login" e "Permitir neste site". |
| One Tap antigo (iframe) | `rules.json` | Regra `declarativeNetRequest` que bloqueia `accounts.google.com/gsi/iframe/select`. |
| Liberação por site | `background.js`, `popup.*` | Sites liberados ficam fora do registro dos scripts e ganham uma regra `allow` na rede. |

Um destino conta como "página de login" quando o host começa com `login.`,
`accounts.`, `auth.`, `sso.`, `signin.` e similares (ou é `*.auth0.com`), ou
quando o caminho contém `/login`, `/signin`, `/authorize`, `/oauth`, `/sso`,
`/entrar` etc. Os padrões estão no topo de `guard.js`.

## Instalação

1. Abra `chrome://extensions`.
2. Ligue o "Modo do desenvolvedor" (canto superior direito).
3. Clique em "Carregar sem compactação" e escolha a pasta deste repositório.
4. Recarregue as abas que já estavam abertas.

Depois de editar qualquer arquivo, clique no ícone de recarregar no cartão da
extensão em `chrome://extensions`.

Requer Chrome 111 ou mais novo.

## Uso

- **Ícone na barra**: o número vermelho é a quantidade de tentativas
  bloqueadas na página atual.
- **Popup**: a caixa "Bloquear login automático neste site" liga e desliga a
  extensão para o site aberto (a aba recarrega para aplicar). Abaixo fica a
  lista de sites liberados, com botão para remover.
- **Aviso na página**: aparece quando um redirecionamento é cancelado.
  "Ir para o login" segue para o destino só desta vez; "Permitir neste site"
  libera o site de forma permanente.

A liberação vale para o domínio e seus subdomínios (`exemplo.com.br` cobre
`www.exemplo.com.br` e `app.exemplo.com.br`) e é sincronizada pela conta do
Chrome (`chrome.storage.sync`).

## Limites conhecidos

- Redirecionamento feito pelo servidor (HTTP 302 direto para o login) não é
  bloqueado; só os iniciados por script na página.
- Aplicativos web que exigem login e redirecionam sozinhos para `auth.` ou
  `login.` são bloqueados na primeira visita. Um clique em "Permitir neste
  site" resolve.
- A detecção é por padrão de URL. Uma página de login com endereço fora do
  padrão escapa, e uma página comum com `/auth/` no caminho pode ser barrada.
- Um redirecionamento que acontece até cerca de 5 segundos depois de um clique
  seu na página passa, porque o Chrome ainda considera o gesto ativo.

## Permissões

| Permissão | Motivo |
| --- | --- |
| `http://*/*`, `https://*/*` | Injetar os scripts de bloqueio em qualquer site. |
| `scripting` | Registrar os scripts de forma dinâmica, excluindo os sites liberados. |
| `declarativeNetRequest` | Bloquear o iframe do One Tap e liberar por site. |
| `storage` | Guardar a lista de sites liberados e o contador por aba. |

A extensão não envia dados para lugar nenhum e não lê o conteúdo das páginas.

## Estrutura

```
manifest.json   configuração da extensão
background.js   service worker: registro dos scripts, regras de rede, contador
main.js         bloqueio do FedCM (contexto da página)
guard.js        bloqueio de redirecionamento e aviso (contexto isolado)
rules.json      regra estática de rede
popup.html/js   interface do ícone
icons/          ícones 16, 48 e 128 px
```

## Alternativa sem extensão

Em `chrome://settings/content/federatedIdentityApi`, a opção de bloquear o
login de terceiros desliga os prompts FedCM em todos os sites. Não cobre os
redirecionamentos e não permite liberar site a site.

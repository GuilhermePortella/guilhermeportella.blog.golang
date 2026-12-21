# ADR 0006 — Nitro Pascal, atalho TURBO e compilação no navegador

**Status** Aceita em 20 de dezembro de 2026.

## Contexto e decisão

O Nitro Pascal é uma IDE educacional com interface inspirada no Turbo Pascal.
Queremos que o visitante possa editar, compilar e executar pequenos programas
mesmo quando o blog é servido apenas como arquivos estáticos, conforme a
[ADR 0004](0004-export-estatico-para-github-pages.md).

Adotamos o Pas2JS em WebAssembly e separamos a compilação da execução.
**O WebAssembly executa o compilador. O programa escrito pelo visitante é
traduzido para JavaScript.** A IDE roda esse JavaScript em um segundo worker.
O servidor entrega arquivos e não recebe o código-fonte para compilá-lo.

A aparência remete ao DOS. A linguagem disponível depende do dialeto aceito
pelo Pas2JS e das unidades distribuídas com o site. A IDE não emula um PC,
não produz um executável DOS e não oferece um terminal interativo para
`ReadLn`.

## Como a página é descoberta

Há duas entradas para a mesma IDE. O [roteador Go](../../internal/transport/http/router.go)
aceita `GET /turbo` e `GET /turbo/`. O [exportador](../../cmd/export/main.go)
inclui a rota explicitamente e gera `turbo/index.html`, mesmo sem um link na
navegação. O [template independente](../../web/templates/pages/nitro_pascal.html)
mantém o estilo retrô separado dos temas do blog.

Na página inicial, [setupHomeKeys](../../web/static/js/site.js) instala um
ouvinte de `keydown` apenas se existir `.home-page`. O visitante digita
`TURBO` sem pressionar Enter.

1. O ouvinte aceita letras ASCII, converte-as para minúsculas e guarda em
   memória apenas as últimas cinco. Uma pausa superior a 1.500 ms entre
   letras reinicia a sequência. Shift sozinho é ignorado.
2. Digitação em campos editáveis e diálogos, composição de texto, repetição
   automática, eventos já tratados e combinações com Ctrl, Alt ou Meta
   limpam a sequência. Isso evita navegar enquanto alguém preenche um campo.
3. Com cinco letras, calcula-se `n = n * 26 + índice da letra`, começando
   em zero e usando `a = 0` até `z = 25`. Para `turbo`, os valores são
   `19 → 514 → 13381 → 347907 → 9045596`.
4. Quando o valor coincide, a própria sequência forma o caminho. A chamada
   `location.assign(siteBasePath + "/" + sequence + "/")` preserva o prefixo
   de uma publicação em subdiretório, como `/repo/turbo/`.

O objetivo é manter a surpresa. A representação numérica é reversível.
O [sitemap](../../cmd/export/seo.go) omite a rota e a página declara
`noindex, nofollow`. Qualquer pessoa com o endereço pode abri-la. A URL pode
aparecer no histórico, na aba de rede e nos registros do servidor.

## Do editor à saída

```mermaid
sequenceDiagram
    participant E as Editor
    participant C as Worker do compilador
    participant F as Iframe isolado
    participant W as Worker do programa
    E->>C: Código Pascal via postMessage
    C->>C: Carrega Pas2JS WASM e unidades da RTL
    C-->>E: JavaScript ou diagnósticos
    E->>E: Encerra o compilador
    alt Erro de compilação
        E->>E: Mostra linha, coluna e mensagem
    else Alt + F9
        E->>E: Confirma a compilação
    else Ctrl + F9
        E->>F: JavaScript e porta do MessageChannel
        F->>W: Cria worker com URL de Blob
        W->>W: rtl.run()
        W-->>F: Texto acumulado ou erro
        F-->>E: Resultado pela porta dedicada
        E->>E: Remove o iframe e exibe o resultado
    end
```

### Compilação

[O controlador da IDE](../../web/static/js/nitro-pascal.js) usa a mesma ação
para os botões e atalhos. A flag `busy` impede duas compilações simultâneas.
Cada solicitação envia uma cópia do texto naquele instante para um novo
[worker de compilação](../../web/static/vendor/pas2js/compiler.js).

O [carregador](../../web/static/vendor/pas2js/src/assets.js) lê o
[manifesto](../../web/static/vendor/pas2js/assets/rtl/manifest.json) e carrega
em paralelo o binário e **todas** as unidades listadas. As fontes Pascal
fazem parte da biblioteca de execução (RTL). Mesmo um programa sem
`uses Math` depende de que o arquivo listado para essa unidade esteja
disponível. Uma falha nessa etapa pode impedir qualquer compilação.

A camada `browser_wasi_shim` fornece ao compilador as operações de sistema
WASI, incluindo arquivos em memória. O compilador lê o programa e as unidades
nesse ambiente. O worker devolve o JavaScript gerado ou os diagnósticos
estruturados por `parseDiagnostics`. A IDE apresenta o primeiro diagnóstico
de severidade `error` ou `fatal` quando disponível.

### Execução e isolamento

Somente **Executar** cria um iframe com `sandbox="allow-scripts"`. Sem
`allow-same-origin`, o iframe recebe uma origem opaca. A IDE envia o programa
à janela específica desse iframe com destino `*`, necessário para a origem
opaca. O [executor](../../web/static/js/nitro-runner.js) aceita a mensagem
inicial do pai e devolve o resultado por uma porta de `MessageChannel`.

O iframe cria um worker a partir de um Blob que reúne a captura de
`console.log`, o JavaScript compilado e a chamada `rtl.run()`. Esse worker
não tem acesso direto ao DOM. A saída é acumulada até o fim da execução e
exibida com `textContent`. **Alt + F5** reabre a última saída bem-sucedida.
Uma simples compilação ou uma execução com erro não substitui essa saída.

Há duas políticas de conteúdo a considerar, em complemento à
[ADR 0005](0005-integracoes-client-side-com-apis-publicas.md).

- No servidor Go, o [middleware](../../internal/transport/http/middleware.go)
  acrescenta `worker-src 'self' blob:` apenas nas duas variantes da rota.
  O HTML estático não transporta automaticamente os cabeçalhos do Go.
  Ao configurar a hospedagem, valide também a política efetiva no navegador.
- O documento `srcdoc` do iframe declara `default-src 'none'`,
  `script-src 'self'` e `worker-src blob:`. Isso restringe o carregamento
  do executor e bloqueia conexões via `fetch` pela regra padrão. O worker
  criado por Blob herda a política do documento que o criou.

| Recurso | Limite atual | Onde é aplicado |
| --- | --- | --- |
| Arquivo aberto e fonte enviada | 64 KiB | Tamanho do arquivo e do Blob do editor |
| Compilação | 30 s | A IDE termina o worker, incluindo o tempo de carregamento |
| Execução | 2 s | O iframe termina o worker do programa |
| Espera total pelo iframe | 5 s | A IDE fecha a porta e remove o iframe |
| Saída | 65.536 unidades UTF-16 | O executor verifica o texto acumulado e a mensagem recebida |

Esses limites não impõem uma cota de memória ao navegador. O limite de saída
mede o comprimento da string JavaScript, que pode diferir do tamanho em bytes.
Os temporizadores também dependem do agendamento do navegador.

## Alternativas e custos

- **Interpretador próprio.** A primeira versão reconhecia apenas uma sequência
  de chamadas de escrita. Ao encontrar `var` depois do cabeçalho, exigia
  `begin`. Suportar tipos, expressões e laços exigiria manter uma linguagem.
  O Pas2JS já faz essa análise e informa a posição dos erros.
- **Compilação em servidor.** Exigiria infraestrutura para receber código,
  limitar recursos e isolar programas de visitantes. O modelo atual preserva
  a publicação estática e evita enviar o programa a um serviço externo.
- **Worker novo por compilação.** Descartar o estado simplifica a recuperação
  de erros e interrupções. Em troca, cada compilação inicializa o compilador
  novamente. O navegador pode reutilizar arquivos em cache. A página inicial
  não precisa baixar o binário de aproximadamente 9 MiB para ouvir o atalho.

## Validação e manutenção

Na raiz do repositório, execute os testes do atalho, do compilador distribuído,
das rotas e da exportação.

```sh
node --test scripts/tests/home-keys.test.cjs scripts/tests/nitro-pascal.test.cjs
go test ./internal/transport/http ./cmd/export
```

Para testar a IDE real, inicie `go run ./cmd/blog` e, em outro terminal na
raiz, execute os comandos abaixo com Node, npm e Chrome instalados.

```sh
npm ci --prefix experiments/pascal
NITRO_URL=http://127.0.0.1:8080/turbo/ npm --prefix experiments/pascal run test:ide
```

O [teste no Chrome](../../experiments/pascal/ide.mjs) preenche o editor,
aciona Ctrl + F9 e confere os 25 primos e a soma 1060 do
[programa de referência](../../experiments/pascal/primos.pas). Também verifica
um erro na linha 3 e a interrupção de um laço infinito. Sem `NITRO_URL`,
o teste usa a porta 18082. Já `npm --prefix experiments/pascal test` executa
a prova de conceito em uma origem simulada, sem passar pela IDE.

Ao atualizar a dependência, compare a versão do [experimento](../../experiments/pascal/package.json)
com a cópia em `web/static/vendor/pas2js/`. O site serve essa cópia diretamente.
Rodar `npm ci` não a atualiza. Preserve o adaptador local `compiler.js`, as
[licenças e informações de origem](../../web/static/vendor/pas2js/THIRD-PARTY-NOTICES.md)
e a correspondência entre binário, manifesto e RTL. Valide a IDE também no
export estático, especialmente se a hospedagem aplicar cabeçalhos próprios.

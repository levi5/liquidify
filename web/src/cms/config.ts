import type { Locale } from "#web/i18n.tsx";

export const CONFIG_TYPE = `// lib/core/entities/config.ts
export const ISLAND_CSS_STRATEGIES = ['inline-js', 'asset'] as const

export type IslandCssStrategy = (typeof ISLAND_CSS_STRATEGIES)[number]

export interface LiquidifyConfig {
  componentsDir: string
  output: string
  react?: { strictCsp?: boolean; islandCss?: IslandCssStrategy }
  force?: boolean
  plugins?: LiquidifyPlugin[]
  cwd?: string
  concurrency?: number
  limits?: Partial<BuildLimits>
  mode?: 'development' | 'production'
  sourcemap?: boolean
  cache?: boolean
}`;

export const CONFIG_DEFAULT = `// lib/core/entities/config.ts
export const DEFAULT_CONFIG: LiquidifyConfig = {
  componentsDir: 'src/components',
  output: 'liquidify',
  react: { strictCsp: true },
}`;

export const CONFIG_MINIMAL = `{
  "componentsDir": "src/app",
  "output": "."
}`;

export const CONFIG_FULL = `{
  "componentsDir": "src/app",
  "output": ".",
  "force": false,
  "mode": "production",
  "sourcemap": false,
  "concurrency": 8,
  "react": {
    "strictCsp": true,
    "islandCss": "inline-js"
  },
  "limits": {
    "maxFiles": 10000,
    "maxDependencies": 50000,
    "maxSourceBytes": 5242880,
    "maxDependencyDepth": 256
  },
  "plugins": ["tsx-stats"]
}`;

export const CONFIG_ALLOWED_KEYS = `// lib/infra/adapters/config/config-loader.ts
const ALLOWED_KEYS = new Set([
  'componentsDir',
  'output',
  'react',
  'force',
  'plugins',
  'concurrency',
  'limits',
  'mode',
  'sourcemap',
])`;

export const CONFIG_ISLAND_CSS = `{
  "componentsDir": "src/app",
  "output": ".",
  "react": { "islandCss": "asset" }
}`;

export const CONFIG_ISLAND_CSS_OUTPUT = `{%- comment -%} islandCss: "inline-js" (default): the CSS travels inside ProductForm.js {%- endcomment -%}
<react-island component="ProductForm"></react-island>

{%- assign script_ProductForm_loaded = false -%}
{%- unless script_ProductForm_loaded -%}
  <script src="{{ 'ProductForm.js' | asset_url }}" defer></script>
  {%- assign script_ProductForm_loaded = true -%}
{%- endunless -%}

{%- comment -%} islandCss: "asset": the sheet is requested before the markup {%- endcomment -%}
{{ 'ProductForm.css' | asset_url | stylesheet_tag }}

<react-island component="ProductForm"></react-island>

{%- assign script_ProductForm_loaded = false -%}
{%- unless script_ProductForm_loaded -%}
  <script src="{{ 'ProductForm.js' | asset_url }}" defer></script>
  {%- assign script_ProductForm_loaded = true -%}
{%- endunless -%}`;

export const CONFIG_LIMITS_TYPE = `// lib/core/entities/build-limits.ts
export interface BuildLimits {
  maxFiles: number
  maxDependencies: number
  maxSourceBytes: number
  maxDependencyDepth: number
}

export const DEFAULT_BUILD_LIMITS: Readonly<BuildLimits> = {
  maxFiles: 10000,
  maxDependencies: 50000,
  maxSourceBytes: 5 * 1024 * 1024,
  maxDependencyDepth: 256,
}`;

export const CONFIG_PROGRAMMATIC = `import { loadConfig, ConfigLoader, makeLiquidifyBuilder } from 'liquidify'

// Discovery from a cwd, or from an explicit path
const config = loadConfig()
const explicit = loadConfig(process.cwd(), './liquidify.config.json')
const fromFile = ConfigLoader.loadFromFile('./liquidify.config.json')

config.componentsDir // absolute path, resolved from the config folder
config.output        // absolute path
config.cwd           // the config folder, filled in by the loader
config.plugins       // LiquidifyPlugin[], already resolved

// Programmatic-only keys: these do not exist in the JSON file
const builder = makeLiquidifyBuilder({
  componentsDir: 'src/app',
  output: '.',
  cwd: '/path/to/the/theme',
  cache: false,
  plugins: [],
})`;

export const CONFIG_CLI_OVERRIDE = `# Flags override the file for one run, without editing it
liquidify --mode development --sourcemap
liquidify --concurrency 4
liquidify --config ./config/liquidify.prod.json
liquidify --no-plugins`;

export type ConfigRow = [string, string, string, string];

export type ConfigCopy = {
  title: string;
  intro: string;

  options: string;
  optionsText: string;
  optionsHeaders: string[];
  optionsRows: ConfigRow[];
  optionsNote: string;

  react: string;
  reactText: string;
  reactHeaders: string[];
  reactRows: ConfigRow[];
  islandCssTitle: string;
  islandCssText: string;
  islandCssItems: string[];
  islandCssDefault: string;

  limits: string;
  limitsText: string;
  limitsHeaders: string[];
  limitsRows: ConfigRow[];
  limitsNote: string;

  performance: string;
  performanceText: string;
  modeTitle: string;
  modeItems: string[];
  concurrencyTitle: string;
  concurrencyItems: string[];

  programmatic: string;
  programmaticText: string;
  programmaticHeaders: string[];
  programmaticRows: ConfigRow[];
  programmaticNote: string;

  discovery: string;
  discoveryText: string;
  discoveryItems: string[];
  discoveryNote: string;

  validation: string;
  validationItems: string[];

  paths: string;
  pathItems: string[];

  csp: string;
  cspText: string;
  cspItems: string[];

  defaultsTitle: string;
  minimalTitle: string;
  fullTitle: string;
  overrideTitle: string;
  overrideText: string;
};

const PT: ConfigCopy = {
  title: "Configuração do compilador",
  intro:
    "O liquidify.config.json descreve a fronteira entre a fonte que você escreve e a raiz Shopify que recebe o resultado da compilação, mais os parâmetros de execução do build. Só nove chaves são aceitas no arquivo; qualquer outra interrompe o build com uma sugestão de correção. Duas chaves do tipo LiquidifyConfig existem apenas para uso programático.",

  options: "Opções",
  optionsText:
    "Todas as chaves aceitas no arquivo de config. As duas primeiras são obrigatórias; o resto tem um padrão aplicado por DEFAULT_CONFIG ou pelo próprio build.",
  optionsHeaders: ["Campo", "Tipo", "Padrão", "Efeito"],
  optionsRows: [
    ["componentsDir", "string", "src/components", "Árvore percorrida pelo scanner em busca de TSX, JSX, TS, JS e das dependências deles. Resolvida a partir da pasta do config."],
    ["output", "string", "liquidify", "Raiz do tema onde sections, blocks, snippets e assets são escritos, junto do .liquidify-manifest.json."],
    ["react", "object", "{ strictCsp: true }", "Opções das ilhas React. Aceita apenas strictCsp e islandCss; qualquer outra chave é rejeitada como react.<chave> desconhecida."],
    ["force", "boolean", "false", "Permite que o gerador substitua arquivos de saída existentes que não foram criados por ele."],
    ["plugins", "string[]", "[]", "Plugins resolvidos no carregamento do config, na ordem built-in → .plugins/ local → pacote npm."],
    ["concurrency", "number", "min(8, núcleos)", "Quantos arquivos são compilados ao mesmo tempo. Inteiro entre 1 e 64; fora disso o build falha na validação."],
    ["limits", "object", "ver tabela abaixo", "Tetos de segurança do grafo de dependências. Aceita as quatro chaves de BuildLimits, cada uma inteira e positiva."],
    ["mode", "string", "production", "development ou production. Controla a minificação do esbuild na compilação dos scripts."],
    ["sourcemap", "boolean", "false", "Quando true, o esbuild emite sourcemaps inline no JavaScript gerado."],
  ],
  optionsNote:
    "Paths são sempre resolvidos a partir da pasta onde o arquivo de config está, nunca do diretório de onde você chamou a CLI. Isso mantém o mesmo config válido ao rodar o build da raiz do repositório ou de dentro da pasta do tema.",

  react: "Opções de ilha React",
  reactText:
    "O objeto react é validado chave a chave. Ele não é mesclado de forma profunda com o seu arquivo: o loader aplica os padrões de DEFAULT_CONFIG e depois sobrescreve com o que você declarou.",
  reactHeaders: ["Campo", "Valores", "Padrão", "Efeito"],
  reactRows: [
    ["react.strictCsp", "boolean", "true", "Escolhe o injetor de handlers do runtime. Com true, um handler JSX escrito como texto vira erro de compilação."],
    ["react.islandCss", "inline-js | asset", "inline-js", "Decide onde para o CSS importado por um componente \"use react\": dentro do bundle ou em assets/<ilha>.css."],
  ],
  islandCssTitle: "inline-js e asset na prática",
  islandCssText:
    "As duas estratégias produzem a mesma página; a diferença está em quando o navegador recebe o CSS e em quantos arquivos o tema publica.",
  islandCssItems: [
    "inline-js (padrão): o CSS é empacotado dentro do JavaScript da ilha e aplicado em runtime por window.__react_css_inject__. Um arquivo a menos, mas o estilo só chega depois que o script executa, e a política de conteúdo precisa tolerar style-src inline.",
    "asset: o CSS vira assets/<ilha>.css e a section, block ou snippet que carrega a ilha emite {{ '<ilha>.css' | asset_url | stylesheet_tag }} antes da marcação. A folha é pedida antes da ilha renderizar, o navegador a mantém em cache separada do bundle e nada depende de style-src 'unsafe-inline'.",
    "Quais folhas um template liga é derivado dos bundles de ilha que ele já carrega — o mesmo fechamento transitivo que emite as tags <script>. Uma section que renderiza a ilha através de um snippet liga o CSS a partir desse snippet.",
    "Ilhas aninhadas empacotadas em um pai contribuem o CSS delas para o arquivo do pai. Uma regra compartilhada por duas ilhas é escrita nos dois arquivos, exatamente como o JavaScript compartilhado já é duplicado entre bundles.",
    "Remover o import de CSS, ou o componente, apaga o .css gerado pela limpeza normal do manifest. Uma ilha cujo bundle nenhum template carrega também não ganha tag de stylesheet — em qualquer estratégia, esse componente não aplica estilo nenhum.",
  ],
  islandCssDefault:
    "O padrão é inline-js porque ele mantém a saída byte a byte idêntica à das versões anteriores: atualizar o Liquidify não produz diff no tema nem exige migração. O asset está disponível como opt-in e é validado pela suíte, pelo cenário de browser da loja de exemplo nos dois modos de CSP e pelo Theme Check da Shopify nas duas estratégias. A troca do padrão está planejada para um alpha futuro, depois de validação em uma loja real, e nunca em um patch. O inline-js continua suportado em vez de depreciado: uma ilha minúscula cujo estilo tem algumas centenas de bytes é legitimamente mais barata dentro do bundle do que como requisição extra.",

  limits: "Limites de build",
  limitsText:
    "Os limites protegem o build de uma árvore de fontes patológica — um symlink circular, uma pasta de artefatos varrida por engano, um arquivo gerado de dezenas de megabytes. Eles não são orçamentos de performance: um projeto saudável nunca chega perto deles. Estourar um limite interrompe o build com um LiquidifyError: maxSourceBytes e os dois limites de grafo apontam o arquivo em que a contagem estourou, enquanto maxFiles é um erro de projeto e não nomeia arquivo nenhum.",
  limitsHeaders: ["Campo", "Tipo", "Padrão", "Efeito"],
  limitsRows: [
    ["maxFiles", "number", "10000", "Máximo de arquivos de fonte considerados em um build."],
    ["maxDependencies", "number", "50000", "Máximo de arestas registradas no grafo de imports."],
    ["maxSourceBytes", "number", "5242880", "Tamanho máximo, em bytes, de um único arquivo de fonte. O padrão é 5 MiB."],
    ["maxDependencyDepth", "number", "256", "Profundidade máxima de uma cadeia de imports a partir de uma fonte."],
  ],
  limitsNote:
    "Um override parcial é mesclado sobre os padrões: declarar só maxFiles mantém os outros três intactos. Cada valor precisa ser um inteiro seguro e positivo, e uma chave que não pertença a BuildLimits é rejeitada no carregamento do config, não no meio do build.",

  performance: "Modo, sourcemap e concorrência",
  performanceText:
    "Estas três chaves não mudam o Liquid gerado: elas mudam o JavaScript das ilhas e o tempo do build. Todas têm flag de CLI equivalente, então você pode mantê-las fora do arquivo e decidir por execução.",
  modeTitle: "mode e sourcemap",
  modeItems: [
    "mode: \"production\" (padrão) deixa a minificação do esbuild como está. mode: \"development\" desliga minify, minifySyntax, minifyWhitespace e minifyIdentifiers, tanto no bundle quanto no transpile de arquivo único.",
    "sourcemap: true emite sourcemap inline ('inline' no esbuild), não um arquivo .map ao lado. O bundle fica maior em troca de stack traces legíveis no navegador.",
    "Os dois entram no fingerprint do cache de build: alternar mode ou sourcemap invalida o cache e força um rebuild completo, em vez de misturar saídas minificadas e não minificadas.",
    "Use development com --watch durante o desenvolvimento e deixe production no caminho que publica o tema. Publicar um bundle não minificado é uma escolha válida, só não deve ser acidental.",
  ],
  concurrencyTitle: "concurrency",
  concurrencyItems: [
    "O padrão é min(8, os.availableParallelism()), com piso de 1 — o teto de 8 existe porque o gargalo vira I/O e processos do esbuild antes de virar CPU.",
    "O valor precisa ser um inteiro entre 1 e 64. Fora disso, o arquivo de config falha com ValidationError e a flag --concurrency falha antes de qualquer build começar.",
    "concurrency: 1 serializa a compilação. É a primeira coisa a tentar quando um erro aparece em arquivos diferentes a cada execução, porque remove a ordem variável dos relatórios.",
    "Em CI com vários jobs no mesmo runner, baixar o valor costuma render mais que subir: cada job já compete pelos mesmos núcleos.",
  ],

  programmatic: "Opções só programáticas",
  programmaticText:
    "Duas chaves de LiquidifyConfig não podem aparecer no arquivo de config — elas não estão em ALLOWED_KEYS, então o loader as rejeita como chave desconhecida. Elas existem para quem chama makeLiquidifyBuilder diretamente.",
  programmaticHeaders: ["Campo", "Tipo", "Padrão", "Efeito"],
  programmaticRows: [
    ["cwd", "string", "pasta do config", "Raiz do projeto usada para resolver componentsDir e output. O loader a preenche com a pasta do arquivo de config; no uso programático ela cai em process.cwd() quando omitida."],
    ["cache", "boolean", "true", "Cache de build persistente entre processos. Passe false para desligá-lo e recomputar o grafo de dependências e o registro de componentes do zero."],
  ],
  programmaticNote:
    "O cache também se desliga sozinho, sem você pedir, em dois casos: quando um fileSystem customizado é injetado no builder (a fonte da verdade deixa de ser o disco) e quando o build tem plugins registrados (um plugin pode observar arquivos que um build cacheado nunca recompila). Os dados ficam em node_modules/.cache/liquidify, ou no diretório temporário do sistema quando não há node_modules, chaveados por um fingerprint que inclui a versão da biblioteca, componentsDir, output, react, mode, sourcemap, force e limits. Trocar qualquer um deles usa outra entrada em vez de reaproveitar a antiga, e o diretório guarda no máximo 32 entradas, descartando a mais velha.",

  discovery: "Descoberta do config",
  discoveryText:
    "Sem --config, a CLI procura os seis nomes abaixo na pasta de execução, nesta ordem, e usa o primeiro que existir. Nenhuma busca sobe para diretórios acima.",
  discoveryItems: [
    "liquidify.config.json",
    ".liquidifyrc.json",
    ".liquidifyrc",
    "liquidx.config.json (legado)",
    ".liquidxrc.json (legado)",
    ".liquidxrc (legado)",
  ],
  discoveryNote:
    "Quando nenhum deles existe, o build roda com DEFAULT_CONFIG resolvido a partir do cwd — ou seja, src/components para liquidify, sem erro. Com --config, apenas o arquivo indicado é considerado, e um path inexistente falha com ValidationError em vez de cair no padrão. Em watch, todos os nomes candidatos são vigiados: criar um config onde não havia nenhum reinicia o build.",

  validation: "Validação estrita",
  validationItems: [
    "As nove chaves de ALLOWED_KEYS são as únicas aceitas. Uma chave desconhecida interrompe o carregamento com uma sugestão por distância de edição (\"did you mean?\") quando existe uma próxima.",
    "componentsDir e output precisam ser strings não vazias — depois da mescla com os padrões, então omitir as duas é válido e usar \"\" não é.",
    "react aceita apenas strictCsp (booleano) e islandCss (\"inline-js\" ou \"asset\"). Uma terceira chave é rejeitada nomeando react.<chave>.",
    "force e sourcemap precisam ser booleanos; mode precisa ser development ou production; concurrency precisa ser inteiro entre 1 e 64.",
    "limits precisa ser um objeto, e cada valor um inteiro seguro e positivo pertencente a BuildLimits.",
    "plugins precisa ser um array de strings. Um path (./plugin.js) é recusado: use um nome local resolvido em .plugins/ ou um nome de pacote npm.",
    "JSON inválido, arquivo ilegível e um valor que não seja objeto JSON falham identificando o arquivo, antes de qualquer arquivo de saída ser tocado.",
    "--config apontando para um arquivo inexistente falha com ValidationError; ele nunca cai silenciosamente no config descoberto.",
  ],

  paths: "Como escolher paths",
  pathItems: [
    "Use componentsDir relativo à pasta do config, não ao cwd de execução.",
    "Use output \".\" quando o próprio projeto já é um tema Shopify completo — é o que o tema gerado pelo init faz, com componentsDir em src/app.",
    "Use uma pasta separada como output apenas se for copiar ou empacotar o tema depois.",
    "Não coloque componentes dentro de output: isso mistura fonte com artefatos gerados e torna o watch ambíguo.",
  ],

  csp: "Sobre o strictCsp",
  cspText:
    "O padrão true existe para que o tema não dependa de script inline executável. Com ele ativo, um handler JSX escrito como texto não compila: o erro é LQ_CSP_INLINE_HANDLER, na fase transform, e a mensagem aponta as duas saídas suportadas.",
  cspItems: [
    "Passe uma função: onClick={() => addToCart(variant)}. É a forma normal e a que você deve usar por padrão.",
    "Para HTML gerado por Liquid, fora da ilha, registre um handler nomeado com registerLiquidifyAction(\"name\", handler) e marque o elemento com data-liquidify-on-click=\"name\".",
    "strictCsp: false troca o injetor por um que aceita texto de atributo, para código legado confiável. Só faça isso se você controla a política de conteúdo da loja e sabe como o runtime é carregado.",
  ],

  defaultsTitle: "Valores padrão da biblioteca",
  minimalTitle: "O menor config que funciona",
  fullTitle: "Todas as chaves aceitas, com os valores padrão",
  overrideTitle: "Sobrescrevendo pela CLI",
  overrideText:
    "Cada chave de execução tem uma flag equivalente. A flag vence o arquivo naquela execução e não o reescreve, então o config continua sendo o padrão do projeto e a flag vira o ajuste pontual.",
};

const EN: ConfigCopy = {
  title: "Compiler configuration",
  intro:
    "liquidify.config.json describes the boundary between the source you write and the Shopify root that receives compilation output, plus the parameters the build runs under. Only nine keys are accepted in the file; anything else stops the build with a suggested correction. Two keys on the LiquidifyConfig type exist for programmatic use only.",

  options: "Options",
  optionsText:
    "Every key accepted in the config file. The first two are required; the rest have a default applied by DEFAULT_CONFIG or by the build itself.",
  optionsHeaders: ["Field", "Type", "Default", "Effect"],
  optionsRows: [
    ["componentsDir", "string", "src/components", "Tree the scanner walks for TSX, JSX, TS, JS and their dependencies. Resolved from the config file's folder."],
    ["output", "string", "liquidify", "Theme root where sections, blocks, snippets and assets are written, alongside .liquidify-manifest.json."],
    ["react", "object", "{ strictCsp: true }", "React island options. Accepts only strictCsp and islandCss; any other key is rejected as an unknown react.<key>."],
    ["force", "boolean", "false", "Lets the generator replace existing output files it did not create."],
    ["plugins", "string[]", "[]", "Plugins resolved while loading the config, in the order built-in → local .plugins/ → npm package."],
    ["concurrency", "number", "min(8, cores)", "How many files compile at once. Integer between 1 and 64; outside that the build fails validation."],
    ["limits", "object", "see table below", "Safety ceilings for the dependency graph. Accepts the four BuildLimits keys, each a positive integer."],
    ["mode", "string", "production", "development or production. Controls esbuild minification when compiling scripts."],
    ["sourcemap", "boolean", "false", "When true, esbuild emits inline sourcemaps in the generated JavaScript."],
  ],
  optionsNote:
    "Paths always resolve from the folder holding the config file, never from the directory you invoked the CLI in. That keeps one config valid whether the build runs from the repository root or from inside the theme folder.",

  react: "React island options",
  reactText:
    "The react object is validated key by key. It is not deep-merged with your file: the loader applies the DEFAULT_CONFIG values and then overwrites them with what you declared.",
  reactHeaders: ["Field", "Values", "Default", "Effect"],
  reactRows: [
    ["react.strictCsp", "boolean", "true", "Selects the runtime's handler injector. With true, a JSX handler written as text becomes a compile error."],
    ["react.islandCss", "inline-js | asset", "inline-js", "Decides where CSS imported by a \"use react\" component ends up: inside the bundle, or in assets/<island>.css."],
  ],
  islandCssTitle: "inline-js and asset in practice",
  islandCssText:
    "Both strategies produce the same page; they differ in when the browser receives the CSS and how many files the theme ships.",
  islandCssItems: [
    "inline-js (default): the CSS is bundled into the island's JavaScript and applied at runtime through window.__react_css_inject__. One fewer file, but the styling only lands after the script executes, and the content policy has to tolerate inline style-src.",
    "asset: the CSS becomes assets/<island>.css and the section, block or snippet loading the island emits {{ '<island>.css' | asset_url | stylesheet_tag }} before the markup. The sheet is requested before the island renders, the browser caches it separately from the bundle, and nothing depends on style-src 'unsafe-inline'.",
    "Which sheets a template links is derived from the island bundles it already loads — the same transitive closure that emits the <script> tags. A section rendering the island through a snippet links the CSS from that snippet.",
    "Nested islands bundled into a parent contribute their CSS to the parent's file. A rule shared by two islands is written into both files, exactly as shared JavaScript is already duplicated between bundles.",
    "Removing the CSS import, or the component, deletes the generated .css through ordinary manifest cleanup. An island whose bundle no template loads gets no stylesheet tag either — under either strategy such a component applies no styling at all.",
  ],
  islandCssDefault:
    "The default is inline-js because it keeps output byte-for-byte identical to earlier versions: upgrading Liquidify produces no theme diff and needs no migration. asset ships as opt-in and is validated by the ordinary suite, by the example store's browser scenario in both CSP modes, and by Shopify Theme Check under both strategies. Switching the default is planned for a future alpha, after validation on a real store, and never in a patch. inline-js stays supported rather than deprecated: a tiny island whose stylesheet is a few hundred bytes is legitimately cheaper inside the bundle than as an extra request.",

  limits: "Build limits",
  limitsText:
    "Limits protect the build from a pathological source tree — a circular symlink, a build-artifact folder scanned by mistake, a generated file tens of megabytes long. They are not performance budgets: a healthy project never approaches them. Exceeding one stops the build with a LiquidifyError: maxSourceBytes and the two graph limits point at the file where the count overflowed, while maxFiles is a project-level error and names no file.",
  limitsHeaders: ["Field", "Type", "Default", "Effect"],
  limitsRows: [
    ["maxFiles", "number", "10000", "Maximum source files considered in one build."],
    ["maxDependencies", "number", "50000", "Maximum edges recorded in the import graph."],
    ["maxSourceBytes", "number", "5242880", "Maximum size, in bytes, of a single source file. The default is 5 MiB."],
    ["maxDependencyDepth", "number", "256", "Maximum depth of an import chain from one source."],
  ],
  limitsNote:
    "A partial override merges over the defaults: declaring only maxFiles leaves the other three intact. Each value must be a positive safe integer, and a key that does not belong to BuildLimits is rejected while loading the config, not midway through a build.",

  performance: "Mode, sourcemap, and concurrency",
  performanceText:
    "These three keys do not change the generated Liquid: they change island JavaScript and build time. Each has an equivalent CLI flag, so you can keep them out of the file and decide per run.",
  modeTitle: "mode and sourcemap",
  modeItems: [
    "mode: \"production\" (default) leaves esbuild minification as-is. mode: \"development\" turns off minify, minifySyntax, minifyWhitespace and minifyIdentifiers, both when bundling and when transpiling a single file.",
    "sourcemap: true emits an inline sourcemap ('inline' in esbuild), not a sibling .map file. The bundle grows in exchange for readable browser stack traces.",
    "Both feed the build-cache fingerprint: flipping mode or sourcemap invalidates the cache and forces a full rebuild, rather than mixing minified and unminified outputs.",
    "Use development with --watch while developing and leave production on the path that publishes the theme. Shipping an unminified bundle is a valid choice, it just should not be an accidental one.",
  ],
  concurrencyTitle: "concurrency",
  concurrencyItems: [
    "The default is min(8, os.availableParallelism()) with a floor of 1 — the ceiling of 8 exists because the bottleneck becomes I/O and esbuild processes before it becomes CPU.",
    "The value must be an integer between 1 and 64. Outside that, the config file fails with ValidationError and the --concurrency flag fails before any build starts.",
    "concurrency: 1 serialises compilation. It is the first thing to try when an error appears in different files on each run, because it removes the varying order from the reports.",
    "In CI with several jobs on one runner, lowering the value usually pays off more than raising it: each job already competes for the same cores.",
  ],

  programmatic: "Programmatic-only options",
  programmaticText:
    "Two LiquidifyConfig keys cannot appear in the config file — they are not in ALLOWED_KEYS, so the loader rejects them as unknown keys. They exist for callers of makeLiquidifyBuilder.",
  programmaticHeaders: ["Field", "Type", "Default", "Effect"],
  programmaticRows: [
    ["cwd", "string", "config folder", "Project root used to resolve componentsDir and output. The loader fills it with the config file's folder; programmatically it falls back to process.cwd() when omitted."],
    ["cache", "boolean", "true", "Persistent build cache across processes. Pass false to disable it and recompute the dependency graph and component registry from scratch."],
  ],
  programmaticNote:
    "The cache also disables itself, without being asked, in two cases: when a custom fileSystem is injected into the builder (disk stops being the source of truth), and when the build has registered plugins (a plugin may observe files a cached build never recompiles). Data lives in node_modules/.cache/liquidify, or the system temporary directory when there is no node_modules, keyed by a fingerprint covering the library version, componentsDir, output, react, mode, sourcemap, force and limits. Changing any of them uses a different entry instead of reusing the old one, and the directory keeps at most 32 entries, evicting the oldest.",

  discovery: "Config discovery",
  discoveryText:
    "Without --config, the CLI looks for the six filenames below in the working directory, in this order, and uses the first that exists. No lookup walks up to parent directories.",
  discoveryItems: [
    "liquidify.config.json",
    ".liquidifyrc.json",
    ".liquidifyrc",
    "liquidx.config.json (legacy)",
    ".liquidxrc.json (legacy)",
    ".liquidxrc (legacy)",
  ],
  discoveryNote:
    "When none exists, the build runs with DEFAULT_CONFIG resolved from the cwd — that is, src/components into liquidify, with no error. With --config only the named file is considered, and a missing path fails with ValidationError instead of falling back to the default. In watch mode every candidate filename is watched: creating a config where there was none restarts the build.",

  validation: "Strict validation",
  validationItems: [
    "The nine ALLOWED_KEYS entries are the only accepted keys. An unknown key stops loading with an edit-distance suggestion (\"did you mean?\") when a close one exists.",
    "componentsDir and output must be non-empty strings — checked after merging with the defaults, so omitting both is valid and using \"\" is not.",
    "react accepts only strictCsp (boolean) and islandCss (\"inline-js\" or \"asset\"). A third key is rejected by naming react.<key>.",
    "force and sourcemap must be booleans; mode must be development or production; concurrency must be an integer between 1 and 64.",
    "limits must be an object, and every value a positive safe integer belonging to BuildLimits.",
    "plugins must be an array of strings. A path (./plugin.js) is refused: use a local name resolved in .plugins/ or an npm package name.",
    "Invalid JSON, an unreadable file, and a value that is not a JSON object all fail naming the file, before any output file is touched.",
    "--config pointing at a missing file fails with ValidationError; it never silently falls back to the discovered config.",
  ],

  paths: "Choosing paths",
  pathItems: [
    "Use componentsDir relative to the config file folder, not the execution cwd.",
    "Use output \".\" when the project itself is already a complete Shopify theme — that is what the theme generated by init does, with componentsDir at src/app.",
    "Use a separate output folder only when you copy or package the theme afterward.",
    "Do not put components inside output: that mixes source with generated artifacts and makes watch ambiguous.",
  ],

  csp: "About strictCsp",
  cspText:
    "The true default exists so the theme does not depend on executable inline script. With it enabled, a JSX handler written as text does not compile: the error is LQ_CSP_INLINE_HANDLER, in the transform phase, and the message names both supported ways out.",
  cspItems: [
    "Pass a function: onClick={() => addToCart(variant)}. This is the normal form and the one to use by default.",
    "For Liquid-generated HTML outside the island, register a named handler with registerLiquidifyAction(\"name\", handler) and mark the element with data-liquidify-on-click=\"name\".",
    "strictCsp: false swaps in an injector that accepts attribute text, for trusted legacy code. Only do that if you control the store's content policy and know how the runtime is loaded.",
  ],

  defaultsTitle: "Library defaults",
  minimalTitle: "The smallest config that works",
  fullTitle: "Every accepted key, at its default value",
  overrideTitle: "Overriding from the CLI",
  overrideText:
    "Every run-time key has an equivalent flag. The flag wins over the file for that run and does not rewrite it, so the config stays the project default and the flag becomes the one-off adjustment.",
};

export const CONFIG_COPY: Record<Locale, ConfigCopy> = { "pt-BR": PT, en: EN };

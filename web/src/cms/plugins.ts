import type { Locale } from "#web/i18n.tsx";

export const PLUGIN_INTERFACE = `// lib/core/protocols/plugin.ts
export interface LiquidifyPlugin {
  name: string
  setup(ctx: PluginContext): void
}

export interface PluginContext {
  readonly logger: Logger
  onBuildEnd(callback: (stats: PluginStats) => void | Promise<void>): void
  onBuildStart(callback: () => void | Promise<void>): void
  onBuildError(callback: (error: unknown) => void | Promise<void>): void
  onGenerate(callback: (component: ParsedComponent, filename?: string) => void | Promise<void>): void
  onDispose(callback: () => void | Promise<void>): void
}

export interface PluginStats {
  total: number
  tsx: number
  jsx: number
  ts: number
  js: number
  byDirective: Record<string, number>
}`;

export const PLUGIN_EXAMPLE = `// .plugins/my-plugin.ts
import type { LiquidifyPlugin } from 'liquidify'

export const myPlugin: LiquidifyPlugin = {
  name: 'my-plugin',
  setup(ctx) {
    ctx.onBuildEnd((stats) => {
      ctx.logger.info(\`Build complete: \${stats.total} files processed\`)
      ctx.logger.info(\`Directives: \${JSON.stringify(stats.byDirective)}\`)
    })
  },
}`;

export const PLUGIN_CONFIG = `// liquidify.config.json
{
  "componentsDir": "src/app",
  "output": ".",
  "plugins": ["tsx-stats", "my-plugin"]
}`;

export const PLUGIN_BUILTIN = `// tsx-stats: built-in plugin
import type { LiquidifyPlugin, PluginStats } from 'liquidify'

export const tsxStatsPlugin: LiquidifyPlugin = {
  name: 'tsx-stats',
  setup(context) {
    context.onBuildEnd((stats: PluginStats) => {
      context.logger.info('\\n📊 TSX Statistics:')
      context.logger.info(\`   Total files: \${stats.total}\`)
      context.logger.info(\`   .tsx: \${stats.tsx}  .jsx: \${stats.jsx}  .ts: \${stats.ts}  .js: \${stats.js}\`)
      const directives = Object.entries(stats.byDirective)
      if (directives.length > 0) {
        context.logger.info('   Directives:')
        for (const [name, count] of directives) context.logger.info(\`     \${name}: \${count}\`)
      }
    })
  },
}`;

export const PLUGIN_PROGRAMMATIC = `// tsxStatsPlugin é exportado pela raiz do pacote, não por um subpath.
import { makeLiquidifyBuilder, tsxStatsPlugin, type LiquidifyPlugin } from 'liquidify'

// No uso programático, plugins são objetos, não nomes:
// nada passa pelo resolvedor de .plugins/ nem pelo require de npm.
const builder = makeLiquidifyBuilder({
  componentsDir: 'src/app',
  output: '.',
  plugins: [tsxStatsPlugin, myPlugin satisfies LiquidifyPlugin],
})

await builder.build()
await builder.dispose() // dispara os callbacks de onDispose`;

export const PLUGIN_HOOKS = `// .plugins/build-report.ts
import type { LiquidifyPlugin } from 'liquidify'
import { writeFile } from 'node:fs/promises'

export const buildReport: LiquidifyPlugin = {
  name: 'build-report',
  setup(context) {
    let startedAt = 0
    const emitted: string[] = []

    context.onBuildStart(() => {
      startedAt = Date.now()
      emitted.length = 0
    })

    // Um callback por componente recompilado, antes da validação e da escrita.
    context.onGenerate((component, filename) => {
      emitted.push(\`\${component.type ?? 'snippets'}/\${component.name} <- \${filename ?? '<input>'}\`)
    })

    // As estatísticas só são coletadas porque este hook existe.
    context.onBuildEnd(async (stats) => {
      await writeFile(
        'build-report.json',
        JSON.stringify({ durationMs: Date.now() - startedAt, stats, emitted }, null, 2),
      )
    })

    context.onBuildError((error) => {
      context.logger.error('build-report: build failed', error)
    })

    // Chamado uma vez, em builder.dispose(), na ordem inversa do registro.
    context.onDispose(() => {
      context.logger.info(\`build-report: \${emitted.length} outputs no último build\`)
    })
  },
}`;

export const PLUGIN_PARSED_COMPONENT = `// lib/core/entities/parsed-component.ts — o que onGenerate recebe
export interface ParsedComponent {
  name: string
  html: string
  script: string
  liquidAssignments: string[]
  type?: 'sections' | 'blocks' | 'snippets'
  hasScript: boolean
  schema: Record<string, unknown>
  blocksSchema: { type: string }[]
  scriptAssets?: string[]
  mode?: ComponentMode
  css?: string
  cssAsset?: string
  cssAssets?: string[]
  globalCss?: string
  hasUncoveredJs?: boolean
  hasJsLogic?: boolean
  hasImplicitReturn?: boolean
}`;

export type PluginCopy = {
  title: string;
  intro: string;
  interface: string;
  interfaceText: string;
  hooks: string;
  hooksText: string;
  hooksHeaders: string[];
  hooksRows: string[][];
  hooksNote: string;
  order: string;
  orderText: string;
  orderItems: string[];
  generate: string;
  generateText: string;
  generateItems: string[];
  resolution: string;
  resolutionText: string;
  resolutionItems: string[];
  errors: string;
  errorsText: string;
  errorsItems: string[];
  builtin: string;
  builtinText: string;
  custom: string;
  customText: string;
  config: string;
  configText: string;
  programmatic: string;
  programmaticText: string;
  stats: string;
  statsText: string;
  statsHeaders: string[];
  statsRows: string[][];
  useCases: string;
  useItems: string[];
  limitations: string;
  limitItems: string[];
};

export const PLUGIN_COPY: Record<Locale, PluginCopy> = {
  "pt-BR": {
    title: "Plugins",
    intro:
      "Um plugin observa o build de fora: ele recebe os cinco momentos do ciclo, um logger que escreve no mesmo relatório da CLI e, se pedir, as estatísticas do que foi compilado. Plugins são resolvidos no carregamento do config, antes de qualquer arquivo ser lido, e o build inteiro falha se um deles não puder ser carregado.",
    interface: "Interface LiquidifyPlugin",
    interfaceText:
      "Um plugin é um objeto com name e setup. O setup roda uma única vez, no registro, e seu único trabalho é assinar os hooks do contexto — ele não é chamado de novo a cada build. O logger do contexto é o mesmo logger do build, então o que você escreve nele respeita --quiet e --json em vez de sujar a saída.",
    hooks: "Os cinco hooks",
    hooksText:
      "Todo callback pode ser assíncrono e é aguardado. Eles rodam em série, na ordem de registro, e um callback lento atrasa o build de verdade — o Liquidify não os executa em paralelo nem impõe timeout.",
    hooksHeaders: ["Hook", "Payload", "Quando dispara"],
    hooksRows: [
      ["onBuildStart", "—", "No começo de cada build, depois da limpeza dos diagnósticos e antes da descoberta de arquivos. Medido como a fase plugins:start."],
      ["onGenerate", "ParsedComponent, filename?", "Uma vez por componente recompilado, depois do parse e antes da validação e da escrita. Não dispara para arquivos que o build pulou."],
      ["onBuildEnd", "PluginStats", "Depois que tudo compilou e foi publicado. Medido como a fase plugins:end, e só executado se algum plugin tiver assinado este hook."],
      ["onBuildError", "unknown", "Quando o build lança, antes do erro ser propagado para quem chamou. O erro recebido ainda não passou pela anotação de fase."],
      ["onDispose", "—", "Uma vez, em builder.dispose(), nunca por build. Os callbacks rodam na ordem inversa do registro."],
    ],
    hooksNote:
      "As estatísticas são calculadas sob demanda: o PluginRunner expõe needsStatistics e o builder só paga o custo de montar o PluginStats quando existe ao menos um onBuildEnd assinado. Um plugin que usa apenas onGenerate não força esse trabalho.",
    order: "Ordem dentro de um build",
    orderText:
      "Um build acontece sempre nesta sequência. As fases entre plugins:start e plugins:end aparecem com o tempo de cada uma em liquidify --profile.",
    orderItems: [
      "plugins:start — todos os callbacks de onBuildStart, em série.",
      "discovery, dependencies, registry, prepare, runtime — descoberta, grafo de imports, registro de ilhas, manifest e runtime compartilhado. Nenhum hook de plugin roda aqui.",
      "compile — leitura, parse, validação e bundling dos arquivos recompilados. onGenerate dispara aqui, uma vez por componente, dentro da concorrência configurada.",
      "publish — a transação de saída é publicada no disco.",
      "plugins:end — os callbacks de onBuildEnd, com as estatísticas do build que acabou.",
      "Em qualquer ponto, uma exceção desvia para onBuildError e o build é abortado: plugins:end não roda.",
    ],
    generate: "onGenerate e o ParsedComponent",
    generateText:
      "onGenerate é o único hook que vê componente por componente. Ele recebe o resultado do parse e o caminho da fonte, antes de a validação de schema rodar e antes de qualquer byte ser escrito.",
    generateItems: [
      "Ele dispara apenas para os arquivos que este build recompilou. Em watch incremental, um componente inalterado não gera chamada — use onBuildEnd quando precisar do retrato do projeto inteiro.",
      "Ele roda antes da validação, então um componente que vai falhar a validação de schema ainda passa por aqui. Não trate a chamada como garantia de que o arquivo será escrito.",
      "O objeto é entregue por referência, não é uma cópia congelada. Mutá-lo não é contrato suportado: o gerador lê o mesmo objeto logo em seguida, e nada garante quais campos continuam sendo respeitados entre versões.",
      "component.type distingue sections, blocks e snippets; component.mode traz a diretiva resolvida. Os dois são opcionais — um arquivo que só exporta script não tem nenhum dos dois.",
      "filename é opcional porque a mesma pipeline compila fonte avulsa sem path. Em um build de projeto ele está sempre presente.",
    ],
    resolution: "Como um nome vira plugin",
    resolutionText:
      "No arquivo de config, plugins é um array de nomes, nunca de paths. Cada nome é resolvido no carregamento do config, na ordem abaixo, e o primeiro acerto vence.",
    resolutionItems: [
      "tsx-stats é reconhecido como built-in e resolve direto para o plugin embutido, sem tocar o disco.",
      "Um nome simples é procurado em .plugins/, ao lado do arquivo de config: .plugins/<nome>.{js,cjs,ts,tsx} e depois .plugins/<nome>/index.{js,cjs,ts,tsx}.",
      "Não encontrando localmente, o nome é resolvido como pacote npm a partir da pasta do config.",
      "Arquivos .ts e .tsx locais são transpilados pelo esbuild e avaliados em um vm.Script com um require próprio, então um plugin em TypeScript funciona sem build separado.",
      "O plugin resolvido precisa expor name (string não vazia) e setup (função), seja no export default ou no próprio módulo.",
      "O caminho resolvido tem de ficar dentro de .plugins/, e a pasta não pode ser um symlink — as duas checagens usam realpath, para que um link não leve a execução para fora da árvore do projeto.",
      "Um path (./plugin.js), um nome fora do formato aceito e os nomes __proto__ e constructor são recusados antes de qualquer resolução.",
      "No uso programático não há resolução nenhuma: você passa objetos LiquidifyPlugin direto, e nem .plugins/ nem npm entram na história.",
    ],
    errors: "Erros e --no-plugins",
    errorsText:
      "Falhar em um plugin falha o build. Isso é deliberado: um plugin que existe para validar ou publicar algo não pode ser silenciosamente ignorado.",
    errorsItems: [
      "Um nome que não resolve, um módulo que lança ao ser carregado ou um export sem name/setup viram ValidationError apontando o arquivo de config — antes de qualquer arquivo de fonte ser lido.",
      "Uma exceção dentro de onBuildStart, onGenerate ou onBuildEnd é tratada como falha de build: onBuildError é chamado e o erro é propagado com a fase anotada.",
      "Uma exceção dentro de onBuildError é apenas logada, não substitui o erro original — senão a falha real se perderia.",
      "Uma exceção dentro de onDispose é acumulada e relançada ao final do dispose, depois de todos os outros callbacks terem rodado.",
      "Registrar um plugin depois de dispose() lança: o runner é de uso único.",
      "--no-plugins carrega o config sem resolver a lista. Use-o para separar \"o compilador quebrou\" de \"meu plugin quebrou\", e em CI quando o passo só precisa do Liquid gerado.",
    ],
    builtin: "Plugin built-in: tsx-stats",
    builtinText: "O plugin tsx-stats já vem com o Liquidify. Ative-o no config para ver estatísticas de compilação no terminal.",
    custom: "Criando um plugin local",
    customText: "Crie uma pasta .plugins/ ao lado do config. Cada arquivo .js, .cjs, .ts ou .tsx exporta um plugin válido.",
    config: "Ativando plugins",
    configText: "Liste os plugins no array plugins do config. Eles são resolvidos nesta ordem: built-in → local (.plugins/) → npm.",
    programmatic: "Uso programático",
    programmaticText:
      "makeLiquidifyBuilder recebe objetos de plugin em vez de nomes. tsxStatsPlugin é exportado pela raiz do pacote liquidify — não existe subpath liquidify/plugins/*.",
    stats: "PluginStats",
    statsText:
      "O retrato que onBuildEnd recebe cobre os arquivos que o build considerou, não só os que ele recompilou. Em um rebuild de watch onde um único arquivo mudou, total continua sendo o total do projeto.",
    statsHeaders: ["Campo", "Tipo", "Descrição"],
    statsRows: [
      ["total", "number", "Arquivos de fonte considerados no build, recompilados ou não."],
      ["tsx", "number", "Quantos desses arquivos têm extensão .tsx."],
      ["jsx", "number", "Quantos têm extensão .jsx."],
      ["ts", "number", "Quantos têm extensão .ts."],
      ["js", "number", "Quantos têm extensão .js."],
      ["byDirective", "Record<string, number>", "Contagem por diretiva detectada: use react, use dom, use snippets, use sections, none para arquivo sem diretiva, e a combinação unida por vírgula quando o arquivo declara mais de uma."],
    ],
    useCases: "Casos de uso",
    useItems: [
      "Gerar um relatório de build com métricas próprias, a partir de onBuildEnd",
      "Enviar estatísticas para um serviço de monitoramento ao final de cada build",
      "Falhar o build em CI quando uma diretiva proibida aparece, lançando dentro de onGenerate",
      "Gerar documentação ou um inventário de componentes a partir dos ParsedComponent",
      "Medir quanto do projeto é recompilado por rebuild, cruzando onGenerate com onBuildEnd",
    ],
    limitations: "Limites",
    limitItems: [
      "Plugins observam o build; eles não transformam a saída. Nenhum hook tem retorno que o gerador consuma.",
      "Em watch, os hooks rodam a cada rebuild, não só no primeiro build — e onGenerate só vê os componentes daquele rebuild.",
      "Plugins registrados desligam o cache de build persistente: um build cacheado poderia pular arquivos que o plugin precisa observar.",
      "Não há ordenação entre plugins além da ordem do array, nem API para um plugin depender de outro.",
      "Os callbacks rodam no mesmo processo do build, sem sandbox: um plugin tem todo o acesso que a CLI tem.",
    ],
  },
  en: {
    title: "Plugins",
    intro:
      "A plugin observes the build from outside: it receives the five moments of the cycle, a logger that writes into the same report as the CLI, and, if it asks, statistics about what was compiled. Plugins are resolved while the config loads, before any file is read, and the whole build fails if one of them cannot be loaded.",
    interface: "LiquidifyPlugin interface",
    interfaceText:
      "A plugin is an object with name and setup. setup runs exactly once, at registration, and its only job is to subscribe to the context's hooks — it is not called again per build. The context logger is the build's own logger, so whatever you write through it respects --quiet and --json instead of polluting the output.",
    hooks: "The five hooks",
    hooksText:
      "Every callback may be async and is awaited. They run in series, in registration order, and a slow callback genuinely delays the build — Liquidify neither runs them in parallel nor imposes a timeout.",
    hooksHeaders: ["Hook", "Payload", "When it fires"],
    hooksRows: [
      ["onBuildStart", "—", "At the start of each build, after diagnostics are cleared and before file discovery. Measured as the plugins:start phase."],
      ["onGenerate", "ParsedComponent, filename?", "Once per rebuilt component, after parsing and before validation and writing. It does not fire for files the build skipped."],
      ["onBuildEnd", "PluginStats", "After everything compiled and was published. Measured as the plugins:end phase, and only executed when some plugin subscribed to this hook."],
      ["onBuildError", "unknown", "When the build throws, before the error propagates to the caller. The error you receive has not yet been annotated with its phase."],
      ["onDispose", "—", "Once, at builder.dispose(), never per build. Callbacks run in reverse registration order."],
    ],
    hooksNote:
      "Statistics are computed on demand: the PluginRunner exposes needsStatistics, and the builder only pays the cost of assembling PluginStats when at least one onBuildEnd is subscribed. A plugin that uses only onGenerate does not force that work.",
    order: "Order within one build",
    orderText:
      "A build always happens in this sequence. The phases between plugins:start and plugins:end appear with per-phase timings under liquidify --profile.",
    orderItems: [
      "plugins:start — every onBuildStart callback, in series.",
      "discovery, dependencies, registry, prepare, runtime — file discovery, import graph, island registry, manifest and shared runtime. No plugin hook runs here.",
      "compile — reading, parsing, validating and bundling the rebuilt files. onGenerate fires here, once per component, inside the configured concurrency.",
      "publish — the output transaction is published to disk.",
      "plugins:end — the onBuildEnd callbacks, with the statistics of the build that just finished.",
      "At any point, an exception diverts to onBuildError and the build aborts: plugins:end does not run.",
    ],
    generate: "onGenerate and the ParsedComponent",
    generateText:
      "onGenerate is the only hook that sees one component at a time. It receives the parse result and the source path, before schema validation runs and before any byte is written.",
    generateItems: [
      "It fires only for the files this build rebuilt. During incremental watch, an unchanged component produces no call — use onBuildEnd when you need a picture of the whole project.",
      "It runs before validation, so a component that is about to fail schema validation still passes through here. Do not treat the call as a guarantee that the file will be written.",
      "The object is handed over by reference, not as a frozen copy. Mutating it is not a supported contract: the generator reads the same object right afterwards, and nothing guarantees which fields keep being honoured across versions.",
      "component.type distinguishes sections, blocks and snippets; component.mode carries the resolved directive. Both are optional — a file that only exports a script has neither.",
      "filename is optional because the same pipeline compiles standalone source with no path. In a project build it is always present.",
    ],
    resolution: "How a name becomes a plugin",
    resolutionText:
      "In the config file, plugins is an array of names, never of paths. Each name is resolved while the config loads, in the order below, and the first hit wins.",
    resolutionItems: [
      "tsx-stats is recognised as built-in and resolves straight to the bundled plugin, without touching disk.",
      "A plain name is looked up in .plugins/, next to the config file: .plugins/<name>.{js,cjs,ts,tsx} and then .plugins/<name>/index.{js,cjs,ts,tsx}.",
      "If nothing is found locally, the name is resolved as an npm package from the config file's folder.",
      "Local .ts and .tsx files are transpiled by esbuild and evaluated in a vm.Script with their own require, so a TypeScript plugin works without a separate build.",
      "The resolved plugin must expose name (a non-empty string) and setup (a function), either as a default export or on the module itself.",
      "The resolved path must stay inside .plugins/, and that folder cannot be a symlink — both checks use realpath, so a link cannot take execution outside the project tree.",
      "A path (./plugin.js), a name outside the accepted shape, and the names __proto__ and constructor are refused before any resolution happens.",
      "Programmatic use involves no resolution at all: you pass LiquidifyPlugin objects directly, and neither .plugins/ nor npm is involved.",
    ],
    errors: "Errors and --no-plugins",
    errorsText:
      "Failing in a plugin fails the build. That is deliberate: a plugin that exists to validate or publish something cannot be silently skipped.",
    errorsItems: [
      "A name that does not resolve, a module that throws while loading, or an export missing name/setup become a ValidationError naming the config file — before any source file is read.",
      "An exception inside onBuildStart, onGenerate or onBuildEnd is treated as a build failure: onBuildError is called and the error propagates with its phase annotated.",
      "An exception inside onBuildError is only logged, it does not replace the original error — otherwise the real failure would be lost.",
      "An exception inside onDispose is collected and rethrown at the end of dispose, after every other callback has run.",
      "Registering a plugin after dispose() throws: the runner is single-use.",
      "--no-plugins loads the config without resolving the list. Use it to separate \"the compiler broke\" from \"my plugin broke\", and in CI when the step only needs the generated Liquid.",
    ],
    builtin: "Built-in plugin: tsx-stats",
    builtinText: "The tsx-stats plugin comes with Liquidify. Enable it in the config to see compilation statistics in the terminal.",
    custom: "Creating a local plugin",
    customText: "Create a .plugins/ folder next to the config. Each .js, .cjs, .ts or .tsx file exports a valid plugin.",
    config: "Enabling plugins",
    configText: "List plugins in the config plugins array. They resolve in this order: built-in → local (.plugins/) → npm.",
    programmatic: "Programmatic usage",
    programmaticText:
      "makeLiquidifyBuilder takes plugin objects instead of names. tsxStatsPlugin is exported from the liquidify package root — there is no liquidify/plugins/* subpath.",
    stats: "PluginStats",
    statsText:
      "The snapshot onBuildEnd receives covers the files the build considered, not only the ones it recompiled. In a watch rebuild where a single file changed, total is still the project total.",
    statsHeaders: ["Field", "Type", "Description"],
    statsRows: [
      ["total", "number", "Source files considered in the build, rebuilt or not."],
      ["tsx", "number", "How many of those files have the .tsx extension."],
      ["jsx", "number", "How many have the .jsx extension."],
      ["ts", "number", "How many have the .ts extension."],
      ["js", "number", "How many have the .js extension."],
      ["byDirective", "Record<string, number>", "Count per detected directive: use react, use dom, use snippets, use sections, none for a file with no directive, and the comma-joined combination when a file declares more than one."],
    ],
    useCases: "Use cases",
    useItems: [
      "Generate a build report with your own metrics, from onBuildEnd",
      "Send statistics to a monitoring service at the end of each build",
      "Fail the build in CI when a forbidden directive appears, by throwing inside onGenerate",
      "Generate documentation or a component inventory from the ParsedComponent objects",
      "Measure how much of the project is recompiled per rebuild, by crossing onGenerate with onBuildEnd",
    ],
    limitations: "Limitations",
    limitItems: [
      "Plugins observe the build; they do not transform output. No hook has a return value the generator consumes.",
      "In watch mode the hooks run on every rebuild, not only the first build — and onGenerate only sees that rebuild's components.",
      "Registered plugins disable the persistent build cache: a cached build could skip files the plugin needs to observe.",
      "There is no ordering between plugins beyond the array order, and no API for one plugin to depend on another.",
      "Callbacks run in the build's own process, without a sandbox: a plugin has all the access the CLI has.",
    ],
  },
};

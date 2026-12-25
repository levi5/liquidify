import type { Locale } from "#web/i18n.tsx";

export const ERROR_CLASSES = `// lib/core/errors/liquidify-error.ts
export class LiquidifyError extends Error {
  code: DiagnosticCode
  phase?: DiagnosticPhase
  hint?: string
  cause?: unknown

  constructor(
    public readonly message: string,
    public readonly filePath?: string,
    public readonly location?: { line: number; column: number },
    context: DiagnosticContext = {},
  ) {
    super(message)
    this.name = 'LiquidifyError'
    this.code = context.code ?? 'LQ_BUILD_FAILED'
    this.phase = context.phase
    this.hint = context.hint
  }
}

// lib/core/errors/validation-error.ts
export class ValidationError extends LiquidifyError {
  constructor(message: string, filePath?: string, location?: { line: number; column: number }, context: DiagnosticContext = {}) {
    super(message, filePath, location, { code: 'LQ_VALIDATION_FAILED', phase: 'validation', ...context })
    this.name = 'ValidationError'
  }
}`;

export const DIAGNOSTIC_TYPE = `// lib/core/entities/diagnostic.ts
export type DiagnosticCode =
  | 'LQ_BUILD_FAILED'
  | 'LQ_BUILD_WARNING'
  | 'LQ_VALIDATION_FAILED'
  | 'LQ_SYNTAX_ERROR'
  | 'LQ_INVALID_CONFIG'
  | 'LQ_UNSUPPORTED_EXPRESSION'
  | 'LQ_CSP_INLINE_HANDLER'
  | 'LQ_MULTIPLE_ERRORS'
  | 'LQ_ABORTED'

export type DiagnosticPhase =
  | 'build'
  | 'configuration'
  | 'discovery'
  | 'dependencies'
  | 'registry'
  | 'prepare'
  | 'runtime'
  | 'compile'
  | 'publish'
  | 'plugins:start'
  | 'plugins:end'
  | 'parse'
  | 'transform'
  | 'validation'

export interface DiagnosticContext {
  code?: DiagnosticCode
  phase?: DiagnosticPhase
  hint?: string
}

export interface Diagnostic extends DiagnosticContext {
  severity: 'error' | 'warning'
  message: string
  filePath?: string
  location?: { line: number; column: number }
  codeFrame?: string
  related?: Diagnostic[]
}`;

export const DIAGNOSTIC_CONSUME = `import { makeLiquidifyBuilder, LiquidifyError, AggregateValidationError } from 'liquidify'

const builder = makeLiquidifyBuilder({ componentsDir: 'src/app', output: '.' })

try {
  const result = await builder.build()

  // result.diagnostics holds warnings only: every error is thrown, not collected.
  for (const warning of result.diagnostics) {
    console.warn(warning.code, warning.phase, warning.message)
    // => LQ_BUILD_WARNING build <message>
  }
} catch (error) {
  // An aggregate error carries each individual failure in .errors,
  // so you never have to parse the summary message.
  if (error instanceof AggregateValidationError) {
    for (const entry of error.errors) {
      console.error(entry.filePath, entry.location, entry.message)
    }
  } else if (error instanceof LiquidifyError) {
    console.error(error.code, error.phase, error.filePath, error.location)
    console.error(error.hint ?? 'no specific hint')
    console.error(error.cause) // present when the origin was a third-party error
  }
}`;

export const NAMING = `export function pascalToKebab(str = '') {
  return _pipe(
    str,
    (value) => value.replace(/([a-z0-9])([A-Z])/g, '$1-$2'),
    (value) => value.toLowerCase(),
  )
}

const SAFE_FILE_NAME = /^[a-z0-9][a-z0-9-_]*$/`;

export const SAFE_FILE_NAME = /^[a-z0-9][a-z0-9-_]*$/;

export const LIMITS = `MAX_CSS_BYTES        = 1024 * 1024   // 1 MiB
MANIFEST_VERSION     = 1
Transpile cache      = 1000 entries, FIFO eviction
Watch debounce       = 200 ms
Lazy-hydration root  = '200px'
Detached-node unmount = 100 ms`;

export const RESERVED = `export const OUTPUT_RESERVED = new Set([
  'assets/react-runtime.js',
  'snippets/script-global.liquid',
])

export const COMPONENT_TYPES = new Set(['sections', 'blocks', 'snippets'])`;

export const RUNTIME_MESSAGES = `[Liquidify] An action requires a name and a function.
[Liquidify] Unsupported action event: <eventName>
[Liquidify] Action is not registered. Call registerLiquidifyAction before interaction: <name>
[Liquidify] Invalid JSON in <attribute>. Generate JSON with the Liquid json filter and escape attribute values.
[Liquidify] Failed to register <Component>. Check the component export and runtime load order.
[Liquidify] Root unmount failed. Check effect cleanup functions.
[Liquidify] Load react-runtime.js before component scripts.`;

export const ERROR_COLLECTOR = `// lib/core/errors/error-collector.ts
export interface CollectedError extends DiagnosticContext {
  message: string
  filePath?: string
  location?: { line: number; column: number }
}

export class AggregateValidationError extends ValidationError {
  public readonly errors: readonly CollectedError[]

  constructor(errors: readonly CollectedError[]) {
    const detail = errors
      .map((error, index) => {
        const where = \`\${error.filePath ?? '<input>'}\${error.location ? \`:\${error.location.line}:\${error.location.column}\` : ''}\`
        return \`  \${index + 1}. \${where}: \${error.message}\`
      })
      .join('\\n')
    super(\`Failed with \${errors.length} error(s):\\n\${detail}\`, errors[0]?.filePath, errors[0]?.location, {
      // A single collected error keeps its own code; several become LQ_MULTIPLE_ERRORS.
      code: errors.length === 1 ? (errors[0].code ?? 'LQ_VALIDATION_FAILED') : 'LQ_MULTIPLE_ERRORS',
      phase: errors[0]?.phase,
      hint: errors.length === 1 ? errors[0].hint : undefined,
    })
    this.name = 'AggregateValidationError'
    this.errors = errors
  }
}

export class ErrorCollector {
  private readonly collected: CollectedError[] = []

  public add(error: unknown, filePath?: string): void { /* ... */ }
  public get count(): number { /* ... */ }
  public get hasErrors(): boolean { /* ... */ }
  public get errors(): readonly CollectedError[] { /* ... */ }
  public toError(): AggregateValidationError | null { /* ... */ }
  public throwIfErrors(): void { /* ... */ }
}`;

export const VALIDATION_RULES = `// ValidationService rules
// lib/application/services/validation-service.ts

// 1. React code in sections/snippets/blocks
//    ERROR:   React code is not allowed in "sections".
//    CORRECT: use 'use dom' for plain JS, or keep it as pure Liquid.

// 2. JavaScript without a directive in sections/snippets/blocks
//    ERROR:   Using JavaScript in "sections" requires the 'use dom' or 'use script' directive.
//    CORRECT: add 'use dom' as the first line of the function body.

// 3. How the validator determines the folder
//    - Path contains /sections/ OR component.type === 'sections'
//    - Path contains /snippets/ OR component.type === 'snippets'
//    - Path contains /blocks/  OR component.type === 'blocks'`;

export const ERROR_LOOPS_ROWS: string[][] = [
  ["items.map(item => item.title)", "{% for %} com interpolação"],
  ["items.filter(item => item.available)", "{% if %} dentro do for"],
  ["items.find(item => item.available)", "{% assign %} + {% if %}"],
  ["items.some(item => item.available)", "mesma forma de .find()"],
  ["classNames(a, b && c)", "lista estática de classes"],
  ["styles.button", "acesso estático a CSS module"],
  ["a + b * c", "aritmética simples, sem parênteses aninhados"],
  ["Math.max(a, b)", "dois argumentos simples, sem spread"],
];

export type ErrorsCopy = {
  intro: string;
  shape: string;
  shapeText: string;
  shapeItems: string[];
  codes: string;
  codesText: string;
  codesHeaders: string[];
  codesRows: string[][];
  codesNote: string;
  phases: string;
  phasesText: string;
  phasesHeaders: string[];
  phasesRows: string[][];
  phasesNote: string;
  consume: string;
  consumeText: string;
  consumeItems: string[];
  validationRules: string;
  unsupported: string;
  unsupportedHeaders: string[];
  unsupportedRows: string[][];
  primitive: string;
  primitiveHeaders: string[];
  primitiveRows: string[][];
  loops: string;
  loopsText: string;
  configErrors: string;
  configHeaders: string[];
  configRows: string[][];
  naming: string;
  namingText: string;
  limits: string;
  limitsText: string;
  runtimeConsole: string;
  runtimeConsoleText: string;
};

export const ERRORS_COPY: Record<Locale, ErrorsCopy> = {
  "pt-BR": {
    intro:
      "O compilador falha de propósito e cedo: cada mensagem abaixo aponta o arquivo, a linha e a coluna, e nenhuma delas exige que você leia o código-fonte do compilador para entender o conserto. Além da mensagem, todo erro carrega um código estável e a fase em que ele aconteceu — mensagens e hints são para pessoas, códigos e fases são para integrações.",

    shape: "A forma de um diagnóstico",
    shapeText:
      "Todo erro produzido pelo compilador é um LiquidifyError, e todo LiquidifyError tem código. Os campos abaixo formam o contrato que ferramentas podem consumir sem fazer parse de texto em inglês.",
    shapeItems: [
      "code — um DiagnosticCode estável. Nunca é adivinhado a partir da mensagem: a identidade é atribuída na origem do erro. Quando o contexto não traz um, o padrão é LQ_BUILD_FAILED.",
      "phase — em qual etapa do build a falha aconteceu. Fica indefinido se nada anotou, e withDiagnosticPhase preenche com a fase corrente apenas quando o campo ainda está vazio: a anotação mais específica vence a mais genérica.",
      "hint — a próxima ação, em uma frase. Quando a origem não escreve um hint, o relatório deriva um a partir do código e, na falta dele, da fase.",
      "filePath e location — arquivo e { line, column } de 1 em diante. Opcionais: um erro de projeto, como estourar maxFiles, não pertence a arquivo nenhum.",
      "codeFrame — o trecho da fonte ao redor da linha, montado só quando há location e a fonte está disponível para o relatório.",
      "related — os diagnósticos individuais de uma falha agregada, para o cliente não ter que separar a mensagem-resumo em pedaços.",
      "cause — o erro original, preservado quando a falha veio de fora (esbuild, Babel, o sistema de arquivos) e foi embrulhada em um LiquidifyError.",
    ],

    codes: "Códigos de diagnóstico",
    codesText:
      "Os nove códigos de DiagnosticCode. A lista pode crescer com códigos mais específicos, então trate um código desconhecido como genérico em vez de erro de integração.",
    codesHeaders: ["Código", "Significado", "O que fazer"],
    codesRows: [
      ["LQ_SYNTAX_ERROR", "O parse do TSX falhou.", "Corrija a sintaxe na linha indicada e rode o build de novo."],
      ["LQ_UNSUPPORTED_EXPRESSION", "Uma chamada verificada não pode ser traduzida com segurança para Liquid.", "Reescreva com um helper suportado, ou mova a lógica de browser para uma ilha \"use react\" e passe os dados por props."],
      ["LQ_CSP_INLINE_HANDLER", "Um handler JSX em forma de string viola o strictCsp.", "Troque por um handler função ou por registerLiquidifyAction."],
      ["LQ_INVALID_CONFIG", "Leitura, validação ou resolução de plugin do config falhou.", "Revise o liquidify.config.json (ou o path de --config) e rode liquidify doctor."],
      ["LQ_VALIDATION_FAILED", "Outra falha de validação — schema, setting, nome de saída.", "Corrija o valor descrito na mensagem e recompile."],
      ["LQ_MULTIPLE_ERRORS", "Mais de uma falha coletada no mesmo build.", "Inspecione related em vez da mensagem agregada; resolver o primeiro erro costuma limpar os seguintes."],
      ["LQ_ABORTED", "A operação foi cancelada (AbortSignal ou interrupção do processo).", "Rode de novo sem cancelar."],
      ["LQ_BUILD_WARNING", "Um aviso emitido pelo logger do build.", "Confira o aviso contra a saída gerada; só mude a fonte se o comportamento não for o pretendido."],
      ["LQ_BUILD_FAILED", "Falha inesperada ou não classificada. É o código padrão quando nada mais foi atribuído.", "Abra o arquivo referenciado e corrija o problema relatado; use liquidify doctor se a causa não estiver clara."],
    ],
    codesNote:
      "LQ_BUILD_WARNING é o único código de severidade warning, e é o único que aparece em result.diagnostics — todos os outros são lançados, não coletados. Uma falha agregada com exatamente um erro mantém o código daquele erro em vez de virar LQ_MULTIPLE_ERRORS, para que um único problema não pareça vários.",

    phases: "Fases",
    phasesText:
      "A fase responde \"onde no build isso quebrou\", enquanto o código responde \"o que quebrou\". As mesmas fases aparecem nos tempos de liquidify --profile, então um erro de fase compile e um tempo alto em compile falam do mesmo trecho do pipeline.",
    phasesHeaders: ["Fase", "Fronteira"],
    phasesRows: [
      ["configuration", "Leitura e validação do config, incluindo a resolução dos plugins."],
      ["plugins:start", "Os callbacks de onBuildStart."],
      ["discovery", "Descoberta dos arquivos de fonte."],
      ["dependencies", "Grafo de imports, hashes de fonte e planejamento incremental."],
      ["registry", "Varredura do registro de componentes e ilhas."],
      ["prepare", "Manifest de saída e detecção de arquivos gerados que sumiram."],
      ["runtime", "Runtime compartilhado, reaproveitado do cache ou recompilado, e seu staging."],
      ["parse", "Parse de um arquivo específico pelo Babel."],
      ["transform", "Tradução das expressões TSX para Liquid, onde o strictCsp é verificado."],
      ["validation", "Validação de schema, de diretiva e de nome de saída."],
      ["compile", "A fase que envolve leitura, parse, validação, bundling e staging concorrentes."],
      ["publish", "Publicação da transação de saída e do sentinel de refresh."],
      ["plugins:end", "Estatísticas e callbacks de onBuildEnd, só quando algum plugin assinou."],
      ["build", "Fase genérica, usada quando nada mais específico anotou o erro."],
    ],
    phasesNote:
      "parse, transform e validation são fases de arquivo: elas identificam o estágio dentro da compilação de um componente, e no relatório de tempos esse trabalho todo aparece agregado em compile. O profile não mede Babel, cada arquivo ou cada bundle do esbuild separadamente.",

    consume: "Consumindo diagnósticos",
    consumeText:
      "Três superfícies entregam os mesmos dados. Escolha pela forma do seu consumidor, não pela quantidade de informação: nenhuma delas é um subconjunto pobre das outras.",
    consumeItems: [
      "liquidify --json imprime um objeto por operação: em falha, { status: \"error\", diagnostics: [...] } com código, fase, hint, filePath, location e related. Em watch a saída vira NDJSON: um objeto por linha, um por rebuild.",
      "O relatório legível (sem --json) acrescenta o trecho da fonte ao redor da linha, lendo o arquivo na hora de imprimir. Esse code frame é do relatório, não do payload JSON.",
      "O resultado de builder.build() traz diagnostics com os avisos do build. Erros não chegam aqui: eles são lançados, e o builder emite o evento error quando há listener.",
      "O erro lançado é um LiquidifyError com code, phase, hint, filePath, location e, quando embrulhou um erro de terceiro, cause. Um AggregateValidationError expõe ainda errors com cada falha coletada.",
      "O Studio consome exatamente esses objetos para montar a revisão do próximo build — ele não tem um canal de diagnóstico próprio.",
      "Códigos e fases são o contrato. Mensagens e hints são texto para humanos e podem mudar entre versões sem aviso: não faça parse deles.",
    ],

    validationRules: "Regras de validação",
    unsupported: "Sintaxe não suportada",
    unsupportedHeaders: ["Você escreveu", "Mensagem", "Como corrigir"],
    unsupportedRows: [
      ["<div {...props} />", "JSX spread attributes are not supported in Liquid output. List props explicitly.", "Nomeie cada prop."],
      ["<div ns:attr={x} />", "Namespaced JSX attribute is not supported in Liquid output.", "Use data-*."],
      ["<div className={a && b} />", "Liquid block tags cannot live inside an attribute value.", "Suba a condição para fora da tag."],
      ["<div style={a ? x : y} />", "Liquid block tags are not supported inside style=\"...\".", "Isto é uma escolha deliberada: style é uma string."],
      ["for (const k in obj)", "for...in iterates keys, not values.", "Use for...of, ou passe as entradas como array."],
      ["JSON.parse(s)", "JSON.parse() has no Liquid equivalent.", "Passe os dados já parseados como prop."],
      ["Object.keys(o)", "Object.keys() has no direct Liquid filter.", "Passe as chaves como array."],
      ["styles[dynamicKey]", "CSS module access requires a static key.", "A chave precisa ser literal."],
    ],
    primitive: "Atributos obrigatórios ausentes",
    primitiveHeaders: ["Componente", "Prop obrigatória", "Mensagem"],
    primitiveRows: [
      ["RenderSnippet", "slot (estático)", "requires a static \"slot\". Dynamic expressions are not supported."],
      ["RenderSvg", "name", "requires a \"name\" attribute."],
      ["FormBlock", "name", "requires a \"name\" attribute."],
      ["PaginateByLiquid", "collection e by", "requires \"collection\" and \"by\"."],
      ["UnlessBlock", "condition", "requires a \"condition\" attribute."],
      ["CaptureBlock", "as", "requires an \"as\" attribute."],
      ["TablerowByLiquid", "collection", "requires a \"collection\" attribute."],
      ["Raw", "html", "requires an \"html\" attribute."],
      ["DynamicBlock", "slot (array estática)", "\"slot\" must be a static string, identifier, or array."],
    ],
    loops: "Limites de loop e expressão",
    loopsText:
      "O padrão é sempre o mesmo: o que a saída precisa mostrar tem de ser visível no código gerado, então callbacks inline são obrigatórios. A mensagem sempre mostra a forma exata que compila.",
    configErrors: "Erros de config e manifest",
    configHeaders: ["Causa", "Mensagem"],
    configRows: [
      ["JSON inválido", "Invalid JSON in <file>"],
      ["Chave desconhecida", "Unknown configuration key \"x\". Did you mean \"y\"?"],
      ["Path vazio", "Configuration requires non-empty string componentsDir and output."],
      ["force inválido", "Configuration force must be a boolean."],
      ["react inválido", "Configuration react must be an object."],
      ["strictCsp inválido", "Configuration react.strictCsp must be a boolean."],
      ["Versão do manifest", "Invalid output manifest: expected version 1 and an entries object."],
      ["Path reservado", "Output path is reserved by Liquidify: <path>"],
      ["Conflito de saída", "Output conflict: <path> is also generated by <owner>."],
      ["Nome inseguro", "Unsafe component name: expected kebab-case [a-z0-9-_]."],
    ],
    naming: "Regras de nome",
    namingText:
      "O nome do arquivo de saída vem do nome do componente em kebab-case. O padrão de segurança exige que o nome comece com letra ou dígito e contenha apenas [a-z0-9-_] — é isso que impede escrever fora do diretório alvo.",
    limits: "Limites rígidos",
    limitsText:
      "Estes números estão no código, não em documentação, e podem mudar sem aviso. Nenhum deles é surprising o bastante para você precisar contornar.",
    runtimeConsole: "Mensagens de console do runtime",
    runtimeConsoleText:
      "Estas vão para o console do navegador, não para o build. As duas últimas são as que mais confundem: a primeira porque a ordem dos scripts importa, a segunda porque um effect sem cleanup derruba a ilha inteira.",
  },
  en: {
    intro:
      "The compiler fails early and on purpose: every message below names the file, line, and column, and none of them requires you to read the compiler source to know the fix. Beyond the message, every error carries a stable code and the phase it happened in — messages and hints are for people, codes and phases are for integrations.",

    shape: "The shape of a diagnostic",
    shapeText:
      "Every error the compiler produces is a LiquidifyError, and every LiquidifyError has a code. The fields below form the contract tooling can consume without parsing English text.",
    shapeItems: [
      "code — a stable DiagnosticCode. It is never guessed from the message: identity is assigned at the error's source. When the context carries none, the default is LQ_BUILD_FAILED.",
      "phase — which stage of the build failed. It stays undefined if nothing annotated it, and withDiagnosticPhase fills in the current phase only while the field is still empty: the more specific annotation wins over the more generic one.",
      "hint — the next action, in one sentence. When the source writes no hint, the report derives one from the code and, failing that, from the phase.",
      "filePath and location — file and { line, column }, 1-based. Both optional: a project-level error, such as exceeding maxFiles, belongs to no single file.",
      "codeFrame — the source excerpt around the line, assembled only when there is a location and the source is available to the report.",
      "related — the individual diagnostics of an aggregate failure, so the client does not have to split the summary message into pieces.",
      "cause — the original error, preserved when the failure came from outside (esbuild, Babel, the file system) and was wrapped in a LiquidifyError.",
    ],

    codes: "Diagnostic codes",
    codesText:
      "The nine DiagnosticCode values. The list may grow with more specific codes, so treat an unknown code as generic rather than as an integration error.",
    codesHeaders: ["Code", "Meaning", "What to do"],
    codesRows: [
      ["LQ_SYNTAX_ERROR", "TSX parsing failed.", "Fix the syntax at the reported line and run the build again."],
      ["LQ_UNSUPPORTED_EXPRESSION", "A checked call cannot be translated safely into Liquid.", "Rewrite it with a supported helper, or move the browser-only logic into a \"use react\" island and pass data through props."],
      ["LQ_CSP_INLINE_HANDLER", "A string JSX handler violates strictCsp.", "Replace it with a function handler or with registerLiquidifyAction."],
      ["LQ_INVALID_CONFIG", "Configuration reading, validation or plugin resolution failed.", "Review liquidify.config.json (or the path given to --config) and run liquidify doctor."],
      ["LQ_VALIDATION_FAILED", "Another validation failure — schema, setting, output name.", "Correct the value described in the message and rebuild."],
      ["LQ_MULTIPLE_ERRORS", "More than one failure collected in the same build.", "Inspect related instead of the aggregate message; fixing the first error usually clears the rest."],
      ["LQ_ABORTED", "The operation was cancelled (AbortSignal or process interruption).", "Run it again without cancelling."],
      ["LQ_BUILD_WARNING", "A warning emitted by the build logger.", "Check the warning against the generated output; change the source only if the behaviour is unintended."],
      ["LQ_BUILD_FAILED", "Unexpected or unclassified failure. It is the default code when nothing else was assigned.", "Open the referenced file and fix the reported issue; run liquidify doctor if the cause is unclear."],
    ],
    codesNote:
      "LQ_BUILD_WARNING is the only warning-severity code, and the only one that appears in result.diagnostics — every other code is thrown, not collected. An aggregate failure holding exactly one error keeps that error's own code instead of becoming LQ_MULTIPLE_ERRORS, so a single problem does not look like several.",

    phases: "Phases",
    phasesText:
      "The phase answers \"where in the build did this break\", while the code answers \"what broke\". The same phases appear in liquidify --profile timings, so an error in the compile phase and a long compile timing describe the same part of the pipeline.",
    phasesHeaders: ["Phase", "Boundary"],
    phasesRows: [
      ["configuration", "Reading and validating the config, including plugin resolution."],
      ["plugins:start", "The onBuildStart callbacks."],
      ["discovery", "Source file discovery."],
      ["dependencies", "Import graph, source hashes and incremental planning."],
      ["registry", "Component and island registry scan."],
      ["prepare", "Output manifest and missing-output detection."],
      ["runtime", "The shared runtime, reused from cache or rebuilt, and its staging."],
      ["parse", "Babel parsing of one specific file."],
      ["transform", "Translating TSX expressions into Liquid, where strictCsp is checked."],
      ["validation", "Schema, directive and output-name validation."],
      ["compile", "The phase wrapping concurrent reads, parsing, validation, bundling and staging."],
      ["publish", "Publishing the output transaction and the refresh sentinel."],
      ["plugins:end", "Statistics and onBuildEnd callbacks, only when a plugin subscribed."],
      ["build", "The generic phase, used when nothing more specific annotated the error."],
    ],
    phasesNote:
      "parse, transform and validation are per-file phases: they identify the stage inside compiling one component, and in the timing report all of that work shows up aggregated under compile. The profile does not measure Babel, each file, or each esbuild bundle separately.",

    consume: "Consuming diagnostics",
    consumeText:
      "Three surfaces deliver the same data. Choose by the shape of your consumer, not by how much information each carries: none of them is a poorer subset of the others.",
    consumeItems: [
      "liquidify --json prints one object per operation: on failure, { status: \"error\", diagnostics: [...] } with code, phase, hint, filePath, location and related. In watch mode the output becomes NDJSON: one object per line, one per rebuild.",
      "The human-readable report (without --json) adds the source excerpt around the line, reading the file as it prints. That code frame belongs to the report, not to the JSON payload.",
      "The result of builder.build() carries diagnostics holding the build's warnings. Errors do not arrive here: they are thrown, and the builder emits the error event when a listener exists.",
      "The thrown error is a LiquidifyError with code, phase, hint, filePath, location and, when it wrapped a third-party error, cause. An AggregateValidationError additionally exposes errors with each collected failure.",
      "Studio consumes exactly these objects to build its review of the next build — it has no diagnostic channel of its own.",
      "Codes and phases are the contract. Messages and hints are text for humans and may change between versions without notice: do not parse them.",
    ],

    validationRules: "Validation rules",
    unsupported: "Unsupported syntax",
    unsupportedHeaders: ["You wrote", "Message", "How to fix it"],
    unsupportedRows: [
      ["<div {...props} />", "JSX spread attributes are not supported in Liquid output. List props explicitly.", "Name each prop."],
      ["<div ns:attr={x} />", "Namespaced JSX attribute is not supported in Liquid output.", "Use data-*."],
      ["<div className={a && b} />", "Liquid block tags cannot live inside an attribute value.", "Hoist the condition outside the tag."],
      ["<div style={a ? x : y} />", "Liquid block tags are not supported inside style=\"...\".", "Deliberate: style is a string."],
      ["for (const k in obj)", "for...in iterates keys, not values.", "Use for...of, or pass entries as an array."],
      ["JSON.parse(s)", "JSON.parse() has no Liquid equivalent.", "Pass already-parsed data as a prop."],
      ["Object.keys(o)", "Object.keys() has no direct Liquid filter.", "Pass the keys as an array."],
      ["styles[dynamicKey]", "CSS module access requires a static key.", "The key must be a literal."],
    ],
    primitive: "Missing primitive attributes",
    primitiveHeaders: ["Component", "Required prop", "Message"],
    primitiveRows: [
      ["RenderSnippet", "slot (static)", "requires a static \"slot\". Dynamic expressions are not supported."],
      ["RenderSvg", "name", "requires a \"name\" attribute."],
      ["FormBlock", "name", "requires a \"name\" attribute."],
      ["PaginateByLiquid", "collection and by", "requires \"collection\" and \"by\"."],
      ["UnlessBlock", "condition", "requires a \"condition\" attribute."],
      ["CaptureBlock", "as", "requires an \"as\" attribute."],
      ["TablerowByLiquid", "collection", "requires a \"collection\" attribute."],
      ["Raw", "html", "requires an \"html\" attribute."],
      ["DynamicBlock", "slot (static array)", "\"slot\" must be a static string, identifier, or array."],
    ],
    loops: "Loop and expression limits",
    loopsText:
      "The pattern is always the same: whatever the output must show has to be visible in the generated code, so inline callbacks are mandatory. The message always shows the exact shape that compiles.",
    configErrors: "Config and manifest errors",
    configHeaders: ["Cause", "Message"],
    configRows: [
      ["Invalid JSON", "Invalid JSON in <file>"],
      ["Unknown key", "Unknown configuration key \"x\". Did you mean \"y\"?"],
      ["Empty path", "Configuration requires non-empty string componentsDir and output."],
      ["Bad force", "Configuration force must be a boolean."],
      ["Bad react", "Configuration react must be an object."],
      ["Bad strictCsp", "Configuration react.strictCsp must be a boolean."],
      ["Manifest version", "Invalid output manifest: expected version 1 and an entries object."],
      ["Reserved path", "Output path is reserved by Liquidify: <path>"],
      ["Output conflict", "Output conflict: <path> is also generated by <owner>."],
      ["Unsafe name", "Unsafe component name: expected kebab-case [a-z0-9-_]."],
    ],
    naming: "Naming rules",
    namingText:
      "The output filename comes from the kebab-cased component name. The safety pattern requires a leading letter or digit and only [a-z0-9-_] after it — that is what makes writing outside the target directory impossible.",
    limits: "Hard limits",
    limitsText:
      "These numbers live in the code, not in prose, and may change without notice. None of them is surprising enough for you to need to work around it.",
    runtimeConsole: "Runtime console messages",
    runtimeConsoleText:
      "These go to the browser console, not to the build. The last two are the ones that confuse people: the first because script order matters, the second because one effect without a cleanup takes the whole island down.",
  },
};

import type { Locale } from "#web/i18n.tsx";

export const CLI = `liquidify [options]          # compile (build is the default command)
liquidify init [dir]         # scaffold the starter theme
liquidify check              # validate without writing files
liquidify studio             # read-only local workspace
liquidify doctor             # diagnose environment and configuration
liquidify theme-check        # run Shopify Theme Check on the output
liquidify generate <kind> <name>   # kind: sections | blocks | snippets | islands

--watch, -w     watch and rebuild on save (200ms debounce)
--force, -f     allow overwriting existing output or init target
--config PATH   use an explicit config (--config=path also works)
--dry-run       preview output changes without writing
--json          JSON per operation (NDJSON in watch mode)
--quiet, -q     minimal output (implies --no-banner; good for CI)
--no-banner     hide the startup banner
--no-plugins    do not load or execute project plugins
--verbose       list rebuilt and unchanged files
--profile       total and per-phase build time
--explain       explain why each source was rebuilt
--concurrency N concurrent files (1-64)
--mode NAME     development or production (default: production)
--sourcemap     inline JavaScript sourcemaps
--port N        studio port (default: 4174)
--studio        open Studio alongside watch (requires --watch)
--studio-port N port for the Studio attached to watch
--version, -V   show version
--help, -h      show help

init:
--template, -t  accepted and normalized to the only template: theme
--force, -f     init even when the target has files

bins: liquidify, liquidify-watch, liquidx, liquidx-watch`;

export const API = `import { makeLiquidifyBuilder } from 'liquidify'

const builder = makeLiquidifyBuilder({
  componentsDir: 'src/components',
  output: '.',
})

await builder.build()
builder.watch() // opcional
// await builder.dispose() // stops the watcher`;

export const CI = `{
  "scripts": {
    "build": "liquidify --no-banner",
    "dev": "liquidify-watch",
    "typecheck": "tsc --noEmit",
    "preview": "shopify theme dev"
  }
}`;

export type CliCopy = {
  kicker: string;
  title: string;
  eventsTitle: string;
  eventsHeaders: string[];
  eventsRows: string[][];
  eventsNote: string;
  methodsTitle: string;
  methodsHeaders: string[];
  methodsRows: string[][];
  ciTitle: string;
  ciText: string;
};

export const CLI_COPY: Record<Locale, CliCopy> = {
  "pt-BR": {
    kicker: "Automação",
    title: "CLI e API programática",
    eventsTitle: "Eventos do builder",
    eventsHeaders: ["Evento", "Payload", "Quando"],
    eventsRows: [
      ["build:start", "—", "A compilação começou."],
      ["build:end", "—", "As saídas foram gravadas."],
      ["build:failed", "Error", "Um rebuild do watch falhou."],
      ["error", "LiquidifyError", "Falha em build(), com file e location."],
      ["file:change", "string", "Um arquivo vigiado mudou."],
      ["watch:ready", "—", "O watcher terminou de montar."],
    ],
    eventsNote:
      "O builder é um EventEmitter. Register build:failed e error juntos se você quiser cobrir o build avulso e o watch, porque os dois erros chegam por canais diferentes.",
    methodsTitle: "Métodos do builder",
    methodsHeaders: ["Método", "Retorno", "Nota"],
    methodsRows: [
      ["build()", "Promise<void>", "Compila uma vez. Rejeita em caso de falha."],
      ["watch()", "void", "Vigia componentsDir e o grafo de imports. Debounce de 200ms."],
      ["dispose()", "Promise<void>", "Fecha o watcher."],
      ["disposeSync()", "void", "Fecha o watcher sem await."],
      ["on(event, fn)", "this", "EventEmitter padrão."],
    ],
    ciTitle: "Scripts de projeto e CI",
    ciText:
      "Em CI, use --no-banner (ou --quiet, que já o implica). O banner também é suprimido quando CI=1 ou NO_COLOR=1 estão no ambiente, então um pipeline limpo não depende de passar a flag.",
  },
  en: {
    kicker: "Automation",
    title: "CLI and programmatic API",
    eventsTitle: "Builder events",
    eventsHeaders: ["Event", "Payload", "When"],
    eventsRows: [
      ["build:start", "—", "Compilation began."],
      ["build:end", "—", "Outputs were written."],
      ["build:failed", "Error", "A watch rebuild failed."],
      ["error", "LiquidifyError", "build() failed, with file and location."],
      ["file:change", "string", "A watched file changed."],
      ["watch:ready", "—", "The watcher finished starting up."],
    ],
    eventsNote:
      "The builder is an EventEmitter. Subscribe to build:failed and error together if you want to cover both the one-shot build and watch, because the two errors arrive on different channels.",
    methodsTitle: "Builder methods",
    methodsHeaders: ["Method", "Returns", "Note"],
    methodsRows: [
      ["build()", "Promise<void>", "Compiles once. Rejects on failure."],
      ["watch()", "void", "Watches componentsDir and the import graph. 200ms debounce."],
      ["dispose()", "Promise<void>", "Closes the watcher."],
      ["disposeSync()", "void", "Closes the watcher without await."],
      ["on(event, fn)", "this", "Standard EventEmitter."],
    ],
    ciTitle: "Project scripts and CI",
    ciText:
      "In CI, use --no-banner (or --quiet, which already implies it). The banner is also suppressed when CI=1 or NO_COLOR=1 is in the environment, so a clean pipeline does not depend on passing the flag.",
  },
};

import type { Locale } from "#web/i18n.tsx";

export const CLI = `liquidify [options]          # compila (build é o padrão)
liquidify init [dir]         # cria o tema inicial
liquidify check              # valida sem escrever arquivos
liquidify studio             # workspace local read-only
liquidify doctor             # diagnostica ambiente e config
liquidify theme-check        # Theme Check da Shopify na saída
liquidify generate <kind> <name>

--watch, -w     observa e recompila a cada save (debounce 200ms)
--force, -f     permite sobrescrever saída/init existentes
--config PATH   usa outro config (--config=path também vale)
--dry-run       mostra as mudanças de saída sem escrever
--json          JSON por operação (NDJSON em watch)
--quiet, -q     saída mínima (implica --no-banner, bom p/ CI)
--no-banner     esconde o banner
--no-plugins    não carrega nem executa plugins do projeto
--verbose       lista arquivos recompilados e inalterados
--profile       tempo total e por fase
--explain       explica por que cada fonte foi recompilada
--concurrency N arquivos simultâneos (1-64)
--mode NAME     development ou production (padrão: production)
--sourcemap     sourcemaps inline no JavaScript
--port N        porta do studio (padrão: 4174)
--studio        abre o Studio junto do watch (exige --watch)
--studio-port N porta do Studio acoplado ao watch
--version, -V   versão
--help, -h      ajuda

init:
--template, -t  aceito e normalizado para o único template: theme
--force, -f     init mesmo com arquivos no destino

bins: liquidify, liquidify-watch, liquidx, liquidx-watch`;

export const API = `import { makeLiquidifyBuilder } from 'liquidify'

const builder = makeLiquidifyBuilder({
  componentsDir: 'src/components',
  output: '.',
})

await builder.build()
builder.watch() // opcional
// await builder.dispose() // encerra o watcher`;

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

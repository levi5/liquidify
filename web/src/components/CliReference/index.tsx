import { useLocale } from "#web/i18n.tsx";
import Snippet from "#web/components/Snippet/index.tsx";
import styles from "./style.module.css";
import { cx } from "#web/constants/cx";

const HELP = `liquidify [options]
liquidify init [directory] [options]

init [dir]      Initialize the Shopify + Liquidify theme
build           Compile the project (default command)
check           Validate compilation without writing files
studio          Explore compiler operations in a read-only local UI
doctor          Diagnose environment and project configuration
theme-check     Run installed Shopify Theme Check on compiled output
generate <kind> <name>  Create a section, block, snippet or island

--template, -t  Normalized to the only template that ships: theme
--watch, -w     Watch components and discovered dependencies
--force, -f     Overwrite existing output/files
--config <path> Use an explicit config file
--dry-run       Preview output changes without writing files
--json          Machine-readable JSON (NDJSON in watch mode)
--no-banner     Skip startup banner
--quiet, -q     Minimal output; implies --no-banner
--no-plugins    Do not load or execute project plugins
--verbose       Show compiled and skipped file paths
--profile       Show total and per-phase build time
--explain       Explain why source entries were rebuilt
--concurrency <number>  Maximum concurrent files (1-64)
--mode <name>   development or production (default: production)
--sourcemap     Include inline JavaScript sourcemaps
--port <number> Studio port (default: 4174)
--studio        Open Studio attached to a watch build
--studio-port <number>  Port for the attached Studio
--version, -V   Show version
--help, -h      Show help`;

export default function CliReference() {
  const { locale } = useLocale();
  const copy = locale === "pt-BR" ? {
    title: "CLI: comandos e comportamento", commands: "Comandos e flags", intro: "A CLI resolve o config a partir do diretório atual, compila a árvore componentsDir e escreve na pasta output. Use init em uma pasta vazia para obter o tema inicial sem montar os arquivos à mão.", usage: "Uso", init: "Inicialização segura", initText: "init recusa sobrescrever caminhos existentes. Use --force apenas quando a substituição for intencional. Qualquer valor de --template é normalizado para theme, o único template distribuído hoje.", watch: "O que --watch observa", watchItems: ["A pasta componentsDir inteira.", "Imports e dependências descobertos pelo grafo de importação.", "Mudanças são agrupadas por 200ms antes de um novo build.", "Templates, layout, config e locales não são observados por si só; compile novamente após alterá-los.", "Com --studio, o watch também serve o Studio e envia os eventos de build para ele."], failures: "Falhas e saída", failureItems: ["build() emite build:start e build:end quando tem sucesso.", "Uma falha direta propaga erro; em watch, o builder também emite build:failed.", "--quiet é adequado para CI porque remove o banner e reduz ruído.", "Use --config=path ou --config path para evitar depender de autodiscovery."]
  } : {
    title: "CLI: commands and behavior", commands: "Commands and flags", intro: "The CLI resolves configuration from the current directory, compiles the componentsDir tree, and writes to output. Use init in an empty directory to obtain the starter theme without assembling files by hand.", usage: "Usage", init: "Safe initialization", initText: "init refuses to overwrite existing paths. Use --force only when replacement is intentional. Any --template value normalizes to theme, the only template that ships today.", watch: "What --watch observes", watchItems: ["The entire componentsDir folder.", "Imports and dependencies discovered by the import graph.", "Changes are grouped for 200ms before a new build.", "Templates, layout, config, and locales are not watched by themselves; build again after changing them.", "With --studio, the watch build also serves Studio and streams its build events to it."], failures: "Failures and output", failureItems: ["build() emits build:start and build:end on success.", "A direct failure throws; in watch, the builder also emits build:failed.", "--quiet is appropriate for CI because it removes banner and noise.", "Use --config=path or --config path instead of relying on autodiscovery."]
  };
  return <section className={cx("wrap", "section", styles.cliReference)}><h2>{copy.title}</h2><p className="section-sub">{copy.intro}</p><h3 id="commands">{copy.commands}</h3><div className={styles.cliGrid}><div><Snippet title={copy.usage} code={HELP} language="plain" /></div><article><h3>{copy.init}</h3><p>{copy.initText}</p><h3>{copy.watch}</h3><ul>{copy.watchItems.map((item) => <li key={item}>{item}</li>)}</ul><h3>{copy.failures}</h3><ul>{copy.failureItems.map((item) => <li key={item}>{item}</li>)}</ul></article></div></section>;
}

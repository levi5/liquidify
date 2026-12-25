export function formatHelp(): string {
  return `
  Usage:
    liquidify [options]
    liquidify init [directory] [options]

  Commands:
    init [dir]      Initialize a new Shopify + Liquidify project template (default: .)
    build           Compile the project (default command)
    check           Validate compilation without writing files
    studio          Explore compiler operations in a read-only local UI
    doctor          Diagnose environment and project configuration
    theme-check     Run installed Shopify Theme Check on compiled output
    generate <kind> <name>  Create a section, block, snippet or island

  Options:
    --template, -t  Template to initialize (default: theme, options: theme, starter, default)
    --watch, -w     Watch for file changes and rebuild automatically
    --force, -f     Force overwrite existing files during build or init
    --config <path> Use an explicit config file instead of auto-discovery
    --no-banner     Skip the startup banner (also disabled with --quiet, CI=1 or NO_COLOR=1)
    --quiet, -q     Minimal output (implies --no-banner)
    --json          Emit machine-readable JSON (NDJSON in watch mode)
    --dry-run       Preview output changes without writing files
    --no-plugins    Do not load or execute project plugins
    --concurrency <number>  Maximum concurrent files (1-64)
    --verbose       Show compiled and skipped file paths
    --profile       Show total and per-phase build time
    --explain       Explain why source entries were rebuilt
    --port <number> Studio port (default: 4174)
    --studio        Open Studio attached to a watch build (requires --watch)
    --studio-port <number>  Port for the attached Studio (default: 4174)
    --mode <name>   development or production (default: production)
    --sourcemap     Include inline JavaScript sourcemaps
    --version, -V   Show version
    --help, -h      Show help
`
}

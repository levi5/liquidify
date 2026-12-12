import type { Diagnostic, DiagnosticCode, DiagnosticPhase } from '@core/entities/diagnostic'

const CODE_GUIDANCE: Record<DiagnosticCode, string> = {
  LQ_BUILD_FAILED:
    'Open the referenced file, correct the reported issue and run the build again. Run `liquidify doctor` if the cause is not clear.',
  LQ_BUILD_WARNING: 'Review the warning against the generated output. Change the source only if the behavior is unintended.',
  LQ_VALIDATION_FAILED: 'Correct the value described in the message, then run the build again. Keep section schemas and settings aligned.',
  LQ_SYNTAX_ERROR: 'Fix the TypeScript/TSX syntax at the reported line, then run the build again.',
  LQ_INVALID_CONFIG:
    'Check `liquidify.config.json` (or the path passed with `--config`): components directory, output directory, directives and plugin names. Run `liquidify doctor` to confirm the setup.',
  LQ_UNSUPPORTED_EXPRESSION:
    'Rewrite the expression with a supported Liquid helper, or move the browser-only logic into a `"use react"` island and pass data through props.',
  LQ_CSP_INLINE_HANDLER:
    'Replace string event handlers with a function handler or `registerLiquidifyAction`, so the generated Liquid remains compatible with strict CSP.',
  LQ_MULTIPLE_ERRORS: 'Fix the listed errors in order. Resolving the first syntax or directive error usually clears the follow-up errors.',
  LQ_ABORTED: 'The build was interrupted. Run it again without cancelling the process.',
}

const PHASE_GUIDANCE: Partial<Record<DiagnosticPhase, string>> = {
  discovery: 'Confirm that the file lives under the configured components directory and uses a supported `"use …"` directive.',
  dependencies:
    'Check the import path. Only local static imports are resolved; install external packages or move the shared code into the project.',
  registry: 'Check the component name and directive. Generated sections, snippets and islands must expose a default export.',
  prepare: 'Review the reported file and directive before the compiler starts transforming it.',
  parse: 'Fix the syntax in the reported file, then run the build again.',
  transform: 'Reduce the expression to supported Liquid syntax or move it into a React island.',
  validation: 'Correct the schema or setting value named in the message and rebuild.',
  compile: 'Open the generated file and the source listed in the diagnostic, then fix the reported component.',
  publish: 'Check that the output directory is writable and that no generated file is open or locked by another process.',
  configuration: 'Review `liquidify.config.json` and run `liquidify doctor` to validate paths and options.',
  runtime: 'Fix the runtime error reported by the generated script, then rebuild.',
}

const FALLBACK = 'Open the referenced file, apply the correction described above and run the build again.'

export function diagnosticNextStep(diagnostic: Pick<Diagnostic, 'code' | 'phase' | 'hint'>): string {
  if (diagnostic.hint) return diagnostic.hint
  if (diagnostic.code) return CODE_GUIDANCE[diagnostic.code] ?? PHASE_GUIDANCE[diagnostic.phase ?? 'build'] ?? FALLBACK
  return (diagnostic.phase ? PHASE_GUIDANCE[diagnostic.phase] : undefined) ?? FALLBACK
}

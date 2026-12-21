export function stylesheetForScript(script: string): string {
  return script.replace(/\.js$/, '.css')
}

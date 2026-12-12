import traverse from '@babel/traverse'
import { isFunction, type File } from '@babel/types'
import { liquidVariableName } from '@shared/liquid-variable-name'

export function normalizeLiquidBindings(ast: File): void {
  const used = new Set<string>()
  traverse(ast, {
    Identifier(path) {
      used.add(path.node.name)
    },
  })
  traverse(ast, {
    Scope(path) {
      if (path.isProgram()) return
      for (const [name, binding] of Object.entries(path.scope.bindings)) {
        if (binding.scope !== path.scope || binding.kind === 'module' || binding.kind === 'hoisted') continue
        if (binding.path.isVariableDeclarator() && isFunction(binding.path.node.init)) continue
        const base = liquidVariableName(name)
        if (base === name) continue
        let normalized = base
        let suffix = 2
        while (used.has(normalized)) normalized = `${base}_${suffix++}`
        used.add(normalized)
        path.scope.rename(name, normalized)
      }
    },
  })
}

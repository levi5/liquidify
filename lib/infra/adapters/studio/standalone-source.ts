import { traverseFast, isCallExpression, isIdentifier } from '@babel/types'
import { ASTParser } from '@adapters/parsers/babel/ASTParser'
import { ValidationError } from '@core/errors/validation-error'

export function validateStandaloneSource(source: string): void {
  const ast = new ASTParser().parse(source, 'StudioPreview.tsx')
  const fail = () => {
    throw new ValidationError(
      'Studio standalone compilation accepts Liquid-only TSX without imports or custom components.',
      undefined,
      undefined,
      {
        code: 'LQ_UNSUPPORTED_EXPRESSION',
        phase: 'validation',
        hint: 'Use check/preview for the complete project and its imports. Generated scripts are never executed by Studio.',
      },
    )
  }
  for (const directive of ast.program.directives) {
    if (!['use snippets', 'use sections', 'use strict'].includes(directive.value.value)) fail()
  }
  traverseFast(ast, (node) => {
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration') fail()
    if (node.type === 'ExportNamedDeclaration' && node.source) fail()
    if (node.type === 'ImportExpression') fail()
    if (isCallExpression(node) && (node.callee.type === 'Import' || isIdentifier(node.callee, { name: 'require' }))) fail()
    if (node.type === 'JSXOpeningElement' && (node.name.type !== 'JSXIdentifier' || !/^[a-z][\w-]*$/.test(node.name.name))) fail()
  })
}

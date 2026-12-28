import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

const files = readdirSync('src', { recursive: true })
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'))
  .map((file) => join('src', file).replaceAll('\\', '/'))

test('shared types emit no code, UI dependencies point towards components and network calls stay in api', () => {
  const graph = new Map()
  for (const file of files) {
    const layer = file.split('/')[1]
    const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const dependencies = []
    graph.set(file, dependencies)
    for (const node of tree.statements) {
      if (layer === 'type') {
        assert.ok(
          ts.isTypeAliasDeclaration(node) ||
            ts.isInterfaceDeclaration(node) ||
            (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly),
          file + ' must contain only types',
        )
      }
      if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) continue
      if (!node.moduleSpecifier || node.importClause?.isTypeOnly || node.isTypeOnly) continue
      const module = node.moduleSpecifier.text
      if (!module.startsWith('.')) continue
      const target = join(dirname(file), module).replaceAll('\\', '/')
      const targetLayer = target.split('/')[1]
      const edge = file + ' → ' + target
      if (['core', 'features', 'shared', 'api', 'hooks'].includes(layer)) {
        assert.ok(!['app', 'pages', 'components'].includes(targetLayer), edge)
      }
      if (layer === 'components') assert.ok(!['app', 'pages'].includes(targetLayer), edge)
      if (layer === 'pages') assert.notEqual(targetLayer, 'api', edge)
      dependencies.push(target)
    }
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'fetch')
        assert.equal(layer, 'api', file + ' sends a network request outside api')
      ts.forEachChild(node, visit)
    }
    visit(tree)
  }

  const done = new Set()
  function walk(file, chain) {
    if (done.has(file)) return
    assert.ok(!chain.includes(file), 'Circular import: ' + [...chain, file].join(' → '))
    for (const dependency of graph.get(file) ?? []) walk(dependency, [...chain, file])
    done.add(file)
  }
  for (const file of files) walk(file, [])
})

test('state flow guide points to existing source files and directories', () => {
  const guide = 'docs/state-flow-guide.md'
  const links = readFileSync(guide, 'utf8').matchAll(/\]\((\.\.?\/[^)#]+)(?:#[^)]*)?\)/g)
  for (const [, target] of links) assert.ok(existsSync(join(dirname(guide), target)), target)
})

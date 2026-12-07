import { createHash } from 'node:crypto';
import ts from 'typescript';

export function computeBodyHash(nodes: readonly ts.Node[]): string {
  const tokenTexts = nodes.flatMap((node) => collectTokenTexts(node, node.getSourceFile()));
  const digest = createHash('sha256').update(tokenTexts.join(' ')).digest('hex');

  return `sha256:${digest}`;
}

function collectTokenTexts(node: ts.Node, sourceFile: ts.SourceFile): string[] {
  if (ts.isJsxText(node)) {
    const collapsedText = node.text.replace(/\s+/g, ' ').trim();

    return collapsedText.length === 0 ? [] : [collapsedText];
  }

  const children = node.getChildren(sourceFile);

  if (children.length === 0) {
    return [node.getText(sourceFile)];
  }

  return children.flatMap((child) => collectTokenTexts(child, sourceFile));
}


const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

export function expandEmmet(abbreviation: string, jsx = false): string | null {
  const abbr = abbreviation.trim();
  if (!abbr) return null;

  if (abbr === '!') {
    return jsx
      ? `<div className="app">\n  <h1>Hello TRIZHAX</h1>\n</div>`
      : [
          '<!doctype html>',
          '<html lang="en">',
          '  <head>',
          '    <meta charset="UTF-8" />',
          '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
          '    <title>Document</title>',
          '  </head>',
          '  <body>',
          '    ',
          '  </body>',
          '</html>',
        ].join('\n');
  }

  if (!/^[a-zA-Z.#][\w.#>+*{}:\-="' ]*$/.test(abbr)) {
    return null;
  }

  const classAttr = jsx ? 'className' : 'class';

  function renderNode(raw: string, indent: string): string {
    let count = 1;
    let nodeExpr = raw.trim();
    const multMatch = nodeExpr.match(/\*(\d+)$/);
    if (multMatch) {
      count = Math.min(Math.max(Number(multMatch[1]) || 1, 1), 25);
      nodeExpr = nodeExpr.slice(0, -multMatch[0].length);
    }

    let textContent = '';
    const textMatch = nodeExpr.match(/\{([^}]*)\}/);
    if (textMatch) {
      textContent = textMatch[1];
      nodeExpr = nodeExpr.replace(textMatch[0], '');
    }

    const idMatch = nodeExpr.match(/#([\w-]+)/);
    const id = idMatch ? idMatch[1] : '';
    const classes = Array.from(nodeExpr.matchAll(/\.([\w-]+)/g)).map((m) => m[1]);
    const tagMatch = nodeExpr.match(/^([a-zA-Z][\w-]*)/);
    const tag = tagMatch ? tagMatch[1] : 'div';

    const attrs: string[] = [];
    if (id) attrs.push(`id="${id}"`);
    if (classes.length > 0) attrs.push(`${classAttr}="${classes.join(' ')}"`);
    if (tag === 'a') attrs.push('href="#"');
    if (tag === 'img') {
      attrs.push('src=""');
      attrs.push('alt=""');
    }
    if (tag === 'input') attrs.push('type="text"');

    const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
    const lines: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const renderedText = textContent.replace(/\$/g, String(i + 1));
      if (VOID_TAGS.has(tag.toLowerCase())) {
        lines.push(`${indent}<${tag}${attrStr} />`);
      } else {
        lines.push(`${indent}<${tag}${attrStr}>${renderedText}</${tag}>`);
      }
    }
    return lines.join('\n');
  }

  function renderChain(expr: string, indent: string): string {
    const siblings = splitTopLevel(expr, '+');
    if (siblings.length > 1) {
      return siblings.map((s) => renderChain(s, indent)).join('\n');
    }

    const levels = splitTopLevel(expr, '>');
    if (levels.length === 1) {
      return renderNode(levels[0], indent);
    }

    const head = levels[0].trim();
    const tail = levels.slice(1).join('>');

    let count = 1;
    let nodeExpr = head;
    const multMatch = nodeExpr.match(/\*(\d+)$/);
    if (multMatch) {
      count = Math.min(Math.max(Number(multMatch[1]) || 1, 1), 20);
      nodeExpr = nodeExpr.slice(0, -multMatch[0].length);
    }

    const idMatch = nodeExpr.match(/#([\w-]+)/);
    const classes = Array.from(nodeExpr.matchAll(/\.([\w-]+)/g)).map((m) => m[1]);
    const tagMatch = nodeExpr.match(/^([a-zA-Z][\w-]*)/);
    const tag = tagMatch ? tagMatch[1] : 'div';
    const attrs: string[] = [];
    if (idMatch) attrs.push(`id="${idMatch[1]}"`);
    if (classes.length > 0) attrs.push(`${classAttr}="${classes.join(' ')}"`);
    const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';

    const blocks: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const inner = renderChain(tail, `${indent}  `);
      blocks.push(`${indent}<${tag}${attrStr}>\n${inner}\n${indent}</${tag}>`);
    }
    return blocks.join('\n');
  }

  const looksLikeEmmet =
    /[.#>+*{}]/.test(abbr) ||
    /^(div|span|p|a|ul|ol|li|h[1-6]|section|article|main|header|footer|nav|button|form|input|label|img|table|tr|td|th|textarea|select|canvas)$/.test(
      abbr
    );
  if (!looksLikeEmmet) return null;

  return renderChain(abbr, '');
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === delimiter && depth === 0) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
}

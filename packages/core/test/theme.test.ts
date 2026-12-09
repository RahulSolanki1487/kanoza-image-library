// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as sass from 'sass';

const scssDir = fileURLToPath(new URL('../scss/', import.meta.url));

function compile(source: string): string {
  return sass.compileString(source, { loadPaths: [scssDir], logger: sass.Logger.silent }).css;
}

const base = compile(`@use 'index';`);

/** Removes every var(...) expression, including nested parentheses such as var(--x, rgb(0 0 0 / .5)). */
function stripVars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; ) {
    if (value.startsWith('var(', i)) {
      let depth = 0;
      i += 3; // skip "var", so the loop starts on its opening parenthesis
      do {
        if (value[i] === '(') depth++;
        else if (value[i] === ')') depth--;
        i++;
      } while (depth > 0 && i < value.length);
    } else out += value[i++];
  }
  return out;
}

/** [property, raw value, value without var(...)] for every declaration. */
function declarations(css: string): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = [];
  for (const match of css.matchAll(/([a-z-]+):\s*([^;{}]+);/g)) {
    const [, property = '', raw = ''] = match;
    out.push([property, raw, stripVars(raw)]);
  }
  return out;
}

describe('SCSS theme', () => {
  it('compiles with the default Bootstrap-derived tokens', () => {
    expect(base).toContain('.kz-root .kz-cell');
    expect(base).toContain('var(--kz-accent, var(--bs-primary, #0d6efd))');
  });

  it('reads every colour through a token (no hard-coded colours in colour properties)', () => {
    const colourProperty = /color|background|border|outline|shadow|fill|stroke/;
    const literal = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i;
    const offenders = declarations(base)
      .filter(([property]) => colourProperty.test(property))
      .filter(([, , stripped]) => literal.test(stripped))
      .map(([property, raw]) => `${property}: ${raw}`);
    expect(offenders).toEqual([]);
  });

  it('lets a Sass override change a global token default', () => {
    const css = compile(`@use 'index' with ($kz-accent: #0f766e, $kz-radius: 1rem);`);
    expect(css).toContain('var(--kz-accent, #0f766e)');
    expect(css).toContain('var(--kz-radius, 1rem)');
    expect(css).not.toContain('var(--kz-accent, var(--bs-primary');
  });

  it('lets a Sass override change one part only', () => {
    const css = compile(`@use 'index' with ($kz-cell-border-color: #0f766e, $kz-cell-radius: 12px);`);
    expect(css).toContain('border: var(--kz-cell-border-width, 2px) solid var(--kz-cell-border-color, #0f766e)');
    expect(css).toContain('border-radius: var(--kz-cell-radius, 12px)');
    expect(css).toContain('var(--kz-pager-color, var(--kz-accent, var(--bs-primary, #0d6efd)))'); // untouched part
  });

  it('exposes size and shape tokens as CSS variables too', () => {
    for (const token of ['root-padding', 'root-radius', 'root-border-width', 'cell-border-width', 'cell-shadow']) {
      expect(base).toContain(`var(--kz-${token},`);
    }
  });

  it('chains a part token to its global token so wrapper-level overrides work', () => {
    expect(base).toContain('var(--kz-cell-hover-border-color, var(--kz-accent,');
    expect(base).not.toMatch(/--kz-[a-z-]+:\s*var\(--kz-/); // tokens are never declared on an element
  });

  it('exposes a theme mixin that writes one named theme', () => {
    const css = compile(`@use 'mixins' as *; @include kz-theme('brand', ('accent': #0f766e, 'radius': 1rem));`);
    expect(css).toContain("[data-kz-theme=brand]");
    expect(css).toContain('--kz-accent: #0f766e');
    expect(css).toContain('--kz-radius: 1rem');
  });

  it('generates one rule per density preset', () => {
    for (const name of ['sm', 'md', 'lg']) expect(base).toContain(`.kz-root[data-density=${name}]`);
  });

  it('does not use !important or id selectors', () => {
    expect(base).not.toContain('!important');
    expect(base).not.toMatch(/#[a-z][\w-]*\s*[{,]/i);
  });
});

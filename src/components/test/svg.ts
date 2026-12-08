// Inlines an SVG exported from Figma: the root loses its fixed size, inline
// style and preserveAspectRatio="none" (CSS sizes it and the viewBox keeps the
// proportions), and every id is made unique so the same icon can sit in the
// page more than once without clip paths pointing at each other.
let n = 0;

export function svg(raw: string, cls = ''): string {
  const p = `i${(++n).toString(36)}-`;
  return raw
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/<svg([^>]*)>/, (_, attrs: string) => {
      const kept = attrs
        .replace(/\s(width|height|style|preserveAspectRatio|overflow)="[^"]*"/g, '')
        .trim();
      return `<svg ${kept}${cls ? ` class="${cls}"` : ''} aria-hidden="true" focusable="false">`;
    })
    .replace(/\sid="([^"]*)"/g, (_, id: string) => ` id="${p}${id.replace(/[^\w-]/g, '_')}"`)
    .replace(/url\(#([^)]*)\)/g, (_, id: string) => `url(#${p}${id.replace(/[^\w-]/g, '_')})`)
    .replace(/(xlink:)?href="#([^"]*)"/g, (_, x = '', id: string) => `${x}href="#${p}${id.replace(/[^\w-]/g, '_')}"`)
    .trim();
}

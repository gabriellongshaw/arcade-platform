const SVG_NS = 'http://www.w3.org/2000/svg';
const parser = new DOMParser();
const cache = new Map();

function parseSvg(markup) {
  let node = cache.get(markup);
  if (!node) {
    const doc = parser.parseFromString(markup, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.namespaceURI !== SVG_NS || root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) {
      throw new Error('invalid svg icon');
    }
    node = root;
    cache.set(markup, node);
  }
  return document.importNode(node, true);
}

const needsNs = markup => (/xmlns=/.test(markup) ? markup : markup.replace(/^\s*<svg/, `<svg xmlns="${SVG_NS}"`));

export const svgIcon = markup => parseSvg(needsNs(markup));

export function setSvg(el, markup) {
  el.replaceChildren(svgIcon(markup));
  return el;
}

export function setIconText(el, markup, text, { iconFirst = true, labelClass = '' } = {}) {
  const label = document.createElement('span');
  if (labelClass) label.className = labelClass;
  label.textContent = text;
  el.replaceChildren(...(iconFirst ? [svgIcon(markup), label] : [label, svgIcon(markup)]));
  return el;
}

export const clear = el => {
  el.replaceChildren();
  return el;
};

export function safeImageSrc(value) {
  if (typeof value !== 'string' || !value) return null;
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value) && value.length < 60000) return value;
  try {
    return new URL(value).protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

export const safeVersion = value => (typeof value === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(value) ? value : null);
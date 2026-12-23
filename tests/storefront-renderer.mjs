import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const compile = (file) => ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
// Each renderer keeps its own state across prop changes. Child components remain opaque.
function renderer(code, name, { cart = {}, router = {} } = {}) {
  const states = [];
  let cursor = 0;
  const hooks = {
    ...React, useEffect() {}, useMemo: (fn) => fn(), useRef: (current) => ({ current }),
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [states[index], (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    },
  };
  function load(path) {
    if (path === 'react') return hooks;
    if (path === 'next/navigation') return { useRouter: () => router };
    if (path === '@/hooks/use-focus-trap') return { useFocusTrap() {} };
    if (path === '@/context/CartContext') return { useCart: () => cart };
    if (path === 'motion/react') return { AnimatePresence: 'div', motion: new Proxy({}, { get: (_, tag) => tag }) };
    if (path === 'next/link') return { __esModule: true, default: 'a' };
    if (path === '@/context/UserContext') return { useUser: () => ({ isAuthenticated: true, userId: 'test' }) };
    if (['@/lib/http-client', '@/lib/content-messages', '@/lib/address-book', '@/lib/order-ui'].includes(path)) return {};
    if (path.startsWith('@/lib/')) {
      const exports = {};
      new Function('require', 'exports', compile(path.slice(2) + '.ts'))(load, exports);
      return exports;
    }
    if (path.startsWith('@/components/') || path === './SmartShipping' || path === 'lucide-react') {
      return new Proxy({}, { get: (_, key) => key });
    }
    return require(path);
  }
  const exports = {};
  new Function('require', 'exports', code)(load, exports);
  return (props) => {
    cursor = 0;
    return exports[name](props);
  };
}

function nodes(node) {
  return React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(nodes)] : [];
}
function text(node) {
  return React.isValidElement(node) ? React.Children.toArray(node.props.children).map(text).join('') : String(node);
}

export { compile, renderer, nodes, text };

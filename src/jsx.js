/**
 * 浏览器端 JSX / ES2022+ 运行时编译内核（SWC wasm，按需加载）。
 * 依赖 @swc/wasm-web 仅在 ensureSwcReady 时动态 import；acorn 与 trace-mapping 仅在需要源码定位时动态 import。
 */

export const SWC_TARGET = 'es2022';

let swcModule = null;
let swcReadyPromise = null;
let locateModules = null;
let locateReadyPromise = null;

/** 加载并初始化 SWC wasm，只初始化一次；可传 wasm 地址 / 字节覆盖默认资源路径 */
export const ensureSwcReady = moduleOrPath => {
  if (!swcReadyPromise) {
    swcReadyPromise = import('@swc/wasm-web')
      .then(async module => {
        const init = module.default;
        if (typeof init === 'function') {
          await init(moduleOrPath === undefined ? undefined : { module_or_path: moduleOrPath });
        }
        swcModule = module;
        return module;
      })
      .catch(error => {
        swcReadyPromise = null;
        throw error;
      });
  }
  return swcReadyPromise;
};

export const getSwcModule = () => {
  if (!swcModule) {
    throw new Error('SWC 编译器尚未初始化，请先 await ensureSwcReady()');
  }
  return swcModule;
};

/** 加载源码定位所需依赖（acorn + trace-mapping），只初始化一次；不使用 enableSourceLocate 时可完全不调用 */
export const ensureLocateReady = () => {
  if (!locateReadyPromise) {
    locateReadyPromise = Promise.all([import('acorn'), import('@jridgewell/trace-mapping')])
      .then(([acorn, traceMapping]) => {
        locateModules = { acorn, traceMapping };
        return locateModules;
      })
      .catch(error => {
        locateReadyPromise = null;
        throw error;
      });
  }
  return locateReadyPromise;
};

const getLocateModules = () => {
  if (!locateModules) {
    throw new Error('源码定位依赖尚未初始化，请先 await ensureLocateReady()');
  }
  return locateModules;
};

/** 从 SWC 源码帧的 `^` 指示行对齐算出 0 起始列 */
const resolveCaretColumn = message => {
  const lines = message.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const caretIndex = line.indexOf('^');
    if (caretIndex < 0) {
      continue;
    }
    const colonIndex = line.indexOf(':');
    if (colonIndex < 0) {
      continue;
    }
    const sourceLine = lines[index - 1] || '';
    const barIndex = sourceLine.indexOf('|');
    const base = barIndex >= 0 ? barIndex : colonIndex;
    return Math.max(0, caretIndex - base - 2);
  }
  return 0;
};

/** SWC 抛的是纯字符串（含 `-[file:line:col]` 与源码帧），整理成带 loc 的 SyntaxError 供错误面板使用 */
export const normalizeSwcError = rawError => {
  const message = rawError instanceof Error ? rawError.message : String(rawError ?? '');
  const error = new Error(message);
  error.name = 'SyntaxError';
  const locMatch = message.match(/,-\[(.*?):(\d+):(\d+)\]/);
  if (locMatch) {
    error.loc = { line: Number(locMatch[2]), column: resolveCaretColumn(message) };
  }
  return error;
};

const isReactCreateElement = node => node?.type === 'CallExpression' && node.callee?.type === 'MemberExpression' && !node.callee.computed && node.callee.object?.name === 'React' && node.callee.property?.name === 'createElement';

const getExistingPropNames = node => {
  const names = [];
  (node.properties || []).forEach(prop => {
    if (prop.computed || !prop.key) {
      return;
    }
    if (prop.key.type === 'Identifier') {
      names.push(prop.key.name);
    } else if (prop.key.type === 'Literal') {
      names.push(String(prop.key.value));
    }
  });
  return names;
};

const formatAttrEntries = attrs =>
  Object.entries(attrs)
    .map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(String(value))}`)
    .join(', ');

const formatEntries = entries => entries.map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(String(value))}`).join(', ');

/**
 * 把 data-live-* 注入 React.createElement 的 props 参数。
 * props 内部可能嵌套其他 JSX，因此只做插入，不覆盖原有 props 内容，避免改写互相重叠。
 */
const createPropsEdits = (node, attrs) => {
  const propsArg = node.arguments[1];
  const entries = [];
  if (propsArg?.type === 'ObjectExpression') {
    const existed = getExistingPropNames(propsArg);
    Object.keys(attrs).forEach(key => {
      if (!existed.includes(key)) {
        entries.push([key, attrs[key]]);
      }
    });
    if (!entries.length) {
      return [];
    }
    const lastProp = propsArg.properties[propsArg.properties.length - 1];
    if (!lastProp) {
      return [{ start: propsArg.start + 1, end: propsArg.start + 1, text: ` ${formatEntries(entries)} ` }];
    }
    return [{ start: lastProp.end, end: lastProp.end, text: `, ${formatEntries(entries)}` }];
  }

  const attrObject = `{ ${formatAttrEntries(attrs)} }`;
  if (!propsArg) {
    return [
      {
        start: node.arguments[0].end,
        end: node.arguments[0].end,
        text: `, ${attrObject}`
      }
    ];
  }
  if (propsArg.type === 'Literal' && propsArg.value == null) {
    return [{ start: propsArg.start, end: propsArg.end, text: attrObject }];
  }
  if (propsArg.type === 'SpreadElement') {
    return [];
  }
  return [
    { start: propsArg.start, end: propsArg.start, text: 'Object.assign({}, ', wrap: 'open' },
    { start: propsArg.end, end: propsArg.end, text: `, ${attrObject})` }
  ];
};

/**
 * 将 SWC source map 反查回原始 JSX 标签位置，向 React.createElement 的 props 注入
 * data-live-line / data-live-column / data-live-file，供预览双击定位源码。
 * 调用前需确保 ensureLocateReady() 已完成。
 */
export const injectSourceLocate = (code, map, options = {}) => {
  const { acorn, traceMapping } = getLocateModules();
  const { TraceMap, originalPositionFor } = traceMapping;
  const { file, lineOffset = 0, wrapPrefix = '' } = options;
  let ast;
  try {
    ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch (error) {
    return code;
  }

  const traceMap = new TraceMap(map);
  const edits = [];
  const visit = node => {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (isReactCreateElement(node)) {
      const tag = node.arguments[0];
      if (tag?.loc) {
        const position = originalPositionFor(traceMap, {
          line: tag.loc.start.line,
          column: tag.loc.start.column
        });
        if (position.line != null) {
          const line = position.line - lineOffset;
          let column = position.column;
          if (position.line === 1 && wrapPrefix) {
            column = Math.max(1, column - wrapPrefix.length);
          }
          if (line >= 1) {
            const attrs = {
              'data-live-line': String(line),
              'data-live-column': String(column)
            };
            if (file) {
              attrs['data-live-file'] = String(file);
            }
            createPropsEdits(node, attrs).forEach(edit => {
              edits.push(Object.assign(edit, { order: edits.length }));
            });
          }
        }
      }
    }
    Object.keys(node).forEach(key => {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'range') {
        return;
      }
      visit(node[key]);
    });
  };
  visit(ast);

  if (!edits.length) {
    return code;
  }
  // 从后往前应用；同一位置先处理替换，包裹前缀让外层留在最前，其余让外层留在最后
  edits.sort((a, b) => {
    if (a.start !== b.start) {
      return b.start - a.start;
    }
    if (a.end !== b.end) {
      return b.end - a.end;
    }
    if (a.wrap === 'open' || b.wrap === 'open') {
      if (a.wrap !== b.wrap) {
        return a.wrap === 'open' ? 1 : -1;
      }
      return b.order - a.order;
    }
    return a.order - b.order;
  });
  return edits.reduce((result, edit) => `${result.slice(0, edit.start)}${edit.text}${result.slice(edit.end)}`, code);
};

/**
 * 同步编译 JSX / ES2022+ 代码。
 * 调用前须 ensureSwcReady() 已完成；启用 enableSourceLocate 时还须 ensureLocateReady() 已完成。
 * @param {string} source 源码
 * @param {object} options
 * @param {string} [options.filename] 用于报错与 source map 的文件名
 * @param {string} [options.file] 写入 data-live-file 的源文件名
 * @param {boolean} [options.enableSourceLocate=false] 是否注入 data-live-line/column/file
 * @param {number} [options.lineOffset=0] 源码行偏移（如外层包裹前缀占用的行数）
 * @param {string} [options.wrapPrefix] 外层包裹前缀（如 'render('），用于修正首行列号
 * @param {string} [options.target='es2022'] 输出语法目标
 * @param {boolean} [options.sourceMaps] 是否生成 source map，默认与 enableSourceLocate 一致
 * @param {boolean} [options.minify=false] 是否压缩产物
 * @returns {{ code: string, map?: string }}
 */
export const compileJsxSync = (source, options = {}) => {
  const { filename, file, enableSourceLocate = false, lineOffset = 0, wrapPrefix, target = SWC_TARGET, sourceMaps = enableSourceLocate, minify = false } = options;
  const swc = getSwcModule();
  let output;
  try {
    output = swc.transformSync(String(source ?? ''), {
      jsc: {
        parser: { syntax: 'ecmascript', jsx: true },
        transform: {
          react: {
            runtime: 'classic',
            pragma: 'React.createElement',
            pragmaFrag: 'React.Fragment'
          }
        },
        target
      },
      module: { type: 'es6' },
      sourceMaps,
      filename: filename || file || 'runtime.jsx',
      minify
    });
  } catch (error) {
    throw normalizeSwcError(error);
  }
  const code = enableSourceLocate && output.map ? injectSourceLocate(output.code, output.map, { file, lineOffset, wrapPrefix }) : output.code;
  return { code, map: output.map };
};

/** 异步编译 JSX / ES2022+ 代码，自动完成 SWC（及启用定位时的 acorn / trace-mapping）按需加载 */
export const compileJsx = async (source, options = {}) => {
  await ensureSwcReady();
  if (options.enableSourceLocate) {
    await ensureLocateReady();
  }
  return compileJsxSync(source, options);
};

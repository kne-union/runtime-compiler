/**
 * 浏览器端 SCSS / CSS 运行时编译内核（sass，按需加载）。
 * 依赖 sass 仅在 ensureSassReady / compileScss 时动态 import。
 */

let sassModule = null;
let sassCompileString = null;
let sassReadyPromise = null;

const resolveCompileString = module => {
  const compileString = module?.compileString || module?.default?.compileString;
  if (typeof compileString !== 'function') {
    throw new Error('当前环境的 sass 不支持 compileString');
  }
  return compileString;
};

/** 加载 sass，只初始化一次 */
export const ensureSassReady = () => {
  if (!sassReadyPromise) {
    sassReadyPromise = import('sass')
      .then(module => {
        sassCompileString = resolveCompileString(module);
        sassModule = module;
        return module;
      })
      .catch(error => {
        sassReadyPromise = null;
        throw error;
      });
  }
  return sassReadyPromise;
};

export const getSassModule = () => {
  if (!sassModule) {
    throw new Error('Sass 编译器尚未初始化，请先 await ensureSassReady()');
  }
  return sassModule;
};

const toFileUrl = value => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (value instanceof URL) {
    return value;
  }
  const text = String(value);
  try {
    return new URL(text);
  } catch (error) {
    return new URL(`file:///${text.replace(/^\/+/, '')}`);
  }
};

const resolveSyntax = (filename, syntax) => {
  if (syntax) {
    return syntax;
  }
  return filename && /\.css$/i.test(filename) ? 'css' : 'scss';
};

/** 将 sass 异常规范化为带 loc（1 起始行 / 0 起始列）与 file 的 SyntaxError */
export const normalizeSassError = (rawError, options = {}) => {
  const message = rawError?.message || rawError?.sassMessage || String(rawError ?? '');
  const error = new Error(message);
  error.name = 'SyntaxError';
  const span = rawError?.span;
  if (span?.start) {
    error.loc = { line: span.start.line + 1, column: span.start.column };
    let file = options.file;
    if (span.url?.pathname) {
      try {
        file = decodeURIComponent(span.url.pathname.replace(/^\//, ''));
      } catch (decodeError) {
        file = span.url.pathname.replace(/^\//, '');
      }
    }
    if (file) {
      error.file = file;
    }
    error.span = span;
  } else if (options.file) {
    error.file = options.file;
  }
  if (rawError instanceof Error) {
    error.cause = rawError;
  }
  return error;
};

/**
 * 同步编译 SCSS / CSS 字符串。
 * 调用前须 ensureSassReady() 已完成。
 * @param {string} source 样式源码
 * @param {object} options
 * @param {string} [options.filename] 文件名，用于默认 url 与报错定位
 * @param {string} [options.file] 报错定位的兜底文件名
 * @param {'scss'|'css'} [options.syntax] 语法，默认按 filename 后缀推导（.css → css，其余 scss）
 * @param {string|URL} [options.url] sass 解析相对路径所用的基础 url
 * @param {Array} [options.importers] 自定义 importer，透传给 sass compileString
 * @param {object} [options.compileOptions] 其余透传给 sass compileString 的选项（如 loadPaths / functions / logger）
 * @returns {string} 编译后的 css 文本
 */
export const compileScssSync = (source, options = {}) => {
  const { filename, file, syntax, url, importers, compileOptions = {} } = options;
  const sourceName = filename || file;
  const compileString = sassCompileString || resolveCompileString(getSassModule());
  const resolvedUrl = toFileUrl(url) || toFileUrl(sourceName);
  try {
    const result = compileString(String(source ?? ''), {
      ...compileOptions,
      syntax: resolveSyntax(sourceName, syntax),
      ...(resolvedUrl ? { url: resolvedUrl } : {}),
      ...(importers ? { importers } : {})
    });
    return typeof result.css === 'string' ? result.css : String(result.css ?? '');
  } catch (error) {
    throw normalizeSassError(error, { file: sourceName || file });
  }
};

/** 异步编译 SCSS / CSS 字符串，自动完成 sass 按需加载；仅按需场景会引入 sass */
export const compileScss = async (source, options = {}) => {
  await ensureSassReady();
  return compileScssSync(source, options);
};

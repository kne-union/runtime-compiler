# runtime-compiler

### 描述

浏览器端运行时编译内核：基于 SWC wasm 编译 JSX（target es2022），基于 sass 编译 SCSS/CSS，大型编译器依赖均按需动态加载

### 关键词

runtime-compiler, swc, wasm, jsx, sass, scss, compiler

### 安装

```shell
npm i --save @kne/runtime-compiler
```

### 概述

#### 描述

浏览器端运行时编译内核：基于 SWC wasm 编译 JSX（默认 `target: 'es2022'`），基于 sass 编译 SCSS / CSS，大型编译器依赖全部按需动态加载。

#### 安装

```shell
npm i --save @kne/runtime-compiler
```

#### 概述

`@kne/runtime-compiler` 把「浏览器里实时把用户写的 JSX / SCSS 编译成可执行代码」抽成独立包，供 `@kne/live-package`、`@kne/example-driver` 等运行时共用，不依赖 React、DOM 与远程组件：

- **JSX 编译**（`@kne/runtime-compiler/jsx`）：`@swc/wasm-web` 完成 JSX → `React.createElement`（classic runtime），默认目标语法 `es2022`（保留 `async/await`、`?.`、`??`、class 字段），不再降级到 ES5；支持 `sourceMaps` 与可选的源码定位注入
- **SCSS / CSS 编译**（`@kne/runtime-compiler/scss`）：`sass` 的现代 API `compileString`，支持自定义 `importers`、`url`、`syntax` 透传
- **按需加载**：`@swc/wasm-web`、`sass`、`acorn`、`@jridgewell/trace-mapping` 全部声明在 `dependencies` 并被外置，只在函数内动态 `import()`，首屏不加载编译器体积
- **子路径入口**：`@kne/runtime-compiler/jsx` 与 `@kne/runtime-compiler/scss` 可按需单独引入，只用 JSX 编译时不会触发 sass 相关依赖的加载
- **错误规范化**：SWC 的字符串错误与 sass 的 `span` 错误统一规范化为带 `loc` / `file` 的 `SyntaxError`，便于错误面板直接展示行列与源码帧
- **源码定位**：SWC 不支持 JS AST 插件，改为解析生成代码 AST，用 source map 反查 JSX 标签位置并注入 `data-live-line` / `data-live-column` / `data-live-file`（`acorn` 与 `@jridgewell/trace-mapping` 仅在启用定位时加载）


### 示例

#### 示例代码

- JSX 实时编译与源码定位
- 基于 @swc/wasm-web（target es2022）实时编译 JSX，默认保留可选链、空值合并等现代语法；开启 enableSourceLocate 时按 source map 注入 data-live-line/column/file
- _RuntimeCompiler(@kne/current-lib_runtime-compiler)[import * as _RuntimeCompiler from "@kne/runtime-compiler"]

```jsx
const { useState, useEffect } = React;
const { compileJsx } = _RuntimeCompiler;

const defaultSource = &#96;render(
  <div style={{ padding: 12, border: '1px solid #d9d9d9', borderRadius: 6 }}>
    <h3 style={{ margin: 0 }}>SWC wasm 运行时编译</h3>
    <p>Hello, {name}!</p>
  </div>
);&#96;;

const BaseExample = () => {
  const [source, setSource] = useState(defaultSource);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    compileJsx(source, { filename: 'demo.jsx', file: 'demo.jsx', enableSourceLocate: true })
      .then(result => {
        if (!cancelled) {
          setOutput(result.code);
          setError('');
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  return (
    <div>
      <textarea
        value={source}
        onChange={e => setSource(e.target.value)}
        style={{ width: '100%', height: 160, fontFamily: 'monospace', fontSize: 12 }}
      />
      <p style={{ margin: '8px 0', color: '#666', fontSize: 12 }}>实时编译结果（target: es2022，已注入 data-live-* 定位属性）：</p>
      {error ? (
        <pre style={{ color: '#cf1322', whiteSpace: 'pre-wrap' }}>{error}</pre>
      ) : (
        <pre style={{ background: '#f6f8fa', padding: 12, overflow: 'auto', fontSize: 12 }}>{output}</pre>
      )}
    </div>
  );
};

render(<BaseExample />);

```

- SCSS 在线编译
- 基于 sass compileString 实时编译 SCSS，sass 按需动态加载；支持自定义 importers 与 url，编译错误带行列定位
- _RuntimeCompiler(@kne/current-lib_runtime-compiler)[import * as _RuntimeCompiler from "@kne/runtime-compiler"]

```jsx
const { useState, useEffect } = React;
const { compileScss } = _RuntimeCompiler;

const defaultSource = &#96;$primary: #1677ff;

.card {
  padding: 8px;
  color: $primary;
  border-radius: 4px;
  &:hover {
    opacity: 0.8;
  }
}&#96;;

const ScssExample = () => {
  const [source, setSource] = useState(defaultSource);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    compileScss(source, { filename: 'style.scss' })
      .then(css => {
        if (!cancelled) {
          setOutput(css);
          setError('');
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err.message);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  return (
    <div>
      <textarea
        value={source}
        onChange={e => setSource(e.target.value)}
        style={{ width: '100%', height: 160, fontFamily: 'monospace', fontSize: 12 }}
      />
      <p style={{ margin: '8px 0', color: '#666', fontSize: 12 }}>编译后的 CSS（sass 按需加载）：</p>
      {error ? (
        <pre style={{ color: '#cf1322', whiteSpace: 'pre-wrap' }}>{error}</pre>
      ) : (
        <pre style={{ background: '#f6f8fa', padding: 12, overflow: 'auto', fontSize: 12 }}>{output}</pre>
      )}
    </div>
  );
};

render(<ScssExample />);

```

### API

#### JSX 编译

| 导出 | 类型 | 说明 |
|----|----|----|
| `SWC_TARGET` | `string` | 默认编译目标，值为 `'es2022'` |
| `ensureSwcReady(moduleOrPath?)` | `Promise<object>` | 动态加载 `@swc/wasm-web` 并初始化 wasm，只初始化一次；可传 wasm 地址 / `Uint8Array` 覆盖默认资源路径 |
| `getSwcModule()` | `object` | 获取已初始化的 SWC 模块，未初始化时抛错 |
| `ensureLocateReady()` | `Promise<object>` | 动态加载源码定位所需依赖（`acorn`、`@jridgewell/trace-mapping`），只初始化一次 |
| `compileJsx(source, options?)` | `Promise<{ code, map }>` | 异步编译 JSX / ES2022+ 代码；自动完成 SWC（及启用定位时的定位依赖）按需加载 |
| `compileJsxSync(source, options?)` | `{ code, map }` | 同步编译；调用前须 `await ensureSwcReady()`，启用 `enableSourceLocate` 时还须 `await ensureLocateReady()` |
| `injectSourceLocate(code, map, options?)` | `string` | 将 source map 反查回原始 JSX 标签位置，向 `React.createElement` 的 props 注入 `data-live-line` / `data-live-column` / `data-live-file`；调用前须 `await ensureLocateReady()` |
| `normalizeSwcError(rawError)` | `SyntaxError` | 将 SWC 抛出的字符串 / Error 规范化为带 `loc` 的 `SyntaxError` |

##### compileJsx / compileJsxSync 选项

| 属性 | 类型 | 默认值 | 说明 |
|----|----|----|----|
| `filename` | `string` | `'runtime.jsx'` | 传给 SWC 的文件名，用于报错与 source map |
| `file` | `string` | - | 写入 `data-live-file` 的源文件名 |
| `enableSourceLocate` | `boolean` | `false` | 是否注入 `data-live-line/column/file`（双击定位用） |
| `lineOffset` | `number` | `0` | 源码行偏移（外层包裹前缀占用的行数） |
| `wrapPrefix` | `string` | - | 外层包裹前缀（如 `'render('`），用于修正首行列号 |
| `target` | `string` | `'es2022'` | 输出语法目标，SWC 支持 `es5` ~ `es2022` |
| `sourceMaps` | `boolean` | 同 `enableSourceLocate` | 是否生成 source map |
| `minify` | `boolean` | `false` | 是否压缩产物 |

#### SCSS / CSS 编译

| 导出 | 类型 | 说明 |
|----|----|----|
| `ensureSassReady()` | `Promise<object>` | 动态加载 `sass` 并缓存，只初始化一次 |
| `getSassModule()` | `object` | 获取已初始化的 sass 模块，未初始化时抛错 |
| `compileScss(source, options?)` | `Promise<string>` | 异步编译 SCSS / CSS，自动完成 `sass` 按需加载，返回 css 文本 |
| `compileScssSync(source, options?)` | `string` | 同步编译，调用前须 `await ensureSassReady()` |
| `normalizeSassError(rawError, options?)` | `SyntaxError` | 将 sass 错误规范化为带 `loc`（1 起始行 / 0 起始列）、`file`、`span` 的 `SyntaxError` |

##### compileScss / compileScssSync 选项

| 属性 | 类型 | 默认值 | 说明 |
|----|----|----|----|
| `filename` | `string` | - | 文件名，用于默认 `url` 与报错定位 |
| `file` | `string` | - | 报错定位兜底文件名 |
| `syntax` | `'scss' \| 'css'` | 按 `filename` 后缀推导 | 样式语法，`.css` 默认 `'css'`，其余默认 `'scss'` |
| `url` | `string \| URL` | 由 `filename` 推导的 `file://` 地址 | sass 解析相对路径的基础 url |
| `importers` | `Array` | - | 自定义 importer，透传给 sass `compileString`（如运行时按文件表解析 `@use` / `@import`） |
| `compileOptions` | `object` | `{}` | 其余透传给 sass `compileString` 的选项（如 `loadPaths`、`functions`、`logger`） |

#### 子路径入口

```js
// 只用 JSX 编译，不会引入 sass
import { compileJsx, ensureSwcReady } from '@kne/runtime-compiler/jsx';

// 只用样式编译，不会引入 SWC
import { compileScss } from '@kne/runtime-compiler/scss';

// 也可以从包根统一引入
import { compileJsx, compileScss } from '@kne/runtime-compiler';
```

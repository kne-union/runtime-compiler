## JSX 编译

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

### compileJsx / compileJsxSync 选项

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

## SCSS / CSS 编译

| 导出 | 类型 | 说明 |
|----|----|----|
| `ensureSassReady()` | `Promise<object>` | 动态加载 `sass` 并缓存，只初始化一次 |
| `getSassModule()` | `object` | 获取已初始化的 sass 模块，未初始化时抛错 |
| `compileScss(source, options?)` | `Promise<string>` | 异步编译 SCSS / CSS，自动完成 `sass` 按需加载，返回 css 文本 |
| `compileScssSync(source, options?)` | `string` | 同步编译，调用前须 `await ensureSassReady()` |
| `normalizeSassError(rawError, options?)` | `SyntaxError` | 将 sass 错误规范化为带 `loc`（1 起始行 / 0 起始列）、`file`、`span` 的 `SyntaxError` |

### compileScss / compileScssSync 选项

| 属性 | 类型 | 默认值 | 说明 |
|----|----|----|----|
| `filename` | `string` | - | 文件名，用于默认 `url` 与报错定位 |
| `file` | `string` | - | 报错定位兜底文件名 |
| `syntax` | `'scss' \| 'css'` | 按 `filename` 后缀推导 | 样式语法，`.css` 默认 `'css'`，其余默认 `'scss'` |
| `url` | `string \| URL` | 由 `filename` 推导的 `file://` 地址 | sass 解析相对路径的基础 url |
| `importers` | `Array` | - | 自定义 importer，透传给 sass `compileString`（如运行时按文件表解析 `@use` / `@import`） |
| `compileOptions` | `object` | `{}` | 其余透传给 sass `compileString` 的选项（如 `loadPaths`、`functions`、`logger`） |

## 子路径入口

```js
// 只用 JSX 编译，不会引入 sass
import { compileJsx, ensureSwcReady } from '@kne/runtime-compiler/jsx';

// 只用样式编译，不会引入 SWC
import { compileScss } from '@kne/runtime-compiler/scss';

// 也可以从包根统一引入
import { compileJsx, compileScss } from '@kne/runtime-compiler';
```

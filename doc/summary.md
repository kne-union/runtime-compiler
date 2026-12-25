### 描述

浏览器端运行时编译内核：基于 SWC wasm 编译 JSX（默认 `target: 'es2022'`），基于 sass 编译 SCSS / CSS，大型编译器依赖全部按需动态加载。

### 安装

```shell
npm i --save @kne/runtime-compiler
```

### 概述

`@kne/runtime-compiler` 把「浏览器里实时把用户写的 JSX / SCSS 编译成可执行代码」抽成独立包，供 `@kne/live-package`、`@kne/example-driver` 等运行时共用，不依赖 React、DOM 与远程组件：

- **JSX 编译**（`@kne/runtime-compiler/jsx`）：`@swc/wasm-web` 完成 JSX → `React.createElement`（classic runtime），默认目标语法 `es2022`（保留 `async/await`、`?.`、`??`、class 字段），不再降级到 ES5；支持 `sourceMaps` 与可选的源码定位注入
- **SCSS / CSS 编译**（`@kne/runtime-compiler/scss`）：`sass` 的现代 API `compileString`，支持自定义 `importers`、`url`、`syntax` 透传
- **按需加载**：`@swc/wasm-web`、`sass`、`acorn`、`@jridgewell/trace-mapping` 全部声明在 `dependencies` 并被外置，只在函数内动态 `import()`，首屏不加载编译器体积
- **子路径入口**：`@kne/runtime-compiler/jsx` 与 `@kne/runtime-compiler/scss` 可按需单独引入，只用 JSX 编译时不会触发 sass 相关依赖的加载
- **错误规范化**：SWC 的字符串错误与 sass 的 `span` 错误统一规范化为带 `loc` / `file` 的 `SyntaxError`，便于错误面板直接展示行列与源码帧
- **源码定位**：SWC 不支持 JS AST 插件，改为解析生成代码 AST，用 source map 反查 JSX 标签位置并注入 `data-live-line` / `data-live-column` / `data-live-file`（`acorn` 与 `@jridgewell/trace-mapping` 仅在启用定位时加载）

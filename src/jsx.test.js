import fs from 'fs';
import path from 'path';
import { SWC_TARGET, ensureSwcReady, ensureLocateReady, compileJsx, compileJsxSync, normalizeSwcError, injectSourceLocate } from './jsx';

const wasmPath = path.join(__dirname, '../node_modules/@swc/wasm-web/wasm_bg.wasm');

beforeAll(async () => {
  await ensureSwcReady(fs.readFileSync(wasmPath));
});

describe('@kne/runtime-compiler/jsx', () => {
  test('默认目标为 es2022，保留可选链、空值合并与箭头函数', () => {
    expect(SWC_TARGET).toBe('es2022');
    const { code, map } = compileJsxSync(`render(<Card title="活动">{data?.list ?? []}</Card>);`, {
      filename: 'demo.jsx'
    });
    expect(code).toContain('?.');
    expect(code).toContain('??');
    expect(map).toBeUndefined();
  });

  test('可通过 options.target 降级到 es2015', () => {
    const { code } = compileJsxSync(`render(<Card>{data?.list ?? []}</Card>);`, {
      filename: 'demo.jsx',
      target: 'es2015'
    });
    expect(code).not.toContain('?.');
    expect(code).not.toContain('??');
  });

  test('enableSourceLocate 注入 data-live-line/column/file', async () => {
    await ensureLocateReady();
    const source = `render(\n<Card title="活动">\n  <Row count={1} />\n</Card>\n);`;
    const { code, map } = compileJsxSync(source, {
      filename: 'demo.jsx',
      file: 'demo.jsx',
      enableSourceLocate: true,
      lineOffset: 1,
      wrapPrefix: 'render('
    });
    expect(typeof map).toBe('string');
    expect(code).toContain('"data-live-line": "1"');
    expect(code).toContain('"data-live-column": "1"');
    expect(code).toContain('"data-live-file": "demo.jsx"');
    expect(code).toContain('"data-live-line": "2"');
  });

  test('compileJsx 自动初始化 swc 与定位依赖', async () => {
    const { code } = await compileJsx(`render(<div>hello {name}</div>);`, {
      filename: 'async.jsx',
      file: 'async.jsx',
      enableSourceLocate: true
    });
    expect(code).toContain('"data-live-file": "async.jsx"');
  });

  test('injectSourceLocate 处理对象 props、null props 与 spread props', async () => {
    await ensureLocateReady();
    const source = `render(<div>\n  <A count={1} />\n  <B {...rest} />\n  <C />\n</div>);`;
    const { code, map } = compileJsxSync(source, { filename: 'inject.jsx', enableSourceLocate: true });
    expect(code).toContain('"data-live-line"');
    // spread props 经 SWC 编译为 Object.assign({}, rest) 后可继续合并定位属性
    expect(code).toContain('React.createElement(B, Object.assign({}, rest');
    expect(injectSourceLocate(code, map, { file: 'again.jsx' })).toContain('"data-live-file": "again.jsx"');
  });

  test.each(['es2022', 'es2016'])('injectSourceLocate 处理 props 内嵌套的 JSX（%s）', async target => {
    await ensureLocateReady();
    const source = `render(
<Card title={<span>hi</span>} list={[<A icon={<B />} />, <C />]}>
  <D {...{ extra: <E count={1} /> }} />
  <F {...make(<G />)} />
</Card>
);`;
    const { code } = compileJsxSync(source, { filename: 'nested.jsx', file: 'nested.jsx', enableSourceLocate: true, lineOffset: 1, wrapPrefix: 'render(', target });
    const React = { createElement: (type, props, ...children) => ({ type, props, children }) };
    let result;
    const scope = { React, Card: 'Card', A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', make: value => ({ value }) };
    // eslint-disable-next-line no-new-func
    new Function('render', ...Object.keys(scope), code)(
      value => {
        result = value;
      },
      ...Object.values(scope)
    );

    const [d, f] = result.children;
    const nodes = [result, result.props.title, result.props.list[0], result.props.list[0].props.icon, result.props.list[1], d, d.props.extra, f, f.props.value];
    nodes.forEach(node => {
      expect(node.props['data-live-file']).toBe('nested.jsx');
    });
    expect(d.props['data-live-line']).toBe('2');
    expect(f.props['data-live-line']).toBe('3');
  });

  test('语法错误规范化为带 loc 的 SyntaxError', () => {
    let error;
    try {
      compileJsxSync(`render(<div>\n  {a b}\n</div>);`, { filename: 'err.jsx' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('SyntaxError');
    expect(error.loc.line).toBeGreaterThan(0);
    expect(typeof error.loc.column).toBe('number');
    expect(error.message).toContain('err.jsx');
  });

  test('normalizeSwcError 兼容 Error 与纯字符串', () => {
    const fromString = normalizeSwcError('x Expected \n ,-[a.jsx:2:3]\n2 | foo\n  |   ^');
    expect(fromString.name).toBe('SyntaxError');
    expect(fromString.loc.line).toBe(2);
    const fromError = normalizeSwcError(new Error('boom'));
    expect(fromError.message).toBe('boom');
    expect(fromError.loc).toBeUndefined();
  });
});

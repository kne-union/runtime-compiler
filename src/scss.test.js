import { ensureSassReady, compileScss, compileScssSync, normalizeSassError } from './scss';

beforeAll(async () => {
  await ensureSassReady();
});

describe('@kne/runtime-compiler/scss', () => {
  test('编译 SCSS 变量与嵌套', async () => {
    const css = await compileScss('$primary: #1677ff;\n.box {\n  color: $primary;\n  &:hover { opacity: 0.8; }\n}', {
      filename: 'style.scss'
    });
    expect(css).toContain('.box');
    expect(css).toContain('color: #1677ff');
    expect(css).toContain('.box:hover');
  });

  test('filename 为 .css 时默认按 css 语法编译', () => {
    const css = compileScssSync('.plain { color: red; }', { filename: 'plain.css' });
    expect(css).toContain('.plain');
    expect(css).toContain('color: red');
  });

  test('支持自定义 importer 按文件表解析相对引用', async () => {
    const files = {
      'main.scss': '@use "./mixins" as *;\n.box { @include flex; }',
      'mixins.scss': '@mixin flex { display: flex; }'
    };
    const css = await compileScss(files['main.scss'], {
      filename: 'main.scss',
      importers: [
        {
          canonicalize(url, context) {
            const from = decodeURIComponent(context?.containingUrl?.pathname || '').replace(/^\//, '');
            const dir = from.includes('/') ? from.slice(0, from.lastIndexOf('/') + 1) : '';
            let name = url.replace(/^\.\//, '');
            if (!name.endsWith('.scss')) {
              name = `${name}.scss`;
            }
            return new URL(`file:///${dir}${name}`);
          },
          load(url) {
            const contents = files[url.pathname.replace(/^\//, '')];
            return contents == null ? null : { contents, syntax: 'scss' };
          }
        }
      ]
    });
    expect(css).toContain('display: flex');
  });

  test('编译错误规范化为带 loc 与 file 的 SyntaxError', async () => {
    let error;
    try {
      await compileScss('.box { color: $missing; }', { filename: 'bad.scss' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('SyntaxError');
    expect(error.file).toBe('bad.scss');
    expect(error.loc).toEqual({ line: 1, column: 14 });
    expect(error.span).toBeTruthy();
  });

  test('normalizeSassError 对非 sass 异常兜底', () => {
    const error = normalizeSassError('raw failure', { file: 'x.scss' });
    expect(error.message).toBe('raw failure');
    expect(error.file).toBe('x.scss');
    expect(error.loc).toBeUndefined();
  });
});

const { useState, useEffect } = React;
const { compileJsx } = _RuntimeCompiler;

const defaultSource = `render(
  <div style={{ padding: 12, border: '1px solid #d9d9d9', borderRadius: 6 }}>
    <h3 style={{ margin: 0 }}>SWC wasm 运行时编译</h3>
    <p>Hello, {name}!</p>
  </div>
);`;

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
      <textarea value={source} onChange={e => setSource(e.target.value)} style={{ width: '100%', height: 160, fontFamily: 'monospace', fontSize: 12 }} />
      <p style={{ margin: '8px 0', color: '#666', fontSize: 12 }}>实时编译结果（target: es2022，已注入 data-live-* 定位属性）：</p>
      {error ? <pre style={{ color: '#cf1322', whiteSpace: 'pre-wrap' }}>{error}</pre> : <pre style={{ background: '#f6f8fa', padding: 12, overflow: 'auto', fontSize: 12 }}>{output}</pre>}
    </div>
  );
};

render(<BaseExample />);

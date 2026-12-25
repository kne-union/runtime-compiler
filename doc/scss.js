const { useState, useEffect } = React;
const { compileScss } = _RuntimeCompiler;

const defaultSource = `$primary: #1677ff;

.card {
  padding: 8px;
  color: $primary;
  border-radius: 4px;
  &:hover {
    opacity: 0.8;
  }
}`;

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
      <textarea value={source} onChange={e => setSource(e.target.value)} style={{ width: '100%', height: 160, fontFamily: 'monospace', fontSize: 12 }} />
      <p style={{ margin: '8px 0', color: '#666', fontSize: 12 }}>编译后的 CSS（sass 按需加载）：</p>
      {error ? <pre style={{ color: '#cf1322', whiteSpace: 'pre-wrap' }}>{error}</pre> : <pre style={{ background: '#f6f8fa', padding: 12, overflow: 'auto', fontSize: 12 }}>{output}</pre>}
    </div>
  );
};

render(<ScssExample />);

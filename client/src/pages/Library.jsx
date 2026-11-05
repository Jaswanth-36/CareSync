import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/client';
import Icon from '../components/Icon';

export function Library() {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [data, setData] = useState({ categories: [], items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setError('');
      api.get('/library', { params: { q, category } })
        .then((r) => setData(r.data))
        .catch(() => setError('Could not load the library (offline?)'))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q, category]);

  return (
    <>
      <h2 className="page-title">Health Library</h2>
      <p className="muted pad-b">Plain-language guides on taking medicines safely. Curated by CareSync - no public posts, no advice from strangers.</p>

      <div className="search card">
        <Icon name="search" size={20} />
        <input placeholder="Search guides, e.g. missed dose" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the library" />
        {q && <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear"><Icon name="x" size={18} /></button>}
      </div>

      <div className="chips wrap pad-b">
        <button className={`chip ${category === '' ? 'on' : ''}`} onClick={() => setCategory('')}>All</button>
        {data.categories.map((c) => <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}
      </div>

      {loading && <div className="card empty"><p>Loading...</p></div>}
      {error && <div className="card empty"><p>{error}</p></div>}
      {!loading && !error && data.items.length === 0 && <div className="card empty"><p>No guides match your search.</p></div>}

      <div className="articles">
        {data.items.map((a) => (
          <Link key={a.slug} to={`/library/${a.slug}`} className="card article-card">
            <span className="badge cat">{a.category}</span>
            <h4>{a.title}</h4>
            <p className="muted">{a.summary}</p>
            <small className="muted">{a.readMinutes} min read</small>
          </Link>
        ))}
      </div>
    </>
  );
}

export function Article() {
  const { slug } = useParams();
  const [a, setA] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setA(null);
    setError('');
    api.get(`/library/${slug}`).then((r) => setA(r.data)).catch((e) => setError(e.response?.status === 404 ? 'This guide does not exist.' : 'Could not load (offline?)'));
  }, [slug]);

  if (error) return <div className="card empty"><h3>{error}</h3><Link className="btn primary" to="/library">Back to library</Link></div>;
  if (!a) return <div className="card empty"><p>Loading...</p></div>;

  return (
    <>
      <Link to="/library" className="btn ghost sm back">← Library</Link>
      <article className="card prose">
        <span className="badge cat">{a.category}</span>
        <h2>{a.title}</h2>
        <small className="muted">{a.readMinutes} min read</small>
        {a.body.map((s) => (
          <section key={s.heading}>
            <h3>{s.heading}</h3>
            <p>{s.text}</p>
          </section>
        ))}
        <div className="disclaimer"><Icon name="alert" size={16} /> General information only. It does not replace advice from your doctor or pharmacist, or your medicine&apos;s own leaflet.</div>
      </article>
      {a.related?.length > 0 && (
        <>
          <h3 className="section-title">Related guides</h3>
          <div className="articles">
            {a.related.map((r) => (
              <Link key={r.slug} to={`/library/${r.slug}`} className="card article-card"><h4>{r.title}</h4><p className="muted">{r.summary}</p></Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}

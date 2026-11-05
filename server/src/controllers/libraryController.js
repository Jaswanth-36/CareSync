const articles = require('../data/library');

const brief = ({ body, ...rest }) => rest; // list view has no body

exports.list = (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  const category = String(req.query.category || '');
  const items = articles.filter(
    (a) =>
      (!category || a.category === category) &&
      (!q || `${a.title} ${a.summary} ${a.body.map((s) => `${s.heading} ${s.text}`).join(' ')}`.toLowerCase().includes(q))
  );
  res.json({ categories: [...new Set(articles.map((a) => a.category))], items: items.map(brief) });
};

exports.get = (req, res) => {
  const a = articles.find((x) => x.slug === req.params.slug);
  if (!a) return res.status(404).json({ message: 'Article not found' });
  const related = articles.filter((x) => x.category === a.category && x.slug !== a.slug).slice(0, 3).map(brief);
  res.json({ ...a, related });
};

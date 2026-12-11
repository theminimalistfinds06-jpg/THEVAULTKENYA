// GET /api/products
// Returns the active catalog from Supabase, ordered for display.
// Runs on the server only: SUPABASE_SERVICE_ROLE_KEY must never reach the browser.
//
// Required environment variables (Vercel -> Project Settings -> Environment Variables):
//   SUPABASE_URL                 e.g. https://mfleusbjubbyttitmdjn.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY    the project's service_role key

const COLUMNS = [
  'slug',
  'title',
  'category',
  'price_kes',
  'stock',
  'unit',
  'highlight',
  'description',
  'image_path',
  'images',
  'specs',
].join(',');

function toProduct(row) {
  const images = Array.isArray(row.images) && row.images.length
    ? row.images.filter((p) => typeof p === 'string')
    : (row.image_path ? [row.image_path] : []);
  return {
    slug: row.slug,
    name: row.title,
    category: row.category,
    price: row.price_kes,
    stock: row.stock,
    unit: row.unit,
    highlight: row.highlight || '',
    description: row.description || '',
    image: row.image_path || images[0] || null,
    images,
    specs: Array.isArray(row.specs) ? row.specs : [],
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('api/products: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set');
    return res.status(500).json({ error: 'Catalog is not configured' });
  }

  try {
    const endpoint = new URL('/rest/v1/products', supabaseUrl);
    endpoint.searchParams.set('select', COLUMNS);
    endpoint.searchParams.set('active', 'eq.true');
    endpoint.searchParams.set('order', 'sort_order.asc,created_at.asc');

    const upstream = await fetch(endpoint, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      console.error('api/products: Supabase responded with status', upstream.status);
      return res.status(502).json({ error: 'Could not load products' });
    }

    const rows = await upstream.json();
    const products = Array.isArray(rows) ? rows.map(toProduct) : [];

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Short edge cache: stock changes matter, so keep this fresh.
    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
    return res.status(200).json({ products });
  } catch (err) {
    console.error('api/products: request failed:', err && err.message);
    return res.status(502).json({ error: 'Could not load products' });
  }
};

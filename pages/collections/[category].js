import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import ProductCard from '../../components/ProductCard';

const categoryLabels = { apparel: 'Apparel', footwear: 'Footwear', electronics: 'Electronics', all: 'Shop ZELUX' };

export default function CollectionPage() {
  const router = useRouter();
  const { category } = router.query;
  const [allItems, setAllItems] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState('featured');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyDeals, setOnlyDeals] = useState(false);

  useEffect(() => {
    if (!category) return;
    fetch('/api/products-list')
      .then(r => r.json())
      .then(data => {
        const filtered = category === 'all' ? data : data.filter(p => p.category === category);
        const inStock = filtered.filter(p => p.inStock !== false);
        setAllItems(inStock);
        setItems(inStock);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [category]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setItems(allItems);
      return;
    }
    const q = searchQuery.toLowerCase();
    setItems(allItems.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.badge && p.badge.toLowerCase().includes(q)) ||
      p.category.toLowerCase().includes(q)
    ));
  }, [searchQuery, allItems]);

  const shown = [...items]
    .filter(p => (!maxPrice || Number(p.price) <= Number(maxPrice)) && (!onlyDeals || p.originalPrice > p.price))
    .sort((a, b) => {
      if (sort === 'price-asc') return a.price - b.price;
      if (sort === 'price-desc') return b.price - a.price;
      if (sort === 'discount') {
        const d = p => (p.originalPrice > p.price ? (p.originalPrice - p.price) / p.originalPrice : 0);
        return d(b) - d(a);
      }
      return 0;
    });

  return (
    <>
      <Navbar />
      <main className="pt-16 bg-zelux-navy min-h-screen">
        <div className="bg-zelux-navy-light border-b border-zelux-gray-mid/30 py-16 text-center relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-zelux-cyan/5 rounded-full blur-3xl"></div>
          <p className="text-xs tracking-widest uppercase text-zelux-cyan mb-3 relative">{category === 'all' ? 'Browse Everything' : 'Collection'}</p>
          <h1 className="font-display text-5xl font-light text-zelux-white relative glow-text">{categoryLabels[category] || category}</h1>

          <div className="relative max-w-md mx-auto mt-8 px-4">
            <div className="relative">
              <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zelux-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="w-full bg-zelux-navy-card border border-zelux-gray-mid/40 rounded-full pl-11 pr-4 py-3 text-sm text-zelux-white outline-none focus:border-zelux-cyan transition-colors"
              />
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          {!loading && allItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 mb-6 pb-4 border-b border-zelux-gray-mid/30 text-xs">
              <span className="text-zelux-gray mr-auto">{shown.length} result{shown.length === 1 ? '' : 's'}</span>
              <label className="flex items-center gap-2 text-zelux-gray cursor-pointer">
                <input type="checkbox" checked={onlyDeals} onChange={e => setOnlyDeals(e.target.checked)} /> Deals only
              </label>
              <select value={maxPrice} onChange={e => setMaxPrice(e.target.value)} className="bg-zelux-navy-card border border-zelux-gray-mid/40 rounded-lg px-3 py-2 text-zelux-white outline-none">
                <option value="">Any price</option>
                <option value="25">Under $25</option>
                <option value="50">Under $50</option>
                <option value="100">Under $100</option>
                <option value="200">Under $200</option>
              </select>
              <select value={sort} onChange={e => setSort(e.target.value)} className="bg-zelux-navy-card border border-zelux-gray-mid/40 rounded-lg px-3 py-2 text-zelux-white outline-none">
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Biggest discount</option>
              </select>
            </div>
          )}
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {[...Array(8)].map((_, i) => <div key={i} className="shimmer-bg rounded-xl aspect-[3/4]"></div>)}
            </div>
          ) : shown.length === 0 ? (
            <p className="text-center text-zelux-gray text-sm py-12">
              {searchQuery ? `No products found matching "${searchQuery}".` : 'No products found in this collection yet.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {shown.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

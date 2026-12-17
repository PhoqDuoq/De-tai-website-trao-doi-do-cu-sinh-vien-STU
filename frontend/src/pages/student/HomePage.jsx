import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Laptop,
  Calculator,
  Compass,
  Home,
  Bike,
  PlusCircle,
  Search,
  ShieldCheck,
  MapPin,
  Sparkles,
  TrendingUp,
  Tag,
  Clock,
  CheckCircle2,
  Package,
  SlidersHorizontal,
  Flame,
  X
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { listingApi } from '@/api/listingApi';
import { resolveAssetUrl } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge, VerificationBadge } from '@/components/ui/Badge';
import { formatVND, formatDate } from '@/lib/utils';

const CATEGORY_VISUALS = [
  { match: 'sach', icon: <BookOpen className="w-6 h-6 text-blue-600" />, color: 'bg-blue-50 hover:bg-blue-100 border-blue-200', desc: 'Giáo trình CNTT, Cơ khí, Điện tử, QTKD' },
  { match: 'dien-tu', icon: <Laptop className="w-6 h-6 text-indigo-600" />, color: 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200', desc: 'Laptop học tập, bàn phím, chuột, linh kiện' },
  { match: 'dung-cu-ve', icon: <Compass className="w-6 h-6 text-violet-600" />, color: 'bg-violet-50 hover:bg-violet-100 border-violet-200', desc: 'Thước T, bộ vẽ kỹ thuật, mô hình đồ án' },
  { match: 'kit-thuc-hanh', icon: <Sparkles className="w-6 h-6 text-amber-600" />, color: 'bg-amber-50 hover:bg-amber-100 border-amber-200', desc: 'Arduino, ESP32, cảm biến & linh kiện STU' },
  { match: 'do-dung-hoc-tap', icon: <Calculator className="w-6 h-6 text-emerald-600" />, color: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200', desc: 'Casio fx-580VNX, đồ dùng học tập STU' },
  { match: 'do-gia-dung', icon: <Home className="w-6 h-6 text-rose-600" />, color: 'bg-rose-50 hover:bg-rose-100 border-rose-200', desc: 'Bàn ghế học tập, nồi cơm, đồ phòng trọ' },
  { match: 'phuong-tien', icon: <Bike className="w-6 h-6 text-cyan-600" />, color: 'bg-cyan-50 hover:bg-cyan-100 border-cyan-200', desc: 'Xe đạp, mũ bảo hiểm, phương tiện SV' },
];

function getCategoryVisual(cat, idx) {
  const slug = (cat.slug || '').toLowerCase();
  const found = CATEGORY_VISUALS.find((v) => slug.includes(v.match));
  if (found) return found;
  return CATEGORY_VISUALS[idx % CATEGORY_VISUALS.length] || {
    icon: <Package className="w-6 h-6 text-slate-600" />,
    color: 'bg-slate-50 hover:bg-slate-100 border-slate-200',
    desc: 'Đồ dùng sinh viên STU',
  };
}

export function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('q') || searchParams.get('keyword') || '';

  const [liveListings, setLiveListings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [priceRange, setPriceRange] = useState('ALL'); // ALL, FREE, UNDER_100K, 100K_500K, OVER_500K
  const [selectedCondition, setSelectedCondition] = useState('ALL'); // ALL, BRAND_NEW, LIKE_NEW, USED_GOOD
  const [onlyToday, setOnlyToday] = useState(false);
  const [sortBy, setSortBy] = useState('newest'); // newest, price_asc, price_desc
  const [searchQuery, setSearchQuery] = useState(urlSearch);

  // Synchronize when search param in URL changes
  useEffect(() => {
    setSearchQuery(urlSearch);
  }, [urlSearch]);

  // Fetch active categories dynamically from MySQL
  useEffect(() => {
    async function fetchCategories() {
      try {
        const res = await listingApi.getCategories();
        if (res?.success && Array.isArray(res.data)) {
          setCategories(res.data);
        }
      } catch (err) {
        console.warn('Could not load categories:', err.message);
      }
    }
    fetchCategories();
  }, []);

  useEffect(() => {
    async function fetchLiveListings() {
      setIsLoading(true);
      try {
        const params = { size: 50, sortBy };
        if (urlSearch) params.search = urlSearch;
        if (selectedCategoryId) params.categoryId = selectedCategoryId;
        if (selectedCondition !== 'ALL') params.condition = selectedCondition;
        if (onlyToday) params.todayOnly = 'true';
        if (priceRange === 'FREE') {
          params.minPrice = 0;
          params.maxPrice = 0;
        } else if (priceRange === 'UNDER_100K') {
          params.minPrice = 0;
          params.maxPrice = 100000;
        } else if (priceRange === '100K_500K') {
          params.minPrice = 100000;
          params.maxPrice = 500000;
        } else if (priceRange === 'OVER_500K') {
          params.minPrice = 500000;
        }
        const res = await listingApi.getListings(params);
        if (res && res.data && res.data.content) {
          let rows = res.data.content;
          if (onlyToday) {
            const todayStr = new Date().toDateString();
            rows = rows.filter((item) => {
              const rawDate = item.createdAt || item.created_at;
              return rawDate ? new Date(rawDate).toDateString() === todayStr : false;
            });
          }
          setLiveListings(rows);
        } else {
          setLiveListings([]);
        }
      } catch (err) {
        console.warn('Could not load live listings:', err.message);
        setLiveListings([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchLiveListings();
  }, [urlSearch, selectedCategoryId, priceRange, selectedCondition, onlyToday, sortBy]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearchParams({ search: searchQuery.trim() });
    } else {
      setSearchParams({});
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchParams({});
  };

  const handleResetAllFilters = () => {
    setSelectedCategoryId(null);
    setPriceRange('ALL');
    setSelectedCondition('ALL');
    setOnlyToday(false);
    setSortBy('newest');
    handleClearSearch();
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    Boolean(selectedCategoryId) ||
    priceRange !== 'ALL' ||
    selectedCondition !== 'ALL' ||
    onlyToday ||
    sortBy !== 'newest';

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Banner Section */}
      <section className="relative overflow-hidden bg-gradient-to-r from-stu-blue via-blue-700 to-indigo-800 text-white py-16 px-4 sm:px-6 lg:px-8 shadow-sm">
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Cổng Trao Đổi Đồ Dùng Cũ - Trường Đại Học Công Nghệ Sài Gòn</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
              Trao đổi đồ dùng sinh viên tiện lợi, tiết kiệm & an toàn
            </h1>

            <p className="text-base sm:text-lg text-blue-100 max-w-2xl leading-relaxed">
              Giải pháp kết nối mua bán giáo trình, dụng cụ kỹ thuật, laptop và đồ dùng sinh viên ngay tại khuôn viên trường STU (180 Cao Lỗ).
            </p>

            {/* Prominent Hero Search Bar */}
            <form onSubmit={handleHeroSearch} className="pt-2 max-w-2xl">
              <div className="relative flex items-center bg-white rounded-2xl p-1.5 shadow-2xl border border-white/40 text-slate-800">
                <Search className="w-5 h-5 text-slate-400 ml-3 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm giáo trình CNTT, máy tính Casio, kit Arduino, laptop, đồ dùng STU..."
                  className="w-full px-3 py-2.5 text-sm sm:text-base bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full mr-1 cursor-pointer"
                    title="Xóa tìm kiếm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="px-5 shrink-0 rounded-xl"
                >
                  Tìm kiếm
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/listings/create">
                <Button variant="accent" size="lg" leftIcon={<PlusCircle className="w-5 h-5" />}>
                  Đăng tin miễn phí
                </Button>
              </Link>

              {!isAuthenticated ? (
                <Link to="/register">
                  <Button variant="outline" size="lg" className="border-white/40 text-white bg-white/10 hover:bg-white/20">
                    Đăng ký tài khoản STU
                  </Button>
                </Link>
              ) : (
                <Link to="/verify-student">
                  <Button variant="outline" size="lg" className="border-white/40 text-white bg-white/10 hover:bg-white/20">
                    Xác thực thẻ sinh viên
                  </Button>
                </Link>
              )}
            </div>

            {/* Quick stats / Highlights */}
            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-white/10 max-w-lg">
              <div>
                <p className="text-2xl font-black text-amber-300">100%</p>
                <p className="text-xs text-blue-200">Sinh viên STU</p>
              </div>
              <div>
                <p className="text-2xl font-black text-amber-300">0 VNĐ</p>
                <p className="text-xs text-blue-200">Phí giao dịch P2P</p>
              </div>
              <div>
                <p className="text-2xl font-black text-amber-300">180</p>
                <p className="text-xs text-blue-200">Cao Lỗ, Quận 8</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Categories Grid */}
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Tag className="w-5 h-5 text-stu-blue" />
                <span>Danh mục đồ dùng phổ biến</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Tìm kiếm đồ dùng phù hợp theo nhu cầu học tập</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {categories.map((cat, idx) => {
              const visual = getCategoryVisual(cat, idx);
              const isSelected = selectedCategoryId === cat.id;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(isSelected ? null : cat.id)}
                  className={`p-3.5 rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer flex flex-col items-center text-center group ${visual.color} ${
                    isSelected ? 'ring-2 ring-stu-blue shadow-md border-stu-blue font-bold' : ''
                  }`}
                >
                  <div className="p-2.5 rounded-2xl bg-white shadow-2xs mb-2 group-hover:scale-110 transition-transform">
                    {visual.icon}
                  </div>
                  <h3 className="text-xs font-bold text-slate-800 leading-snug line-clamp-2">{cat.name}</h3>
                  <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{visual.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Advanced Filter Bar: Price Range, Item Condition, Sort */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 shrink-0">
              <SlidersHorizontal className="w-4 h-4 text-stu-blue" />
              <span>Bộ lọc nâng cao:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <select
                aria-label="Lọc theo khoảng giá"
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-stu-blue"
              >
                <option value="ALL">Mức giá: Tất cả</option>
                <option value="FREE">Miễn phí / Trao đổi (0 đ)</option>
                <option value="UNDER_100K">Dưới 100.000 đ</option>
                <option value="100K_500K">100.000 đ – 500.000 đ</option>
                <option value="OVER_500K">Trên 500.000 đ</option>
              </select>

              <select
                aria-label="Lọc theo độ mới"
                value={selectedCondition}
                onChange={(e) => setSelectedCondition(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-stu-blue"
              >
                <option value="ALL">Tình trạng: Tất cả</option>
                <option value="BRAND_NEW">Mới 100%</option>
                <option value="LIKE_NEW">Mới 99% (Như mới)</option>
                <option value="USED_GOOD">Đã sử dụng - Còn tốt</option>
              </select>

              <select
                aria-label="Sắp xếp tin đăng"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-stu-blue"
              >
                <option value="newest">Sắp xếp: Nổi bật & Mới nhất</option>
                <option value="price_asc">Giá: Thấp đến cao</option>
                <option value="price_desc">Giá: Cao đến thấp</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyToday((prev) => !prev)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  onlyToday
                    ? 'bg-stu-blue text-white border-stu-blue shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-stu-blue/40 hover:text-stu-blue'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Tin đăng hôm nay</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="text-xs font-semibold text-rose-600 hover:bg-rose-100 flex items-center gap-1 cursor-pointer bg-rose-50 px-3 py-2 rounded-xl border border-rose-200"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Đặt lại bộ lọc</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Featured Listings Feed */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-stu-orange" />
                <span>
                  {searchQuery
                    ? `Kết quả tìm kiếm: "${searchQuery}"`
                    : selectedCategoryId
                    ? `Danh mục: ${categories.find((c) => c.id === selectedCategoryId)?.name || ''}`
                    : 'Tin đăng mới nhất từ sinh viên'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isLoading
                  ? 'Đang tải dữ liệu tin đăng từ hệ thống STU...'
                  : `Hiển thị ${liveListings.length} tin đăng đang mở trao đổi tại khuôn viên trường STU`}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {hasActiveFilters ? (
                <button
                  onClick={handleResetAllFilters}
                  className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Xóa bộ lọc & từ khóa</span>
                </button>
              ) : (
                <Link
                  to="/listings/create"
                  className="text-xs font-semibold text-stu-blue hover:text-stu-darkBlue transition-colors"
                >
                  Đăng tin mới →
                </Link>
              )}
            </div>
          </div>

          {(() => {
            const displayListings = liveListings.filter((item) => {
              const isUnavailable =
                item.status === 'SOLD' ||
                item.status === 'TRADING' ||
                item.status === 'IN_TRANSACTION' ||
                item.status === 'RESERVED' ||
                item.status === 'PENDING_MEETUP' ||
                item.status === 'HIDDEN';
              return !isUnavailable;
            });

            if (isLoading) {
              return (
                <div className="py-12 text-center text-sm text-slate-400">
                  Đang tải danh sách đồ dùng sinh viên STU...
                </div>
              );
            }

            if (displayListings.length === 0) {
              return (
                <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center max-w-lg mx-auto space-y-4 my-8">
                  <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                    <Search className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">
                      Không tìm thấy món đồ nào phù hợp
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Hãy thử thay đổi bộ lọc giá, tình trạng hoặc từ khóa tìm kiếm (ví dụ: giáo trình, casio, arduino, laptop...).
                    </p>
                  </div>
                  {hasActiveFilters ? (
                    <Button variant="outline" size="sm" onClick={handleResetAllFilters}>
                      Xem tất cả đồ dùng STU
                    </Button>
                  ) : (
                    <Link to="/listings/create">
                      <Button variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                        Đăng bài bán đồ ngay
                      </Button>
                    </Link>
                  )}
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {displayListings.map((item) => (
                  <Link
                    to={`/listings/${item.id}`}
                    key={item.id}
                    className="block group"
                  >
                    <Card className="h-full overflow-hidden group-hover:border-stu-blue/40 shadow-xs hover:shadow-md transition-all">
                      {/* Image Section */}
                      <div className="h-44 bg-slate-100 flex items-center justify-center relative overflow-hidden">
                        {item.primaryImageUrl ? (
                          <img
                            src={resolveAssetUrl(item.primaryImageUrl)}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="text-center p-4">
                            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-1 group-hover:scale-110 transition-transform" />
                            <span className="text-[11px] text-slate-400 font-medium">
                              {item.categoryName || item.category || 'Đồ dùng STU'}
                            </span>
                          </div>
                        )}
                        {Boolean(item.isBoosted || item.is_boosted) && (
                          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold shadow-xs flex items-center gap-1">
                            <Flame className="w-3 h-3" /> Nổi bật
                          </span>
                        )}
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-white/90 backdrop-blur-xs text-[10px] font-semibold text-slate-700 shadow-2xs">
                          {item.itemCondition === 'BRAND_NEW'
                            ? 'Mới 100%'
                            : item.itemCondition === 'LIKE_NEW'
                            ? 'Mới 99%'
                            : item.condition || 'Còn tốt'}
                        </span>
                      </div>

                      <CardContent className="p-4 space-y-2.5">
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-stu-blue transition-colors">
                          {item.title}
                        </h3>

                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-extrabold text-stu-orange">
                            {formatVND(item.price)}
                          </span>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {item.createdAt
                              ? formatDate(item.createdAt).split(' ')[1] || 'Hôm nay'
                              : item.time || 'Vừa đăng'}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                          <div className="flex items-center gap-1.5 truncate max-w-[140px]">
                            <span className="font-medium truncate">
                              {item.sellerName || item.seller || 'Sinh viên STU'}
                            </span>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                          </div>

                          <span className="flex items-center gap-1 text-[10px] text-slate-400 flex-shrink-0 truncate max-w-[120px]">
                            <MapPin className="w-3 h-3 text-stu-blue flex-shrink-0" />
                            <span className="truncate">
                              {item.locationNotes || item.location || 'STU'}
                            </span>
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            );
          })()}
        </section>

        {/* 3 Pillars of Safety Section */}
        <section className="rounded-3xl bg-slate-900 text-white p-8 sm:p-12">
          <div className="max-w-3xl mb-8">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">Tiêu chí an toàn</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">Giao dịch an tâm ngay tại khuôn viên trường</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              STU Marketplace được thiết kế nhằm giải quyết vấn đề lừa đảo, ép giá khi sinh viên mua bán trên các nhóm mạng xã hội trôi nổi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-stu-blue flex items-center justify-center text-white">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">100% Sinh viên STU</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Người bán bắt buộc phải xác minh thẻ sinh viên hợp lệ trước khi được duyệt đăng tin.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-stu-orange flex items-center justify-center text-white">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">Hẹn gặp tại trường</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Giao dịch trực tiếp tại Sảnh A, Thư viện, Căn tin STU (180 Cao Lỗ) an toàn, tránh bom hàng.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">Xác nhận 2 chiều</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Cả hai bên kiểm tra hàng và xác nhận hoàn tất giao dịch trên hệ thống để đảm bảo minh bạch.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

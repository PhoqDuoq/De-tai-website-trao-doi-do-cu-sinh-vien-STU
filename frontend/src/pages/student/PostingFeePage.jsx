import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Rocket,
  CheckCircle,
  CreditCard,
  Zap,
  Info,
  Package,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/api/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatVND } from '@/lib/utils';

export function PostingFeePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlListingId = searchParams.get('listingId');
  const { user } = useAuth();
  const { toast } = useToast();

  const [packages, setPackages] = useState([]);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [myListings, setMyListings] = useState([]);
  const [selectedListingId, setSelectedListingId] = useState(urlListingId ? Number(urlListingId) : '');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [pkgRes, listRes] = await Promise.all([
          apiClient.get('/api/v1/billing/packages'),
          apiClient.get('/api/v1/listings/my-listings'),
        ]);

        if (pkgRes?.data?.data && Array.isArray(pkgRes.data.data) && pkgRes.data.data.length > 0) {
          const mapped = pkgRes.data.data.map((p) => ({
            id: p.id,
            name: p.name,
            duration: `Hiển thị ${p.duration_days} ngày`,
            durationDays: p.duration_days,
            price: Number(p.price),
            description: p.description,
            badge: Number(p.price) === 0 ? 'Miễn phí SV' : p.duration_days >= 7 ? 'Được chuộng nhất' : 'Bán nhanh',
            popular: p.duration_days >= 7 && Number(p.price) > 0,
          }));
          setPackages(mapped);
          setSelectedPackage(mapped[mapped.length - 1]);
        }

        const listingsArr = listRes?.data?.data?.content || [];
        setMyListings(listingsArr);
        if (urlListingId && listingsArr.some((l) => Number(l.id) === Number(urlListingId))) {
          setSelectedListingId(Number(urlListingId));
        } else if (listingsArr.length > 0) {
          const activeFirst = listingsArr.find((l) => l.status === 'ACTIVE') || listingsArr[0];
          setSelectedListingId(activeFirst.id);
        }
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Không thể tải cấu hình gói phí dịch vụ'));
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [urlListingId]);

  const handleConfirmPayment = async () => {
    if (!selectedPackage) return;
    if (!selectedListingId) {
      toast.warning('Bạn chưa có tin đăng nào. Vui lòng đăng tin trước khi kích hoạt gói đẩy tin nổi bật!');
      return;
    }
    setIsProcessing(true);
    try {
      const res = await apiClient.post('/api/v1/billing/boost', {
        packageId: selectedPackage.id,
        listingId: Number(selectedListingId),
      });
      const inv = res?.data?.data?.invoiceCode ? ` (Hóa đơn ${res.data.data.invoiceCode})` : '';
      toast.success(`Kích hoạt ${selectedPackage.name} thành công${inv}! Tin đăng đã được ghim nổi bật trên sàn STU.`);
      setTimeout(() => {
        navigate('/my-listings');
      }, 1000);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể kích hoạt gói đẩy tin'));
    } finally {
      setIsProcessing(false);
    }
  };

  const studentCodeDisplay = user?.studentCode || 'SVSTU';
  const qrData = `STU_MARKET_BOOST_${studentCodeDisplay}_L${selectedListingId || 0}_${selectedPackage?.price || 0}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-50 text-stu-blue">
            Dịch vụ tiếp cận & Đẩy tin
          </span>
          <h1 className="text-2xl font-black text-slate-900 mt-2">
            Thanh toán phí dịch vụ & Đẩy tin nổi bật
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Ghim tin ưu tiên hiển thị đầu trang chủ cho cộng đồng sinh viên Trường Đại học Công nghệ Sài Gòn
          </p>
        </div>

        <Link to="/my-listings">
          <button className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer">
            Về quản lý tin của tôi
          </button>
        </Link>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          Đang tải danh sách gói dịch vụ và tin đăng của bạn...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-5">
            {/* Step 1: Select user's own listing */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-stu-blue" />
                <span>1. Chọn tin đăng của bạn cần đẩy nổi bật</span>
              </h2>
              {myListings.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-3">
                  <span>Bạn chưa có tin đăng nào trên sàn STU. Hãy đăng tin trước khi chọn gói đẩy tin.</span>
                  <Link to="/listings/create" className="px-3 py-1.5 rounded-lg bg-stu-blue text-white font-bold shrink-0">
                    Đăng tin ngay
                  </Link>
                </div>
              ) : (
                <select
                  value={selectedListingId}
                  onChange={(e) => setSelectedListingId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-stu-blue"
                >
                  {myListings.map((l) => (
                    <option key={l.id} value={l.id}>
                      #{l.id} — {l.title} ({formatVND(l.price)} • {l.status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Step 2: Select package */}
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Zap className="w-4 h-4 text-stu-orange" />
                <span>2. Lựa chọn gói tiếp cận cho tin đăng</span>
              </h2>

              {packages.map((pkg) => {
                const isSelected = selectedPackage?.id === pkg.id;
                return (
                  <div
                    key={pkg.id}
                    onClick={() => setSelectedPackage(pkg)}
                    className={`p-5 rounded-3xl border-2 transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative ${
                      isSelected
                        ? 'border-stu-blue bg-blue-50/40 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{pkg.name}</span>
                        <span className="text-[11px] bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full font-semibold">
                          {pkg.duration}
                        </span>
                        {pkg.popular && (
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                            Phổ biến
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 max-w-lg">{pkg.description}</p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0">
                      <div
                        className={`font-black text-lg ${
                          pkg.price === 0 ? 'text-emerald-600' : 'text-stu-orange'
                        }`}
                      >
                        {pkg.price === 0 ? 'Miễn phí' : formatVND(pkg.price)}
                      </div>
                      <span className={`text-[11px] font-bold ${isSelected ? 'text-stu-blue' : 'text-slate-400'}`}>
                        {isSelected ? '✓ Đang chọn' : 'Nhấp để chọn'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs text-slate-600 flex items-start gap-3">
              <Info className="w-5 h-5 text-stu-blue shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold text-slate-800">Quy định minh bạch của hệ thống STU:</span>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Sinh viên STU được đăng tin thường hoàn toàn miễn phí. Giao dịch mua bán đồ dùng giữa sinh viên diễn ra trực tiếp 0% phí tại khuôn viên 180 Cao Lỗ — hệ thống không giữ tiền trung gian (no P2P escrow).
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Checkout Summary & Dynamic VietQR */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between space-y-6">
            <div>
              <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-stu-blue" />
                <span>Chi tiết thanh toán</span>
              </h3>

              {selectedPackage && (
                <div className="space-y-3 text-xs mt-4">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Sinh viên thực hiện:</span>
                    <span className="font-bold text-slate-800 text-right">
                      {user?.fullName || 'Sinh viên STU'} ({studentCodeDisplay})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tin đăng áp dụng:</span>
                    <span className="font-bold text-slate-800 text-right max-w-[170px] truncate">
                      {myListings.find((l) => Number(l.id) === Number(selectedListingId))?.title || 'Chưa chọn'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Gói dịch vụ:</span>
                    <span className="font-bold text-stu-blue text-right max-w-[170px] truncate">
                      {selectedPackage.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Thời gian duy trì:</span>
                    <span className="font-semibold text-slate-700">{selectedPackage.duration}</span>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                    <span className="font-bold text-slate-700 text-sm">Tổng thanh toán:</span>
                    <span className="text-2xl font-black text-stu-orange">
                      {selectedPackage.price === 0 ? '0 đ' : formatVND(selectedPackage.price)}
                    </span>
                  </div>
                </div>
              )}

              {selectedPackage && selectedPackage.price > 0 && (
                <div className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                  <div className="text-xs font-bold text-slate-800">Quét mã QR mô phỏng VietQR STU</div>
                  <div className="w-36 h-36 mx-auto bg-white p-2.5 rounded-2xl border border-slate-200 flex items-center justify-center shadow-xs">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrData)}`}
                      alt="VietQR STU"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Cú pháp: <span className="font-bold text-stu-blue">STU {studentCodeDisplay} L{selectedListingId || 0}</span>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleConfirmPayment}
              disabled={isProcessing || !selectedPackage || !selectedListingId}
              className="w-full py-3.5 px-4 rounded-xl bg-stu-blue hover:bg-stu-darkBlue disabled:opacity-50 text-white font-bold text-xs sm:text-sm transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              <span>
                {isProcessing
                  ? 'Đang xử lý hóa đơn...'
                  : selectedPackage?.price === 0
                  ? 'Kích hoạt gói miễn phí'
                  : 'Xác nhận thanh toán & Kích hoạt gói'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

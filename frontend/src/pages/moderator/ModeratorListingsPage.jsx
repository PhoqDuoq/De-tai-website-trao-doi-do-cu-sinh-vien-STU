import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  Eye,
  AlertTriangle,
  Building,
  RefreshCw,
  Search,
  Ban,
  X,
} from 'lucide-react';
import { apiClient, resolveAssetUrl, extractErrorMessage } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatVND, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';

export function ModeratorListingsPage() {
  const { toast } = useToast();
  const [listings, setListings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewListing, setPreviewListing] = useState(null);

  const fetchListings = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/api/v1/moderation/listings');
      if (res && res.data && res.data.data) {
        setListings(res.data.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh sách tin kiểm duyệt'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchListings();
  }, []);

  const handleSelectListing = (listing) => {
    setPreviewListing(listing);
    toast.info(`Thông báo sản phẩm: ${listing.title}`);
  };

  const handleUpdateStatus = async (listingId, newStatus) => {
    if (processingId) return;
    const targetListing = listings.find((l) => l.id === listingId) || previewListing;
    const targetTitle = targetListing?.title || `Tin #${listingId}`;
    let reason = '';
    if (newStatus === 'REJECTED') {
      const input = window.prompt('Nhập lý do từ chối tin đăng gửi đến sinh viên (tối thiểu 5 ký tự):');
      if (input === null) return;
      reason = input.trim();
      if (reason.length < 5) {
        toast.warning('Vui lòng nhập lý do từ chối tối thiểu 5 ký tự.');
        return;
      }
    } else if (newStatus === 'HIDDEN') {
      const input = window.prompt('Nhập lý do gỡ / ẩn bài đăng khỏi sàn STU:');
      if (input === null) return;
      reason = input.trim();
    }

    setProcessingId(listingId);
    try {
      await apiClient.patch(`/api/v1/moderation/listings/${listingId}`, { status: newStatus, reason });
      toast.success(
        newStatus === 'ACTIVE'
          ? `Đã duyệt hiển thị bài đăng "${targetTitle}" trên sàn STU!`
          : newStatus === 'HIDDEN'
          ? `Đã ẩn bài đăng "${targetTitle}" khỏi sàn STU!`
          : `Đã từ chối bài đăng "${targetTitle}" và gửi thông báo lý do cho sinh viên!`
      );
      setListings((prev) =>
        prev.map((l) => (l.id === listingId ? { ...l, status: newStatus } : l))
      );
      if (previewListing?.id === listingId) setPreviewListing(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Lỗi khi cập nhật trạng thái tin'));
    } finally {
      setProcessingId(null);
    }
  };

  const highlightedToeicListing = listings.find((l) =>
    l.title?.toLowerCase().includes('combo sách luyện thi toeic economy 1000 rc + lc')
  );

  const filteredListings = listings.filter((l) => {
    const matchesSearch =
      !searchQuery ||
      (l.title && l.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (l.sellerName && l.sellerName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (l.sellerStudentCode && l.sellerStudentCode.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus =
      filterStatus === 'ALL' ||
      (filterStatus === 'ACTIVE' && (l.status === 'ACTIVE' || l.status === 'PUBLISHED')) ||
      (filterStatus === 'PENDING' && (l.status === 'PENDING_APPROVAL' || l.status === 'PENDING' || l.status === 'DRAFT')) ||
      (filterStatus === 'REJECTED' && l.status === 'REJECTED') ||
      (filterStatus === 'HIDDEN' && l.status === 'HIDDEN');
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <FileCheck className="w-7 h-7 text-indigo-600" />
            <span>Kiểm Duyệt Tin Đăng Sản Phẩm Sinh Viên STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Xét duyệt nội dung bài đăng, ngăn chặn hàng giả, từ ngữ không phù hợp hoặc đồ dùng cấm trao đổi.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchListings}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="w-4 h-4" />}
        >
          Làm mới tin đăng
        </Button>
      </div>

      {/* Highlighted Listing Notification Banner (Title only, no price) */}
      {highlightedToeicListing && (
        <div
          onClick={() => toast.info(`Thông báo sản phẩm: ${highlightedToeicListing.title}`)}
          className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-3 text-indigo-900 cursor-pointer hover:bg-indigo-100/70 transition"
        >
          <div className="flex items-center gap-2.5 text-sm">
            <FileCheck className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>
              <strong>Thông báo tin đăng:</strong> {highlightedToeicListing.title}
            </span>
          </div>
          <span className="text-xs font-semibold text-indigo-600 whitespace-nowrap">
            Nhấn để hiện thông báo
          </span>
        </div>
      )}

      {/* Filter and Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên bài đăng, sinh viên hoặc MSSV..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50 focus:border-indigo-500 focus:outline-none"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="PENDING">Chờ duyệt (PENDING_APPROVAL / DRAFT)</option>
          <option value="ACTIVE">Đang hiển thị (ACTIVE)</option>
          <option value="REJECTED">Đã từ chối (REJECTED)</option>
          <option value="HIDDEN">Đã ẩn / Gỡ bài (HIDDEN)</option>
        </select>
      </div>

      {/* Listings Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <SyncedHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3.5 px-4">Sản phẩm</th>
                <th className="py-3.5 px-4">Người đăng</th>
                <th className="py-3.5 px-4">Giá bán</th>
                <th className="py-3.5 px-4">Điểm hẹn STU</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Quyết định kiểm duyệt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">
                    Đang tải danh sách bài đăng từ MySQL...
                  </td>
                </tr>
              ) : filteredListings.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-500">
                    Không có tin đăng nào cần kiểm duyệt
                  </td>
                </tr>
              ) : (
                filteredListings.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            resolveAssetUrl(l.primaryImageUrl) ||
                            'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80'
                          }
                          alt={l.title}
                          className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4
                            onClick={() => handleSelectListing(l)}
                            className="font-bold text-slate-900 truncate max-w-xs hover:text-indigo-600 cursor-pointer"
                          >
                            {l.title}
                          </h4>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">{l.categoryName || 'Đồ dùng học tập'}</span>
                            {Number(l.price) >= 10000000 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">
                                <AlertTriangle className="w-2.5 h-2.5" /> Giá &gt;10M
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{l.sellerName || 'Sinh viên STU'}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {l.sellerStudentCode ? `MSSV: ${l.sellerStudentCode}` : 'Sinh viên'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-black text-stu-orange whitespace-nowrap">
                      {formatVND(l.price)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 text-xs">
                      <div className="flex items-center gap-1">
                        <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[160px]">{l.location_notes || 'Sảnh A - STU'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          l.status === 'ACTIVE' || l.status === 'PUBLISHED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : l.status === 'SOLD'
                            ? 'bg-slate-100 text-slate-600'
                            : l.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700'
                            : l.status === 'HIDDEN'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {l.status === 'ACTIVE' || l.status === 'PUBLISHED'
                          ? 'Đã duyệt (ACTIVE)'
                          : l.status === 'SOLD'
                          ? 'Đã bán xong'
                          : l.status === 'REJECTED'
                          ? 'Đã từ chối'
                          : l.status === 'HIDDEN'
                          ? 'Đã gỡ / Ẩn bài'
                          : 'Chờ duyệt'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleSelectListing(l)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer inline-flex items-center"
                        title="Xem chi tiết"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {l.status !== 'ACTIVE' && l.status !== 'SOLD' && (
                        <button
                          disabled={processingId === l.id}
                          onClick={() => handleUpdateStatus(l.id, 'ACTIVE')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Duyệt</span>
                        </button>
                      )}
                      {l.status !== 'REJECTED' && l.status !== 'SOLD' && (
                        <button
                          disabled={processingId === l.id}
                          onClick={() => handleUpdateStatus(l.id, 'REJECTED')}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-600 border border-rose-200 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      )}
                      {l.status !== 'HIDDEN' && l.status !== 'SOLD' && (
                        <button
                          disabled={processingId === l.id}
                          onClick={() => handleUpdateStatus(l.id, 'HIDDEN')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Ẩn</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </SyncedHorizontalScroll>
      </div>

      {/* Preview Detail Modal */}
      {previewListing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-3xl p-6 shadow-2xl border border-slate-200 relative space-y-4 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setPreviewListing(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-xs font-mono text-slate-400">MÃ TIN #{previewListing.id} • {previewListing.status}</div>
            <h3 className="text-lg font-bold text-slate-900">{previewListing.title}</h3>
            <img
              src={resolveAssetUrl(previewListing.primaryImageUrl) || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600'}
              alt={previewListing.title}
              className="w-full h-56 object-cover rounded-2xl border border-slate-200"
            />
            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl whitespace-pre-line">
              {previewListing.description || 'Không có mô tả chi tiết.'}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setPreviewListing(null)}>Đóng</Button>
              {previewListing.status !== 'REJECTED' && (
                <Button variant="outline" size="sm" className="text-rose-600 border-rose-200" onClick={() => handleUpdateStatus(previewListing.id, 'REJECTED')}>
                  Từ chối
                </Button>
              )}
              {previewListing.status !== 'ACTIVE' && (
                <Button size="sm" className="bg-emerald-600 text-white" onClick={() => handleUpdateStatus(previewListing.id, 'ACTIVE')}>
                  Phê duyệt
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

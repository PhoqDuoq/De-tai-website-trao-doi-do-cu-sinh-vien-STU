import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  ShieldCheck,
  Star,
  MessageSquare,
  Handshake,
  Heart,
  Flag,
  Clock,
  Building,
  CheckCircle2,
  Tag,
  Share2,
  AlertTriangle,
  UploadCloud,
  Trash2,
  Image as ImageIcon,
  X
} from 'lucide-react';
import { apiClient, resolveAssetUrl, extractErrorMessage, uploadImageFile } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';
import { formatVND, formatDate, hasRole } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

export function ListingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();

  const isStaff = hasRole(user?.roles || [], 'ADMIN') || hasRole(user?.roles || [], 'MODERATOR');
  const isUnverifiedStudent =
    isAuthenticated &&
    Boolean(user) &&
    !isStaff &&
    user.verificationStatus !== 'VERIFIED' &&
    user.verificationStatus !== 'APPROVED';

  const handleTradingAction = (targetUrl, actionLabel) => {
    if (!isAuthenticated) {
      toast.warning(`Vui lòng đăng nhập tài khoản sinh viên STU để ${actionLabel}.`);
      navigate('/login', { state: { from: { pathname: `/listings/${id}` } } });
      return;
    }
    if (isUnverifiedStudent) {
      toast.warning(
        'Tài khoản của bạn chưa được xác thực thẻ sinh viên STU nên chưa thể mua bán hay nhắn tin thương lượng!'
      );
      navigate('/verify-student', {
        state: {
          from: { pathname: `/listings/${id}` },
          message:
            'Tài khoản chưa xác thực thẻ sinh viên STU không thể nhắn tin thương lượng hoặc đặt lịch hẹn mua bán. Vui lòng nộp ảnh thẻ SV để Ban Kiểm Duyệt xét duyệt!',
        },
      });
      return;
    }
    navigate(targetUrl);
  };

  const [listing, setListing] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFavorited, setIsFavorited] = useState(false);
  const [activeImage, setActiveImage] = useState('');
  const [showReportModal, setShowReportModal] = useState(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);

  const [reportForm, setReportForm] = useState({
    reason: 'SPAM',
    details: '',
    evidenceImageUrl: '',
  });

  useEffect(() => {
    const fetchListing = async () => {
      setIsLoading(true);
      try {
        const res = await apiClient.get(`/api/v1/listings/${id}`);
        if (res && res.data && res.data.data) {
          const data = res.data.data;
          setListing(data);
          if (data.images && data.images.length > 0) {
            setActiveImage(resolveAssetUrl(data.images[0].imageUrl));
          } else {
            setActiveImage(
              'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&auto=format&fit=crop&q=80'
            );
          }
        }
      } catch (err) {
        console.warn('Could not load listing detail:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchListing();
  }, [id]);

  const handleToggleFavorite = async () => {
    try {
      if (isFavorited) {
        await apiClient.delete(`/api/v1/favorites/${id}`);
        setIsFavorited(false);
        toast.info('Đã xóa khỏi danh sách yêu thích');
      } else {
        await apiClient.post(`/api/v1/favorites/${id}`);
        setIsFavorited(true);
        toast.success('Đã lưu vào danh sách yêu thích!');
      }
    } catch (err) {
      toast.error('Không thể cập nhật danh sách yêu thích');
    }
  };

  const handleOpenReportModal = () => {
    if (!isAuthenticated) {
      toast.warning('Vui lòng đăng nhập tài khoản sinh viên STU để gửi báo cáo vi phạm.');
      navigate('/login', { state: { from: { pathname: `/listings/${id}` } } });
      return;
    }
    if (user && listing && Number(listing.seller_id) === Number(user.id)) {
      toast.warning('Bạn không thể tự báo cáo tin đăng của chính mình.');
      return;
    }
    setShowReportModal(true);
  };

  const handleEvidenceFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
      toast.error('Chỉ chấp nhận ảnh định dạng JPG, PNG, WEBP hoặc GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh bằng chứng không được vượt quá 5MB.');
      e.target.value = '';
      return;
    }
    setIsUploadingEvidence(true);
    try {
      const url = await uploadImageFile(file, 'reports');
      setReportForm((prev) => ({ ...prev, evidenceImageUrl: url }));
      toast.success('Đã đính kèm ảnh bằng chứng thành công!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải ảnh bằng chứng lên hệ thống'));
    } finally {
      setIsUploadingEvidence(false);
      e.target.value = '';
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingReport || isUploadingEvidence) return;

    const cleanDetails = (reportForm.details || '').trim();
    if (cleanDetails.length < 10 || cleanDetails.length > 2000) {
      toast.error('Vui lòng mô tả chi tiết bằng chứng vi phạm (tối thiểu 10 ký tự, tối đa 2000 ký tự).');
      return;
    }

    const cleanEvidence = (reportForm.evidenceImageUrl || '').trim();
    if (cleanEvidence && !/^(https?:\/\/|\/api\/v1\/uploads\/)/i.test(cleanEvidence)) {
      toast.error('Đường dẫn ảnh bằng chứng không hợp lệ.');
      return;
    }

    setIsSubmittingReport(true);
    try {
      await apiClient.post('/api/v1/reports', {
        targetType: 'LISTING',
        targetId: Number(id),
        reason: reportForm.reason,
        details: cleanDetails,
        evidenceImageUrl: cleanEvidence || null,
      });
      toast.success('Báo cáo vi phạm đã được gửi đến Ban Kiểm Duyệt STU. Cảm ơn bạn!');
      setReportForm({ reason: 'SPAM', details: '', evidenceImageUrl: '' });
      setShowReportModal(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể gửi báo cáo vi phạm'));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-slate-400">
        Đang tải thông tin chi tiết sản phẩm...
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Không tìm thấy bài đăng</h2>
        <p className="text-xs text-slate-500">Món đồ này có thể đã được bán hoặc gỡ khỏi hệ thống.</p>
        <Link to="/">
          <Button variant="primary" size="sm">Về trang chủ</Button>
        </Link>
      </div>
    );
  }

  // Parse meetup location and time from location_notes
  const rawLoc = listing.location_notes || listing.locationNotes || 'Sảnh A - 180 Cao Lỗ, Phường 4, Quận 8';
  let displayLoc = rawLoc;
  let displayMeetupTime = 'Vui lòng liên hệ qua chức năng chat';

  if (rawLoc.includes(' • ')) {
    const parts = rawLoc.split(' • ');
    displayLoc = parts[0];
    displayMeetupTime = parts.slice(1).join(' • ');
  } else if (rawLoc.includes('(Khung giờ:')) {
    const m = rawLoc.match(/(.*?)\s*\(Khung giờ:\s*(.*?)\)/);
    if (m) {
      displayLoc = m[1];
      displayMeetupTime = m[2];
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Back button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-stu-blue transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>

        <span className="text-xs font-mono text-slate-400">
          Mã tin: #{listing.id} • STU MARKETPLACE
        </span>
      </div>

      {/* Main Product Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Image Gallery (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden aspect-[4/3] bg-slate-100 relative shadow-xs">
            <img
              src={activeImage}
              alt={listing.title}
              className="w-full h-full object-cover"
            />
            <span className="absolute top-4 left-4 bg-white/90 backdrop-blur-xs text-xs font-bold text-slate-800 px-3 py-1 rounded-full shadow-2xs">
              {listing.item_condition === 'BRAND_NEW'
                ? 'Mới 100%'
                : listing.item_condition === 'LIKE_NEW'
                ? 'Mới 99%'
                : 'Đã sử dụng - Còn tốt'}
            </span>
          </div>

          {/* Thumbnails if available */}
          {listing.images && listing.images.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {listing.images.map((img) => {
                const resolved = resolveAssetUrl(img.imageUrl);
                return (
                  <button
                    key={img.id}
                    onClick={() => setActiveImage(resolved)}
                    className={`w-18 h-18 rounded-2xl overflow-hidden border-2 transition shrink-0 ${
                      activeImage === resolved ? 'border-stu-blue shadow-xs' : 'border-slate-200'
                    }`}
                  >
                    <img src={resolved} alt="" className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Safety card */}
          <div className="p-4 rounded-2xl bg-slate-100/80 border border-slate-200 text-xs text-slate-600 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <span className="font-bold text-slate-900">Cam kết an toàn giao dịch tại STU:</span>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Toàn bộ người bán và người mua đều được xác thực thẻ sinh viên Trường Đại học Công nghệ Sài Gòn.
                Chỉ hẹn gặp trao đổi trực tiếp trong khuôn viên trường (180 Cao Lỗ) để kiểm tra đồ dùng thực tế.
              </p>
              <div className="pt-1.5 flex items-center justify-between border-t border-slate-200 text-slate-700">
                <span className="flex items-center gap-1.5 text-[11px]">
                  <Clock className="w-3.5 h-3.5 text-stu-blue shrink-0" />
                  <span><strong>Thời gian hẹn gặp:</strong> {displayMeetupTime}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleTradingAction(`/messages?listingId=${listing.id}`, 'nhắn tin thương lượng')}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-stu-blue hover:underline shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>Mở chat</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Pricing, Seller & Actions (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-stu-blue">
                {listing.categoryName || 'Đồ dùng học tập'}
              </span>
              <span className="text-xs text-slate-400">
                {listing.created_at ? formatDate(listing.created_at) : 'Hôm nay'}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
              {listing.title}
            </h1>

            <div className="text-3xl font-black text-stu-orange">
              {formatVND(listing.price)}
            </div>

            {/* Địa điểm hẹn gặp giao dịch an toàn tại STU */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-stu-blue shrink-0 shadow-2xs">
                  <Building className="w-5 h-5" />
                </div>
                <div className="text-xs flex-1">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                    Địa điểm hẹn gặp giao dịch an toàn tại STU:
                  </span>
                  <strong className="text-slate-900 font-bold text-sm block mt-0.5">
                    {displayLoc}
                  </strong>
                </div>
              </div>

              {/* Hướng dẫn thời gian hẹn gặp & Nút mở nhanh Chat */}
              <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <Clock className="w-4 h-4 text-stu-blue shrink-0" />
                  <span>
                    <strong>Thời gian hẹn gặp:</strong>{' '}
                    <span className="font-bold text-stu-blue">{displayMeetupTime}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleTradingAction(`/messages?listingId=${listing.id}`, 'nhắn tin thương lượng')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-stu-blue hover:bg-stu-darkBlue text-white text-xs font-bold transition shadow-xs shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Mở nhanh Chat</span>
                </button>
              </div>
            </div>

            {isUnverifiedStudent && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold">Tài khoản chưa xác thực sinh viên STU</p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Bạn chỉ có thể xem tin đăng. Vui lòng{' '}
                    <Link to="/verify-student" className="font-bold underline text-stu-blue">
                      xác thực thẻ sinh viên STU
                    </Link>{' '}
                    để mở khóa mua hàng, nhắn tin thương lượng và đăng tin bán.
                  </p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleTradingAction(`/messages?listingId=${listing.id}`, 'nhắn tin thương lượng')}
                className="w-full py-3 px-4 rounded-xl bg-stu-blue hover:bg-stu-darkBlue text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Nhắn tin thương lượng với người bán</span>
              </button>

              <button
                type="button"
                onClick={() => handleTradingAction(`/transactions?listingId=${listing.id}`, 'đề nghị hẹn gặp mua hàng')}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <Handshake className="w-4 h-4" />
                <span>Đề nghị hẹn gặp tại STU</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={handleToggleFavorite}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    isFavorited
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isFavorited ? 'fill-rose-500' : ''}`} />
                  <span>{isFavorited ? 'Đã lưu' : 'Lưu tin'}</span>
                </button>

                {(!user || Number(listing.seller_id) !== Number(user.id)) && (
                  <button
                    onClick={handleOpenReportModal}
                    className="py-2 px-3 rounded-xl border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Báo cáo tin</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Seller Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Thông tin người bán
            </span>

            <div className="flex items-center gap-3">
              {listing.sellerAvatarUrl ? (
                <img
                  src={resolveAssetUrl(listing.sellerAvatarUrl)}
                  alt={listing.sellerName}
                  className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-stu-blue text-white font-black text-lg flex items-center justify-center shrink-0">
                  {(listing.sellerName || 'SV').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-slate-900 text-sm truncate">
                    {listing.sellerName || 'Sinh viên STU'}
                  </h3>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                </div>
                <p className="text-xs text-slate-500 truncate">
                  {listing.sellerFaculty || 'Trường ĐH Công nghệ Sài Gòn'}
                  {listing.sellerStudentCode ? ` • ${listing.sellerStudentCode}` : ''}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[11px] flex-wrap">
                  <span className="text-amber-500 font-bold flex items-center gap-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {listing.sellerStats?.avgRating ? `${listing.sellerStats.avgRating} (${listing.sellerStats.reviewCount} đánh giá)` : 'Chưa có đánh giá'}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-500">
                    {listing.sellerStats?.activeListings ?? 0} tin đang bán
                  </span>
                </div>
              </div>
            </div>

            <Link to={`/seller-profile/${listing.seller_id}`}>
              <button className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer">
                Xem trang cá nhân người bán
              </button>
            </Link>
          </div>
        </div>
      </div>

      {/* Description Section */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
        <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
          <Tag className="w-5 h-5 text-stu-blue" />
          <span>Mô tả chi tiết đồ dùng</span>
        </h2>
        <div className="text-slate-700 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
          {listing.description || 'Chưa có mô tả chi tiết từ người bán.'}
        </div>
      </div>

      {/* REPORT VIOLATION MODAL */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-3xl p-6 shadow-2xl border border-slate-200 relative animate-in zoom-in-95">
            <button
              type="button"
              onClick={() => setShowReportModal(false)}
              className="absolute top-4 right-4 p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-rose-600 mb-1">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-lg font-bold">Báo cáo vi phạm tin đăng</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Báo cáo sẽ được chuyển thẳng đến Ban Cố vấn và Phòng Công tác Sinh viên STU để xử lý.
            </p>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Lý do vi phạm *
                </label>
                <select
                  value={reportForm.reason}
                  onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 focus:border-rose-500 focus:outline-none"
                >
                  <option value="SPAM">Đã bán nhưng vẫn để bài / Tin spam lặp lại</option>
                  <option value="FRAUD_SCAM">Nghi vấn gian lận, lừa đảo chuyển cọc</option>
                  <option value="PROHIBITED_GOODS">Hàng giả, hàng cấm theo quy chế trường STU</option>
                  <option value="OFFENSIVE_CONTENT">Hình ảnh hoặc ngôn từ phản cảm, thô tục</option>
                  <option value="OTHER">Lý do khác</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mô tả chi tiết bằng chứng vi phạm *
                </label>
                <textarea
                  rows="3"
                  maxLength={2000}
                  value={reportForm.details}
                  onChange={(e) => setReportForm({ ...reportForm, details: e.target.value })}
                  placeholder="Ghi rõ thông tin để kiểm duyệt viên đối soát..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:border-rose-500 focus:outline-none"
                  required
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>Tối thiểu 10 ký tự</span>
                  <span className={reportForm.details.trim().length > 0 && reportForm.details.trim().length < 10 ? 'text-rose-500 font-semibold' : ''}>
                    {reportForm.details.trim().length}/2000
                  </span>
                </div>
              </div>

              {/* Optional Evidence Image Upload */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                    Hình ảnh bằng chứng
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">(Không bắt buộc)</span>
                </label>

                {reportForm.evidenceImageUrl ? (
                  <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                    <img
                      src={resolveAssetUrl(reportForm.evidenceImageUrl)}
                      alt="Ảnh bằng chứng vi phạm"
                      className="w-full max-h-44 object-contain rounded-xl bg-white border border-slate-100"
                    />
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-emerald-700 font-semibold truncate">Đã đính kèm ảnh bằng chứng</span>
                      <button
                        type="button"
                        onClick={() => setReportForm((prev) => ({ ...prev, evidenceImageUrl: '' }))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        Xóa ảnh
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-200 hover:border-rose-400 hover:bg-rose-50/40 px-4 py-4 text-center transition cursor-pointer ${isUploadingEvidence ? 'opacity-60 pointer-events-none' : ''}`}>
                    <UploadCloud className="w-6 h-6 text-rose-500" />
                    <span className="text-xs font-semibold text-slate-700">
                      {isUploadingEvidence ? 'Đang tải ảnh bằng chứng lên...' : 'Chọn ảnh chụp màn hình / bằng chứng từ thiết bị'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      JPG, PNG, WEBP, GIF • tối đa 5MB (có thể bỏ trống)
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleEvidenceFileUpload}
                      disabled={isUploadingEvidence}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport || isUploadingEvidence}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  {isSubmittingReport ? 'Đang gửi...' : isUploadingEvidence ? 'Đang tải ảnh...' : 'Gửi báo cáo vi phạm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

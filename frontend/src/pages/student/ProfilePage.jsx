import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  User,
  ShieldCheck,
  Star,
  ShoppingBag,
  TrendingUp,
  Building,
  Camera,
  Save,
  Eye,
  MessageSquare,
  CheckCircle,
  ArrowLeft,
} from 'lucide-react';
import { apiClient, uploadImageFile, resolveAssetUrl, extractErrorMessage } from '@/api/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatVND, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

export function ProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: paramSellerId } = useParams();
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();

  const isViewingOtherSeller = Boolean(paramSellerId && Number(paramSellerId) !== Number(user?.id));
  const defaultPublic = isViewingOtherSeller || location.pathname.startsWith('/seller-profile');

  const [activeTab, setActiveTab] = useState(defaultPublic ? 'public_seller' : 'personal');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [formData, setFormData] = useState({
    id: user?.id || null,
    fullName: user?.fullName || '',
    studentCode: user?.studentCode || '',
    email: user?.email || '',
    faculty: 'Công nghệ Thông tin',
    studentClass: 'D22_TH01',
    phone: user?.phone || '',
    avatarUrl: user?.avatarUrl || '',
    bio: '',
    verificationStatus: user?.verificationStatus || 'PENDING',
    createdAt: null,
  });

  const [stats, setStats] = useState({
    totalListings: 0,
    activeListings: 0,
    completedTransactions: 0,
    totalTransactionValue: 0,
    reviewCount: 0,
    avgRating: null,
  });

  const [myListings, setMyListings] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    setActiveTab(isViewingOtherSeller || location.pathname.startsWith('/seller-profile') ? 'public_seller' : 'personal');
  }, [paramSellerId, location.pathname, isViewingOtherSeller]);

  useEffect(() => {
    const fetchProfileData = async () => {
      setIsLoading(true);
      try {
        if (isViewingOtherSeller) {
          const res = await apiClient.get(`/api/v1/users/${paramSellerId}/public`);
          if (res?.data?.data) {
            const { profile, stats: s, listings, reviews: revs } = res.data.data;
            setFormData({
              id: profile.id,
              fullName: profile.fullName || 'Sinh viên STU',
              studentCode: profile.studentCode || '',
              email: '',
              faculty: profile.faculty || 'Trường ĐH Công nghệ Sài Gòn',
              studentClass: profile.studentClass || '',
              phone: '',
              avatarUrl: profile.avatarUrl || '',
              bio: profile.bio || 'Thành viên cộng đồng trao đổi đồ cũ trường STU.',
              verificationStatus: profile.verificationStatus || 'PENDING',
              createdAt: profile.createdAt || null,
            });
            setStats(s || {
              totalListings: 0,
              activeListings: 0,
              completedTransactions: 0,
              totalTransactionValue: 0,
              reviewCount: 0,
              avgRating: null,
            });
            setMyListings(listings || []);
            setReviews(revs || []);
          }
        } else {
          const res = await apiClient.get('/api/v1/users/me');
          if (res?.data?.data) {
            const u = res.data.data;
            setFormData({
              id: u.id,
              fullName: u.fullName || '',
              phone: u.phone || '',
              studentCode: u.studentCode || '',
              email: u.email || '',
              faculty: u.faculty || 'Công nghệ Thông tin',
              studentClass: u.studentClass || 'D22_TH01',
              avatarUrl: u.avatarUrl || '',
              bio: u.bio || 'Sinh viên Trường Đại học Công nghệ Sài Gòn (STU).',
              verificationStatus: u.verificationStatus || 'PENDING',
              createdAt: u.createdAt || null,
            });
            if (u.stats) {
              setStats(u.stats);
            }
            try {
              const resReviews = await apiClient.get(`/api/v1/users/${u.id}/reviews`);
              if (resReviews?.data?.data && Array.isArray(resReviews.data.data)) {
                setReviews(resReviews.data.data);
              }
            } catch (rErr) {
              console.warn('Could not load reviews:', rErr);
            }
          }

          try {
            const resListings = await apiClient.get('/api/v1/listings/my-listings');
            if (resListings?.data?.data?.content) {
              setMyListings(resListings.data.data.content);
            }
          } catch (lErr) {
            console.warn('Could not load my listings:', lErr);
          }
        }
      } catch (err) {
        console.warn('Could not load profile:', err);
        toast.error(extractErrorMessage(err, 'Không thể tải hồ sơ sinh viên'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfileData();
  }, [paramSellerId, isViewingOtherSeller]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await apiClient.put('/api/v1/users/me', {
        fullName: formData.fullName,
        phone: formData.phone,
        faculty: formData.faculty,
        studentClass: formData.studentClass,
        bio: formData.bio,
        avatarUrl: formData.avatarUrl || null,
      });
      if (refreshProfile) await refreshProfile();
      toast.success('Đã lưu và cập nhật hồ sơ sinh viên STU thành công!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Lỗi khi lưu hồ sơ sinh viên'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    try {
      const uploadedUrl = await uploadImageFile(file, 'avatars');
      setFormData((prev) => ({ ...prev, avatarUrl: uploadedUrl }));
      await apiClient.put('/api/v1/users/me', { avatarUrl: uploadedUrl });
      if (refreshProfile) await refreshProfile();
      toast.success('Đã cập nhật ảnh đại diện sinh viên thành công!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải ảnh đại diện lên'));
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const isVerified = formData.verificationStatus === 'VERIFIED' || formData.verificationStatus === 'APPROVED';
  const joinedLabel = formData.createdAt
    ? new Date(formData.createdAt).toLocaleDateString('vi-VN')
    : 'Năm học 2026';

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-slate-400">
        Đang tải thông tin hồ sơ sinh viên STU...
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {isViewingOtherSeller && (
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-stu-blue cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      )}

      {/* Top Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-50 text-stu-blue">
              {isViewingOtherSeller ? 'Trang người bán STU' : 'Hồ sơ sinh viên'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 ${
                isVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isVerified ? 'Sinh viên STU đã xác thực' : 'Chưa xác thực thẻ SV'}</span>
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 mt-2">
            {isViewingOtherSeller ? formData.fullName : 'Hồ sơ cá nhân & Thông tin sinh viên'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Định danh sinh viên Trường Đại học Công nghệ Sài Gòn (180 Cao Lỗ, P.4, Q.8)
          </p>
        </div>

        {/* Tab switch button (only when viewing own profile) */}
        {!isViewingOtherSeller && (
          <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              onClick={() => setActiveTab('personal')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'personal'
                  ? 'bg-stu-blue text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Hồ sơ của tôi</span>
            </button>
            <button
              onClick={() => setActiveTab('public_seller')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'public_seller'
                  ? 'bg-stu-blue text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Trang người bán công khai</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: PERSONAL PROFILE VIEW */}
      {!isViewingOtherSeller && activeTab === 'personal' && (
        <div className="space-y-6">
          {/* Quick Stats Row (100% live MySQL stats) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Tổng tin đã đăng</div>
              <div className="text-2xl font-black text-stu-blue mt-1">
                {stats.totalListings ?? myListings.length}
              </div>
              <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>{stats.activeListings ?? 0} đang hiển thị</span>
              </div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Giao dịch thành công</div>
              <div className="text-2xl font-black text-emerald-600 mt-1">{stats.completedTransactions ?? 0}</div>
              <div className="text-[11px] text-slate-500 mt-1">Tại khuôn viên STU</div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Điểm uy tín STU</div>
              <div className="text-2xl font-black text-amber-500 mt-1 flex items-center gap-1">
                <span>{stats.avgRating ? stats.avgRating : '—'}</span>
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {stats.reviewCount > 0 ? `Từ ${stats.reviewCount} đánh giá thực tế` : 'Chưa có đánh giá'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Tổng giá trị trao đổi</div>
              <div className="text-2xl font-black text-stu-orange mt-1">
                {formatVND(stats.totalTransactionValue || 0)}
              </div>
              <div className="text-[11px] text-emerald-600 font-bold mt-1">Tái sử dụng đồ cũ STU</div>
            </div>
          </div>

          {/* Form and Avatar layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Card: Student ID card */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col items-center text-center">
              <div className="relative">
                {formData.avatarUrl ? (
                  <img
                    src={resolveAssetUrl(formData.avatarUrl)}
                    alt={formData.fullName}
                    className="w-24 h-24 rounded-3xl object-cover border-2 border-stu-blue/20 shadow-lg"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-stu-blue to-sky-400 text-white font-black text-3xl flex items-center justify-center shadow-lg">
                    {(formData.fullName || 'SV').slice(0, 2).toUpperCase()}
                  </div>
                )}
                {isVerified && (
                  <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 border-2 border-white text-white flex items-center justify-center text-xs shadow-xs">
                    <CheckCircle className="w-4 h-4" />
                  </span>
                )}
              </div>

              <h2 className="font-bold text-lg text-slate-900 mt-4">{formData.fullName}</h2>
              <p className="text-xs font-mono font-bold text-stu-blue bg-blue-50 px-3 py-1 rounded-full mt-1">
                MSSV: {formData.studentCode || 'Chưa cập nhật'}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-medium">
                {formData.faculty} {formData.studentClass ? `• Lớp ${formData.studentClass}` : ''}
              </p>

              <div className="w-full border-t border-slate-100 my-4 pt-4 text-left space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Trạng thái thẻ SV:</span>
                  <span className={`font-bold ${isVerified ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {isVerified ? 'Đã xác thực STU' : 'Chờ xác thực'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Đánh giá trung bình:</span>
                  <span className="font-bold text-slate-800">
                    {stats.avgRating ? `${stats.avgRating} / 5.0 (${stats.reviewCount} lượt)` : 'Chưa có đánh giá'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Ngày tham gia:</span>
                  <span className="font-bold text-slate-800">{joinedLabel}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Địa chỉ trường:</span>
                  <span className="font-bold text-stu-blue">180 Cao Lỗ, P.4, Q.8</span>
                </div>
              </div>

              <label className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5">
                <Camera className="w-4 h-4" />
                <span>{isUploadingAvatar ? 'Đang tải ảnh lên...' : 'Thay đổi ảnh đại diện'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={isUploadingAvatar}
                />
              </label>
            </div>

            {/* Right Card: Edit Form */}
            <div className="lg:col-span-2">
              <form
                onSubmit={handleSaveProfile}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4"
              >
                <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <User className="w-4 h-4 text-stu-blue" />
                  <span>Cập nhật thông tin tài khoản sinh viên</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên sinh viên *</label>
                    <input
                      type="text"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-stu-blue"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Mã số sinh viên (MSSV)</label>
                    <input
                      type="text"
                      value={formData.studentCode}
                      disabled
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs sm:text-sm font-mono cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Khoa đào tạo tại STU</label>
                    <select
                      value={formData.faculty}
                      onChange={(e) => setFormData({ ...formData, faculty: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-stu-blue"
                    >
                      <option value="Công nghệ Thông tin">Công nghệ Thông tin</option>
                      <option value="Quản trị Kinh doanh">Quản trị Kinh doanh</option>
                      <option value="Điện - Điện tử">Điện - Điện tử</option>
                      <option value="Công nghệ Thực phẩm">Công nghệ Thực phẩm</option>
                      <option value="Kỹ thuật Công trình">Kỹ thuật Công trình</option>
                      <option value="Cơ khí">Cơ khí</option>
                      <option value="Design (Thiết kế)">Design (Thiết kế)</option>
                      <option value="Phòng Công tác Sinh viên / Quản trị">Phòng Công tác Sinh viên / Quản trị</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Lớp sinh hoạt</label>
                    <input
                      type="text"
                      value={formData.studentClass}
                      onChange={(e) => setFormData({ ...formData, studentClass: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-stu-blue"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Email sinh viên STU</label>
                    <input
                      type="email"
                      value={formData.email}
                      disabled
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs sm:text-sm cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại liên hệ</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-stu-blue"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Giới thiệu ngắn về bạn</label>
                  <textarea
                    rows="3"
                    value={formData.bio}
                    onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-normal focus:outline-none focus:border-stu-blue"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2.5 rounded-xl bg-stu-blue hover:bg-stu-darkBlue text-white font-bold text-xs sm:text-sm transition shadow-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSaving ? 'Đang lưu...' : 'Lưu thay đổi hồ sơ'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PUBLIC SELLER PROFILE VIEW */}
      {(isViewingOtherSeller || activeTab === 'public_seller') && (
        <div className="space-y-6">
          {/* Header Cover Banner */}
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="h-28 sm:h-32 bg-gradient-to-r from-stu-blue via-blue-600 to-sky-500 relative z-0">
              <span className="absolute top-4 right-4 bg-white/95 backdrop-blur-xs text-stu-blue text-xs font-mono font-bold px-3 py-1 rounded-xl shadow-2xs">
                Trang người bán công khai
              </span>
            </div>

            <div className="px-6 pb-6 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="-mt-12 relative z-10 w-24 h-24 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-slate-200/80 shrink-0 overflow-hidden">
                    {formData.avatarUrl ? (
                      <img
                        src={resolveAssetUrl(formData.avatarUrl)}
                        alt={formData.fullName}
                        className="w-full h-full rounded-xl object-cover"
                      />
                    ) : (
                      <div className="w-full h-full rounded-xl bg-stu-blue text-white font-extrabold text-2xl flex items-center justify-center">
                        {(formData.fullName || 'SV').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="pt-2 sm:pt-3 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-extrabold text-slate-900">{formData.fullName}</h2>
                      {isVerified && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Sinh viên STU xác thực</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {formData.faculty}
                      {formData.studentCode ? ` • MSSV ${formData.studentCode}` : ''} • Trường ĐH Công Nghệ Sài Gòn
                    </p>
                    {formData.bio && <p className="text-xs text-slate-600 mt-1 max-w-2xl">{formData.bio}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:pt-3 shrink-0">
                  <Link to={myListings[0]?.id ? `/messages?listingId=${myListings[0].id}` : '/messages'}>
                    <button className="px-4 py-2.5 rounded-xl bg-stu-blue hover:bg-stu-darkBlue text-white text-xs sm:text-sm font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer">
                      <MessageSquare className="w-4 h-4" />
                      <span>Nhắn tin với người bán</span>
                    </button>
                  </Link>
                </div>
              </div>

              {/* Real DB Metrics row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-100 text-center sm:text-left">
                <div>
                  <div className="text-xs text-slate-500">Đánh giá uy tín</div>
                  <div className="text-base font-bold text-amber-500 mt-0.5 flex items-center justify-center sm:justify-start gap-1">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    <span>{stats.avgRating ? `${stats.avgRating} / 5.0` : 'Chưa có'}</span>
                    <span className="text-xs font-normal text-slate-400">({stats.reviewCount || 0} lượt)</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Giao dịch hoàn tất</div>
                  <div className="text-base font-bold text-emerald-600 mt-0.5">{stats.completedTransactions || 0} lần</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Sản phẩm đang rao</div>
                  <div className="text-base font-bold text-stu-blue mt-0.5">{myListings.length} tin đăng</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Tham gia sàn STU</div>
                  <div className="text-base font-bold text-slate-800 mt-0.5">{joinedLabel}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Active items from this student */}
          <div>
            <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-stu-blue" />
              <span>Đồ dùng đang đăng bán ({myListings.length})</span>
            </h3>

            {myListings.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/90 p-8 text-center space-y-3 shadow-xs">
                <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
                <h4 className="text-sm font-bold text-slate-700">Chưa có bài đăng bán nào</h4>
                {!isViewingOtherSeller && (
                  <Link to="/listings/create">
                    <Button variant="accent" size="sm">Đăng tin thanh lý ngay</Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {myListings.map((item) => (
                  <Link key={item.id} to={`/listings/${item.id}`} className="group block">
                    <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition group flex flex-col h-full">
                      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={
                            resolveAssetUrl(item.primaryImageUrl) ||
                            'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80'
                          }
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <span className="absolute bottom-2.5 left-2.5 bg-emerald-100 text-emerald-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          {item.status === 'ACTIVE'
                            ? 'Đang hiển thị'
                            : item.status === 'PENDING_APPROVAL'
                            ? 'Chờ duyệt'
                            : item.status === 'TRADING'
                            ? 'Đang hẹn gặp'
                            : 'Đã bán'}
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm line-clamp-2 group-hover:text-stu-blue transition-colors">
                            {item.title}
                          </h4>
                          <div className="text-stu-orange font-black text-base mt-1">
                            {formatVND(item.price)}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{item.locationNotes || item.location_notes || 'Khuôn viên trường STU'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Student Reviews */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>Đánh giá từ bạn học đã giao dịch tại STU ({reviews.length} đánh giá)</span>
            </h3>

            {reviews.length === 0 ? (
              <div className="p-6 text-center text-slate-500 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-xs font-medium text-slate-600">Chưa có đánh giá nào từ bạn học</p>
                <p className="text-[11px] text-slate-400">
                  Sau khi hoàn tất trao đổi đồ dùng học tập tại trường STU, phản hồi của đối tác sẽ được hiển thị công khai tại đây.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        {rev.reviewerName || 'Sinh viên STU'} • {rev.reviewerStudentCode || 'STU'}
                      </span>
                      <span className="text-xs font-bold text-amber-500 flex items-center gap-0.5">
                        <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(rev.rating || 5).toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

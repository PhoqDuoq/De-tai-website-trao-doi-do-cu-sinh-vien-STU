import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  FileCheck,
  AlertTriangle,
  GraduationCap,
  CheckCircle2,
  XCircle,
  Filter,
  RefreshCw,
  Handshake,
} from 'lucide-react';
import { studentApi } from '@/api/studentApi';
import { apiClient, extractErrorMessage, resolveAssetUrl } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { VerificationBadge } from '@/components/ui/Badge';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';
import { formatDate } from '@/lib/utils';

export function ModeratorDashboard() {
  const { toast } = useToast();
  const [verifications, setVerifications] = useState([]);
  const [stats, setStats] = useState({
    pendingVerifications: 0,
    pendingListings: 0,
    pendingReports: 0,
    activeKeywords: 0,
    totalTransactions: 0,
    disputedTransactions: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [vRes, sRes] = await Promise.all([
        studentApi.getPendingVerifications(),
        apiClient.get('/api/v1/moderation/stats'),
      ]);
      if (vRes?.success && vRes?.data) {
        setVerifications(vRes.data);
      }
      if (sRes?.data?.success && sRes?.data?.data) {
        setStats(sRes.data.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải dữ liệu kiểm duyệt'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleReview = async (id, status) => {
    const note = window.prompt(
      status === 'APPROVED'
        ? 'Ghi chú phê duyệt (tùy chọn):'
        : 'Lý do từ chối xác thực thẻ sinh viên:'
    );

    if (status === 'REJECTED' && note === null) return;

    setReviewingId(id);
    try {
      const res = await studentApi.reviewVerification(id, {
        status,
        note: note || undefined,
      });

      if (res.success) {
        toast.success(
          status === 'APPROVED'
            ? 'Đã duyệt xác thực thẻ sinh viên thành công!'
            : 'Đã từ chối hồ sơ xác minh.'
        );
        await fetchAll();
      } else {
        toast.error(res.message || 'Xử lý không thành công');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Lỗi khi xử lý hồ sơ kiểm duyệt'));
    } finally {
      setReviewingId(null);
    }
  };

  const pendingOnly = verifications.filter((v) => v.status === 'PENDING');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-indigo-600" />
            <span>Bàn Làm Việc Kiểm Duyệt Viên STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Giám sát tin đăng, kiểm duyệt giao dịch, xử lý báo cáo vi phạm và phê duyệt hồ sơ thẻ sinh viên STU.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchAll}
          isLoading={isLoading}
          leftIcon={<RefreshCw className="w-4 h-4" />}
        >
          Làm mới số liệu
        </Button>
      </div>

      {/* Real-Time MySQL Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="border-indigo-100 bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Thẻ SV chờ duyệt</p>
              <h3 className="text-2xl font-black text-indigo-700 mt-1">{stats.pendingVerifications}</h3>
              <p className="text-[11px] text-indigo-600 mt-0.5">Tổng {verifications.length} hồ sơ</p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Link to="/moderator/listings" className="block">
          <Card className="border-amber-100 bg-white hover:shadow-md transition h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tin đăng chờ duyệt</p>
                <h3 className="text-2xl font-black text-amber-700 mt-1">{stats.pendingListings}</h3>
                <p className="text-[11px] text-amber-600 mt-0.5">Nhấn để duyệt bài</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileCheck className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link to="/moderator/transactions" className="block">
          <Card className="border-blue-100 bg-white hover:shadow-md transition h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Giao dịch STU</p>
                <h3 className="text-2xl font-black text-stu-blue mt-1">{stats.totalTransactions}</h3>
                <p className="text-[11px] text-blue-600 mt-0.5">{stats.disputedTransactions} tranh chấp</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-stu-blue flex items-center justify-center">
                <Handshake className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link to="/moderator/reports" className="block">
          <Card className="border-rose-100 bg-white hover:shadow-md transition h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Báo cáo chờ xử lý</p>
                <h3 className="text-2xl font-black text-rose-700 mt-1">{stats.pendingReports}</h3>
                <p className="text-[11px] text-rose-600 mt-0.5">
                  {stats.pendingReports > 0 ? 'Cần xử lý ngay' : 'Không có báo cáo tồn'}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link to="/moderator/keywords" className="block">
          <Card className="border-purple-100 bg-white hover:shadow-md transition h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Từ khóa cấm</p>
                <h3 className="text-2xl font-black text-purple-700 mt-1">{stats.activeKeywords}</h3>
                <p className="text-[11px] text-purple-600 mt-0.5">Đang kích hoạt lọc</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Filter className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Active Work Queue: Student Verification Queue */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-indigo-600" />
                <span>Danh sách hồ sơ xác minh thẻ sinh viên ({pendingOnly.length} chờ duyệt / {verifications.length} tổng)</span>
              </CardTitle>
              <CardDescription>
                Đối chiếu mã số sinh viên STU và hình ảnh thẻ sinh viên để cấp huy hiệu xác thực.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Đang tải danh sách hồ sơ...</div>
          ) : verifications.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Chưa có hồ sơ xác minh sinh viên nào.</p>
            </div>
          ) : (
            <SyncedHorizontalScroll>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Sinh viên / MSSV</th>
                    <th className="py-3 px-4">Minh chứng thẻ SV</th>
                    <th className="py-3 px-4">Thời gian gửi</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {verifications.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.fullName || 'Sinh viên STU'}</div>
                        <div className="font-mono text-[11px] text-stu-blue">
                          {item.studentCode || 'N/A'} • {item.email}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        {item.evidenceReference ? (
                          <a
                            href={resolveAssetUrl(item.evidenceReference)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2.5 group"
                            title="Nhấn để xem ảnh thẻ sinh viên gốc"
                          >
                            <img
                              src={resolveAssetUrl(item.evidenceReference)}
                              alt={`Thẻ SV ${item.studentCode || ''}`}
                              className="w-16 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0 group-hover:ring-2 group-hover:ring-stu-blue/40 transition"
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                            <span className="text-stu-blue group-hover:underline font-medium text-[11px] truncate max-w-[150px]">
                              Xem ảnh thẻ SV
                            </span>
                          </a>
                        ) : (
                          <span className="text-slate-400">Chưa tải ảnh thẻ</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{formatDate(item.createdAt)}</td>
                      <td className="py-3 px-4">
                        <VerificationBadge status={item.status} />
                        {item.rejectionReason && (
                          <p className="text-[10px] text-rose-600 mt-1">Lý do: {item.rejectionReason}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {item.status !== 'APPROVED' && item.status !== 'VERIFIED' && (
                          <Button
                            size="sm"
                            variant="primary"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            disabled={reviewingId === item.id}
                            onClick={() => handleReview(item.id, 'APPROVED')}
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          >
                            Duyệt
                          </Button>
                        )}
                        {item.status !== 'REJECTED' && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={reviewingId === item.id}
                            onClick={() => handleReview(item.id, 'REJECTED')}
                            leftIcon={<XCircle className="w-3.5 h-3.5" />}
                          >
                            Từ chối
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SyncedHorizontalScroll>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

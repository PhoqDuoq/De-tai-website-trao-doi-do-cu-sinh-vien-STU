import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Ban,
  Send,
  X,
  ExternalLink,
} from 'lucide-react';
import { apiClient, extractErrorMessage, resolveAssetUrl } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';

export function ModeratorReportsPage() {
  const { toast } = useToast();
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [previewEvidenceUrl, setPreviewEvidenceUrl] = useState(null);
  const [resolveModal, setResolveModal] = useState(null); // { report, action }
  const [resolveNotes, setResolveNotes] = useState('');
  const [actionBanner, setActionBanner] = useState('');
  const [removedNotice, setRemovedNotice] = useState(null); // { reportId, productName }

  const fetchReports = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/api/v1/moderation/reports');
      if (res?.data?.data) {
        setReports(res.data.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh sách báo cáo vi phạm'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const ACTION_META = {
    CONTENT_REMOVED: {
      title: 'Xác nhận gỡ bài đăng vi phạm',
      prompt: 'Nhập lý do gỡ bài đăng khỏi sàn STU (tối thiểu 5 ký tự):',
      placeholder: 'VD: Nội dung/hình ảnh sai lệch so với thực tế, vi phạm quy chế sàn STU...',
      confirmLabel: 'Xác nhận gỡ bài',
      confirmClass: 'bg-rose-600 hover:bg-rose-700 text-white',
      punitive: true,
    },
    USER_TEMPORARILY_BANNED: {
      title: 'Xác nhận khóa tài khoản 7 ngày',
      prompt: 'Nhập lý do khóa tài khoản sinh viên vi phạm 7 ngày (tối thiểu 5 ký tự):',
      placeholder: 'VD: Gian lận chuyển cọc / vi phạm nghiêm trọng nhiều lần...',
      confirmLabel: 'Xác nhận khóa TK',
      confirmClass: 'bg-slate-900 hover:bg-black text-white',
      punitive: true,
    },
    FORWARDED_CTSV: {
      title: 'Chuyển hồ sơ lên Phòng CTSV STU',
      prompt: 'Nhập nội dung bàn giao hồ sơ lên Phòng Công tác Sinh viên STU (tối thiểu 5 ký tự):',
      placeholder: 'VD: Đề nghị Phòng CTSV xác minh danh tính và xử lý theo nội quy sinh viên...',
      confirmLabel: 'Chuyển Phòng CTSV',
      confirmClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
      punitive: true,
    },
    WARNING_SENT: {
      title: 'Gửi nhắc nhở / cảnh cáo sinh viên',
      prompt: 'Nhập nội dung nhắc nhở / cảnh cáo gửi đến tài khoản vi phạm:',
      placeholder: 'VD: Vui lòng cập nhật lại thông tin mô tả chính xác, tránh tái phạm...',
      confirmLabel: 'Gửi cảnh cáo',
      confirmClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      punitive: false,
    },
    DISMISSED: {
      title: 'Bác bỏ hồ sơ báo cáo vi phạm',
      prompt: 'Nhập lý do bác bỏ báo cáo (tùy chọn):',
      placeholder: 'VD: Không đủ căn cứ vi phạm sau khi kiểm tra...',
      confirmLabel: 'Xác nhận bác bỏ',
      confirmClass: 'bg-slate-700 hover:bg-slate-800 text-white',
      punitive: false,
    },
  };

  const handleResolve = async (report, action) => {
    if (processingId) return;

    // Clicking "Gỡ bài" immediately removes the listing and displays a notification with the product name (no confirmation step)
    if (action === 'CONTENT_REMOVED') {
      const targetName = report.listingTitle || report.targetUserName || `Đối tượng #${report.target_id}`;
      setProcessingId(report.id);
      try {
        await apiClient.patch(`/api/v1/moderation/reports/${report.id}`, {
          status: 'RESOLVED',
          resolutionAction: 'CONTENT_REMOVED',
          resolutionNotes: `Gỡ bài đăng "${targetName}" do vi phạm quy chế sàn STU.`,
          forwardToCtsv: false,
        });
        const successMsg = `Đã gỡ bài đăng: ${targetName}`;
        toast.success(successMsg);
        setActionBanner(successMsg);
        setRemovedNotice({ reportId: report.id, productName: targetName });
        await fetchReports();
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Lỗi khi gỡ bài đăng vi phạm'));
      } finally {
        setProcessingId(null);
      }
      return;
    }

    setResolveModal({ report, action });
    setResolveNotes('');
  };

  const handleConfirmResolve = async (e) => {
    e.preventDefault();
    if (!resolveModal || processingId) return;

    const { report, action } = resolveModal;
    const meta = ACTION_META[action] || ACTION_META.DISMISSED;
    const targetName = report.listingTitle || report.targetUserName || `Đối tượng #${report.target_id}`;
    const cleanNotes =
      action === 'CONTENT_REMOVED'
        ? `Gỡ bài đăng "${targetName}" do vi phạm quy chế sàn STU.`
        : resolveNotes.trim();

    if (action !== 'CONTENT_REMOVED' && meta.punitive && cleanNotes.length < 5) {
      toast.warning('Vui lòng nhập ghi chú / lý do kỷ luật chi tiết (tối thiểu 5 ký tự).');
      return;
    }

    setProcessingId(report.id);
    try {
      await apiClient.patch(`/api/v1/moderation/reports/${report.id}`, {
        status: action === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED',
        resolutionAction: action === 'DISMISSED' ? 'NO_ACTION' : action,
        resolutionNotes: cleanNotes || undefined,
        forwardToCtsv: action === 'FORWARDED_CTSV',
      });

      const successMsg =
        action === 'CONTENT_REMOVED'
          ? `Đã gỡ bài đăng "${targetName}" khỏi sàn STU và gửi thông báo đến người bán & người báo cáo!`
          : action === 'USER_TEMPORARILY_BANNED'
          ? `Đã khóa tài khoản vi phạm liên quan đến "${targetName}" và gửi thông báo!`
          : action === 'FORWARDED_CTSV'
          ? `Đã chuyển hồ sơ báo cáo "${targetName}" lên Phòng Công tác Sinh viên STU!`
          : action === 'WARNING_SENT'
          ? `Đã gửi cảnh cáo vi phạm đối với "${targetName}"!`
          : `Đã bác bỏ hồ sơ báo cáo #${report.id} ("${targetName}").`;

      toast.success(successMsg);
      setActionBanner(successMsg);
      setResolveModal(null);
      setResolveNotes('');
      await fetchReports();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Lỗi khi xử lý báo cáo vi phạm'));
    } finally {
      setProcessingId(null);
    }
  };

  const REASON_LABELS = {
    FRAUD_SCAM: 'Nghi vấn gian lận / lừa đảo',
    SPAM: 'Tin rác / Đã bán',
    PROHIBITED_GOODS: 'Hàng cấm theo quy định',
    OFFENSIVE_CONTENT: 'Nội dung phản cảm',
    INAPPROPRIATE_BEHAVIOR: 'Hành vi không phù hợp',
    OTHER: 'Lý do khác',
  };

  const RESOLUTION_LABELS = {
    CONTENT_REMOVED: 'Đã gỡ bài',
    WARNING_SENT: 'Đã cảnh cáo',
    USER_TEMPORARILY_BANNED: 'Đã khóa tài khoản',
    FORWARDED_CTSV: 'Đã chuyển Phòng CTSV',
    NO_ACTION: 'Không xử lý',
  };

  const filteredReports = reports.filter((r) => (filterStatus === 'ALL' ? true : r.status === filterStatus));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <AlertTriangle className="w-7 h-7 text-rose-600" />
          <span>Báo cáo vi phạm</span>
        </h1>

        <Button variant="outline" size="sm" onClick={fetchReports} isLoading={isLoading} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Làm mới
        </Button>
      </div>

      {/* Action Success Notification Banner */}
      {actionBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-emerald-900">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner('')}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer shrink-0"
            title="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { id: 'ALL', label: `Tất cả (${reports.length})` },
          { id: 'PENDING', label: `Chờ xử lý (${reports.filter((r) => r.status === 'PENDING').length})` },
          { id: 'RESOLVED', label: `Đã giải quyết (${reports.filter((r) => r.status === 'RESOLVED').length})` },
          { id: 'DISMISSED', label: `Đã bác bỏ (${reports.filter((r) => r.status === 'DISMISSED').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterStatus(tab.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filterStatus === tab.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <SyncedHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3.5 px-4">Người báo cáo</th>
                <th className="py-3.5 px-4">Mục tiêu vi phạm</th>
                <th className="py-3.5 px-4">Lý do & Mô tả</th>
                <th className="py-3.5 px-4">Thời gian</th>
                <th className="py-3.5 px-4">Trạng thái & Kết quả</th>
                <th className="py-3.5 px-4 text-right">Quyết định xử lý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-slate-400">Đang tải danh sách báo cáo vi phạm...</td>
                </tr>
              ) : filteredReports.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-12 text-center space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">Không có báo cáo vi phạm nào ở mục này</p>
                  </td>
                </tr>
              ) : (
                filteredReports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 min-w-[150px]">
                      <div className="font-bold text-slate-900">{r.reporterName || 'Sinh viên STU'}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {r.reporterStudentCode ? `MSSV: ${r.reporterStudentCode}` : 'Sinh viên'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[180px]">
                      <div className="font-bold text-slate-900">{r.listingTitle || r.targetUserName || `Đối tượng #${r.target_id}`}</div>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                        Tin #{r.target_id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 min-w-[260px] max-w-sm">
                      <span className="font-bold text-rose-600 block text-xs">{REASON_LABELS[r.reason] || r.reason}</span>
                      <p className="text-slate-600 text-xs mt-0.5 line-clamp-3">{r.details}</p>
                      {r.evidence_image_url ? (
                        <button
                          type="button"
                          onClick={() => setPreviewEvidenceUrl(resolveAssetUrl(r.evidence_image_url))}
                          className="mt-2 inline-flex items-center gap-2 p-1 pr-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-stu-blue/40 transition cursor-pointer group"
                          title="Nhấn để phóng to ảnh bằng chứng"
                        >
                          <img
                            src={resolveAssetUrl(r.evidence_image_url)}
                            alt={`Bằng chứng báo cáo #${r.id}`}
                            className="w-12 h-9 rounded-lg object-cover bg-white border border-slate-100 shrink-0"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                          <span className="text-[11px] font-semibold text-stu-blue group-hover:underline whitespace-nowrap">
                            Xem ảnh bằng chứng
                          </span>
                        </button>
                      ) : (
                        <span className="inline-block mt-1 text-[10px] text-slate-400 italic">
                          Không đính kèm ảnh
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-400 text-xs">
                      {r.created_at ? formatDate(r.created_at) : 'Gần đây'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          r.status === 'PENDING'
                            ? 'bg-amber-100 text-amber-700'
                            : r.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {r.status === 'PENDING' ? 'Chờ xử lý' : r.status === 'RESOLVED' ? 'Đã giải quyết' : 'Bác bỏ'}
                      </span>
                      {r.resolution_notes && (
                        <p className="text-[11px] text-slate-500 mt-1 max-w-xs">{r.resolution_notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {r.status === 'PENDING' || r.status === 'INVESTIGATING' ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r, 'WARNING_SENT')}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-700 border border-amber-200 text-xs font-bold cursor-pointer"
                          >
                            Cảnh cáo
                          </button>
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r, 'CONTENT_REMOVED')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            Gỡ bài
                          </button>
                          {r.targetUserRole !== 'ADMIN' && (
                            <button
                              disabled={processingId === r.id}
                              onClick={() => handleResolve(r, 'USER_TEMPORARILY_BANNED')}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Ban className="w-3 h-3" /> Khóa TK
                            </button>
                          )}
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r, 'FORWARDED_CTSV')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Phòng CTSV
                          </button>
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r, 'DISMISSED')}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            Bác bỏ
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">
                          {RESOLUTION_LABELS[r.resolution_action] || r.resolution_action || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </SyncedHorizontalScroll>
      </div>

      {/* Removed Listing Notification Popup (Product name only, no confirmation step) */}
      {removedNotice && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRemovedNotice(null)}
        >
          <div
            className="bg-white max-w-md w-full rounded-3xl p-6 shadow-2xl border border-slate-200 relative space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setRemovedNotice(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Thông báo gỡ bài</h3>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-900 font-bold">
              {removedNotice.productName}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRemovedNotice(null)}
                className="px-5 py-2 rounded-xl bg-stu-blue hover:bg-stu-darkBlue text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Report Confirmation & Reason Modal */}
      {resolveModal && (() => {
        const meta = ACTION_META[resolveModal.action] || ACTION_META.DISMISSED;
        const targetLabel =
          resolveModal.report.listingTitle ||
          resolveModal.report.targetUserName ||
          `${resolveModal.report.target_type} #${resolveModal.report.target_id}`;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !processingId && setResolveModal(null)}
          >
            <div
              className="bg-white max-w-md w-full rounded-3xl p-6 shadow-2xl border border-slate-200 relative space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={Boolean(processingId)}
                onClick={() => setResolveModal(null)}
                className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{meta.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hồ sơ #{resolveModal.report.id} • <strong>{targetLabel}</strong>
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmResolve} className="space-y-4">
                {resolveModal.action === 'CONTENT_REMOVED' ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 block mb-1">
                      Tên sản phẩm sẽ bị gỡ
                    </span>
                    <p className="font-bold text-slate-900">{targetLabel}</p>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {meta.prompt}
                    </label>
                    <textarea
                      rows={3}
                      value={resolveNotes}
                      onChange={(e) => setResolveNotes(e.target.value)}
                      placeholder={meta.placeholder}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:border-rose-500 focus:outline-none"
                      autoFocus
                    />
                    {meta.punitive && (
                      <p className="text-[11px] text-slate-400 mt-1">
                        Nội dung này sẽ được gửi trực tiếp trong thông báo đến sinh viên liên quan.
                      </p>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={Boolean(processingId)}
                    onClick={() => setResolveModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(processingId)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 ${meta.confirmClass}`}
                  >
                    {processingId ? 'Đang xử lý...' : meta.confirmLabel}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Evidence Image Lightbox Modal */}
      {previewEvidenceUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewEvidenceUrl(null)}
        >
          <div
            className="bg-white max-w-3xl w-full rounded-3xl p-4 sm:p-5 shadow-2xl border border-slate-200 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Ảnh bằng chứng vi phạm</h3>
              <div className="flex items-center gap-2">
                <a
                  href={previewEvidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở tab mới
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewEvidenceUrl(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                  title="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={previewEvidenceUrl}
              alt="Ảnh bằng chứng vi phạm phóng to"
              className="w-full max-h-[75vh] object-contain rounded-2xl bg-slate-50 border border-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}

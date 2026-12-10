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

export function ModeratorReportsPage() {
  const { toast } = useToast();
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [previewEvidenceUrl, setPreviewEvidenceUrl] = useState(null);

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

  const handleResolve = async (id, action) => {
    if (processingId) return;

    const defaultPrompt =
      action === 'CONTENT_REMOVED'
        ? 'Nhập ghi chú gỡ bài đăng vi phạm (tối thiểu 5 ký tự):'
        : action === 'USER_TEMPORARILY_BANNED'
        ? 'Nhập lý do khóa tài khoản sinh viên vi phạm 7 ngày (tối thiểu 5 ký tự):'
        : action === 'FORWARDED_CTSV'
        ? 'Nhập nội dung chuyển hồ sơ lên Phòng Công tác Sinh viên STU (tối thiểu 5 ký tự):'
        : action === 'WARNING_SENT'
        ? 'Nhập nội dung nhắc nhở / cảnh cáo sinh viên:'
        : 'Nhập lý do bác bỏ báo cáo:';

    const notes = window.prompt(defaultPrompt);
    if (notes === null) return;

    const cleanNotes = notes.trim();
    const isPunitive = ['CONTENT_REMOVED', 'USER_TEMPORARILY_BANNED', 'FORWARDED_CTSV'].includes(action);
    if (isPunitive && cleanNotes.length < 5) {
      toast.warning('Vui lòng nhập ghi chú / lý do kỷ luật chi tiết (tối thiểu 5 ký tự).');
      return;
    }

    setProcessingId(id);
    try {
      await apiClient.patch(`/api/v1/moderation/reports/${id}`, {
        status: action === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED',
        resolutionAction: action === 'DISMISSED' ? 'NO_ACTION' : action,
        resolutionNotes: cleanNotes || undefined,
        forwardToCtsv: action === 'FORWARDED_CTSV',
      });
      toast.success('Đã xử lý hồ sơ báo cáo vi phạm và ghi nhận nhật ký kiểm duyệt!');
      await fetchReports();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Lỗi khi xử lý báo cáo vi phạm'));
    } finally {
      setProcessingId(null);
    }
  };

  const filteredReports = reports.filter((r) => (filterStatus === 'ALL' ? true : r.status === filterStatus));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <AlertTriangle className="w-7 h-7 text-rose-600" />
            <span>Xử Lý Báo Cáo Vi Phạm Từ Sinh Viên STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tiếp nhận tố giác tin đăng sai lệch, gian lận, hàng cấm và ban hành hình thức xử lý hoặc chuyển Phòng CTSV.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={fetchReports} isLoading={isLoading} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Làm mới danh sách
        </Button>
      </div>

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
        <div className="overflow-x-auto">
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
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{r.reporterName || 'Sinh viên STU'}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {r.reporterStudentCode ? `MSSV: ${r.reporterStudentCode}` : 'Sinh viên'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{r.listingTitle || r.targetUserName || `Đối tượng #${r.target_id}`}</div>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                        {r.target_type} #{r.target_id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <span className="font-bold text-rose-600 block text-xs">{r.reason}</span>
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
                            onClick={() => handleResolve(r.id, 'WARNING_SENT')}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-700 border border-amber-200 text-xs font-bold cursor-pointer"
                          >
                            Cảnh cáo
                          </button>
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r.id, 'CONTENT_REMOVED')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            Gỡ bài
                          </button>
                          {r.targetUserRole !== 'ADMIN' && (
                            <button
                              disabled={processingId === r.id}
                              onClick={() => handleResolve(r.id, 'USER_TEMPORARILY_BANNED')}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Ban className="w-3 h-3" /> Khóa TK
                            </button>
                          )}
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r.id, 'FORWARDED_CTSV')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Phòng CTSV
                          </button>
                          <button
                            disabled={processingId === r.id}
                            onClick={() => handleResolve(r.id, 'DISMISSED')}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            Bác bỏ
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 font-mono">{r.resolution_action || '—'}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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

import React, { useState, useEffect } from 'react';
import {
  Handshake,
  RefreshCw,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  X,
} from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatVND, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';

export function ModeratorTransactionsPage() {
  const { toast } = useToast();
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [timelineTx, setTimelineTx] = useState(null);
  const [timelineRows, setTimelineRows] = useState([]);

  const fetchTransactions = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/api/v1/moderation/transactions', {
        params: statusFilter !== 'ALL' ? { status: statusFilter } : {},
      });
      setTransactions(res?.data?.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh sách giao dịch kiểm duyệt'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [statusFilter]);

  const handleModerate = async (tx, nextStatus) => {
    const labelMap = {
      ACCEPTED: 'xác nhận lịch hẹn hợp lệ',
      COMPLETED: 'xác nhận hoàn tất giao dịch',
      DISPUTED: 'đánh dấu tranh chấp cần xác minh',
      CANCELLED: 'hủy giao dịch vi phạm (và mở lại tin đăng)',
    };
    const reason = window.prompt(`Nhập ghi chú / lý do ${labelMap[nextStatus] || nextStatus}:`);
    if (reason === null) return;
    try {
      await apiClient.patch(`/api/v1/moderation/transactions/${tx.id}`, {
        status: nextStatus,
        reason: reason || `Kiểm duyệt viên cập nhật trạng thái ${nextStatus}`,
      });
      toast.success(`Đã cập nhật giao dịch ${tx.transaction_code} sang trạng thái ${nextStatus}!`);
      fetchTransactions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể kiểm duyệt giao dịch'));
    }
  };

  const openTimeline = async (tx) => {
    setTimelineTx(tx);
    try {
      const res = await apiClient.get(`/api/v1/transactions/${tx.id}/timeline`);
      setTimelineRows(res?.data?.data || []);
    } catch {
      setTimelineRows([]);
    }
  };

  const getBadge = (status) => {
    const map = {
      REQUESTED: 'bg-amber-100 text-amber-700',
      ACCEPTED: 'bg-blue-100 text-stu-blue',
      CONFIRMED: 'bg-indigo-100 text-indigo-700',
      COMPLETED: 'bg-emerald-100 text-emerald-700',
      DISPUTED: 'bg-purple-100 text-purple-700',
      CANCELLED: 'bg-rose-100 text-rose-700',
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${map[status] || 'bg-slate-100 text-slate-600'}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Handshake className="w-7 h-7 text-stu-blue" />
            <span>Kiểm Duyệt Giao Dịch & Hẹn Gặp STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Giám sát toàn bộ lịch hẹn trao đổi đồ dùng tại khuôn viên 180 Cao Lỗ, can thiệp kịp thời khi có tranh chấp hoặc vi phạm.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchTransactions} isLoading={isLoading} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Làm mới
        </Button>
      </div>

      {/* Status Filter */}
      <div className="flex items-center gap-2 flex-wrap">
        {['ALL', 'DISPUTED', 'REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              statusFilter === st
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st === 'ALL' ? 'Tất cả giao dịch' : st}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <SyncedHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3.5 px-4">Mã GD & Sản phẩm</th>
                <th className="py-3.5 px-4">Bên mua ↔ Bên bán</th>
                <th className="py-3.5 px-4">Điểm hẹn STU & Giá</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác kiểm duyệt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan="5" className="py-8 text-center text-slate-400">Đang tải danh sách giao dịch...</td></tr>
              ) : transactions.length === 0 ? (
                <tr><td colSpan="5" className="py-10 text-center text-slate-400">Không có giao dịch nào ở trạng thái này.</td></tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-xs text-stu-blue">{tx.transaction_code}</div>
                      <div className="font-bold text-slate-900 mt-0.5">{tx.listingTitle || `Tin #${tx.listing_id}`}</div>
                      <button
                        onClick={() => openTimeline(tx)}
                        className="text-[11px] text-indigo-600 hover:underline mt-1 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Clock className="w-3 h-3" /> Xem lịch sử tiến trình
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-xs space-y-1">
                      <div>
                        <span className="text-slate-400">Mua:</span>{' '}
                        <strong className="text-slate-800">{tx.buyerName}</strong>{' '}
                        <span className="font-mono text-slate-400">({tx.buyerStudentCode})</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Bán:</span>{' '}
                        <strong className="text-slate-800">{tx.sellerName}</strong>{' '}
                        <span className="font-mono text-slate-400">({tx.sellerStudentCode})</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-extrabold text-stu-orange">{formatVND(tx.agreed_price || 0)}</div>
                      <div className="text-slate-600 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-stu-blue shrink-0" />
                        <span>{tx.meeting_location}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{formatDate(tx.meeting_time)}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {getBadge(tx.status)}
                      {tx.cancel_reason && (
                        <p className="text-[11px] text-rose-600 mt-1 max-w-[180px]">{tx.cancel_reason}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {tx.status !== 'COMPLETED' && tx.status !== 'CANCELLED' && (
                          <button
                            onClick={() => handleModerate(tx, 'COMPLETED')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Hoàn tất
                          </button>
                        )}
                        {tx.status !== 'DISPUTED' && tx.status !== 'CANCELLED' && (
                          <button
                            onClick={() => handleModerate(tx, 'DISPUTED')}
                            className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3 h-3" /> Tranh chấp
                          </button>
                        )}
                        {tx.status !== 'CANCELLED' && (
                          <button
                            onClick={() => handleModerate(tx, 'CANCELLED')}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3 h-3" /> Hủy GD
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </SyncedHorizontalScroll>
      </div>

      {/* Timeline Modal */}
      {timelineTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-3xl p-6 shadow-2xl border border-slate-200 relative">
            <button
              onClick={() => setTimelineTx(null)}
              className="absolute top-4 right-4 p-1 rounded-full hover:bg-slate-100 text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-base font-bold text-slate-900">Tiến trình giao dịch {timelineTx.transaction_code}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{timelineTx.listingTitle}</p>
            <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
              {timelineRows.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Chưa có bản ghi tiến trình.</p>
              ) : (
                timelineRows.map((row) => (
                  <div key={row.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stu-blue">{row.status}</span>
                      <span className="font-mono text-[11px] text-slate-400">{formatDate(row.createdAt)}</span>
                    </div>
                    <p className="text-slate-700 mt-1">{row.note}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Thực hiện bởi: {row.actorName || `User #${row.actorId}`}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

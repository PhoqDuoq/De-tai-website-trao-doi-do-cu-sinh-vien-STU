import React, { useState, useEffect } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';

export function ModeratorAuditLogsPage() {
  const { toast } = useToast();
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/api/v1/moderation/audit-logs');
      setLogs(res?.data?.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải nhật ký kiểm duyệt'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.moderatorName?.toLowerCase().includes(q) ||
      l.actionType?.toLowerCase().includes(q) ||
      l.targetType?.toLowerCase().includes(q) ||
      l.reason?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <History className="w-7 h-7 text-indigo-600" />
            <span>Nhật Ký Hoạt Động Kiểm Duyệt STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Truy vết toàn bộ lịch sử duyệt tin, xác minh thẻ SV, xử lý báo cáo vi phạm và kiểm duyệt giao dịch từ bảng `stu_moderation_db.moderation_audit_logs`.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchLogs} isLoading={isLoading} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Làm mới
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên KDV, hành động, đối tượng hoặc lý do..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <SyncedHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3.5 px-4">Thời gian</th>
                <th className="py-3.5 px-4">Người thực hiện</th>
                <th className="py-3.5 px-4">Hành động</th>
                <th className="py-3.5 px-4">Đối tượng</th>
                <th className="py-3.5 px-4">Chi tiết / Lý do</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan="5" className="py-8 text-center text-slate-400">Đang tải nhật ký kiểm duyệt...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="5" className="py-8 text-center text-slate-400">Chưa có bản ghi kiểm duyệt nào khớp.</td></tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-xs">{formatDate(l.createdAt)}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{l.moderatorName || `User #${l.moderatorId}`}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{l.moderatorRole || 'MODERATOR'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                        {l.actionType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {l.targetType} #{l.targetId}
                    </td>
                    <td className="py-3 px-4 text-slate-700 text-xs max-w-md">{l.reason || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </SyncedHorizontalScroll>
      </div>
    </div>
  );
}

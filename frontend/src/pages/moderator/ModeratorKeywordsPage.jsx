import React, { useState, useEffect } from 'react';
import { Filter, Plus, Trash2, RefreshCw, ShieldAlert, CheckCircle2, Search } from 'lucide-react';
import { apiClient, extractErrorMessage } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { SyncedHorizontalScroll } from '@/components/ui/SyncedHorizontalScroll';

export function ModeratorKeywordsPage() {
  const { toast } = useToast();
  const [keywords, setKeywords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [testText, setTestText] = useState('');

  const [newKw, setNewKw] = useState({
    keyword: '',
    category: 'PROHIBITED_ITEM',
    severity: 'AUTO_REJECT',
  });

  const fetchKeywords = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get('/api/v1/moderation/keywords');
      setKeywords(res?.data?.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể tải danh sách từ khóa cấm'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchKeywords();
  }, []);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    const clean = newKw.keyword.trim();
    if (clean.length < 2 || clean.length > 100) {
      toast.warning('Từ khóa cấm phải dài từ 2 đến 100 ký tự để tránh chặn nhầm toàn sàn.');
      return;
    }
    setIsSubmitting(true);
    try {
      await apiClient.post('/api/v1/moderation/keywords', { ...newKw, keyword: clean });
      toast.success(`Đã thêm từ khóa "${clean}" vào bộ lọc tự động STU!`);
      setNewKw({ keyword: '', category: 'PROHIBITED_ITEM', severity: 'AUTO_REJECT' });
      fetchKeywords();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể thêm từ khóa cấm'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await apiClient.put(`/api/v1/moderation/keywords/${item.id}`, {
        isActive: !item.isActive,
      });
      toast.success(`Đã ${item.isActive ? 'tạm tắt' : 'kích hoạt'} từ khóa "${item.keyword}"`);
      fetchKeywords();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể cập nhật trạng thái từ khóa'));
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Bạn chắc chắn muốn xóa từ khóa "${item.keyword}" khỏi bộ lọc?`)) return;
    try {
      await apiClient.delete(`/api/v1/moderation/keywords/${item.id}`);
      toast.success(`Đã xóa từ khóa "${item.keyword}"`);
      fetchKeywords();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Không thể xóa từ khóa'));
    }
  };

  const normalizeVi = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');

  const matchesKw = (text, kw) => {
    const raw = String(text || '').toLowerCase().replace(/\s+/g, ' ');
    const k = String(kw || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!k) return false;
    if (raw.includes(k)) return true;
    const normK = normalizeVi(k);
    const words = raw.split(/[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ_]+/i).filter(Boolean);
    const kWords = normK.split(/\s+/).filter(Boolean);
    const vnAccents = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
    for (let i = 0; i <= words.length - kWords.length; i++) {
      const slice = words.slice(i, i + kWords.length);
      if (slice.map(normalizeVi).join(' ') === normK && !vnAccents.test(slice.join(' '))) return true;
    }
    return false;
  };

  const matchedKeywords = testText.trim()
    ? keywords.filter((k) => k.isActive && matchesKw(testText, k.keyword))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Filter className="w-7 h-7 text-purple-600" />
            <span>Quản Lý Bộ Lọc Từ Khóa Cấm STU</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tự động chặn tin đăng chứa hàng cấm / gian lận học thuật (`AUTO_REJECT`) hoặc gắn cờ cảnh báo (`FLAG_FOR_REVIEW`).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchKeywords} isLoading={isLoading} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Làm mới
        </Button>
      </div>

      {/* Add new keyword & Live Filter Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAdd} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-purple-600" />
            <span>Thêm từ khóa cấm mới vào MySQL (`stu_moderation_db`)</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Nhập từ khóa (VD: thuốc lá điện tử)"
              value={newKw.keyword}
              onChange={(e) => setNewKw({ ...newKw, keyword: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-purple-500"
              required
            />
            <select
              value={newKw.category}
              onChange={(e) => setNewKw({ ...newKw, category: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-slate-50"
            >
              <option value="PROHIBITED_ITEM">Hàng cấm quy chế STU</option>
              <option value="ACADEMIC_DISHONESTY">Gian lận học thuật (thi hộ/bằng giả)</option>
              <option value="FRAUD">Dấu hiệu lừa đảo / đặt cọc</option>
              <option value="WEAPON">Vũ khí / nguy hiểm</option>
              <option value="ILLEGAL_SUBSTANCE">Chất cấm / kích thích</option>
              <option value="COUNTERFEIT">Hàng giả / hàng nhái</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <select
              value={newKw.severity}
              onChange={(e) => setNewKw({ ...newKw, severity: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold bg-slate-50"
            >
              <option value="AUTO_REJECT">AUTO_REJECT (Chặn đăng ngay lập tức)</option>
              <option value="FLAG_FOR_REVIEW">FLAG_FOR_REVIEW (Gắn cờ báo KDV)</option>
            </select>
            <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />}>
              Thêm từ khóa
            </Button>
          </div>
        </form>

        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Search className="w-4 h-4 text-indigo-600" />
            <span>Kiểm thử nhanh bộ lọc nội dung tin đăng</span>
          </h2>
          <input
            type="text"
            value={testText}
            onChange={(e) => setTestText(e.target.value)}
            placeholder="Nhập thử tiêu đề/mô tả tin (VD: Nhận thi hộ toán cao cấp STU)..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-indigo-500"
          />
          {testText.trim() && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                matchedKeywords.length > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {matchedKeywords.length > 0 ? (
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Phát hiện {matchedKeywords.length} từ khóa vi phạm!</p>
                    <p className="mt-0.5">
                      Khớp: {matchedKeywords.map((m) => `"${m.keyword}" (${m.severity})`).join(', ')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Nội dung hợp lệ, không vi phạm danh mục từ khóa cấm STU.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Keywords table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <SyncedHorizontalScroll>
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3.5 px-4">Từ khóa cấm</th>
                <th className="py-3.5 px-4">Nhóm vi phạm</th>
                <th className="py-3.5 px-4">Mức xử lý tự động</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4">Ngày tạo</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan="6" className="py-8 text-center text-slate-400">Đang tải danh sách từ khóa...</td></tr>
              ) : keywords.length === 0 ? (
                <tr><td colSpan="6" className="py-8 text-center text-slate-400">Chưa có từ khóa cấm nào.</td></tr>
              ) : (
                keywords.map((kw) => (
                  <tr key={kw.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-bold text-slate-900">"{kw.keyword}"</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{kw.category}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          kw.severity === 'AUTO_REJECT'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {kw.severity === 'AUTO_REJECT' ? 'Chặn tự động (AUTO_REJECT)' : 'Gắn cờ kiểm duyệt (FLAG)'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => handleToggleActive(kw)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          kw.isActive
                            ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {kw.isActive ? 'Đang bật' : 'Đang tắt'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-400 text-xs">{formatDate(kw.createdAt)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleDelete(kw)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Xóa từ khóa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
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

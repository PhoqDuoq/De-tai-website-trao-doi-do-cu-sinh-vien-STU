import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, KeyRound, ArrowLeft, CheckCircle2, AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { authApi } from '@/api/authApi';
import { extractErrorMessage } from '@/api/client';
import { useToast } from '@/hooks/useToast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, 'Vui lòng nhập địa chỉ email sinh viên STU')
    .email('Email không đúng định dạng')
    .refine(
      (val) => {
        const lower = (val || '').trim().toLowerCase();
        return lower.endsWith('@student.stu.edu.vn') || lower.endsWith('@stu.edu.vn');
      },
      'Bắt buộc phải là email sinh viên trường STU (@student.stu.edu.vn hoặc @stu.edu.vn)'
    ),
});

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(1); // 1: request code, 2: enter code + new password, 3: done
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [demoResetCode, setDemoResetCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: { email: '' },
  });

  const onSubmitEmail = async (data) => {
    setServerError('');
    setIsSubmitting(true);
    try {
      const emailClean = data.email.trim().toLowerCase();
      const res = await authApi.forgotPassword(emailClean);
      setSubmittedEmail(emailClean);
      if (res?.data?.demoResetCode) {
        setDemoResetCode(res.data.demoResetCode);
        setResetToken(res.data.demoResetCode);
      }
      setStep(2);
      toast.success('Đã tạo mã khôi phục mật khẩu STU!');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Đã xảy ra lỗi khi gửi yêu cầu. Vui lòng thử lại.');
      setServerError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmitReset = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!resetToken.trim()) {
      setServerError('Vui lòng nhập mã xác thực khôi phục mật khẩu.');
      return;
    }
    if (newPassword.length < 6) {
      setServerError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setServerError('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.resetPassword({
        email: submittedEmail,
        token: resetToken.trim(),
        newPassword,
      });
      if (res?.success) {
        setStep(3);
        toast.success('Đặt lại mật khẩu thành công!');
      } else {
        setServerError(res?.message || 'Không thể đặt lại mật khẩu.');
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Mã xác thực không đúng hoặc đã hết hạn.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      <Card className="border-slate-200/90 shadow-lg">
        <CardHeader className="space-y-1 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 rounded-xl bg-stu-lightBlue text-stu-blue">
              <KeyRound className="w-5 h-5" />
            </span>
            <CardTitle className="text-2xl font-bold text-slate-900">Khôi phục mật khẩu</CardTitle>
          </div>
          <CardDescription className="text-slate-500">
            {step === 1 && 'Bước 1/2: Nhập email tài khoản STU của bạn để nhận mã khôi phục mật khẩu.'}
            {step === 2 && 'Bước 2/2: Nhập mã khôi phục và đặt mật khẩu mới cho tài khoản sinh viên STU.'}
            {step === 3 && 'Hoàn tất đặt lại mật khẩu tài khoản sinh viên STU.'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {serverError && (
            <div className="mb-4 flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{serverError}</div>
            </div>
          )}

          {step === 3 ? (
            <div className="space-y-4 py-2">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3.5 text-emerald-950">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-sm text-emerald-900">Đặt lại mật khẩu thành công!</p>
                  <p className="text-emerald-800 leading-relaxed">
                    Mật khẩu của tài khoản <span className="font-semibold">{submittedEmail}</span> đã được cập nhật và mã hóa BCrypt an toàn trên hệ thống STU.
                  </p>
                </div>
              </div>
              <Button variant="primary" size="lg" className="w-full" onClick={() => navigate('/login')}>
                Đăng nhập bằng mật khẩu mới
              </Button>
            </div>
          ) : step === 2 ? (
            <form onSubmit={onSubmitReset} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-stu-blue" />
                  Đã ghi nhận yêu cầu cho {submittedEmail}
                </p>
                {demoResetCode ? (
                  <p>
                    Mã khôi phục (môi trường demo đồ án không cần SMTP):{' '}
                    <code className="px-2 py-0.5 rounded bg-white border border-blue-200 font-bold text-stu-blue text-sm">
                      {demoResetCode}
                    </code>{' '}
                    (hiệu lực 15 phút).
                  </p>
                ) : (
                  <p>Nếu email tồn tại trong hệ thống STU, vui lòng kiểm tra mã xác thực 6 ký tự đã được cấp.</p>
                )}
              </div>

              <Input
                label="Mã xác thực khôi phục"
                placeholder="Nhập mã 6 ký tự (VD: 482910)"
                required
                leftIcon={<KeyRound className="w-4 h-4" />}
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
              />

              <Input
                label="Mật khẩu mới"
                type="password"
                placeholder="Tối thiểu 6 ký tự"
                required
                leftIcon={<Lock className="w-4 h-4" />}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />

              <Input
                label="Xác nhận mật khẩu mới"
                type="password"
                placeholder="Nhập lại mật khẩu mới"
                required
                leftIcon={<Lock className="w-4 h-4" />}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />

              <div className="flex gap-2 pt-1">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)}>
                  Nhập lại email
                </Button>
                <Button type="submit" variant="primary" className="flex-1" isLoading={isSubmitting}>
                  Xác nhận đổi mật khẩu
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit(onSubmitEmail)} className="space-y-4">
              <Input
                label="Email đăng ký tài khoản STU"
                type="email"
                placeholder="VD: dh52201642@student.stu.edu.vn"
                required
                leftIcon={<Mail className="w-4 h-4" />}
                helperText="Hệ thống sẽ cấp mã khôi phục có thời hạn 15 phút"
                error={errors.email?.message}
                {...register('email')}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full mt-2"
                isLoading={isSubmitting}
              >
                Gửi yêu cầu khôi phục
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="flex justify-center pt-2 border-t border-slate-100">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-stu-blue transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại trang Đăng nhập</span>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

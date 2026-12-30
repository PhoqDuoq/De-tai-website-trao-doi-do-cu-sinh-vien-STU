// Quy tắc kiểm tra biểu mẫu đăng ký, đăng nhập và đổi lỗi của server thành câu dễ hiểu.
import axios from 'axios';
import { z } from 'zod';
import i18n from '@/i18n/config';

// Hàm, không phải chuỗi: câu báo lỗi theo ngôn ngữ lúc kiểm tra.
const msg = (key: string) => ({ error: () => i18n.t(key) });

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, msg('validation.fullName')).max(150, msg('validation.fullNameMax')),
  email: z.string().trim().toLowerCase().min(1, msg('validation.email')).email(msg('validation.emailInvalid')).refine(value => value.endsWith('@student.stu.edu.vn'), msg('validation.emailDomain')),
  password: z.string().min(6, msg('validation.passwordLength')).max(50, msg('validation.passwordMax')).refine(value => /\S/.test(value), msg('validation.passwordBlank')),
  studentCode: z.string().trim().toUpperCase().refine(value => value === '' || /^[A-Z0-9]{5,20}$/.test(value), msg('validation.studentCode')).optional(),
  phone: z.string().trim().refine(value => value === '' || /^(0|\+84)[0-9]{9,10}$/.test(value), msg('validation.phone')).optional(),
  birthDate: z.string().min(1, msg('validation.birthDate')).refine(value => value < new Date().toISOString().slice(0, 10), msg('validation.birthDatePast')),
  citizenId: z.string().trim().regex(/^\d{12}$/, msg('validation.citizenId')),
  permanentAddress: z.string().trim().min(1, msg('validation.address')).max(500, msg('validation.addressMax')),
});
// Lỗi của một ô theo đúng luật đăng ký, dùng khi rời ô (blur) và cho các form khác.
export const fieldMessage = (name: keyof RegisterValues, value: string) => registerSchema.shape[name].safeParse(value).error?.issues[0]?.message ?? '';
// Ô đăng nhập nhận cả MSSV lẫn email. Không ép đuôi @student.stu.edu.vn vì tài khoản admin/kiểm duyệt dùng email khác.
export const loginIdError = (value: string) => {
  const v = value.trim();
  if (!v) return i18n.t('validation.loginId');
  return v.includes('@') ? emailFormatError(v) : fieldMessage('studentCode', v);
};
export const emailFormatError = (value: string) => !value.trim() ? i18n.t('validation.email') : z.string().email().safeParse(value.trim()).success ? '' : i18n.t('validation.emailInvalid');
export type RegisterValues = { fullName: string; email: string; password: string; studentCode: string; phone: string; birthDate: string; citizenId: string; permanentAddress: string };
export function registrationError(cause: unknown): { message: string; field?: keyof RegisterValues; fields?: Partial<Record<keyof RegisterValues, string>> } {
  if (!axios.isAxiosError(cause)) return { message: i18n.t('registerErrors.unconfirmed') };
  const body: unknown = cause.response?.data;
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const status = cause.response?.status;
  if (status === 403 && (typeof data.code !== 'number' || data.success !== false)) {
    return { message: i18n.t('registerErrors.gateway') };
  }
  if (data.code === 1002) return { field: 'email', message: i18n.t('registerErrors.emailTaken') };
  if (data.code === 1009) return { field: 'studentCode', message: i18n.t('registerErrors.codeTaken') };
  if (data.code === 1012) return { message: i18n.t('registerErrors.otpInvalid') };
  if (cause.response?.status === 400 && data.data && typeof data.data === 'object') {
    const fields: Partial<Record<keyof RegisterValues, string>> = {};
    for (const key of ['fullName', 'email', 'password', 'studentCode', 'phone', 'birthDate', 'citizenId', 'permanentAddress'] as const) {
      const serverMessage = (data.data as Record<string, unknown>)[key];
      // Display only known Jakarta DTO messages; never surface arbitrary SQL/stack traces.
      const messages: Record<string, string> = {
        'Email cannot be blank': i18n.t('validation.email'), 'Email must be valid format': i18n.t('validation.emailInvalid'),
        'Only @student.stu.edu.vn email addresses are allowed': i18n.t('validation.emailDomain'),
        'Password cannot be blank': i18n.t('validation.passwordRequired'), 'Password must be between 6 and 50 characters': i18n.t('validation.passwordLength'),
        'Full name cannot be blank': i18n.t('validation.fullName'), 'Full name cannot exceed 150 characters': i18n.t('validation.fullNameMax'),
        'Student code must be 5-20 alphanumeric characters, e.g. DH52001234': i18n.t('validation.studentCode'),
        'Phone number must be valid Vietnamese phone format': i18n.t('validation.phone'),
        'Chọn ngày sinh.': i18n.t('validation.birthDate'), 'Ngày sinh phải trước hôm nay.': i18n.t('validation.birthDatePast'),
        'Nhập số CCCD.': i18n.t('validation.citizenIdRequired'), 'CCCD gồm đúng 12 chữ số.': i18n.t('validation.citizenId'),
        'Nhập địa chỉ thường trú.': i18n.t('validation.address'), 'Địa chỉ tối đa 500 ký tự.': i18n.t('validation.addressMax'),
      };
      if (typeof serverMessage === 'string') fields[key] = messages[serverMessage] || i18n.t('validation.serverRejected');
    }
    return { message: i18n.t('registerErrors.checkFields'), fields };
  }
  if (cause.response?.status === 429) return { message: i18n.t('registerErrors.tooMany') };
  if (cause.response?.status === 403) return { message: i18n.t('registerErrors.refused') };
  return { message: i18n.t('registerErrors.interrupted') };
}

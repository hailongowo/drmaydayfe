const validationMessage = 'Nhập số điện thoại hợp lệ và mật khẩu.';

export const messages = {
  validation: validationMessage,
  formValidation: validationMessage,
  phoneFormat: 'Số điện thoại không hợp lệ.',
  rateLimited: 'Quá nhiều yêu cầu. Hãy thử lại sau.',
  credentials: 'Tên đăng nhập, số điện thoại hoặc mật khẩu chưa đúng.',
  offline: 'Cần kết nối mạng để tiếp tục.',
  timeout: 'Kết nối quá thời gian chờ. Vui lòng thử lại.',
  network: 'Không thể kết nối với dịch vụ. Vui lòng thử lại.',
  expired: 'Phiên đã hết hạn. Vui lòng đăng nhập lại.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy thông tin.',
  server: 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.',
  data: 'Không đọc được dữ liệu từ dịch vụ. Vui lòng thử lại.',
  clock: 'Thời gian trên thiết bị đã thay đổi. Vui lòng kiểm tra giờ và đăng nhập lại.',
  storage: 'Không thể cập nhật phiên trên thiết bị. Vui lòng thử lại.',
  config: 'Ứng dụng chưa được cấu hình địa chỉ dịch vụ hợp lệ.',
} as const;

export type Issue = keyof typeof messages;

export class AuthError extends Error {
  readonly issue: Issue;
  readonly status?: number;
  readonly code?: string;

  constructor(issue: Issue, status?: number, code?: string) {
    super(messages[issue]);
    this.name = 'AuthError';
    this.issue = issue;
    this.status = status;
    this.code = code;
  }
}

export function issueFrom(error: unknown, fallback: Issue): Issue {
  return error instanceof AuthError ? error.issue : fallback;
}

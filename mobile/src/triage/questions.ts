export const questionnaireVersion = 'APP_GD1_V1';
export const riskQuestionnaireVersion = 'F04 QA v1 · BACAP';

export const redFlags = [
  ['co_kho_tho_kho_khe_nghen_hong', 'Khó thở, thở khò khè hoặc cảm giác nghẹn họng.'],
  ['co_chong_mat_tuc_nguc_sap_ngat', 'Chóng mặt, xây xẩm mặt mày, tức ngực hoặc cảm thấy sắp ngất (nghi ngờ tụt huyết áp).'],
  ['co_sung_moi_luoi_co_hong', 'Sưng nề nhanh ở môi, lưỡi hoặc cổ họng.'],
  ['co_dau_bung_non_lien_tuc', 'Đau bụng quặn hoặc nôn mửa liên tục.'],
] as const;

export const exposures = [
  ['food', 'Gần đây bạn có nghi ngờ phản ứng với loại thức ăn nào không? Nếu có, ghi rõ tên và thời gian từ lúc tiếp xúc đến lúc khởi phát triệu chứng.'],
  ['medicine', 'Gần đây bạn có dùng loại thuốc nào mà nghi ngờ gây phản ứng không? Nếu có, ghi rõ tên thuốc và thời gian từ lúc dùng đến lúc khởi phát.'],
  ['insect', 'Gần đây bạn có bị côn trùng đốt/chích không? Nếu có, ghi rõ loại và thời gian từ lúc bị đốt đến lúc khởi phát.'],
  ['other', 'Bạn có nghi ngờ yếu tố nào khác (mỹ phẩm, hoá chất, phấn hoa,...) liên quan đến đợt này không?'],
] as const;

export const riskQuestions = {
  repeat: 'Với (các) yếu tố bạn vừa nêu ở trên, bạn đã từng bị phản ứng tương tự trước đây chưa?',
  history: 'Bạn có tiền sử phản vệ hoặc dị ứng với bất kỳ tác nhân nào trước đây không? Nếu có, ghi rõ là phản vệ hay dị ứng và với tác nhân gì.',
  conditions: 'Bạn có đang mắc (hoặc từng được chẩn đoán) bệnh nào sau đây không?',
} as const;

export const repeatOptions = ['Có', 'Không', 'Không rõ'] as const;
export const historyOptions = ['Không', 'Phản vệ (ghi rõ)', 'Dị ứng (ghi rõ)'] as const;
export const conditions = [
  'Hen phế quản', 'Bệnh phổi tắc nghẽn mạn tính', 'Viêm mũi dị ứng', 'Bệnh tim mạch',
  'Tiền sử ngất-choáng tái diễn', 'Rối loạn tế bào mast', 'Viêm da cơ địa', 'Không có',
] as const;

export const manifestationOptions = ['Mày đay', 'Phù mạch', 'Cả hai'] as const;
export const lesionDurationOptions = ['Dưới 1 giờ', '1-24 giờ', 'Trên 24 giờ'] as const;

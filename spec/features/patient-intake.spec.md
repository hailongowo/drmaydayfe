# F05 · Chọn hồ sơ · patient-intake

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F03,F04,F07,F22.

Luồng nhánh A/B, BA bệnh nhân A2, §2–3 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các nghiệp vụ chỉ có ở PDF/BA dùng hợp đồng đề xuất tại §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

A.1–A.9 và B.1–B.8, form rẽ nhánh, chụp ảnh, điền trước, lưu và gửi câu trả lời về đúng bệnh án.

Chọn hồ sơ → A.1–A.9 hoặc B.1–B.8 → xem lại → gửi → lịch sử.

Đổi lựa chọn cha làm câu con ẩn: loại giá trị con khỏi payload, cho xem lại trước khi gửi.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| B.3 chỉ khi có sẩn, B.4 chỉ khi có phù; kiểm tra trường bắt buộc của nhánh đang hiện | Hoàn tất câu hỏi đang hiển thị. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

**Câu hỏi theo Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx.** Giữ nhãn BAMAN_SL/MOI để phân biệt nội dung cần duyệt.

- [Nếu KHÔNG có yếu tố nguy hiểm ở Bước 3] Triệu chứng của bạn phù hợp với MÀY ĐAY CẤP THÔNG THƯỜNG. Bạn có thể theo dõi tại nhà và dùng thuốc theo hướng dẫn (nếu có đơn trước đó); nếu triệu chứng nặng lên hoặc kéo dài, hãy đến cơ sở y tế để được tư vấn thêm. · system_output · MOI · APP người bệnh.docx chỉ có câu "NÊN ĐẾN CÁC CƠ SỞ Y TẾ ĐỂ TƯ VẤN THÊM" cho mọi trường hợp cấp; nội dung "theo dõi tại nhà" là đề xuất mới theo yêu cầu người dùng, cần bác sĩ duyệt câu chữ cụ thể và tiêu chí áp dụng.

- Triệu chứng mày đay của bạn trong đợt này xuất hiện từ khi nào? (ví dụ: 2 ngày trước, 1 tuần trước...) · text · BACAP · Từ mục 2.1 "Thời gian từ khi khởi phát bệnh", Bệnh án mày đay cấp.

- Trong đợt này, bạn đang có biểu hiện nào ở da? (Có thể chọn nhiều) Phù mạch (sưng nề) / Sẩn phù lan rộng / Đỏ bừng da / Không có. · multi_choice · BACAP · Từ bảng "DA - Triệu chứng trong đợt hiện tại", Bệnh án mày đay cấp.

- Bạn có tiền sử/bệnh nền nào sau đây liên quan đến da không? Mày đay mạn tính trước đây / Phù mạch tái diễn / Rối loạn tế bào mast / Viêm da cơ địa / Không có. · multi_choice · BACAP · Từ bảng "DA - Tiền sử/bệnh nền liên quan", Bệnh án mày đay cấp.

- So với tình trạng thường ngày của bạn, biểu hiện da hiện tại là? · single_choice (Mới xuất hiện / Tăng nặng / Không thay đổi) · BACAP · Từ bảng "DA - So với tình trạng thường ngày", Bệnh án mày đay cấp.

- Vui lòng chụp/tải thêm ảnh cận cảnh tổn thương da hiện tại của bạn (nếu chưa chụp ở bước trước). · photo_upload · BACAP · Từ mục "Ảnh sẩn phù: Có/Không", Bệnh án mày đay cấp. Có thể dùng chung ảnh đã tải ở Bước 3 để tránh hỏi trùng lặp.

- Bạn có triệu chứng hô hấp nào sau đây không? Tiếng rít thanh quản / Khó thở / Thở khò khè / Nghẹn họng / Không có. · multi_choice · BACAP · Từ bảng "HÔ HẤP - Triệu chứng trong đợt hiện tại", Bệnh án mày đay cấp.

- Bạn có tiền sử bệnh hô hấp nào không? Hen phế quản / Bệnh phổi tắc nghẽn mạn tính / Viêm mũi dị ứng / Khác (ghi rõ) / Không có. · multi_choice · BACAP · Từ bảng "HÔ HẤP - Tiền sử/bệnh nền liên quan", Bệnh án mày đay cấp.

- So với tình trạng thường ngày, triệu chứng hô hấp hiện tại là? · single_choice (Mới xuất hiện / Tăng nặng / Không thay đổi) · BACAP · Từ bảng "HÔ HẤP - So với tình trạng thường ngày", Bệnh án mày đay cấp.

- Bạn có bị ngất hoặc chóng mặt trong đợt này không? · multi_choice (Ngất / Chóng mặt / Không có) · BACAP · Từ bảng "TUẦN HOÀN - Triệu chứng trong đợt hiện tại", Bệnh án mày đay cấp.

- Bạn có bệnh tim mạch hoặc từng ngất/choáng tái diễn trước đây không? · text · BACAP · Từ bảng "TUẦN HOÀN - Tiền sử/bệnh nền liên quan", Bệnh án mày đay cấp.

- So với tình trạng thường ngày, triệu chứng tuần hoàn hiện tại là? · single_choice (Mới xuất hiện / Tăng nặng / Không thay đổi) · BACAP · Từ bảng "TUẦN HOÀN - So với tình trạng thường ngày", Bệnh án mày đay cấp.

- Bạn có triệu chứng tiêu hoá nào sau đây không? Nôn (số lần: ...) / Đau bụng quặn thắt / Không có. · multi_choice · BACAP · Từ bảng "TIÊU HOÁ - Triệu chứng trong đợt hiện tại", Bệnh án mày đay cấp.

- Bạn có bệnh tiêu hoá mạn tính nào không? · text · BACAP · Từ bảng "TIÊU HOÁ - Tiền sử/bệnh nền liên quan", Bệnh án mày đay cấp.

- So với tình trạng thường ngày, triệu chứng tiêu hoá hiện tại là? · single_choice (Mới xuất hiện / Tăng nặng / Không thay đổi) · BACAP · Từ bảng "TIÊU HOÁ - So với tình trạng thường ngày", Bệnh án mày đay cấp.

- Gần đây bạn có bị ho, hắt hơi, đau họng hoặc sổ mũi không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)? · text · BACAP · Từ bảng "Tình trạng nhiễm trùng liên quan - Hô hấp", Bệnh án mày đay cấp.

- Gần đây bạn có bị tiểu buốt hoặc tiểu rắt không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)? · text · BACAP · Từ bảng "Tình trạng nhiễm trùng liên quan - Tiết niệu", Bệnh án mày đay cấp.

- Gần đây bạn có bị mụn hoặc nhọt không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)? · text · BACAP · Từ bảng "Tình trạng nhiễm trùng liên quan - Da", Bệnh án mày đay cấp.

- Bạn có dấu hiệu nhiễm trùng nào khác gần đây không? Nếu có, ghi rõ và thời điểm xảy ra so với lúc nổi mày đay. · text · BACAP · Từ bảng "Tình trạng nhiễm trùng liên quan - Khác", Bệnh án mày đay cấp.

- Bạn đã dùng thuốc gì để điều trị đợt mày đay này chưa? · yes_no (Có / Không / Không rõ) · BACAP · Từ mục 4.1 "Đã điều trị bệnh đợt này", Bệnh án mày đay cấp.

- - Nếu có, vui lòng ghi rõ: tên thuốc, liều dùng, thời gian dùng, mức độ tuân thủ (đều/không đều), và bạn thấy đáp ứng thế nào (hết hoàn toàn/một phần/không đáp ứng). · text · BACAP · Trường phụ, chỉ hiện khi câu trên = Có. Từ bảng 4.1, Bệnh án mày đay cấp.

- Trước đây bạn đã từng bị mày đay cấp bao nhiêu lần? · text · BACAP · Từ mục 4.2 "Số lần mày đay cấp trước đó", Bệnh án mày đay cấp.

- Bạn bị mày đay lần đầu tiên khi bao nhiêu tuổi? · text · BACAP · Từ mục 4.2 "Tuổi lần đầu bị bệnh", Bệnh án mày đay cấp.

- Đợt mày đay gần nhất trước đợt này của bạn cách đây bao lâu? · text · BACAP · Từ mục 4.2 "Đợt gần nhất cách", Bệnh án mày đay cấp.

- Mỗi đợt mày đay của bạn thường kéo dài trung bình bao lâu? · text · BACAP · Từ mục 4.2 "Thời gian kéo dài trung bình mỗi đợt", Bệnh án mày đay cấp.

- Trong gia đình bạn có ai từng mắc mày đay hoặc các bệnh dị ứng/miễn dịch tương tự không? Nếu có, ghi rõ: thành viên - bệnh lý - diễn biến. · text (Có (ghi rõ) / Không / Không rõ) · BACAP · Từ mục 4.3 "Tiền sử gia đình", Bệnh án mày đay cấp.

- Mày đay mạn tính tự phát (CSU): "ĐẾN CƠ SỞ Y TẾ ĐỂ QUẢN LÝ VÀ ĐIỀU TRỊ LÂU DÀI." Yêu cầu trả lời thêm UAS7, UCT, AAS7, AECT (nếu có phù mạch kèm theo). · system_output · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Mày đay mạn tính cảm ứng (CIndU): "ĐẾN CƠ SỞ Y TẾ ĐỂ LÀM CÁC TEST KÍCH THÍCH CHUYÊN SÂU, QUẢN LÝ VÀ ĐIỀU TRỊ LÂU DÀI" (như test lạnh, test áp lực). Yêu cầu trả lời thêm UCT. · system_output · APP · Lấy nguyên văn từ APP người bệnh.docx.

- CSU đồng mắc CIndU: "ĐẾN CƠ SỞ Y TẾ ĐỂ LÀM CÁC TEST KÍCH THÍCH CHUYÊN SÂU, QUẢN LÝ VÀ ĐIỀU TRỊ LÂU DÀI." Yêu cầu trả lời thêm UAS7, UCT, AAS7, AECT. · system_output · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Phù mạch đơn thuần: "ĐẾN CƠ SỞ Y TẾ ĐỂ ĐÁNH GIÁ VÀ TÌM NGUYÊN NHÂN." · system_output · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Trước khi đến khám tại đây, bạn đã từng khám và được chẩn đoán bệnh gì ở nơi khác chưa? (nếu có, ghi rõ chẩn đoán) · text · BAMAN · Từ mục A2, Giao diện Bệnh nhân - BA mạn chốt.docx.

- Khi đăng ký khám tại phòng khám, bạn có được thông báo chẩn đoán ban đầu là gì không? (nếu có, ghi rõ) · text · BAMAN · Từ mục A2. Ghi chú gốc: cách hỏi có thể cần bác sĩ xác nhận lại vì "chẩn đoán ban đầu phòng khám" có thể do nhân viên ghi hộ hơn là bệnh nhân tự nhớ.

- Bạn bắt đầu có các biểu hiện của bệnh này từ khi nào? (số tuần tính đến hôm nay) · number · BAMAN · Từ mục 2.1, Giao diện Bệnh nhân - BA mạn chốt.docx.

- Trong suốt thời gian bị bệnh, bạn có biểu hiện nào dưới đây? · single_choice (Chỉ nổi sẩn phù (mẩn đỏ, ngứa, mất đi trong vòng 24 giờ) / Chỉ phù mạch (sưng ở mặt/môi/mí mắt/tay/chân...) / Cả sẩn phù và phù mạch) · BAMAN · Từ mục 2.1. Câu trả lời quyết định các câu tiếp theo: chọn "sẩn phù" hiện thêm mục B.3, chọn "phù mạch" hiện thêm mục B.4.

- Hiện tại bạn có đang bị nổi sẩn phù không? · single_choice (Có / Không) · BAMAN · Từ mục 2.2, Giao diện Bệnh nhân - BA mạn chốt.docx.

- Bạn có muốn chụp và tải lên ảnh vùng da đang bị sẩn phù không? (giúp bác sĩ theo dõi tốt hơn) · photo_upload · BAMAN · Từ mục 2.2. Có thể dùng chung với ảnh đã tải ở Bước 3 để tránh hỏi trùng lặp.

- Sẩn phù của bạn thường xuất hiện trong hoàn cảnh nào? · single_choice (Ngẫu nhiên, không rõ nguyên nhân / Khi gãi, chà xát, lau khô người / Khi tắm nước nóng, tập thể dục, ăn cay, xúc động / Khi mang vật nặng, đi bộ/ngồi lâu, tì đè, mặc đồ chật / Khi tiếp xúc vật cụ thể (ghi rõ) / Khi tiếp xúc lạnh / Khi tiếp xúc nóng / Khi cơ thể rung, lắc / Khi ra nắng / Khi tiếp xúc nước / Hoàn cảnh khác (ghi rõ) / Cả ngẫu nhiên và có yếu tố kích thích) · BAMAN · Từ mục 2.2.

- Nếu bạn chọn "cả hai" ở mục B.2, trường hợp nào xảy ra thường xuyên hơn? · multi_choice (Ngẫu nhiên thường xuyên hơn (kèm số tuần) / Có yếu tố kích thích thường xuyên hơn (kèm số tuần) / Tương đương nhau / Không rõ) · BAMAN_SL · Từ mục 2.2 - suy luận theo cấu trúc song song với các câu liền kề, thiết kế gốc không ghi rõ nguồn riêng, cần xác nhận lại.

- Khi KHÔNG dùng thuốc, các nốt sẩn phù của bạn trông như thế nào? · matrix_table (Cột: Dạng tổn thương (hình vòng/đứt đoạn/bản đồ/tròn/chấm/halo/dải/khác) · Kích thước (≤5mm/>5mm) · Thời gian tồn tại mỗi nốt · Thời điểm hay xuất hiện trong ngày (nhiều dòng, 1 dòng/dạng tổn thương)) · BAMAN · Từ mục 2.2.

- Khi CÓ dùng thuốc, các nốt sẩn phù của bạn trông như thế nào? (cùng các mục như trên) · matrix_table (Cột: Dạng tổn thương · Kích thước · Thời gian tồn tại · Thời điểm xuất hiện (nhiều dòng)) · BAMAN · Từ mục 2.2.

- Sẩn phù của bạn thường xuất hiện ở đâu trên cơ thể? · single_choice (Khắp cơ thể, không cố định / Ở một vài vị trí đặc biệt (ghi rõ) / Không rõ/không để ý) · BAMAN · Từ mục 2.2.

- Điều gì khiến sẩn phù của bạn nặng hơn? · single_choice (Không nhận thấy yếu tố nào / Căng thẳng, stress / Trong kỳ kinh nguyệt / Khi bị nhiễm trùng / Khi dùng thuốc giảm đau kháng viêm (NSAIDs) / Sau khi ăn thức ăn nào đó (ghi rõ) / Sau khi dùng thuốc khác (ghi rõ) / Yếu tố khác (ghi rõ)) · BAMAN · Từ mục 2.2. Ghi chú gốc: thiết kế quy định chọn MỘT đáp án, nhưng thực tế bệnh nhân thường có nhiều yếu tố cùng lúc - nên cân nhắc cho chọn nhiều đáp án, cần bác sĩ xác nhận lại.

- Trong đợt bệnh lần này, bạn có bị phù mạch (sưng) không? · single_choice (Có / Không) · BAMAN_SL · Từ mục 2.3, Giao diện Bệnh nhân - BA mạn chốt.docx - thiết kế gốc bỏ trống nguồn nhập liệu cho cả mục 2.3, suy luận là bệnh nhân tự khai (tương tự mục B.3), cần xác nhận lại với nhóm thiết kế/bác sĩ.

- Hiện tại bạn có đang bị phù mạch không? · single_choice (Có / Không) · BAMAN · Từ mục 2.3.

- Bạn có muốn chụp và tải lên ảnh vùng bị phù mạch không? · photo_upload · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận. Có thể dùng chung ảnh đã tải ở Bước 3.

- Phù mạch của bạn thường xuất hiện trong hoàn cảnh nào? · single_choice (Ngẫu nhiên / Sau áp lực, tì đè (đi bộ lâu, đứng lâu, ngồi lâu, bê vật nặng, mặc đồ chật) / Sau khi ngủ dậy / Sau khi tiếp xúc lạnh / Sau yếu tố khác (ghi rõ) / Sau khi dùng NSAIDs / Sau khi dùng thuốc ức chế men chuyển / Sau khi dùng Opioids / Sau khi dùng thuốc khác (ghi rõ)) · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận.

- Phù mạch xuất hiện ở vị trí nào trên cơ thể bạn, và ở một bên hay cả hai bên? · multi_choice (Mí mắt / Lưỡi / Môi / Vùng khác trên mặt / Họng-thanh quản (khó thở/khó nuốt) / Bàn tay / Bàn chân / Bộ phận sinh dục / Vị trí khác (ghi rõ) / Một bên / Hai bên) · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận.

- Từ đầu đợt bệnh này, bạn đã bị phù mạch bao nhiêu lần? Trong đó có bao nhiêu lần nặng đến mức phải đi khám/nhập viện/cấp cứu? · number · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận. Nên tách thành 2 ô nhập số riêng (số lần phù mạch nói chung, số lần phải đến viện).

- Mỗi lần bị phù mạch (từ lúc xuất hiện đến khi hết hẳn) thường kéo dài bao lâu - khi KHÔNG dùng thuốc, và khi CÓ dùng thuốc? · matrix_table (Cột: <1 giờ / 1-6 giờ / 6-12 giờ / 12-24 giờ / 24-48 giờ / 48-72 giờ / >72 giờ / Khác (2 dòng: Không dùng thuốc, Dùng thuốc)) · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận.

- Nếu bạn có cả sẩn phù và phù mạch: triệu chứng nào thường xuất hiện trước, và cách nhau bao lâu? · multi_choice (Sẩn phù trước / Phù mạch trước / Đồng thời / Cách nhau trong 3 tháng / Cách nhau 4-12 tháng / Cách nhau trên 1 năm / Không rõ) · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận.

- Trong 1 tuần gần đây, bạn có bị phù mạch không? · single_choice (Có / Không) · BAMAN_SL · Từ mục 2.3 - suy luận, cần xác nhận.

- Trước đợt bệnh lần này, bạn đã từng bị một đợt mày đay/phù mạch tương tự chưa? · single_choice (Có / Không / Không rõ) · BAMAN_SL · Từ mục 3.1, Giao diện Bệnh nhân - BA mạn chốt.docx - toàn mục 3 được xếp vào phần bệnh nhân tự khai theo suy luận (thiết kế gốc ghi chú mục 3.3 dùng chung với app hiện tại), cần bác sĩ xác nhận lại trước khi khoá, đặc biệt các câu mới (tuổi khởi phát, kiểu diễn biến, đã từng nhập viện, số lần nhập viện).

- Nếu có, lúc đó bạn bao nhiêu tuổi? · number · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Bạn đã từng bị bao nhiêu đợt (tương tự) trước đây? · number · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Bệnh của bạn diễn tiến theo kiểu nào? · single_choice (Gần như liên tục, hiếm khi hết hẳn / Từng đợt, giữa các đợt hết hoàn toàn / Không rõ) · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Ở những đợt trước đó, bạn có biểu hiện gì? · multi_choice (Sẩn phù / Phù mạch / Cả sẩn phù và phù mạch) · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Bạn đã từng phải đi cấp cứu hoặc nhập viện vì mày đay/phù mạch chưa? · single_choice (Có / Không / Không rõ) · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Nếu có, bạn đã phải nhập viện/đi cấp cứu bao nhiêu lần? · number · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Đợt gần nhất trước đây cách đợt bệnh hiện tại khoảng bao lâu? · text · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Bạn có thể mô tả thêm về diễn biến của (các) đợt bệnh trước đây không? · long_text · BAMAN_SL · Từ mục 3.1 - suy luận, cần xác nhận.

- Trước khi đến khám lần này, bạn đã tự điều trị hoặc được điều trị mày đay/phù mạch chưa? · single_choice (Có / Không / Không rõ) · BAMAN_SL · Từ mục 3.2, Giao diện Bệnh nhân - BA mạn chốt.docx - suy luận, cần xác nhận.

- Nếu có, cho biết: tên thuốc, liều dùng, thời gian dùng, dùng có đều đặn không, và thuốc có giúp đỡ bệnh không? · matrix_table (Cột: Tên thuốc · Liều dùng · Thời gian dùng · Đều đặn không (Đều/Không đều/Không rõ) · Đáp ứng (Hết hẳn/Đỡ một phần/Không đỡ/Không rõ) - nhiều dòng, mặc định 3 dòng, có nút "+ Thêm dòng") · BAMAN_SL · Từ mục 3.2 - suy luận, cần xác nhận.

- Bạn có tiền sử mắc bệnh lý cơ địa (viêm da cơ địa, hen phế quản, viêm mũi dị ứng...) không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3, Giao diện Bệnh nhân - BA mạn chốt.docx - suy luận, cần xác nhận. Trùng khái niệm với "Tiền sử bản thân và gia đình" đã có sẵn trên app hiện tại.

- Bạn có tiền sử bệnh lý tuyến giáp không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - suy luận, cần xác nhận.

- Bạn có tiền sử bệnh tự miễn không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - suy luận, cần xác nhận.

- Bạn có tiền sử dị ứng (thuốc, thức ăn, hoặc dị nguyên khác) không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - suy luận, cần xác nhận. Có thể trùng một phần với tiền sử dị nguyên đã hỏi ở Bước 3 - nên dùng chung dữ liệu.

- Bạn đã từng bị phản vệ (dị ứng nặng, đe doạ tính mạng) chưa? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - suy luận, cần xác nhận. Trùng với câu hỏi tiền sử phản vệ đã hỏi ở Bước 3 - nên dùng chung dữ liệu, không hỏi lại.

- Bạn có đang mắc bệnh viêm nhiễm mạn tính nào không? (ví dụ: viêm xoang mạn, viêm dạ dày do H.pylori...) · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - câu hỏi mới, chưa có trên app hiện tại; suy luận, cần xác nhận.

- Bạn có tiền sử bệnh lý nào khác không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.3 - suy luận, cần xác nhận.

- Trong gia đình bạn (bố mẹ, anh chị em ruột, con...) có ai từng mắc mày đay mạn tính, bệnh tự miễn, hoặc bệnh lý cơ địa (dị ứng, hen, viêm da cơ địa...) không? · single_choice (Có (ghi rõ) / Không / Không rõ) · BAMAN_SL · Từ mục 3.4, Giao diện Bệnh nhân - BA mạn chốt.docx - suy luận, cần xác nhận. Bản thiết kế mới nhất gộp 3 câu hỏi cũ (mày đay mạn/tự miễn khác/cơ địa) thành 1 câu chung.

- - Nếu có, ghi rõ: người đó là ai (quan hệ với bạn) - mắc bệnh gì - diễn biến bệnh ra sao. · long_text · BAMAN_SL · Trường phụ. Từ mục 3.4 - suy luận, cần xác nhận.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lịch sử. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Hoàn tất câu hỏi đang hiển thị. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Nháp mã hóa theo record và version mẫu; giữ lại khi chưa xác nhận ghi. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### [MISSING] POST `/api/v1/me/medical-records`

Hợp đồng mock đề xuất. Body `{template_id: string, answers: array<{question_id: string, answer_value: string}>}`. Kiểu data `{record_id: string, template_id: string, trang_thai: string}`. 

```json
{
  "body": {
    "template_id": "1",
    "answers": [
      {
        "question_id": "11",
        "answer_value": "khong"
      }
    ]
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "template_id": "1",
      "trang_thai": "draft"
    }
  }
}
```

### [MISSING] GET `/api/v1/medical-records/{id}/answers`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `array<{id: integer, medical_record_id: integer, answered_by: integer, created_at: string, updated_at: string, question_id: string, question_option_id: integer}>`. 5.pdf medrec08/10: question_id bắt buộc; question_option_id (integer), answer_text (string) hoặc answer_value (JSON object) theo loại câu. Upsert theo cặp hồ sơ/câu; trả count. Giữ phiên bản mẫu trong cache repository.

```json
{
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": 10,
        "medical_record_id": 61,
        "answered_by": 41,
        "created_at": "2026-11-25T02:00:00Z",
        "updated_at": "2026-11-25T02:00:00Z",
        "question_id": "Q_BIEU_HIEN",
        "question_option_id": 1
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


### [MISSING] PUT `/api/v1/medical-records/{id}/answers`

Hợp đồng mock đề xuất. Body `{answers: array<{question_id: string, question_option_id: integer}>}`. Kiểu data `{count: integer}`. 5.pdf medrec08/10: question_id bắt buộc; question_option_id (integer), answer_text (string) hoặc answer_value (JSON object) theo loại câu. Upsert theo cặp hồ sơ/câu; trả count. Giữ phiên bản mẫu trong cache repository.

```json
{
  "body": {
    "answers": [
      {
        "question_id": "Q_BIEU_HIEN",
        "question_option_id": 1
      }
    ]
  },
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "count": 1
    }
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["patient-intake"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Hoàn tất câu hỏi đang hiển thị."
  },
  "401": {
    "code": "3002",
    "message": "Phiên hết hạn"
  },
  "403": {
    "code": "3106",
    "message": "Không có quyền"
  },
  "404": {
    "code": "2006",
    "message": "Không tìm thấy tài nguyên"
  },
  "500": {
    "code": "9999",
    "message": "Lỗi hệ thống nội bộ"
  }
}
```


## 5. Offline & Local Storage Behavior

Nháp mã hóa theo record và version mẫu; giữ lại khi chưa xác nhận ghi. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Bệnh nhân chỉ ghi phần patient/patdoc khi hồ sơ còn mở. Mỗi chữ ký câu trả lời xác định người nhập và phiên bản; bác sĩ duyệt trong ngữ cảnh hồ sơ được giao.

Đổi lựa chọn cha làm câu con ẩn: loại giá trị con khỏi payload, cho xem lại trước khi gửi. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân, hoàn tất đường đi “Chọn hồ sơ → A.1–A.9 hoặc B.1–B.8 → xem lại → gửi → lịch sử”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “B.3 chỉ khi có sẩn, B.4 chỉ khi có phù; kiểm tra trường bắt buộc của nhánh đang hiện” → thấy “Hoàn tất câu hỏi đang hiển thị.” và không phát mutation.
- [ ] Đổi lựa chọn cha làm câu con ẩn: loại giá trị con khỏi payload, cho xem lại trước khi gửi.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Chọn sẩn phù rồi chọn cả hai → B.3 giữ giá trị và B.4 xuất hiện. Đổi lại chỉ sẩn → payload không có câu ẩn của B.4.
- [ ] Khai dị nguyên ở bước 3 rồi vào nhánh mạn: dữ liệu tương ứng được điền trước, có thể kiểm lại trước gửi.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.

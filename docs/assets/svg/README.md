# ![DrMayDay](brand/drmayday.svg) Kho SVG DrMayDay

19 hình tách từ [mẫu UI gốc](../../DrMayDay-Mobile-UI.html). Bấm tên để mở tệp SVG. Mỗi tệp có kích thước, màu và nét riêng, dùng được khi ngoại tuyến mà không cần CSS của trang mẫu.

## Biểu tượng giao diện

| [Sàng lọc](icons/shield-check.svg) | [Chụp ảnh](icons/camera.svg) | [Nhật ký](icons/journal.svg) | [Bệnh án](icons/clipboard.svg) |
| :---: | :---: | :---: | :---: |
| ![Sàng lọc](icons/shield-check.svg) | ![Chụp ảnh](icons/camera.svg) | ![Nhật ký](icons/journal.svg) | ![Bệnh án](icons/clipboard.svg) |

| [Hình ảnh](icons/image.svg) | [Người bệnh](icons/person.svg) | [Gọi điện](icons/phone.svg) | [Theo dõi sức khỏe](icons/heart-pulse.svg) |
| :---: | :---: | :---: | :---: |
| ![Hình ảnh](icons/image.svg) | ![Người bệnh](icons/person.svg) | ![Gọi điện](icons/phone.svg) | ![Theo dõi sức khỏe](icons/heart-pulse.svg) |

Khung 24 × 24, nét tròn 1,8, màu mặc định `#006E69`. Giữ nhãn chữ cạnh biểu tượng. Khi đưa vào giao diện, áp dụng [màu theo trạng thái và quy tắc trợ năng](../../frontend-architecture/design-system-architecture.md). Biểu tượng điện thoại chỉ minh họa hành động gọi theo [F04](../../frontend-specification/api-mapping.md#f04).

## Hướng dẫn chụp ảnh

| [Toàn cảnh](photo-guide/wide.svg) | [Trung cảnh](photo-guide/medium.svg) | [Cận cảnh](photo-guide/close-up.svg) |
| :---: | :---: | :---: |
| ![Toàn cảnh](photo-guide/wide.svg) | ![Trung cảnh](photo-guide/medium.svg) | ![Cận cảnh](photo-guide/close-up.svg) |

Mỗi hình 200 × 150. Dùng để giải thích khoảng cách chụp trong [F32](../../frontend-specification/api-mapping.md#f32). Chỉ yêu cầu đủ ba góc khi quy trình nghiên cứu đã duyệt quy định như vậy. Không dùng các hình này thay ảnh người bệnh.

## Nhận diện và minh họa

[DrMayDay](brand/drmayday.svg) (44 × 44) · [Bác sĩ cầm bảng theo dõi](illustrations/doctor.svg) (440 × 355)

![Bác sĩ cầm bảng theo dõi](illustrations/doctor.svg)

Bỏ minh họa khỏi cảnh báo khẩn. Hình bác sĩ là tài nguyên tham khảo cho tài liệu, không bổ sung màn chào vào luồng sàng lọc.

## Tham khảo

| [Tổng quan](icons/overview.svg) | [Màu và chữ](icons/palette.svg) | [Phản hồi API](icons/code.svg) |
| :---: | :---: | :---: |
| ![Tổng quan](icons/overview.svg) | ![Màu và chữ](icons/palette.svg) | ![Phản hồi API](icons/code.svg) |

| [Kiểm thử](icons/check-circle.svg) | [In tài liệu](icons/print.svg) | [Nhắc lịch](icons/bell.svg) |
| :---: | :---: | :---: |
| ![Kiểm thử](icons/check-circle.svg) | ![In tài liệu](icons/print.svg) | ![Nhắc lịch](icons/bell.svg) |

Các biểu tượng điều hướng và in thuộc trang tài liệu. Nhắc lịch bằng thông báo đẩy [F49](../../frontend-specification/api-mapping.md#f49) đang hoãn.

## Nhúng vào Markdown

Từ `docs/frontend-specification/` hoặc `docs/frontend-architecture/`, dùng đường dẫn tương đối. Để trống mô tả nếu nhãn bên cạnh đã diễn đạt đủ ý.

```md
![](../assets/svg/icons/camera.svg) Chụp ảnh

![Góc chụp toàn cảnh](../assets/svg/photo-guide/wide.svg)
```

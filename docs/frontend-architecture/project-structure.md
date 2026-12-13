# Cấu trúc dự kiến

Giữ [mobile/.gitignore](../../mobile/.gitignore) và một npm workspace độc lập tại mobile, không cần cấu hình monorepo. Đây là sơ đồ, không tạo thư mục trống.

```text
mobile/
  app.json  package.json  package-lock.json  tsconfig.json  .env.example
  eslint.config.js  jest.config.js  .editorconfig
  assets/fonts/  assets/icons/  assets/triage/
  src/
    app/
      _layout.tsx  index.tsx
      (public)/login.tsx  (public)/register.tsx  (public)/recovery.tsx
      (patient)/_layout.tsx
      (patient)/(diary)/    (patient)/(history)/    (patient)/(account)/
      (doctor)/_layout.tsx
      (doctor)/(records)/   (doctor)/(account)/
    navigation/       providers/  guards/  routes.ts  RootTabs.tsx
    core/             config/  http/  session/  policy/  query/
    design/           tokens/  theme/  icons/
    shared/           ui/  forms/  clinical/  utils/
    platform/         vault/  media/  dialer/  privacy/
    features/
      triage/  auth/  account/  diary/  records/
      visits/  vitals/  stimulation/  prescriptions/  gallery/
  test/
    setup.ts  fixtures/  contracts/  integration/  flows/  regression/  evidence/
```

- expo-router/entry → app/_layout.tsx compose providers và Stack. index.tsx là T. Mỗi nhóm tab dùng _layout.tsx cho stack con và index.tsx cho gốc. Tên file con kebab-case, ví dụ visit.tsx. Dùng href chỉ rõ group và khóa cha, tránh chọn nhầm route cùng tên. Tái dùng screen qua wrapper mỏng. Tránh trùng URL bằng segment tĩnh riêng cho từng tab khi cần, không đưa dữ liệu nhạy cảm vào URL. Không để helper/test trong app.
- [Bảng route](frontend-architecture.md) quy định đích. Các module trong task tính từ src, riêng test, assets, file cấu hình tính từ mobile. Mỗi thư mục con của feature như account/person có thể chứa PersonSection.tsx, usePerson.ts, person.api.ts, person.dto.ts, person.mapper.ts, person.validation.ts, person.test.ts. AccountScreen.tsx lắp các section. Chỉ tạo lớp có trách nhiệm thực.
- PascalCase cho component, screen có hậu tố Screen, hook useX, hàm camelCase, type PascalCase. Wire giữ tên API. Dùng import type, alias @/* → src/* cho ranh giới, relative trong module. Cấu hình Jest tương ứng. Public export tường minh, không barrel xuyên cây. Không any, không ép unknown thành DTO.
- Layout import screen và provider. Feature không import app hoặc feature khác. W lắp các section từ nhiều feature ở container thuộc navigation, truyền callback và ID đã kiểm. Tách phần dùng từ hai feature vào shared/clinical hoặc core/policy. shared/ui chỉ phụ thuộc design và tiện ích thuần. platform triển khai port do core định nghĩa. core không import UI, router hay implementation platform. Dùng lint no-restricted-imports cho chiều cấm, review cycle.
- Không rải Platform.OS trong screen. Dùng adapter chung khi khả thi, cặp .android.ts và .ios.ts với cùng interface và kiểu cơ sở khi hành vi khác. Test từng nhánh. Không tạo native project.
- Test thuần .test.ts, render .test.tsx cạnh module, fixture đã khử định danh chỉ dưới test. Test tích hợp opt-in tách Jest mặc định. Mã ứng dụng không import test. Lưu bằng chứng đã che thông tin theo task và nền tảng.

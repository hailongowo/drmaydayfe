import { useState } from 'react';

import { useSession } from '@/core/session/SessionContext';
import { AccountModal } from '@/features/account/AccountModal';
import { AdminBranchesSection } from '@/features/admin/AdminBranchesSection';
import { AdminCatalogsSection } from '@/features/admin/AdminCatalogsSection';
import { AdminOverviewSection } from '@/features/admin/AdminOverviewSection';
import { AdminPatientsPersonsSection } from '@/features/admin/AdminPatientsPersonsSection';
import { AdminRolesSection } from '@/features/admin/AdminRolesSection';
import { AdminTemplatesSection } from '@/features/admin/AdminTemplatesSection';
import { AdminUsersStaffSection } from '@/features/admin/AdminUsersStaffSection';
import { BrandMarkOnDark } from '@/features/shared/BrandMark';
import { Icon } from '@/features/shared/Icon';
import { initialsFromName } from '@/shared/dates';

type AdminTab = 'overview' | 'users' | 'patients' | 'roles' | 'branches' | 'catalogs' | 'templates';

const NAV_ITEMS: Array<{ id: AdminTab; label: string; desc: string }> = [
  { id: 'overview', label: 'Tổng quan', desc: 'Số liệu hệ thống' },
  { id: 'users', label: 'Tài khoản & Nhân viên', desc: 'Bác sĩ, nhân sự, tạo TK 3 bước' },
  { id: 'patients', label: 'Bệnh nhân & Người', desc: 'Danh sách BN (che PII), hồ sơ người' },
  { id: 'roles', label: 'Vai trò & Quyền RBAC', desc: 'Quản lý vai trò, ma trận quyền' },
  { id: 'branches', label: 'Chi nhánh & Phòng khám', desc: 'Cơ cấu cơ sở y tế' },
  { id: 'catalogs', label: 'Danh mục y khoa', desc: 'Thuốc, nghiệm pháp, sẩn phù' },
  { id: 'templates', label: 'Biểu mẫu động', desc: 'Template, mục, câu hỏi & xem trước' },
];

export function AdminWorkspaceApp() {
  const { session } = useSession();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [showAccount, setShowAccount] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="workspace-enter" style={{ height: '100%' }}>
      <header className="topbar">
        <button
          type="button"
          className="tb-btn"
          aria-label="Mở menu quản trị"
          onClick={() => setMobileNavOpen(v => !v)}
        >
          <Icon name="menu" size={18} />
        </button>

        <div className="brand">
          <BrandMarkOnDark size={34} />
          <div>
            DrMayDay · Cổng Quản trị
            <small>Quản trị hệ thống Bệnh viện Da liễu</small>
          </div>
        </div>

        <div className="spacer" />

        <div className="topbar-nav">
          <button type="button" className="doc-user" onClick={() => setShowAccount(true)}>
            <div className="av">{initialsFromName(session?.user.fullName)}</div>
            <div>
              <div>{session?.user.fullName ?? 'Quản trị viên'}</div>
              <small>ADMIN · #{session?.user.personId}</small>
            </div>
          </button>
        </div>
      </header>

      <div className={`layout ${mobileNavOpen ? 'showlist' : ''}`}>
        <aside className="plist">
          <div className="plist-h">
            <h2>
              Quản trị hệ thống <span>ADMIN</span>
            </h2>
          </div>
          <div className="pitems">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                type="button"
                className={`pitem ${activeTab === item.id ? 'on' : ''}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
              >
                <div className="r1">
                  <b>{item.label}</b>
                </div>
                <div className="meta">{item.desc}</div>
              </button>
            ))}
          </div>
        </aside>

        <main className="main">
          <div className="scroll">
            {activeTab === 'overview' && <AdminOverviewSection onNavigate={setActiveTab} />}
            {activeTab === 'users' && <AdminUsersStaffSection />}
            {activeTab === 'patients' && <AdminPatientsPersonsSection />}
            {activeTab === 'roles' && <AdminRolesSection />}
            {activeTab === 'branches' && <AdminBranchesSection />}
            {activeTab === 'catalogs' && <AdminCatalogsSection />}
            {activeTab === 'templates' && <AdminTemplatesSection />}
          </div>
        </main>
      </div>

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
    </div>
  );
}

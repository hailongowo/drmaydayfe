import { useEffect, useState } from 'react';

import { useSession } from '@/core/session/SessionContext';
import { AccountModal } from '@/features/account/AccountModal';
import { AdminBranchesSection } from '@/features/admin/AdminBranchesSection';
import { AdminCatalogsSection } from '@/features/admin/AdminCatalogsSection';
import { AdminOverviewSection } from '@/features/admin/AdminOverviewSection';
import { AdminPatientsPersonsSection } from '@/features/admin/AdminPatientsPersonsSection';
import { AdminRecordsSection } from '@/features/admin/AdminRecordsSection';
import { AdminRequestLogsSection } from '@/features/admin/AdminRequestLogsSection';
import { AdminRolesSection } from '@/features/admin/AdminRolesSection';
import { AdminTemplatesSection } from '@/features/admin/AdminTemplatesSection';
import { AdminUsersStaffSection } from '@/features/admin/AdminUsersStaffSection';
import { BrandMarkOnDark } from '@/features/shared/BrandMark';
import { Icon, type IconName } from '@/features/shared/Icon';
import { initialsFromName } from '@/shared/dates';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'patients'
  | 'records'
  | 'roles'
  | 'branches'
  | 'catalogs'
  | 'templates'
  | 'requestLogs';

const NAV_ITEMS: Array<{ id: AdminTab; label: string; desc: string; icon: IconName }> = [
  { id: 'overview', label: 'Tổng quan', desc: 'Số liệu toàn hệ thống', icon: 'dashboard' },
  { id: 'users', label: 'Tài khoản & Nhân sự', desc: 'Bác sĩ, nhân viên, chi nhánh', icon: 'users' },
  { id: 'patients', label: 'Bệnh nhân & Hồ sơ', desc: 'Danh sách BN và hồ sơ người', icon: 'person' },
  { id: 'records', label: 'Hồ sơ bệnh án', desc: 'Trạng thái & mở lại hồ sơ', icon: 'clipboard' },
  { id: 'roles', label: 'Vai trò & Phân quyền', desc: 'Vai trò và ma trận quyền', icon: 'shield' },
  { id: 'branches', label: 'Chi nhánh & Phòng khám', desc: 'Cơ cấu cơ sở y tế', icon: 'building' },
  { id: 'catalogs', label: 'Danh mục y khoa', desc: 'Thuốc, nghiệm pháp, sẩn phù', icon: 'book' },
  { id: 'templates', label: 'Biểu mẫu động', desc: 'Cấu trúc và xem trước', icon: 'file-text' },
  { id: 'requestLogs', label: 'Nhật ký API', desc: 'Log request Redis & giám sát lỗi', icon: 'activity' },
];

export function AdminWorkspaceApp() {
  const { session } = useSession();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [showAccount, setShowAccount] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 1120px)').matches) {
      setMobileNavOpen(v => !v);
    } else {
      setSidebarCollapsed(v => !v);
    }
  }

  return (
    <div className="workspace-enter" style={{ height: '100%' }}>
      <header className="topbar">
        <button
          type="button"
          className="tb-btn"
          title="Ẩn / hiện thanh điều hướng"
          aria-label="Ẩn hoặc hiện thanh điều hướng quản trị"
          aria-expanded={!sidebarCollapsed}
          onClick={toggleSidebar}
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
              <small>Quản trị viên · #{session?.user.personId}</small>
            </div>
          </button>
        </div>
      </header>

      <div className={`layout admin-layout ${sidebarCollapsed ? 'focus' : ''} ${mobileNavOpen ? 'showlist' : ''}`}>
        {mobileNavOpen && (
          <div
            className="drawer-scrim"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        <aside className="plist" aria-label="Điều hướng quản trị">
          <div className="plist-h">
            <h2>
              Quản trị hệ thống <span>ADMIN</span>
            </h2>
          </div>
          <nav className="pitems admin-nav-list">
            {NAV_ITEMS.map(item => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`admin-nav-item ${active ? 'on' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                >
                  <span className="admin-nav-ico">
                    <Icon name={item.icon} size={17} />
                  </span>
                  <span className="admin-nav-text">
                    <b>{item.label}</b>
                    <small>{item.desc}</small>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="main-area">
          <div className="scroll">
            <div key={activeTab} className="pane-enter">
              {activeTab === 'overview' && <AdminOverviewSection onNavigate={setActiveTab} />}
              {activeTab === 'users' && <AdminUsersStaffSection />}
              {activeTab === 'patients' && <AdminPatientsPersonsSection />}
              {activeTab === 'records' && <AdminRecordsSection />}
              {activeTab === 'roles' && <AdminRolesSection />}
              {activeTab === 'branches' && <AdminBranchesSection />}
              {activeTab === 'catalogs' && <AdminCatalogsSection />}
              {activeTab === 'templates' && <AdminTemplatesSection />}
              {activeTab === 'requestLogs' && <AdminRequestLogsSection />}
            </div>
          </div>
        </main>
      </div>

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
    </div>
  );
}

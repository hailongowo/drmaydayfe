import { useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';

function readTotal(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  if (!isRecord(data)) return 0;
  if (typeof data.total_items === 'number') return data.total_items;
  if (typeof data.total_elements === 'number') return data.total_elements;
  if (typeof data.totalElements === 'number') return data.totalElements;
  if (typeof data.total === 'number') return data.total;
  if (Array.isArray(data.items)) return data.items.length;
  if (Array.isArray(data.content)) return data.content.length;
  return 0;
}

type Props = {
  onNavigate: (tab: 'users' | 'patients' | 'roles' | 'branches' | 'catalogs' | 'templates') => void;
};

export function AdminOverviewSection({ onNavigate }: Props) {
  const { client } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ patients: 0, staff: 0, pendingRecords: 0, activeTemplates: 0 });

  async function load() {
    setLoading(true);
    setError('');
    const [patRes, stfRes, recRes, tplRes] = await Promise.allSettled([
      client.get('ADM_PAT_LIST', { query: { page: 1, page_size: 1 } }, readTotal),
      client.get('ADM_STAFF_LIST', { query: { page: 1, page_size: 1 } }, readTotal),
      client.get('A71', { query: { status: 'pending', page: 1, size: 1 } }, readTotal),
      client.get('FB05', { query: { is_active: true, page: 1, limit: 1 } }, readTotal),
    ]);
    if (patRes.status === 'rejected' && stfRes.status === 'rejected' && recRes.status === 'rejected' && tplRes.status === 'rejected') {
      setError(describeError(patRes.reason, 'Không tải được số liệu tổng quan hệ thống.'));
    }
    setStats({
      patients: patRes.status === 'fulfilled' ? patRes.value : 0,
      staff: stfRes.status === 'fulfilled' ? stfRes.value : 0,
      pendingRecords: recRes.status === 'fulfilled' ? recRes.value : 0,
      activeTemplates: tplRes.status === 'fulfilled' ? tplRes.value : 0,
    });
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [client]);

  return (
    <div className="pane">
      <section className="card">
        <header className="card-h">
          <h3>Tổng quan hệ thống (AD-10)</h3>
          <button type="button" className="btn sec sm" onClick={() => void load()} disabled={loading}>
            Làm mới
          </button>
        </header>
        {error && (
          <div className="alert err" style={{ marginBottom: 12 }}>
            <div>{error}</div>
          </div>
        )}
        {loading ? (
          <SkeletonPlaceholder variant="card" />
        ) : (
          <div className="grid">
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="muted sm">Tổng số bệnh nhân</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--pri)', margin: '6px 0' }}>{stats.patients}</div>
              <button type="button" className="btn ghost sm" onClick={() => onNavigate('patients')}>
                Quản lý bệnh nhân →
              </button>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="muted sm">Nhân viên &amp; Bác sĩ</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--pri)', margin: '6px 0' }}>{stats.staff}</div>
              <button type="button" className="btn ghost sm" onClick={() => onNavigate('users')}>
                Quản lý tài khoản →
              </button>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="muted sm">Hồ sơ chờ xử lý</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--warn)', margin: '6px 0' }}>{stats.pendingRecords}</div>
              <div className="muted sm">Trạng thái: pending</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="muted sm">Biểu mẫu đang hoạt động</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--ok)', margin: '6px 0' }}>{stats.activeTemplates}</div>
              <button type="button" className="btn ghost sm" onClick={() => onNavigate('templates')}>
                Quản lý biểu mẫu →
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <header className="card-h">
          <h3>Lối tắt quản trị nhanh</h3>
        </header>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('users')}>Tài khoản &amp; Nhân viên</button>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('patients')}>Bệnh nhân &amp; Hồ sơ Người</button>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('roles')}>Vai trò &amp; Ma trận quyền</button>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('branches')}>Chi nhánh &amp; Phòng khám</button>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('catalogs')}>Danh mục y khoa</button>
          <button type="button" className="btn sec sm" onClick={() => onNavigate('templates')}>Biểu mẫu động</button>
        </div>
      </section>
    </div>
  );
}

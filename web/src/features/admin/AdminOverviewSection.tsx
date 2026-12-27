import { useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { Icon } from '@/features/shared/Icon';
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
  onNavigate: (
    tab: 'users' | 'patients' | 'records' | 'roles' | 'branches' | 'catalogs' | 'templates' | 'requestLogs',
  ) => void;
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
    if (
      patRes.status === 'rejected' &&
      stfRes.status === 'rejected' &&
      recRes.status === 'rejected' &&
      tplRes.status === 'rejected'
    ) {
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
      <div className="page-head">
        <div>
          <h2>Tổng quan hệ thống</h2>
          <p>Theo dõi nhanh quy mô dữ liệu bệnh nhân, nhân sự, hồ sơ chờ và biểu mẫu đang hoạt động.</p>
        </div>
        <button type="button" className="btn sec sm" onClick={() => void load()} disabled={loading}>
          <Icon name="refresh" size={15} />
          {loading ? 'Đang làm mới…' : 'Làm mới số liệu'}
        </button>
      </div>

      {error && (
        <div className="alert err" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <SkeletonPlaceholder variant="card" />
      ) : (
        <div className="kpi-grid">
          <button type="button" className="kpi-card clickable" onClick={() => onNavigate('patients')}>
            <div className="kpi-top">
              <span className="kpi-label">Tổng số bệnh nhân</span>
              <span className="kpi-icon">
                <Icon name="person" size={18} />
              </span>
            </div>
            <div className="kpi-val">{stats.patients.toLocaleString('vi-VN')}</div>
            <span className="kpi-foot">
              Quản lý bệnh nhân <Icon name="arrow-right" size={14} />
            </span>
          </button>

          <button type="button" className="kpi-card clickable" onClick={() => onNavigate('users')}>
            <div className="kpi-top">
              <span className="kpi-label">Nhân viên &amp; Bác sĩ</span>
              <span className="kpi-icon">
                <Icon name="users" size={18} />
              </span>
            </div>
            <div className="kpi-val">{stats.staff.toLocaleString('vi-VN')}</div>
            <span className="kpi-foot">
              Quản lý tài khoản <Icon name="arrow-right" size={14} />
            </span>
          </button>

          <button type="button" className="kpi-card clickable" onClick={() => onNavigate('records')}>
            <div className="kpi-top">
              <span className="kpi-label">Hồ sơ chờ xử lý</span>
              <span className="kpi-icon warn">
                <Icon name="clock" size={18} />
              </span>
            </div>
            <div className="kpi-val" style={{ color: 'var(--warn)' }}>
              {stats.pendingRecords.toLocaleString('vi-VN')}
            </div>
            <span className="kpi-foot">
              Quản lý &amp; mở lại hồ sơ <Icon name="arrow-right" size={14} />
            </span>
          </button>

          <button type="button" className="kpi-card clickable" onClick={() => onNavigate('templates')}>
            <div className="kpi-top">
              <span className="kpi-label">Biểu mẫu đang bật</span>
              <span className="kpi-icon ok">
                <Icon name="file-text" size={18} />
              </span>
            </div>
            <div className="kpi-val" style={{ color: 'var(--ok)' }}>
              {stats.activeTemplates.toLocaleString('vi-VN')}
            </div>
            <span className="kpi-foot">
              Quản lý biểu mẫu <Icon name="arrow-right" size={14} />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { AccountModal } from '@/features/account/AccountModal';
import { NotificationsModal } from '@/features/notifications/NotificationsModal';
import { PatientSearchModal } from '@/features/patients/PatientSearchModal';
import {
  decodeExamHistory,
  decodeMedicalRecordDetail,
  decodeMedicalRecordPage,
  decodeNotificationPage,
  decodePatientDetail,
  type DoctorPatientDetail,
  type ExamHistoryItem,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  preservePatientName,
} from '@/features/records/types';
import { CatalogsModal } from '@/features/workspace/CatalogsModal';
import { TabAdmin } from '@/features/workspace/TabAdmin';
import { CLINICAL_STEPS, type ClinicalStepId, TabClinical } from '@/features/workspace/TabClinical';
import { TabFollowUp } from '@/features/workspace/TabFollowUp';
import { TabGallery } from '@/features/workspace/TabGallery';
import { BrandMarkOnDark } from '@/features/shared/BrandMark';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import {
  ageFromYearOrDate,
  formatDateVn,
  initialsFromName,
  interpretDlqi,
  interpretUas7,
  interpretUct,
} from '@/shared/dates';
import { withMinDelay } from '@/shared/reloadDelay';

type TabKey = 'A' | 'B' | 'C' | 'D';

function normalizeVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function deriveClassification(detail: MedicalRecordDetail | null, patient: DoctorPatientDetail | null): string | null {
  const diag = detail?.diagnosis;
  if (diag) {
    if (typeof diag.primary_diagnosis === 'string' && diag.primary_diagnosis.trim()) {
      const sub = typeof diag.csu_subtype === 'string' && diag.csu_subtype.trim() ? ` · ${diag.csu_subtype.trim()}` : '';
      return `${diag.primary_diagnosis.trim()}${sub}`;
    }
    if (diag.diagnosed_anaphylaxis === true) return 'Phản vệ (CAP)';
    if (diag.diagnosed_severe_acute_urticaria === true) return 'Mày đay cấp nặng';
    if (diag.diagnosed_common_acute_urticaria === true) return 'Mày đay cấp thông thường';
  }
  return patient?.currentRecord?.primaryDiagnosis ?? null;
}

export function DoctorWorkspaceApp() {
  const { client, session } = useSession();

  // Sidebar records state (A71)
  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [summaryCounts, setSummaryCounts] = useState<{ pending: number; inProgress: number }>({
    pending: 0,
    inProgress: 0,
  });
  const [typeFilter, setTypeFilter] = useState<'' | 'MAN' | 'CAP'>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchText, setSearchText] = useState('');
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');

  // Selected record & workspace state
  const [selectedRecord, setSelectedRecord] = useState<MedicalRecordItem | null>(null);
  const [recordDetail, setRecordDetail] = useState<MedicalRecordDetail | null>(null);
  const [patientDetail, setPatientDetail] = useState<DoctorPatientDetail | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [visits, setVisits] = useState<ExamHistoryItem[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [activeExamId, setActiveExamId] = useState<number | null>(null);
  const [latestScores, setLatestScores] = useState<{ uas7?: number | null; uct?: number | null; dlqi?: number | null }>({});

  const [activeTab, setActiveTab] = useState<TabKey>('A');
  const [activeStep, setActiveStep] = useState<ClinicalStepId>('s1');
  const [focusMode, setFocusMode] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  // Modals & Lightbox
  const [showPatientSearch, setShowPatientSearch] = useState(false);
  const [showCatalogs, setShowCatalogs] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lightbox, setLightbox] = useState<{ url: string; caption: string } | null>(null);

  // Preserve scroll position per tab (per docs/DrMayDay-Mobile-UI.html)
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabScrollPos = useRef<Record<TabKey, number>>({ A: 0, B: 0, C: 0, D: 0 });

  // Sliding tab indicator measurement (Mobile RootTabs / SectionTabs parity)
  const tabsNavRef = useRef<HTMLElement>(null);
  const tabBtnRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number } | null>(null);

  const measureTabIndicator = useCallback(() => {
    const activeBtn = tabBtnRefs.current[activeTab];
    if (!activeBtn) {
      setTabIndicator(null);
      return;
    }
    setTabIndicator({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
  }, [activeTab]);

  useLayoutEffect(() => {
    measureTabIndicator();
  }, [measureTabIndicator, selectedRecord?.recordId, visits.length]);

  useEffect(() => {
    const nav = tabsNavRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureTabIndicator());
    ro.observe(nav);
    return () => ro.disconnect();
  }, [measureTabIndicator, selectedRecord?.recordId]);

  const loadSummaryCounts = useCallback(async () => {
    const [pendingRes, inProgRes] = await Promise.allSettled([
      client.get('A71', { query: { status: 'pending', page: 1, size: 1 } }, decodeMedicalRecordPage),
      client.get('A71', { query: { status: 'in_progress', page: 1, size: 1 } }, decodeMedicalRecordPage),
    ]);
    setSummaryCounts({
      pending: pendingRes.status === 'fulfilled' ? pendingRes.value.totalElements : 0,
      inProgress: inProgRes.status === 'fulfilled' ? inProgRes.value.totalElements : 0,
    });
  }, [client]);

  const loadRecords = useCallback(
    async (targetPage = page, targetType = typeFilter, targetStatus = statusFilter) => {
      setListLoading(true);
      setListError('');
      try {
        const query: Record<string, string | number> = { page: targetPage };
        if (targetType) query.record_type = targetType;
        if (targetStatus) query.status = targetStatus;
        const res = await client.get('A71', { query }, decodeMedicalRecordPage);
        setRecords(res.content);
        setTotalElementsSafe(res.totalElements);
        setTotalPages(Math.max(1, res.totalPages));
        setSelectedRecord(prev => {
          if (prev && res.content.some(r => r.recordId === prev.recordId)) return prev;
          return res.content[0] ?? null;
        });
      } catch (err) {
        setListError(describeError(err, 'Không tải được danh sách bệnh án.'));
      } finally {
        setListLoading(false);
      }
    },
    [client, page, typeFilter, statusFilter],
  );

  function setTotalElementsSafe(n: number) {
    setTotalRecords(Number.isFinite(n) ? n : 0);
  }

  useEffect(() => {
    void loadRecords(page, typeFilter, statusFilter);
  }, [loadRecords, page, typeFilter, statusFilter]);

  useEffect(() => {
    void loadSummaryCounts();
  }, [loadSummaryCounts]);

  // Initial unread notifications count
  useEffect(() => {
    void client
      .get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage)
      .then(p => setUnreadCount(p.items.filter(n => !n.isRead).length))
      .catch(() => {});
  }, [client]);

  const loadRecordWorkspace = useCallback(
    async (record: MedicalRecordItem, preferredExamId?: number, manualReload = false) => {
      setWorkspaceLoading(true);
      setAvatarLoadError(false);
      const task = Promise.allSettled([
        client.get('A69', { path: { id: record.recordId } }, decodeMedicalRecordDetail),
        client.get('DP02', { path: { patient_id: record.patientId } }, decodePatientDetail),
        client.get('A66', { query: { record_id: record.recordId } }, decodeExamHistory(record.recordId)),
      ]);
      const [detRes, patRes, visRes] = await (manualReload ? withMinDelay(task) : task);

      if (detRes.status === 'fulfilled') {
        const resolvedName =
          patRes.status === 'fulfilled' && patRes.value.fullName ? patRes.value.fullName : record.fullName;
        setRecordDetail(preservePatientName(detRes.value, resolvedName));
      } else {
        setRecordDetail(null);
      }

      if (patRes.status === 'fulfilled') {
        setPatientDetail(patRes.value);
        if (patRes.value.fullName) {
          setSelectedRecord(cur =>
            cur && cur.patientId === record.patientId ? preservePatientName(cur, patRes.value.fullName) : cur,
          );
          setRecords(prev =>
            prev.map(r => (r.patientId === record.patientId ? preservePatientName(r, patRes.value.fullName) : r)),
          );
        }
        setLatestScores({
          uas7: patRes.value.currentRecord?.latestUas7 ?? null,
          uct: patRes.value.currentRecord?.latestUct ?? null,
          dlqi: patRes.value.currentRecord?.latestDlqi ?? null,
        });
      } else {
        setPatientDetail(null);
      }

      if (visRes.status === 'fulfilled') {
        setVisits(visRes.value);
        if (preferredExamId && visRes.value.some(v => v.examId === preferredExamId)) {
          setActiveExamId(preferredExamId);
        } else {
          setActiveExamId(visRes.value[0]?.examId ?? null);
        }
      } else {
        setVisits([]);
        setActiveExamId(null);
      }
      setWorkspaceLoading(false);
    },
    [client],
  );

  const pendingExamIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedRecord) return;
    setActiveStep('s1');
    const preferredExamId = pendingExamIdRef.current ?? undefined;
    pendingExamIdRef.current = null;
    void loadRecordWorkspace(selectedRecord, preferredExamId);
  }, [selectedRecord?.recordId, loadRecordWorkspace]);

  // Escape closes modals/lightbox
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
        setShowPatientSearch(false);
        setShowCatalogs(false);
        setShowAccount(false);
        setShowNotifications(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function switchTab(next: TabKey) {
    if (scrollRef.current) {
      tabScrollPos.current[activeTab] = scrollRef.current.scrollTop;
    }
    setActiveTab(next);
    window.requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = tabScrollPos.current[next] ?? 0;
      }
    });
  }

  const filteredRecords = useMemo(() => {
    const q = normalizeVi(searchText.trim());
    if (!q) return records;
    return records.filter(
      r =>
        normalizeVi(r.fullName).includes(q) ||
        String(r.recordId).includes(q) ||
        String(r.patientId).includes(q),
    );
  }, [records, searchText]);

  const visibleSteps = useMemo(
    () => CLINICAL_STEPS.filter(s => selectedRecord?.recordType === 'MAN' || !s.manOnly),
    [selectedRecord?.recordType],
  );

  function moveClinicalStep(dir: -1 | 1) {
    const idx = visibleSteps.findIndex(s => s.id === activeStep);
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < visibleSteps.length) {
      setActiveStep(visibleSteps[nextIdx]!.id);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }
  }

  const isClosed =
    selectedRecord?.status === 'completed' || selectedRecord?.status === 'cancelled';
  const classification = deriveClassification(recordDetail, patientDetail);
  const uasBadge = interpretUas7(latestScores.uas7);
  const uctBadge = interpretUct(latestScores.uct);
  const dlqiBadge = interpretDlqi(latestScores.dlqi);
  const patientAvatarUrl = !avatarLoadError ? client.resolveMediaUrl(patientDetail?.avatarUrl) : null;
  const latestExamNum = patientDetail?.currentRecord?.latestExamNumber ?? visits[0]?.visitNumber ?? null;
  const latestExamDate = patientDetail?.currentRecord?.latestExamDate ?? visits[0]?.examDate ?? null;

  return (
    <div className="workspace-enter" style={{ height: '100%' }}>
      {/* Sticky Topbar */}
      <header className="topbar">
        <button
          type="button"
          className="tb-btn"
          title="Ẩn / hiện danh sách bệnh án"
          aria-label="Ẩn hoặc hiện danh sách bệnh án"
          onClick={() => {
            if (window.matchMedia('(max-width: 1120px)').matches) {
              setMobileListOpen(v => !v);
            } else {
              setFocusMode(v => !v);
            }
          }}
        >
          <Icon name="menu" size={18} />
        </button>

        <div className="brand">
          <BrandMarkOnDark size={34} />
          <div>
            DrMayDay · Bệnh án Bác sĩ
            <small>Phòng khám chuyên đề Mày đay</small>
          </div>
        </div>

        <div className="spacer" />

        <div className="topbar-nav">
          <button type="button" className="tb-btn" onClick={() => setShowPatientSearch(true)}>
            <Icon name="plus" size={16} />
            Tìm BN / Tạo bệnh án
          </button>
          <button type="button" className="tb-btn" onClick={() => setShowCatalogs(true)}>
            <Icon name="clipboard" size={16} />
            Danh mục
          </button>
          <button type="button" className="tb-btn" onClick={() => setShowNotifications(true)}>
            <Icon name="bell" size={16} />
            Thông báo
            {unreadCount > 0 && <span className="tb-badge">{unreadCount}</span>}
          </button>
          <button type="button" className="doc-user" onClick={() => setShowAccount(true)}>
            <div className="av">{initialsFromName(session?.user.fullName)}</div>
            <div>
              <div>{session?.user.fullName ?? 'Bác sĩ'}</div>
              <small>Bác sĩ · #{session?.user.personId}</small>
            </div>
          </button>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className={`layout ${focusMode ? 'focus' : ''} ${mobileListOpen ? 'showlist' : ''}`}>
        {/* Left Sidebar: Medical Records List (A71) */}
        <aside className="plist">
          <div className="plist-h">
            <h2>
              Danh sách bệnh án ({totalRecords}) <span>{new Date().toLocaleDateString('vi-VN')}</span>
            </h2>
            <div className="row" style={{ gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`chip-btn ${statusFilter === 'pending' ? 'on' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setStatusFilter(prev => (prev === 'pending' ? '' : 'pending'));
                  setPage(1);
                }}
              >
                Chờ xử lý: <b>{summaryCounts.pending}</b>
              </button>
              <button
                type="button"
                className={`chip-btn ${statusFilter === 'in_progress' ? 'on' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setStatusFilter(prev => (prev === 'in_progress' ? '' : 'in_progress'));
                  setPage(1);
                }}
              >
                Đang xử lý: <b>{summaryCounts.inProgress}</b>
              </button>
            </div>
            <input
              type="text"
              className="search"
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder="Tìm tên BN (có/không dấu), mã HS, mã BN…"
              aria-label="Tìm kiếm bệnh án"
            />
            <div className="pfilter-sliding" role="group" aria-label="Lọc loại bệnh án">
              <div
                aria-hidden="true"
                className="pfilter-slider"
                style={{
                  transform: `translateX(calc(${typeFilter === '' ? 0 : typeFilter === 'MAN' ? 1 : 2} * (100% + 4px)))`,
                }}
              />
              {[
                { id: '' as const, label: 'Tất cả' },
                { id: 'MAN' as const, label: 'MẠN' },
                { id: 'CAP' as const, label: 'CẤP' },
              ].map(f => (
                <button
                  key={f.id || 'all'}
                  type="button"
                  className={typeFilter === f.id ? 'on' : ''}
                  aria-pressed={typeFilter === f.id}
                  onClick={() => {
                    setTypeFilter(f.id);
                    setPage(1);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <select
              className="search"
              aria-label="Lọc trạng thái bệnh án"
              style={{ marginTop: 6 }}
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="draft">Nháp</option>
              <option value="pending">Chờ xử lý</option>
              <option value="in_progress">Đang xử lý</option>
              <option value="completed">Hoàn tất</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>

          <div className="pitems">
            {listError && (
              <div className="alert err" style={{ margin: 6 }}>
                <div>{listError}</div>
              </div>
            )}
            {listLoading ? (
              <SkeletonPlaceholder variant="list" count={5} />
            ) : filteredRecords.length === 0 ? (
              <div className="muted sm" style={{ padding: 14 }}>
                Không có bệnh án phù hợp.
              </div>
            ) : (
              filteredRecords.map(r => (
                <button
                  key={r.recordId}
                  type="button"
                  className={`pitem ${selectedRecord?.recordId === r.recordId ? 'on' : ''}`}
                  onClick={() => {
                    setSelectedRecord(r);
                    setMobileListOpen(false);
                  }}
                >
                  <div className="r1">
                    <b>{r.fullName}</b>
                    <span className={`st ${r.recordType === 'MAN' ? 'man' : 'cap'}`}>{r.recordType}</span>
                  </div>
                  <div className="meta">
                    Mã HS #{r.recordId} · Mã BN #{r.patientId}
                  </div>
                  <div className="meta">
                    Trạng thái: {r.status}
                    {r.firstExaminationAt ? ` · ${formatDateVn(r.firstExaminationAt)}` : ''}
                  </div>
                </button>
              ))
            )}
          </div>

          <div
            className="row"
            style={{
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderTop: '1px solid var(--line2)',
              background: '#fafbfc',
            }}
          >
            <button type="button" className="btn sec sm" disabled={page <= 1 || listLoading} onClick={() => setPage(p => p - 1)}>
              ‹ Trước
            </button>
            <span className="muted sm">
              Trang {page} / {totalPages}
            </span>
            <button
              type="button"
              className="btn sec sm"
              disabled={page >= totalPages || listLoading}
              onClick={() => setPage(p => p + 1)}
            >
              Sau ›
            </button>
          </div>
        </aside>

        {/* Right Main Content */}
        <main className="main-area">
          {!selectedRecord ? (
            <div className="scroll" style={{ paddingTop: 32 }}>
              <div className="empty">
                Chọn một bệnh án ở cột bên trái hoặc bấm <b>＋ Tìm BN / Tạo bệnh án</b> để bắt đầu.
              </div>
            </div>
          ) : (
            <>
              {/* Sticky Patient Header (A0) */}
              <section className="phead">
                <div className="phead-r1">
                  <div className="pav" style={{ overflow: 'hidden' }}>
                    {patientAvatarUrl ? (
                      <img
                        src={patientAvatarUrl}
                        alt={selectedRecord.fullName}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={() => setAvatarLoadError(true)}
                      />
                    ) : (
                      initialsFromName(selectedRecord.fullName)
                    )}
                  </div>
                  <div>
                    <h1 className="pname">
                      {selectedRecord.fullName}
                      {patientDetail?.hisCode && (
                        <span className="src his" style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                          HIS: {patientDetail.hisCode}
                        </span>
                      )}
                      {isClosed && (
                        <span className="sev y" style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                          🔒 {selectedRecord.status === 'completed' ? 'Đã hoàn tất' : 'Đã hủy'}
                        </span>
                      )}
                    </h1>
                    <div className="pmeta">
                      <b>{patientDetail?.gender ?? '—'}</b> · {ageFromYearOrDate(patientDetail?.yearOfBirth)} · Mã BN{' '}
                      <b>#{selectedRecord.patientId}</b> · Trạng thái <b>{selectedRecord.status}</b>
                    </div>
                  </div>
                  <div className="a0">
                    <span className="pill" title="Hệ thống tự sinh">
                      <Icon name="lock" size={14} color="var(--muted)" />
                      <small>Mã HS</small> <b>#{selectedRecord.recordId}</b> ({selectedRecord.recordType})
                    </span>
                    <span className={`pill cls ${classification ? '' : 'none'}`}>
                      <Icon name="stethoscope" size={14} />
                      {classification ?? 'Chưa có chẩn đoán xác định'}
                    </span>
                    {latestExamNum != null && (
                      <span className="pill">
                        <Icon name="calendar" size={14} color="var(--muted)" />
                        <small>Lần khám gần nhất</small> <b>#{latestExamNum}</b>
                        {latestExamDate ? ` (${formatDateVn(latestExamDate)})` : ''}
                      </span>
                    )}
                    {latestScores.uas7 != null && (
                      <span className="pill">
                        <small>UAS7</small> <b>{latestScores.uas7}</b>/42
                        {uasBadge && <span className={`sev ${uasBadge.tone}`}>{uasBadge.label}</span>}
                      </span>
                    )}
                    {latestScores.uct != null && (
                      <span className="pill">
                        <small>UCT</small> <b>{latestScores.uct}</b>/16
                        {uctBadge && <span className={`sev ${uctBadge.tone}`}>{uctBadge.label}</span>}
                      </span>
                    )}
                    {latestScores.dlqi != null && (
                      <span className="pill">
                        <small>DLQI</small> <b>{latestScores.dlqi}</b>/30
                        {dlqiBadge && <span className={`sev ${dlqiBadge.tone}`}>{dlqiBadge.label}</span>}
                      </span>
                    )}
                  </div>
                </div>

                <div className="srcline">
                  <span className="ok">● Kết nối trực tiếp hệ thống DrMayDay API</span>
                  <span>● {visits.length} lần khám đã ghi nhận</span>
                </div>

                <nav ref={tabsNavRef} className={`tabs ${tabIndicator ? 'has-indicator' : ''}`} role="tablist">
                  {tabIndicator && (
                    <div
                      aria-hidden="true"
                      className="tabs-indicator"
                      style={{
                        width: tabIndicator.width,
                        transform: `translateX(${tabIndicator.left}px)`,
                      }}
                    />
                  )}
                  <button
                    ref={el => {
                      tabBtnRefs.current.A = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'A'}
                    className={`tab ${activeTab === 'A' ? 'on' : ''}`}
                    onClick={() => switchTab('A')}
                  >
                    <Icon name="clipboard" size={16} style={{ marginRight: 6 }} />
                    A. Hành chính
                  </button>
                  <button
                    ref={el => {
                      tabBtnRefs.current.B = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'B'}
                    className={`tab ${activeTab === 'B' ? 'on' : ''}`}
                    onClick={() => switchTab('B')}
                  >
                    <Icon name="stethoscope" size={16} style={{ marginRight: 6 }} />
                    B. Chuyên môn
                  </button>
                  <button
                    ref={el => {
                      tabBtnRefs.current.C = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'C'}
                    className={`tab ${activeTab === 'C' ? 'on' : ''}`}
                    onClick={() => switchTab('C')}
                  >
                    <Icon name="clock" size={16} style={{ marginRight: 6 }} />
                    C. Tái khám {visits.length > 0 && <span className="tp">{visits.length}</span>}
                  </button>
                  <button
                    ref={el => {
                      tabBtnRefs.current.D = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'D'}
                    className={`tab ${activeTab === 'D' ? 'on' : ''}`}
                    onClick={() => switchTab('D')}
                  >
                    <Icon name="image" size={16} style={{ marginRight: 6 }} />
                    D. Ảnh
                  </button>
                </nav>
              </section>

              {/* Scrollable Tab Pane */}
              <div className="scroll" ref={scrollRef}>
                {workspaceLoading ? (
                  <div className="pane">
                    <SkeletonPlaceholder variant="detail" />
                  </div>
                ) : (
                  <div key={activeTab} className="pane-enter">
                    {activeTab === 'A' && (
                      <TabAdmin
                        record={selectedRecord}
                        detail={recordDetail}
                        patient={patientDetail}
                        classificationText={classification}
                        isClosed={isClosed}
                        onRecordUpdated={next => {
                          const merged = preservePatientName(
                            next,
                            selectedRecord.patientId === next.patientId ? selectedRecord.fullName : patientDetail?.fullName,
                          );
                          setSelectedRecord(merged);
                          setRecords(prev =>
                            prev.map(r => (r.recordId === merged.recordId ? preservePatientName(merged, r.fullName) : r)),
                          );
                          void loadSummaryCounts();
                        }}
                        onRecordDeleted={deletedId => {
                          setRecords(prev => {
                            const remaining = prev.filter(r => r.recordId !== deletedId);
                            setSelectedRecord(remaining[0] ?? null);
                            return remaining;
                          });
                          setTotalRecords(n => Math.max(0, n - 1));
                          void loadSummaryCounts();
                        }}
                        onRefreshAdmin={() => void loadRecordWorkspace(selectedRecord, activeExamId ?? undefined, true)}
                        onZoomImage={(url, caption) => setLightbox({ url, caption })}
                      />
                    )}

                    {activeTab === 'B' && (
                      <TabClinical
                        record={selectedRecord}
                        detail={recordDetail}
                        visits={visits}
                        activeExamId={activeExamId}
                        activeStep={activeStep}
                        isClosed={isClosed}
                        onSelectStep={step => {
                          setActiveStep(step);
                          if (scrollRef.current) scrollRef.current.scrollTop = 0;
                        }}
                        onSelectExamId={setActiveExamId}
                        onRecordUpdated={next => {
                          const merged = preservePatientName(
                            next,
                            selectedRecord.patientId === next.patientId ? selectedRecord.fullName : patientDetail?.fullName,
                          );
                          setSelectedRecord(merged);
                          setRecords(prev =>
                            prev.map(r => (r.recordId === merged.recordId ? preservePatientName(merged, r.fullName) : r)),
                          );
                          void loadSummaryCounts();
                        }}
                        onDetailChanged={() => void loadRecordWorkspace(selectedRecord, activeExamId ?? undefined)}
                        onVisitsChanged={createdId => void loadRecordWorkspace(selectedRecord, createdId ?? activeExamId ?? undefined)}
                        onScoresUpdated={s => setLatestScores(prev => ({ ...prev, ...s }))}
                      />
                    )}

                    {activeTab === 'C' && (
                      <TabFollowUp
                        recordId={selectedRecord.recordId}
                        patientId={selectedRecord.patientId}
                        visits={visits}
                        activeExamId={activeExamId}
                        isClosed={isClosed}
                        onOpenExam={examId => {
                          setActiveExamId(examId);
                          setActiveStep('s1');
                          switchTab('B');
                        }}
                        onCreateNewExam={() => {
                          setActiveStep('s1');
                          switchTab('B');
                        }}
                        onOpenOtherRecord={(targetRecordId, targetExamId) => {
                          pendingExamIdRef.current = targetExamId;
                          const existing = records.find(r => r.recordId === targetRecordId);
                          if (existing) {
                            setSelectedRecord(existing);
                            switchTab('B');
                          } else {
                            void client
                              .get('A69', { path: { id: targetRecordId } }, decodeMedicalRecordDetail)
                              .then(det => {
                                const knownName =
                                  det.patientId === selectedRecord.patientId
                                    ? selectedRecord.fullName
                                    : records.find(r => r.patientId === det.patientId)?.fullName;
                                const named = preservePatientName(det, knownName);
                                setSelectedRecord(named);
                                setRecordDetail(named);
                                switchTab('B');
                              })
                              .catch(() => {
                                pendingExamIdRef.current = null;
                              });
                          }
                        }}
                      />
                    )}

                    {activeTab === 'D' && (
                      <TabGallery
                        recordId={selectedRecord.recordId}
                        recordType={selectedRecord.recordType}
                        isClosed={isClosed}
                        onZoomImage={(url, caption) => setLightbox({ url, caption })}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Bottom Action Bar */}
              <div className="actionbar">
                <div className="save-st">
                  <i />
                  <span>
                    {isClosed
                      ? 'Hồ sơ đã đóng · Chế độ chỉ đọc'
                      : 'Dữ liệu được lưu trực tiếp lên hệ thống theo từng mục'}
                  </span>
                </div>
                <div className="spacer" />
                {activeTab === 'B' && (
                  <>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={visibleSteps.findIndex(s => s.id === activeStep) <= 0}
                      onClick={() => moveClinicalStep(-1)}
                    >
                      <Icon name="chevron-left" size={16} />
                      Bước trước
                    </button>
                    <button
                      type="button"
                      className="btn sec"
                      disabled={visibleSteps.findIndex(s => s.id === activeStep) >= visibleSteps.length - 1}
                      onClick={() => moveClinicalStep(1)}
                    >
                      Bước tiếp
                      <Icon name="chevron-right" size={16} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn sec"
                  disabled={workspaceLoading}
                  onClick={() => void loadRecordWorkspace(selectedRecord, activeExamId ?? undefined, true)}
                >
                  <Icon name="refresh" size={16} />
                  Tải lại bệnh án
                </button>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {showPatientSearch && (
        <PatientSearchModal
          onClose={() => setShowPatientSearch(false)}
          onRecordCreated={created => {
            setRecords(prev => [created, ...prev.filter(r => r.recordId !== created.recordId)]);
            setSelectedRecord(created);
            setActiveTab('A');
            setTotalRecords(n => n + 1);
            void loadSummaryCounts();
          }}
          onSelectRecordId={recordId => {
            const existing = records.find(r => r.recordId === recordId);
            if (existing) {
              setSelectedRecord(existing);
            } else {
              void client
                .get('A69', { path: { id: recordId } }, decodeMedicalRecordDetail)
                .then(det => {
                  const knownName =
                    selectedRecord && det.patientId === selectedRecord.patientId
                      ? selectedRecord.fullName
                      : records.find(r => r.patientId === det.patientId)?.fullName;
                  const named = preservePatientName(det, knownName);
                  setSelectedRecord(named);
                  setRecordDetail(named);
                })
                .catch(() => {});
            }
          }}
        />
      )}

      {showCatalogs && <CatalogsModal onClose={() => setShowCatalogs(false)} />}

      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}

      {showNotifications && (
        <NotificationsModal onClose={() => setShowNotifications(false)} onUnreadCountChange={setUnreadCount} />
      )}

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <button type="button" className="close-btn" aria-label="Đóng ảnh" onClick={() => setLightbox(null)}>
            ✕
          </button>
          <div onClick={e => e.stopPropagation()}>
            <img src={lightbox.url} alt={lightbox.caption} />
            <div className="cap">{lightbox.caption}</div>
          </div>
        </div>
      )}
    </div>
  );
}

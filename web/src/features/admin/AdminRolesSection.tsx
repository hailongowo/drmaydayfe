import { type FormEvent, useEffect, useMemo, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

const BUILTIN_ROLES = new Set(['admin', 'bac_si', 'dieu_duong', 'benh_nhan']);

type RoleItem = {
  roleId: number;
  roleName: string;
  displayName: string;
  roleDescription: string;
};

type PermItem = {
  permissionId: number;
  permissionName: string;
  permissionGroup: string;
  description: string;
};

function decodeArr(d: unknown): Record<string, unknown>[] {
  const arr =
    isRecord(d) && Array.isArray(d.items)
      ? d.items
      : isRecord(d) && Array.isArray(d.content)
        ? d.content
        : Array.isArray(d)
          ? d
          : [];
  return arr.filter(isRecord);
}

function readTotalItems(d: unknown): number {
  if (!isRecord(d)) return Array.isArray(d) ? d.length : 0;
  if (typeof d.total_items === 'number') return d.total_items;
  if (typeof d.totalElements === 'number') return d.totalElements;
  if (typeof d.total === 'number') return d.total;
  if (Array.isArray(d.items)) return d.items.length;
  return 0;
}

function readTotalPages(d: unknown): number {
  if (!isRecord(d)) return 1;
  if (typeof d.total_pages === 'number' && d.total_pages >= 1) return d.total_pages;
  if (typeof d.totalPages === 'number' && d.totalPages >= 1) return d.totalPages;
  return 1;
}

function mapPermRow(p: Record<string, unknown>): PermItem {
  return {
    permissionId: Number(p.permission_id ?? p.id ?? 0),
    permissionName: String(p.permission_name ?? p.name ?? ''),
    permissionGroup: String(p.permission_group ?? ''),
    description: String(p.description ?? ''),
  };
}

export function AdminRolesSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [subTab, setSubTab] = useState<'roles' | 'permissions'>('roles');
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [roleCounts, setRoleCounts] = useState<Record<number, number>>({});
  const [perms, setPerms] = useState<PermItem[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleItem | null>(null);
  const [savedPermIds, setSavedPermIds] = useState<Set<number>>(new Set());
  const [rolePermIds, setRolePermIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);
  const [permFilter, setPermFilter] = useState('');

  // Create role modal
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit role modal
  const [editRole, setEditRole] = useState<RoleItem | null>(null);
  const [erName, setErName] = useState('');
  const [erDisplayName, setErDisplayName] = useState('');
  const [erDesc, setErDesc] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  // Confirm delete role / confirm save permissions
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleItem | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);
  const [confirmSavePerms, setConfirmSavePerms] = useState(false);

  // A10 Permissions metadata search & edit
  const [metaSearch, setMetaSearch] = useState('');
  const [metaGroupFilter, setMetaGroupFilter] = useState('');
  const [editPerm, setEditPerm] = useState<PermItem | null>(null);
  const [epGroup, setEpGroup] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [savingPermMeta, setSavingPermMeta] = useState(false);

  async function loadAllPerms(): Promise<PermItem[]> {
    const first = await client.get('ADM_PERM_LIST', { query: { page: 1, page_size: 100 } }, d => ({
      items: decodeArr(d).map(mapPermRow),
      totalPages: readTotalPages(d),
    }));
    if (first.totalPages <= 1) return first.items;
    const rest = await Promise.all(
      Array.from({ length: first.totalPages - 1 }, (_, i) =>
        client.get('ADM_PERM_LIST', { query: { page: i + 2, page_size: 100 } }, d => decodeArr(d).map(mapPermRow)),
      ),
    );
    return [...first.items, ...rest.flat()];
  }

  async function loadBase() {
    setLoading(true);
    const [rRes, pRes] = await Promise.allSettled([
      client.get('ADM_ROLE_LIST', { query: { page: 1, page_size: 100 } }, d =>
        decodeArr(d).map(r => ({
          roleId: Number(r.role_id ?? r.id ?? 0),
          roleName: String(r.role_name ?? r.name ?? ''),
          displayName: String(r.display_name ?? r.role_name ?? r.name ?? ''),
          roleDescription: String(r.role_description ?? r.description ?? ''),
        })),
      ),
      loadAllPerms(),
    ]);
    if (rRes.status === 'fulfilled') {
      const nextRoles = rRes.value;
      setRoles(nextRoles);
      setSelectedRole(prev => {
        if (prev) {
          const found = nextRoles.find(x => x.roleId === prev.roleId);
          if (found) return found;
        }
        return nextRoles.length > 0 ? nextRoles[0]! : null;
      });
      // Lightweight member counts per role
      const countEntries = await Promise.allSettled(
        nextRoles.map(async r => {
          const count = await client.get(
            'ADM_USER_LIST',
            { query: { role_id: r.roleId, page: 1, page_size: 1 } },
            readTotalItems,
          );
          return [r.roleId, count] as const;
        }),
      );
      const counts: Record<number, number> = {};
      for (const entry of countEntries) {
        if (entry.status === 'fulfilled') {
          counts[entry.value[0]] = entry.value[1];
        }
      }
      setRoleCounts(counts);
    } else {
      pushToast(describeError(rRes.reason, 'Không tải được danh sách vai trò.'), 'err');
    }
    if (pRes.status === 'fulfilled') {
      setPerms(pRes.value);
    } else {
      pushToast(describeError(pRes.reason, 'Không tải được danh mục quyền.'), 'err');
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadBase();
  }, [client]);

  useEffect(() => {
    if (!selectedRole) {
      setSavedPermIds(new Set());
      setRolePermIds(new Set());
      return;
    }
    let active = true;
    setLoadingPerms(true);
    void client
      .get('ADM_ROLE_PERMS_GET', { path: { role_id: selectedRole.roleId } }, d => {
        const list =
          isRecord(d) && Array.isArray(d.permissions)
            ? d.permissions.filter(isRecord)
            : decodeArr(d);
        return list.map(p => Number(p.permission_id ?? p.id ?? 0)).filter(n => n > 0);
      })
      .then(ids => {
        if (active) {
          setSavedPermIds(new Set(ids));
          setRolePermIds(new Set(ids));
        }
      })
      .catch(err => {
        if (active) {
          setSavedPermIds(new Set());
          setRolePermIds(new Set());
          pushToast(describeError(err, 'Không tải được danh sách quyền của vai trò.'), 'err');
        }
      })
      .finally(() => {
        if (active) setLoadingPerms(false);
      });
    return () => {
      active = false;
    };
  }, [client, selectedRole?.roleId]);

  const diffStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const id of rolePermIds) {
      if (!savedPermIds.has(id)) added++;
    }
    for (const id of savedPermIds) {
      if (!rolePermIds.has(id)) removed++;
    }
    return { added, removed, total: added + removed };
  }, [rolePermIds, savedPermIds]);

  const groupedPerms = useMemo(() => {
    const q = permFilter.trim().toLowerCase();
    const filtered = q
      ? perms.filter(
          p =>
            p.permissionName.toLowerCase().includes(q) ||
            p.permissionGroup.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q),
        )
      : perms;
    const map = new Map<string, PermItem[]>();
    for (const p of filtered) {
      const grp = p.permissionGroup.trim() || 'Chưa phân nhóm';
      const arr = map.get(grp);
      if (arr) arr.push(p);
      else map.set(grp, [p]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [perms, permFilter]);

  const allGroups = useMemo(() => {
    const set = new Set<string>();
    for (const p of perms) {
      if (p.permissionGroup.trim()) set.add(p.permissionGroup.trim());
    }
    return [...set].sort();
  }, [perms]);

  const filteredMetaPerms = useMemo(() => {
    const q = metaSearch.trim().toLowerCase();
    return perms.filter(p => {
      if (metaGroupFilter && (p.permissionGroup.trim() || 'Chưa phân nhóm') !== metaGroupFilter) return false;
      if (!q) return true;
      return (
        p.permissionName.toLowerCase().includes(q) ||
        p.permissionGroup.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        String(p.permissionId).includes(q)
      );
    });
  }, [perms, metaSearch, metaGroupFilter]);

  async function createRole(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    if (!newRoleName.trim() || !newDisplayName.trim()) {
      pushToast('Vui lòng nhập đầy đủ Mã vai trò và Tên hiển thị.', 'err');
      return;
    }
    setCreating(true);
    try {
      await client.write(
        'ADM_ROLE_CREATE',
        {
          body: {
            role_name: newRoleName.trim(),
            display_name: newDisplayName.trim(),
            role_description: newRoleDesc.trim() || undefined,
          },
        },
        () => ({}),
      );
      setNewRoleName('');
      setNewDisplayName('');
      setNewRoleDesc('');
      setShowCreateRole(false);
      pushToast('Đã tạo vai trò mới.', 'ok');
      void loadBase();
    } catch (err) {
      pushToast(describeError(err, 'Không thể tạo vai trò.'), 'err');
    } finally {
      setCreating(false);
    }
  }

  function openEditRole(r: RoleItem) {
    setEditRole(r);
    setErName(r.roleName);
    setErDisplayName(r.displayName);
    setErDesc(r.roleDescription);
  }

  async function saveEditRole(e: FormEvent) {
    e.preventDefault();
    if (!editRole || savingRole) return;
    const isBuiltIn = BUILTIN_ROLES.has(editRole.roleName.toLowerCase());
    if (!erDisplayName.trim() || (!isBuiltIn && !erName.trim())) {
      pushToast('Vui lòng nhập đầy đủ thông tin bắt buộc.', 'err');
      return;
    }
    setSavingRole(true);
    try {
      await client.write(
        'ADM_ROLE_UPDATE',
        {
          path: { role_id: editRole.roleId },
          body: {
            ...(isBuiltIn ? {} : { role_name: erName.trim() }),
            display_name: erDisplayName.trim(),
            role_description: erDesc.trim(),
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật vai trò ${erDisplayName.trim()}.`, 'ok');
      setEditRole(null);
      void loadBase();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật vai trò.'), 'err');
    } finally {
      setSavingRole(false);
    }
  }

  async function confirmDeleteRole() {
    if (!deleteRoleTarget || deletingRole) return;
    setDeletingRole(true);
    try {
      await client.write('ADM_ROLE_DELETE', { path: { role_id: deleteRoleTarget.roleId } }, () => undefined);
      pushToast(`Đã xóa vai trò ${deleteRoleTarget.displayName}.`, 'ok');
      if (selectedRole?.roleId === deleteRoleTarget.roleId) setSelectedRole(null);
      setDeleteRoleTarget(null);
      void loadBase();
    } catch (err) {
      pushToast(describeError(err, 'Không thể xóa vai trò này (có thể đang được gán cho tài khoản).'), 'err');
    } finally {
      setDeletingRole(false);
    }
  }

  async function saveRolePermissions() {
    if (!selectedRole || savingPerms) return;
    setSavingPerms(true);
    try {
      await client.write(
        'ADM_ROLE_PERMS_PUT',
        { path: { role_id: selectedRole.roleId }, body: { permission_ids: [...rolePermIds] } },
        () => ({}),
      );
      setSavedPermIds(new Set(rolePermIds));
      setConfirmSavePerms(false);
      pushToast(`Đã lưu ma trận quyền cho vai trò ${selectedRole.displayName}.`, 'ok');
    } catch (err) {
      pushToast(describeError(err, 'Không thể lưu quyền cho vai trò.'), 'err');
    } finally {
      setSavingPerms(false);
    }
  }

  function toggleGroup(groupItems: PermItem[], checkAll: boolean) {
    setRolePermIds(cur => {
      const next = new Set(cur);
      for (const p of groupItems) {
        if (checkAll) next.add(p.permissionId);
        else next.delete(p.permissionId);
      }
      return next;
    });
  }

  function openEditPerm(p: PermItem) {
    setEditPerm(p);
    setEpGroup(p.permissionGroup);
    setEpDesc(p.description);
  }

  async function saveEditPerm(e: FormEvent) {
    e.preventDefault();
    if (!editPerm || savingPermMeta) return;
    setSavingPermMeta(true);
    try {
      await client.write(
        'ADM_PERM_UPDATE',
        {
          path: { permission_id: editPerm.permissionId },
          body: {
            permission_group: epGroup.trim(),
            description: epDesc.trim(),
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật siêu dữ liệu quyền ${editPerm.permissionName}.`, 'ok');
      setEditPerm(null);
      void loadBase();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật quyền.'), 'err');
    } finally {
      setSavingPermMeta(false);
    }
  }

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Vai trò &amp; Phân quyền</h2>
          <p>Quản lý danh sách vai trò, cấu hình ma trận quyền theo nhóm chức năng và siêu dữ liệu quyền.</p>
        </div>
        {subTab === 'roles' ? (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setNewRoleName('');
              setNewDisplayName('');
              setNewRoleDesc('');
              setShowCreateRole(true);
            }}
          >
            <Icon name="plus" size={15} />
            Thêm vai trò
          </button>
        ) : (
          <button type="button" className="btn sec sm" onClick={() => void loadBase()} disabled={loading}>
            <Icon name="refresh" size={15} />
            Làm mới
          </button>
        )}
      </div>

      <div style={{ marginBottom: 14 }}>
        <div className="seg-tabs" role="tablist" aria-label="Nhóm phân quyền">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'roles'}
            className={`seg-tab ${subTab === 'roles' ? 'on' : ''}`}
            onClick={() => setSubTab('roles')}
          >
            Vai trò &amp; Ma trận quyền <span className="cnt">{roles.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'permissions'}
            className={`seg-tab ${subTab === 'permissions' ? 'on' : ''}`}
            onClick={() => setSubTab('permissions')}
          >
            Danh mục quyền hệ thống <span className="cnt">{perms.length}</span>
          </button>
        </div>
      </div>

      {subTab === 'roles' ? (
        <div className="grid-2">
          <section className="card">
            <header className="card-h">
              <h3>Vai trò hệ thống ({roles.length})</h3>
            </header>

            {loading ? (
              <SkeletonPlaceholder variant="list" count={4} />
            ) : (
              <div className="tblwrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Vai trò</th>
                      <th>Thành viên</th>
                      <th>Mô tả</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roles.map(r => {
                      const isBuiltIn = BUILTIN_ROLES.has(r.roleName.toLowerCase());
                      const count = roleCounts[r.roleId];
                      return (
                        <tr
                          key={r.roleId}
                          className={selectedRole?.roleId === r.roleId ? 'active-row' : ''}
                          onClick={() => setSelectedRole(r)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>
                            <div><b>{r.displayName}</b></div>
                            <div className="muted sm">
                              <code>{r.roleName}</code>
                              {isBuiltIn && <span className="src bs" style={{ marginLeft: 6 }}>Hệ thống</span>}
                            </div>
                          </td>
                          <td>
                            <span className="st muted">{count != null ? `${count} TK` : '—'}</span>
                          </td>
                          <td className="sm">{r.roleDescription || '—'}</td>
                          <td>
                            <div className="row" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={e => {
                                  e.stopPropagation();
                                  openEditRole(r);
                                }}
                              >
                                Sửa
                              </button>
                              {!isBuiltIn && (
                                <button
                                  type="button"
                                  className="btn ghost sm"
                                  style={{ color: 'var(--err)' }}
                                  onClick={e => {
                                    e.stopPropagation();
                                    setDeleteRoleTarget(r);
                                  }}
                                >
                                  Xóa
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <header className="card-h">
              <div>
                <h3>Ma trận quyền: {selectedRole ? `${selectedRole.displayName} (${selectedRole.roleName})` : 'Chọn vai trò'}</h3>
                {selectedRole && (
                  <div className="muted sm">
                    Đang chọn {rolePermIds.size}/{perms.length} quyền
                    {diffStats.total > 0 && (
                      <span style={{ color: 'var(--warn)', fontWeight: 600, marginLeft: 8 }}>
                        · {diffStats.total} thay đổi chưa lưu (+{diffStats.added} / -{diffStats.removed})
                      </span>
                    )}
                  </div>
                )}
              </div>
              {selectedRole && (
                <div className="row" style={{ gap: 6 }}>
                  {diffStats.total > 0 && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => setRolePermIds(new Set(savedPermIds))}
                    >
                      Hoàn tác
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn sm"
                    disabled={savingPerms || diffStats.total === 0}
                    onClick={() => setConfirmSavePerms(true)}
                  >
                    {savingPerms ? 'Đang lưu…' : `Lưu quyền${diffStats.total > 0 ? ` (${diffStats.total})` : ''}`}
                  </button>
                </div>
              )}
            </header>

            <input
              type="text"
              className="search"
              style={{ marginBottom: 10 }}
              placeholder="Lọc quyền theo tên, nhóm quyền, mô tả…"
              value={permFilter}
              onChange={e => setPermFilter(e.target.value)}
            />

            {loadingPerms ? (
              <SkeletonPlaceholder variant="list" count={5} />
            ) : perms.length === 0 ? (
              <div className="empty">Chưa có danh mục quyền nào trên máy chủ.</div>
            ) : groupedPerms.length === 0 ? (
              <div className="empty">Không tìm thấy quyền phù hợp bộ lọc.</div>
            ) : (
              <div style={{ maxHeight: 520, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                {groupedPerms.map(([groupName, groupItems]) => {
                  const selectedInGroup = groupItems.filter(p => rolePermIds.has(p.permissionId)).length;
                  const allSelected = selectedInGroup === groupItems.length;
                  return (
                    <div
                      key={groupName}
                      style={{
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        padding: 10,
                        background: 'var(--bg)',
                      }}
                    >
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                        <div>
                          <b>{groupName}</b>{' '}
                          <span className="muted sm">({selectedInGroup}/{groupItems.length})</span>
                        </div>
                        {selectedRole && (
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => toggleGroup(groupItems, !allSelected)}
                          >
                            {allSelected ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {groupItems.map(p => {
                          const checked = rolePermIds.has(p.permissionId);
                          const changed = checked !== savedPermIds.has(p.permissionId);
                          return (
                            <label
                              key={p.permissionId}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 8,
                                padding: '6px 8px',
                                background: '#fff',
                                border: `1px solid ${changed ? 'var(--warn)' : 'var(--line2)'}`,
                                borderRadius: 8,
                                cursor: selectedRole ? 'pointer' : 'default',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!selectedRole}
                                style={{ marginTop: 3 }}
                                onChange={e => {
                                  setRolePermIds(cur => {
                                    const next = new Set(cur);
                                    if (e.target.checked) next.add(p.permissionId);
                                    else next.delete(p.permissionId);
                                    return next;
                                  });
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div>
                                  <code>{p.permissionName}</code>
                                  {changed && (
                                    <span className="st warn" style={{ marginLeft: 6 }}>
                                      {checked ? '+Thêm' : '-Gỡ'}
                                    </span>
                                  )}
                                </div>
                                {p.description && <div className="muted sm">{p.description}</div>}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="card">
          <header className="card-h">
            <h3>Danh mục quyền hệ thống ({perms.length})</h3>
          </header>

          <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="search"
              style={{ flex: '1 1 240px' }}
              placeholder="Tìm theo mã quyền, nhóm quyền, mô tả…"
              value={metaSearch}
              onChange={e => setMetaSearch(e.target.value)}
            />
            <select
              style={{ width: 220 }}
              aria-label="Lọc theo nhóm quyền"
              value={metaGroupFilter}
              onChange={e => setMetaGroupFilter(e.target.value)}
            >
              <option value="">Tất cả nhóm quyền</option>
              {allGroups.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <SkeletonPlaceholder variant="list" count={6} />
          ) : (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Mã quyền (chỉ đọc)</th>
                    <th>Nhóm quyền</th>
                    <th>Mô tả</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMetaPerms.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="muted sm">Không có quyền phù hợp.</td>
                    </tr>
                  ) : (
                    filteredMetaPerms.map(p => (
                      <tr key={p.permissionId}>
                        <td>#{p.permissionId}</td>
                        <td><code>{p.permissionName}</code></td>
                        <td><span className="st muted">{p.permissionGroup || '—'}</span></td>
                        <td className="sm">{p.description || '—'}</td>
                        <td>
                          <button type="button" className="btn ghost sm" onClick={() => openEditPerm(p)}>
                            Sửa
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {showCreateRole && (
        <Modal
          title="Thêm vai trò mới"
          maxWidth={480}
          busy={creating}
          onClose={() => setShowCreateRole(false)}
        >
          <form onSubmit={e => void createRole(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-role-code"><span>Mã vai trò <span className="req">*</span></span></label>
              <input
                id="new-role-code"
                type="text"
                value={newRoleName}
                onChange={e => setNewRoleName(e.target.value)}
                placeholder="VD: thu_ky_y_khoa"
                required
              />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-role-display"><span>Tên hiển thị <span className="req">*</span></span></label>
              <input
                id="new-role-display"
                type="text"
                value={newDisplayName}
                onChange={e => setNewDisplayName(e.target.value)}
                placeholder="VD: Thư ký y khoa"
                required
              />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-role-desc"><span>Mô tả vai trò</span></label>
              <textarea
                id="new-role-desc"
                value={newRoleDesc}
                onChange={e => setNewRoleDesc(e.target.value)}
                placeholder="Mô tả phạm vi nhiệm vụ của vai trò…"
              />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateRole(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={creating}>
                {creating ? 'Đang tạo…' : 'Thêm vai trò'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editRole && (
        <Modal
          title={`Cập nhật vai trò #${editRole.roleId}`}
          maxWidth={480}
          busy={savingRole}
          onClose={() => setEditRole(null)}
        >
          <form onSubmit={e => void saveEditRole(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl">
                <span>Mã vai trò</span>
                {BUILTIN_ROLES.has(editRole.roleName.toLowerCase()) && (
                  <span className="src bs">Khóa (vai trò hệ thống)</span>
                )}
              </div>
              <input
                type="text"
                value={erName}
                onChange={e => setErName(e.target.value)}
                disabled={BUILTIN_ROLES.has(editRole.roleName.toLowerCase())}
                required
              />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên hiển thị <span className="req">*</span></span></div>
              <input type="text" value={erDisplayName} onChange={e => setErDisplayName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mô tả vai trò</span></div>
              <textarea value={erDesc} onChange={e => setErDesc(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditRole(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={savingRole}>
                {savingRole ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editPerm && (
        <Modal
          title={`Cập nhật quyền #${editPerm.permissionId}`}
          maxWidth={480}
          busy={savingPermMeta}
          onClose={() => setEditPerm(null)}
        >
          <form onSubmit={e => void saveEditPerm(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mã quyền (không thể thay đổi)</span></div>
              <input type="text" value={editPerm.permissionName} disabled />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Nhóm quyền</span></div>
              <input
                type="text"
                value={epGroup}
                onChange={e => setEpGroup(e.target.value)}
                placeholder="Ví dụ: ADMIN, RECORD, PRESCRIPTION…"
              />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mô tả quyền</span></div>
              <textarea value={epDesc} onChange={e => setEpDesc(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditPerm(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={savingPermMeta}>
                {savingPermMeta ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        visible={deleteRoleTarget !== null}
        summary={deleteRoleTarget ? `Xóa vai trò "${deleteRoleTarget.displayName}" (${deleteRoleTarget.roleName})?` : ''}
        detail="Hành động này không thể hoàn tác. Vai trò đang có tài khoản sử dụng sẽ bị máy chủ từ chối xóa."
        confirmLabel="Xóa vai trò"
        danger
        busy={deletingRole}
        onCancel={() => setDeleteRoleTarget(null)}
        onConfirm={() => void confirmDeleteRole()}
      />

      <ConfirmDialog
        visible={confirmSavePerms && selectedRole !== null}
        summary={`Lưu ma trận quyền cho vai trò "${selectedRole?.displayName ?? ''}"?`}
        detail={`Áp dụng ${diffStats.total} thay đổi (+${diffStats.added} quyền mới, -${diffStats.removed} quyền bị gỡ). Tổng cộng ${rolePermIds.size} quyền sẽ có hiệu lực cho vai trò này.`}
        confirmLabel="Lưu ma trận quyền"
        busy={savingPerms}
        onCancel={() => setConfirmSavePerms(false)}
        onConfirm={() => void saveRolePermissions()}
      />
    </div>
  );
}

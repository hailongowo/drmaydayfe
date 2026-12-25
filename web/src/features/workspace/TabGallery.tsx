import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type AttachmentItem,
  decodeAttachment,
  decodeAttachmentList,
  decodeLesionEpisodes,
  decodeLesionLocations,
  decodeLesionPhotos,
  type LesionEpisodeItem,
  type LesionLocationItem,
  type LesionPhotoItem,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { CheckMorphIcon } from '@/features/shared/MorphingIcons';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn, formatDateVn } from '@/shared/dates';

type Props = {
  recordId: number;
  recordType: 'CAP' | 'MAN';
  isClosed?: boolean;
  onZoomImage: (url: string, caption: string) => void;
};

function formatNrsSummary(p: LesionPhotoItem): string | null {
  const parts: string[] = [];
  if (p.itchNrs != null) parts.push(`Ngứa ${p.itchNrs}/10`);
  if (p.painNrs != null) parts.push(`Đau ${p.painNrs}/10`);
  if (p.burningNrs != null) parts.push(`Bỏng rát ${p.burningNrs}/10`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function TabGallery({ recordId, recordType, isClosed = false, onZoomImage }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Patient lesion episodes/photos (MAN only: A115/A113/A114)
  const [episodes, setEpisodes] = useState<LesionEpisodeItem[]>([]);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<number | null>(null);
  const [locations, setLocations] = useState<LesionLocationItem[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number | 'all'>('all');
  const [photos, setPhotos] = useState<LesionPhotoItem[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  // Clinic attachments (CAP & MAN: A101, A99, A100)
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [loadingAtt, setLoadingAtt] = useState(true);
  const [purpose, setPurpose] = useState('TON_THUONG_DA');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pendingDeleteAtt, setPendingDeleteAtt] = useState<AttachmentItem | null>(null);
  const [deletingAtt, setDeletingAtt] = useState(false);

  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setLoadingAtt(true);
    setAttachments([]);

    void client
      .get('A101', { query: { record_id: recordId } }, decodeAttachmentList)
      .then(list => {
        if (active) setAttachments(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAtt(false);
      });

    if (recordType !== 'MAN') {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setEpisodes([]);
    setSelectedEpisodeId(null);
    setLocations([]);
    setPhotos([]);
    setCompareIds([]);

    void client
      .get('A115', { query: { chronic_record_id: recordId } }, decodeLesionEpisodes)
      .then(list => {
        if (!active) return;
        setEpisodes(list);
        if (list.length > 0) setSelectedEpisodeId(list[0]!.episodeId);
      })
      .catch(err => {
        if (active) setError(describeError(err, 'Không tải được danh sách đợt tổn thương.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client, recordId, recordType]);

  useEffect(() => {
    if (!selectedEpisodeId) {
      setLocations([]);
      setPhotos([]);
      return;
    }
    let active = true;
    setSelectedLocationId('all');
    setCompareIds([]);
    void Promise.allSettled([
      client.get('A113', { query: { episode_id: selectedEpisodeId } }, decodeLesionLocations),
      client.get('A114', { query: { episode_id: selectedEpisodeId } }, decodeLesionPhotos),
    ]).then(([locRes, photoRes]) => {
      if (!active) return;
      if (locRes.status === 'fulfilled') setLocations(locRes.value);
      if (photoRes.status === 'fulfilled') setPhotos(photoRes.value);
    });
    return () => {
      active = false;
    };
  }, [client, selectedEpisodeId]);

  const locationMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const loc of locations) map.set(loc.locationId, loc.bodyPart);
    return map;
  }, [locations]);

  const selectedEpisode = useMemo(
    () => episodes.find(e => e.episodeId === selectedEpisodeId) ?? null,
    [episodes, selectedEpisodeId],
  );

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading || isClosed) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Tệp vượt quá 5 MB. Hãy chọn ảnh hoặc PDF nhỏ hơn.');
      return;
    }

    const form = new FormData();
    form.append('file', file);
    form.append('record_id', String(recordId));
    form.append('purpose_category', purpose);
    if (description.trim()) form.append('file_description', description.trim());

    setUploading(true);
    setError('');
    try {
      const created = await client.write('A99', { body: form }, decodeAttachment);
      setAttachments(prev => [created, ...prev]);
      setDescription('');
      pushToast('Đã tải ảnh/tệp đính kèm lên hồ sơ.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không tải được tệp đính kèm lên hệ thống.'));
    } finally {
      setUploading(false);
    }
  }

  async function confirmDeleteAttachment() {
    if (!pendingDeleteAtt || deletingAtt || isClosed) return;
    const att = pendingDeleteAtt;
    setDeletingAtt(true);
    setError('');
    try {
      await client.write('A100', { path: { attachment_id: att.attachmentId } }, () => undefined);
      setAttachments(prev => prev.filter(a => a.attachmentId !== att.attachmentId));
      setPendingDeleteAtt(null);
      pushToast('Đã xóa tệp đính kèm.');
    } catch (err) {
      setError(describeError(err, 'Không thể xóa tệp (có thể tệp đang gắn với ảnh tổn thương).'));
    } finally {
      setDeletingAtt(false);
    }
  }

  const visiblePhotos =
    selectedLocationId === 'all' ? photos : photos.filter(p => p.locationId === selectedLocationId);

  const comparedPhotos = compareIds
    .map(id => photos.find(p => p.photoId === id))
    .filter((p): p is LesionPhotoItem => !!p);

  function toggleCompare(photoId: number) {
    setCompareIds(prev => {
      if (prev.includes(photoId)) return prev.filter(x => x !== photoId);
      if (prev.length >= 2) return [prev[1]!, photoId];
      return [...prev, photoId];
    });
  }

  return (
    <div className="pane">
      {isClosed && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <span>🔒</span>
          <div>Hồ sơ bệnh án đã đóng. Tải lên và xóa tệp đính kèm phòng khám đã bị khóa.</div>
        </div>
      )}

      {error && (
        <div className="alert err">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* Clinic Attachments & Photos (A101 / A99 / A100) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <Icon name="image" size={18} />
            Ảnh chụp tại phòng khám &amp; Tệp đính kèm (A101 / A99 / A100)
          </h3>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Phân loại tệp"
              style={{ width: 'auto', minHeight: 36, padding: '4px 10px' }}
              value={purpose}
              disabled={isClosed}
              onChange={e => setPurpose(e.target.value)}
            >
              <option value="TON_THUONG_DA">Tổn thương da</option>
              <option value="PHU_MACH">Phù mạch</option>
              <option value="XET_NGHIEM">Kết quả xét nghiệm</option>
              <option value="KHAC">Tài liệu khác</option>
            </select>
            <input
              type="text"
              style={{ width: 190, minHeight: 36, padding: '4px 10px' }}
              value={description}
              disabled={isClosed}
              onChange={e => setDescription(e.target.value)}
              placeholder="Mô tả ảnh/tệp…"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              hidden
              disabled={isClosed}
              onChange={e => void handleFileChange(e)}
            />
            <button
              type="button"
              className="btn sm"
              disabled={uploading || isClosed}
              onClick={() => fileInputRef.current?.click()}
            >
              <Icon name="plus" size={15} />
              {uploading ? 'Đang tải lên…' : 'Tải ảnh / PDF'}
            </button>
          </div>
        </header>

        {loadingAtt ? (
          <SkeletonPlaceholder variant="card" />
        ) : attachments.length === 0 ? (
          <div className="empty">Chưa có tệp đính kèm nào trên hồ sơ này.</div>
        ) : (
          <div className="gallery">
            {attachments.map(att => {
              const url = client.resolveMediaUrl(att.fileUrl);
              const isImg =
                (att.mediaType ?? '').startsWith('image/') ||
                /\.(png|jpe?g|webp|gif)$/i.test(att.originalFileName);
              return (
                <div key={att.attachmentId} className="gitem">
                  {url && isImg ? (
                    <img
                      src={url}
                      alt={att.fileDescription ?? att.originalFileName}
                      onClick={() =>
                        onZoomImage(url, `${att.fileDescription ?? att.originalFileName} · ${formatDateTimeVn(att.createdAt)}`)
                      }
                    />
                  ) : (
                    <div className="empty" style={{ border: 0, borderRadius: 0 }}>
                      {url ? (
                        <a href={url} target="_blank" rel="noreferrer" className="btn sec sm">
                          Mở tệp ({att.fileFormat ?? 'PDF/File'})
                        </a>
                      ) : (
                        att.originalFileName
                      )}
                    </div>
                  )}
                  <div className="gi">
                    <div style={{ minWidth: 0 }}>
                      <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {att.fileDescription ?? att.originalFileName}
                      </b>
                      <div className="sm muted">{formatDateTimeVn(att.createdAt)}</div>
                    </div>
                    {!isClosed && (
                      <button
                        type="button"
                        className="btn ghost sm"
                        aria-label="Xóa tệp"
                        onClick={() => setPendingDeleteAtt(att)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Patient-uploaded MAN lesion gallery (A115 / A113 / A114) */}
      {recordType === 'MAN' && (
        <section className="card">
          <header className="card-h">
            <h3>
              Ảnh tổn thương theo đợt (Chỉ đọc · A115 / A113 / A114) <span className="src bn">BN tải lên</span>
            </h3>
            {compareIds.length > 0 && (
              <button type="button" className="btn sec sm" onClick={() => setCompareIds([])}>
                Bỏ chọn so sánh ({compareIds.length}/2)
              </button>
            )}
          </header>
          <p className="note">
            Lọc theo đợt và vị trí tổn thương. Chọn tối đa 2 ảnh để so sánh diễn tiến theo thời gian.
          </p>

          {loading ? (
            <SkeletonPlaceholder variant="detail" />
          ) : episodes.length === 0 ? (
            <div className="empty">Bệnh nhân chưa tải lên đợt ảnh tổn thương nào.</div>
          ) : (
            <>
              <div className="row" style={{ marginBottom: 12, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div className="row" style={{ gap: 8 }}>
                  <label className="sm muted" htmlFor="gal-ep">
                    Đợt tổn thương:
                  </label>
                  <select
                    id="gal-ep"
                    style={{ width: 'auto', minHeight: 36 }}
                    value={selectedEpisodeId ?? ''}
                    onChange={e => setSelectedEpisodeId(Number(e.target.value))}
                  >
                    {episodes.map(ep => (
                      <option key={ep.episodeId} value={ep.episodeId}>
                        {ep.name ? `${ep.name} (#${ep.episodeId})` : `Đợt #${ep.episodeId}`} · Khởi phát{' '}
                        {formatDateTimeVn(ep.startDate)}
                        {ep.endDate ? ` – ${formatDateVn(ep.endDate)}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="chips">
                  <button
                    type="button"
                    className={`chip-btn ${selectedLocationId === 'all' ? 'on' : ''}`}
                    onClick={() => setSelectedLocationId('all')}
                  >
                    {selectedLocationId === 'all' && <CheckMorphIcon checked={true} size={14} />}
                    Tất cả vị trí ({photos.length})
                  </button>
                  {locations.map(loc => (
                    <button
                      key={loc.locationId}
                      type="button"
                      className={`chip-btn ${selectedLocationId === loc.locationId ? 'on' : ''}`}
                      onClick={() => setSelectedLocationId(loc.locationId)}
                    >
                      {selectedLocationId === loc.locationId && <CheckMorphIcon checked={true} size={14} />}
                      {loc.bodyPart}
                    </button>
                  ))}
                </div>
              </div>

              {selectedEpisode && (
                <div className="card" style={{ background: 'var(--surface-tint)', marginBottom: 14, padding: '12px 14px' }}>
                  <dl className="kv">
                    <dt>Tên đợt</dt>
                    <dd><b>{selectedEpisode.name ?? `Đợt #${selectedEpisode.episodeId}`}</b></dd>
                    <dt>Khởi phát</dt>
                    <dd>{formatDateTimeVn(selectedEpisode.startDate)}</dd>
                    {selectedEpisode.occurrenceContext && (
                      <>
                        <dt>Hoàn cảnh xuất hiện</dt>
                        <dd>
                          {selectedEpisode.occurrenceContext}
                          {selectedEpisode.otherOccurrenceContext ? ` (${selectedEpisode.otherOccurrenceContext})` : ''}
                        </dd>
                      </>
                    )}
                    {selectedEpisode.medicationUsedNearOnset && (
                      <>
                        <dt>Thuốc dùng gần khởi phát</dt>
                        <dd>{selectedEpisode.medicationUsedNearOnset}</dd>
                      </>
                    )}
                    {selectedEpisode.notes && (
                      <>
                        <dt>Mô tả / Ghi chú</dt>
                        <dd>{selectedEpisode.notes}</dd>
                      </>
                    )}
                  </dl>
                </div>
              )}

              {comparedPhotos.length === 2 && (
                <div className="card" style={{ background: 'var(--surface-tint)', marginBottom: 16 }}>
                  <div className="subh" style={{ marginTop: 0 }}>
                    So sánh song song 2 thời điểm
                  </div>
                  <div className="grid-2">
                    {comparedPhotos.map(p => {
                      const url = client.resolveMediaUrl(p.fileUrl);
                      const bodyPart = p.locationId ? locationMap.get(p.locationId) : undefined;
                      const nrs = formatNrsSummary(p);
                      const title = p.progressionStage ?? p.caption ?? `Ảnh #${p.photoId}`;
                      return (
                        <div key={p.photoId} className="gitem">
                          {url ? (
                            <img
                              src={url}
                              alt={title}
                              onClick={() =>
                                onZoomImage(url, `${title}${bodyPart ? ` · ${bodyPart}` : ''} · ${formatDateTimeVn(p.capturedAt)}`)
                              }
                            />
                          ) : (
                            <div className="empty">Không có URL ảnh</div>
                          )}
                          <div className="gi">
                            <div>
                              <b>{title}</b>
                              {bodyPart && <span className="src auto" style={{ marginLeft: 6 }}>{bodyPart}</span>}
                              <div className="sm muted">{formatDateTimeVn(p.capturedAt)}</div>
                              {nrs && <div className="sm" style={{ marginTop: 2 }}>NRS: {nrs}</div>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {visiblePhotos.length === 0 ? (
                <div className="empty">Không có ảnh nào ở vị trí đã chọn.</div>
              ) : (
                <div className="gallery">
                  {visiblePhotos.map(p => {
                    const url = client.resolveMediaUrl(p.fileUrl);
                    const isCmp = compareIds.includes(p.photoId);
                    const bodyPart = p.locationId ? locationMap.get(p.locationId) : undefined;
                    const nrs = formatNrsSummary(p);
                    const title = p.progressionStage ?? p.caption ?? `Ảnh #${p.photoId}`;
                    return (
                      <div
                        key={p.photoId}
                        className="gitem"
                        style={{
                          borderColor: isCmp ? 'var(--pri)' : undefined,
                          boxShadow: isCmp ? '0 0 0 2px var(--pri-50)' : undefined,
                        }}
                      >
                        {url ? (
                          <img
                            src={url}
                            alt={title}
                            onClick={() =>
                              onZoomImage(url, `${title}${bodyPart ? ` · ${bodyPart}` : ''} · ${formatDateTimeVn(p.capturedAt)}`)
                            }
                          />
                        ) : (
                          <div className="empty">Chưa có đường dẫn ảnh</div>
                        )}
                        <div className="gi">
                          <div style={{ minWidth: 0 }}>
                            <b>{title}</b>
                            {bodyPart && (
                              <div className="sm">
                                <span className="src auto">{bodyPart}</span>
                              </div>
                            )}
                            <div className="sm muted">{formatDateTimeVn(p.capturedAt)}</div>
                            {nrs && <div className="sm" style={{ marginTop: 2 }}>{nrs}</div>}
                          </div>
                          <button
                            type="button"
                            className={`btn ${isCmp ? 'ok' : 'sec'} sm`}
                            onClick={() => toggleCompare(p.photoId)}
                          >
                            {isCmp ? 'Đang so sánh' : 'So sánh'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <ConfirmDialog
        visible={!!pendingDeleteAtt}
        summary="Xóa tệp đính kèm?"
        detail={pendingDeleteAtt ? `Tệp "${pendingDeleteAtt.originalFileName}" sẽ bị xóa khỏi hồ sơ bệnh án.` : undefined}
        confirmLabel="Xóa tệp"
        danger
        busy={deletingAtt}
        onCancel={() => setPendingDeleteAtt(null)}
        onConfirm={() => void confirmDeleteAttachment()}
      />
    </div>
  );
}

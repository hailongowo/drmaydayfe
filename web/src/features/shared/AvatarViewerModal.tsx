import { useEffect } from 'react';

import { Icon } from '@/features/shared/Icon';

type Props = {
  visible: boolean;
  avatarUrl: string | null | undefined;
  busy?: boolean;
  errorMessage?: string;
  onClose: () => void;
  onChangeAvatar: () => void;
  onDeleteAvatar: () => void;
};

/**
 * Full-screen circular avatar viewer with dark scrim fade, top action buttons,
 * and bottom change-avatar CTA.
 * Ported from mobile/src/features/account/person/AvatarViewerModal.tsx.
 */
export function AvatarViewerModal({
  visible,
  avatarUrl,
  busy = false,
  errorMessage,
  onClose,
  onChangeAvatar,
  onDeleteAvatar,
}: Props) {
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onClose, visible]);

  if (!visible) return null;

  return (
    <div
      className="avatar-viewer-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh đại diện"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div className="avatar-viewer-overlay">
        <div className="avatar-viewer-top" onClick={e => e.stopPropagation()}>
          {avatarUrl ? (
            <button
              type="button"
              className="avatar-viewer-icon-btn danger"
              aria-label="Xóa ảnh đại diện"
              title="Xóa ảnh đại diện"
              disabled={busy}
              onClick={onDeleteAvatar}
            >
              <Icon name="trash" size={20} color="#fff" />
            </button>
          ) : (
            <span style={{ width: 46, height: 46 }} />
          )}

          <button
            type="button"
            className="avatar-viewer-icon-btn"
            aria-label="Đóng"
            title="Đóng"
            disabled={busy}
            onClick={onClose}
          >
            <Icon name="close" size={22} color="#fff" />
          </button>
        </div>

        <div className="avatar-viewer-center" onClick={e => e.stopPropagation()}>
          <div className="avatar-viewer-frame">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Ảnh đại diện bác sĩ" />
            ) : (
              <Icon name="person" size={110} color="var(--pri)" />
            )}
          </div>
        </div>

        <div className="avatar-viewer-bottom" onClick={e => e.stopPropagation()}>
          {errorMessage && (
            <div className="alert err" style={{ maxWidth: 360, width: '100%', marginBottom: 10 }}>
              <Icon name="alert-circle" size={18} />
              <div>{errorMessage}</div>
            </div>
          )}
          <button
            type="button"
            className="btn"
            style={{ minWidth: 240 }}
            disabled={busy}
            onClick={onChangeAvatar}
          >
            {busy ? (
              <>
                <span className="spinner" />
                Đang tải ảnh lên…
              </>
            ) : (
              <>
                <Icon name="image" size={18} color="#fff" />
                Thay đổi ảnh đại diện
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

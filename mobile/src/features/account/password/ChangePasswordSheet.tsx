import { useNetworkState } from 'expo-network';
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type HostInstance, Keyboard, type TextInput } from 'react-native';

import type { createClient } from '@/core/http/client';
import { FormSheet } from '@/shared/forms/FormSheet';
import { PasswordChecklist } from '@/shared/forms/PasswordChecklist';
import { SecretField } from '@/shared/forms/SecretField';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  type ChangePasswordDraft,
  changePasswordErrorMessage,
  decodeChangePassword,
  emptyChangePasswordDraft,
  validateChangePassword,
} from './changePassword';

type Props = {
  client: ReturnType<typeof createClient>;
  visible: boolean;
  onClose: () => void;
  onChanged: () => void;
  background: ReactNode;
};

export function ChangePasswordSheet({ client, visible, onClose, onChanged, background }: Props) {
  const [draft, setDraft] = useState<ChangePasswordDraft>(emptyChangePasswordDraft);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const locked = useRef(false);
  const live = useRef(false);
  const currentRef = useRef<ComponentRef<typeof TextInput>>(null);
  const newRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const alertRef = useRef<HostInstance>(null);

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const check = validateChangePassword(draft);
  const errors = submitted ? check.errors : {};

  function edit(key: keyof ChangePasswordDraft, value: string) {
    if (saving) return;
    setDraft(current => ({ ...current, [key]: value }));
    if (message) setMessage('');
  }

  const handleCancel = useCallback(() => {
    if (saving) return;
    setDraft(emptyChangePasswordDraft);
    setSubmitted(false);
    setMessage('');
    onClose();
  }, [onClose, saving]);

  async function save() {
    if (locked.current || saving || offline) return;
    setSubmitted(true);
    if (!check.valid || !check.payload) {
      setMessage('Vui lòng kiểm tra lại các trường mật khẩu.');
      if (check.errors.currentPassword) currentRef.current?.focus();
      else if (check.errors.newPassword) newRef.current?.focus();
      else if (check.errors.confirmPassword) confirmRef.current?.focus();
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setMessage('');

    try {
      await client.write('A01', { body: check.payload }, decodeChangePassword);
      if (!live.current) return;
      setDraft(emptyChangePasswordDraft);
      setSubmitted(false);
      onChanged();
    } catch (error) {
      if (!live.current) return;
      setDraft(emptyChangePasswordDraft);
      setSubmitted(false);
      setMessage(changePasswordErrorMessage(error));
      if (alertRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(alertRef.current, 'focus');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  const disabledReason = offline
    ? 'Kết nối mạng để đổi mật khẩu.'
    : check.dirty && !check.valid
      ? 'Kiểm tra lại thông tin mật khẩu.'
      : undefined;

  return (
    <FormSheet
      heading="Đổi mật khẩu"
      visible={visible}
      dirty={check.dirty}
      submitting={saving}
      onCancel={handleCancel}
      onSave={() => { void save(); }}
      disabledReason={disabledReason}
      background={background}
    >
      <TextBlock
        variant="caption"
        text="Sau khi đổi mật khẩu thành công, bạn sẽ cần đăng nhập lại trên thiết bị này."
      />
      <SecretField
        ref={currentRef}
        label="Mật khẩu hiện tại"
        required
        value={draft.currentPassword}
        error={errors.currentPassword}
        disabled={saving}
        onChange={v => edit('currentPassword', v)}
        onSubmitEditing={() => newRef.current?.focus()}
      />
      <SecretField
        ref={newRef}
        label="Mật khẩu mới"
        required
        value={draft.newPassword}
        error={errors.newPassword}
        disabled={saving}
        onChange={v => edit('newPassword', v)}
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <PasswordChecklist password={draft.newPassword} />
      <SecretField
        ref={confirmRef}
        label="Xác nhận mật khẩu mới"
        required
        value={draft.confirmPassword}
        error={errors.confirmPassword}
        disabled={saving}
        onChange={v => edit('confirmPassword', v)}
        onSubmitEditing={() => { void save(); }}
      />
      {!!message && <TextBlock ref={alertRef} role="alert" tone="danger" text={message} />}
    </FormSheet>
  );
}

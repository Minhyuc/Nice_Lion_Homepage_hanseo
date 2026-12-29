import React, { useRef, useState } from 'react';
import { supabase } from '../utils/supabase';

const messages = {
  wait: '코드 요청은 1분에 한 번 가능합니다. 잠시 후 다시 시도해주세요.',
  locked: '5회 틀렸습니다. 새 코드를 요청해주세요.',
  expired: '코드가 만료되었거나 다른 지원서에 발급됐습니다. 새 코드를 요청해주세요.',
  incorrect: '확인 코드가 일치하지 않습니다.',
  denied: '이메일이 확인된 운영진 계정으로 다시 로그인해주세요.',
  missing: '이미 삭제된 지원서입니다. 목록을 새로고침해주세요.',
  delivery_failed: '메일 전송에 실패했습니다. 1분 후 다시 시도해주세요.',
  unavailable: '삭제 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해주세요.',
};

export default function DeleteApplication({ applicant, email, onDeleted }) {
  const dialog = useRef(null);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  function open() {
    setCode('');
    setError('');
    setSent(false);
    dialog.current.showModal();
  }

  async function request(action) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('delete-application', {
        body: { action, applicationId: applicant.id, ...(action === 'confirm' && { code }) },
      });
      const response = requestError?.context ?? requestError?.response;
      const status = requestError ? (await response?.json())?.status : data?.status;
      if (status === 'deleted' && action === 'confirm') {
        dialog.current.close();
        onDeleted();
      } else if (status === 'sent' && action === 'send') {
        setCode('');
        setSent(true);
      } else {
        if (['expired', 'locked', 'delivery_failed'].includes(status)) setSent(false);
        setError(messages[status] || messages.unavailable);
      }
    } catch {
      setError(messages.unavailable);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="admin-delete">
      <button type="button" onClick={open}>지원서 삭제</button>
      <dialog ref={dialog} aria-labelledby={'delete-' + applicant.id}
        onCancel={event => { if (pending) event.preventDefault(); }}>
        <h2 id={'delete-' + applicant.id}>{applicant.name} 님의 지원서 삭제</h2>
        <p>삭제한 지원서는 복구할 수 없습니다.</p>
        <p>{email}로 6자리 확인 코드를 보냅니다.</p>
        <form onSubmit={event => { event.preventDefault(); request('confirm'); }}>
          {sent && (
            <label>이메일 확인 코드
              <input type="text" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" maxLength={6} required disabled={pending}
                value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ''))} />
            </label>
          )}
          {sent && <p role="status">코드는 10분간 유효합니다. 5회 틀리면 새 코드를 받아야 합니다.</p>}
          {error && <p role="alert">{error}</p>}
          <div className="admin-delete-actions">
            <button type="button" disabled={pending} onClick={() => dialog.current.close()}>취소</button>
            <button type="button" disabled={pending} onClick={() => request('send')}>
              {sent ? '코드 재전송' : '코드 전송'}
            </button>
            {sent && <button type="submit" disabled={pending || code.length !== 6}>삭제 확인</button>}
          </div>
        </form>
      </dialog>
    </div>
  );
}

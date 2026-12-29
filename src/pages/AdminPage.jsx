import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationParts, supabase } from '../utils/supabase';
import DeleteApplication from './DeleteApplication';
import './AdminPage.css';

const PAGE_SIZE = 20;
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
});

function AdminLogin() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function login(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: fields.get('email').trim(),
        password: fields.get('password'),
      });
      if (authError) setError('이메일과 비밀번호를 확인해주세요.');
    } catch {
      setError('로그인에 실패했습니다. 연결 상태를 확인해주세요.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-login" onSubmit={login}>
      <h1>운영진 로그인</h1>
      <label>이메일<input name="email" type="email" autoComplete="username" required /></label>
      <label>비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={pending}>{pending ? '로그인 중…' : '로그인'}</button>
    </form>
  );
}

function ApplicantDetails({ applicant }) {
  return (
    <dl className="admin-details">
      <dt>학번</dt><dd>{applicant.student_no}</dd>
      <dt>연락처</dt><dd>{applicant.contact}</dd>
      <dt>기술 스택</dt><dd>{applicant.tech_stack.join(', ') || '선택 없음'}</dd>
      <dt>지원 동기</dt><dd>{applicant.motivation}</dd>
    </dl>
  );
}

function ApplicantList({ part, page, onPageChange, email, onDeleted }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const start = page * PAGE_SIZE;
    async function load() {
      const { data, count, error: queryError } = await supabase
        .from('club_applications')
        .select('id, name, department, student_no, contact, tech_stack, motivation, created_at', { count: 'exact' })
        .eq('apply_part', part)
        .order('created_at', { ascending: false })
        .order('id')
        .range(start, start + PAGE_SIZE - 1)
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (queryError) setError(true);
      else setResult({ data, count });
    }
    load();
    return () => controller.abort();
  }, [part, page]);

  if (error) return <p role="alert">지원자를 불러오지 못했습니다. 다시 로그인해주세요.</p>;
  if (!result) return <p role="status">지원자를 불러오는 중…</p>;

  return (
    <>
      <p className="admin-count">{part} 지원자 <strong>{result.count}명</strong></p>
      {result.count === 0 && <p>아직 접수된 지원서가 없습니다.</p>}
      {result.data.map(applicant => (
        <details key={applicant.id} className="admin-applicant">
          <summary>
            <strong>{applicant.name}</strong>
            <span>{applicant.department}</span>
            <time dateTime={applicant.created_at}>{dateFormat.format(new Date(applicant.created_at))}</time>
          </summary>
          <ApplicantDetails applicant={applicant} />
          <DeleteApplication applicant={applicant} email={email}
            onDeleted={() => onDeleted(result.data.length === 1 && page > 0 ? page - 1 : page)} />
        </details>
      ))}
      {result.count > PAGE_SIZE && (
        <nav className="admin-pagination" aria-label="지원자 목록 페이지">
          <button disabled={page === 0} onClick={() => onPageChange(page - 1)}>이전</button>
          <span>{page + 1} / {Math.ceil(result.count / PAGE_SIZE)}</span>
          <button disabled={(page + 1) * PAGE_SIZE >= result.count} onClick={() => onPageChange(page + 1)}>다음</button>
        </nav>
      )}
    </>
  );
}

function AdminDashboard({ user }) {
  const userId = user.id;
  const [revision, setRevision] = useState(0);
  const [access, setAccess] = useState('checking');
  const [part, setPart] = useState(applicationParts[0]);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function checkAccess() {
      const { data, error } = await supabase.from('application_admins')
        .select('user_id').eq('user_id', userId).abortSignal(controller.signal).maybeSingle();
      if (!controller.signal.aborted) {
        setAccess(error ? 'error' : data ? 'allowed' : 'denied');
      }
    }
    checkAccess();
    return () => controller.abort();
  }, [userId]);

  if (access === 'checking') return <p role="status">운영진 권한 확인 중…</p>;
  if (access === 'error') return <p role="alert">권한 확인에 실패했습니다. 다시 로그인해주세요.</p>;
  if (access === 'denied') return <p role="alert">운영진으로 등록된 계정만 지원서를 볼 수 있습니다.</p>;

  return (
    <>
      <h1>지원자 관리</h1>
      <div className="admin-parts" role="group" aria-label="지원 파트">
        {applicationParts.map(option => (
          <button key={option} aria-pressed={part === option} onClick={() => {
            setPart(option);
            setPage(0);
          }}>{option}</button>
        ))}
      </div>
      <ApplicantList key={part + page + ':' + revision} part={part} page={page}
        email={user.email} onPageChange={setPage} onDeleted={nextPage => {
          setPage(nextPage);
          setRevision(value => value + 1);
        }} />
    </>
  );
}

export default function AdminPage() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <main className="admin-page">
      <header>
        <Link to="/">멋쟁이사자처럼 한서대</Link>
        {user && <button onClick={() => supabase.auth.signOut({ scope: 'local' })}>로그아웃</button>}
      </header>
      {!supabase && <p role="status">Supabase 연결 설정이 필요합니다.</p>}
      {supabase && !user && <AdminLogin />}
      {user && <AdminDashboard key={user.id} user={user} />}
    </main>
  );
}

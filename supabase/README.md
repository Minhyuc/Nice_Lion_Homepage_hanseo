# 지원자 관리 연결

1. Supabase 프로젝트의 SQL Editor에서 `migrations/202611180001_applications.sql`을 한 번 실행합니다.
2. Authentication → Users에서 운영진의 이메일·비밀번호 계정을 생성하고 사용자 UID를 확인합니다.
3. SQL Editor에서 다음 문장의 예시 UUID를 승인할 운영진의 UID로 바꿔 실행합니다.

```sql
insert into public.application_admins (user_id)
values ('00000000-0000-0000-0000-000000000000');
```

4. 프로젝트 루트에 `.env.example`을 복사한 `.env.local`을 만들고 Supabase 프로젝트 URL과 공개용 publishable key를 입력합니다. 브라우저에 포함되는 환경 변수에는 secret 또는 service_role 키를 사용하지 마세요.
5. `npm ci` 후 `npm start`로 서버를 다시 실행하고 `/admin`에 로그인합니다. 배포 시에도 동일한 환경 변수를 설정하고 다시 빌드합니다.

두 환경 변수가 모두 비어 있으면 기존 제출 API를 사용합니다. 하나만 설정하면 제출을 차단합니다. Supabase 연결 후에는 새 지원서만 `club_applications`에 저장됩니다. 기존 서버의 지원서는 자동으로 이전되지 않습니다. 운영진 권한을 회수하려면 SQL Editor에서 해당 UID의 `application_admins` 행을 삭제합니다.

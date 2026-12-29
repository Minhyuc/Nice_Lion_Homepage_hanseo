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

## 이메일 확인 후 지원서 삭제

1. 기존 지원서 테이블이 있는 Supabase 프로젝트의 SQL Editor에서 `migrations/202612290001_application_delete.sql`을 한 번 실행합니다.
2. Resend에서 발신 도메인을 인증하고 발송용 API 키를 발급합니다. 운영진 계정의 이메일도 Supabase Authentication에서 확인된 상태여야 합니다.
3. Supabase 대시보드의 Edge Functions → Secrets에 다음 세 값을 추가합니다. 이 값들은 서버에서만 사용합니다.

   - `RESEND_API_KEY` — Resend 발송용 API 키
   - `DELETE_EMAIL_FROM` — 인증된 도메인의 발신 이메일 주소
   - `DELETE_CODE_SECRET` — 터미널의 `openssl rand -hex 32`로 생성한 무작위 값

4. Edge Functions에서 URL 경로가 `swift-api`인 함수에 `functions/delete-application/index.ts`를 배포합니다. 대시보드 표시 이름은 `delete-application`이며, 관리자 페이지는 URL 경로를 사용합니다. CLI를 사용한다면 배포 전에 함수 폴더를 `supabase/functions/swift-api`로 복사하고 프로젝트 루트에서 `npx supabase login` 후 `npx supabase functions deploy swift-api --project-ref 프로젝트ID --use-api`를 실행합니다. 함수는 Supabase가 제공하는 `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`를 사용합니다.
5. 관리자 페이지 변경본을 배포합니다. 운영진으로 로그인한 뒤 테스트 지원서를 열고 **지원서 삭제 → 코드 전송 → 6자리 입력 → 삭제 확인** 순서로 검증합니다. 브라우저에 운영진 이메일을 직접 입력하는 단계는 없습니다.

코드는 10분간 유효하며 5회 틀리면 잠깁니다. 운영진 계정마다 한 번에 한 지원서의 코드만 유효합니다. 코드 재발급은 60초 후 가능합니다. 발급·검증은 서버에서 처리하며, 일반 사용자와 운영진의 브라우저에는 직접 삭제 권한을 부여하지 않습니다.

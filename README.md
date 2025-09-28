# 칼로리 체크 앱 🍎

AI를 활용한 칼로리 추적 웹 애플리케이션입니다.

## 기능

- 📸 이미지 업로드로 음식 분석
- 🤖 AI 기반 칼로리 및 영양소 분석
- 📅 달력 기반 식사 기록
- 📊 일일 목표 대비 진행률 표시
- 🗑️ 식사 기록 삭제 기능

## 기술 스택

- **Backend**: Flask (Python)
- **Frontend**: HTML, CSS, JavaScript
- **AI**: n8n 웹훅 연동
- **데이터**: JSON 파일 기반 저장

## 로컬 실행

1. 저장소 클론
```bash
git clone <repository-url>
cd calory-check
```

2. 의존성 설치
```bash
pip install -r requirements.txt
```

3. 앱 실행
```bash
python app.py
```

4. 브라우저에서 `http://localhost:9080` 접속

## 배포

### Vercel 배포 (추천)

1. **GitHub에 코드 업로드**
2. **Vercel 웹사이트**: https://vercel.com
3. **GitHub 연동 후 프로젝트 선택**
4. **환경변수 설정**:
   - `N8N_WEBHOOK_URL`: n8n 웹훅 URL
   - `FLASK_ENV`: production
5. **자동 배포 완료**

### Railway 배포

1. **Railway 웹사이트**: https://railway.app
2. **GitHub 연동**
3. **환경변수 설정**:
   - `N8N_WEBHOOK_URL`: n8n 웹훅 URL
   - `FLASK_ENV`: production
4. **자동 배포 완료**

### 환경변수

배포 시 다음 환경변수를 설정해야 합니다:

- `N8N_WEBHOOK_URL`: n8n 웹훅 URL (보안상 숨김 처리)
- `FLASK_ENV`: production

## 라이선스

MIT License
"""Run against local demo Firebase emulators and Expo Web only."""
import secrets
from playwright.sync_api import sync_playwright

def click(page, label):
    page.get_by_text(label, exact=True).first.click()

def see(page, text):
    page.get_by_text(text, exact=False).first.wait_for()

def enroll(page, name):
    click(page, '친구')
    email = secrets.token_hex(8) + '@example.invalid'
    page.get_by_placeholder('이메일', exact=True).fill(email)
    page.get_by_placeholder('비밀번호', exact=True).fill(secrets.token_urlsafe(20))
    click(page, '성인 보호자이며 안내에 동의합니다')
    click(page, '인증 메일 받고 가입하기')
    see(page, '인증 완료')
    base = 'http://127.0.0.1:19099'
    codes = page.request.get(base+'/emulator/v1/projects/demo-playground/oobCodes').json()['oobCodes']
    code = next(x['oobCode'] for x in codes if x['email']==email)
    assert page.request.post(base+'/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-only',data={'oobCode':code}).ok
    click(page, '인증 완료')
    page.get_by_placeholder('별명 2~12자').fill(name)
    if page.get_by_text('성인 보호자이며 안내에 동의합니다',exact=True).count():
        click(page, '성인 보호자이며 안내에 동의합니다')
    click(page, '시작하기')
    see(page, '친구와 연결하기')

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    expired = browser.new_page(viewport={'width':320,'height':760})
    def expired_catalog(route):
        response = route.fetch()
        data = response.json()
        data['result']['parks'][0]['exam']['until'] = '20260102'
        route.fulfill(response=response, json=data)
    expired.route('**/asia-northeast3/directory', expired_catalog)
    expired.goto('http://localhost:18081')
    click(expired,'햇살어린이공원 ›')
    see(expired,'안전검사 유효기간 만료')
    see(expired,'유효기한 2026년 1월 2일')
    assert not expired.get_by_text('합격').count()
    assert not expired.get_by_text('이곳에서 약속 만들기').count()
    expired.close()
    a,b = [browser.new_page(viewport={'width':w,'height':760}) for w in (375,320)]
    for p in (a,b):
        p.set_default_timeout(8500)
        p.goto('http://localhost:18081')
        see(p,'개발용 예시 데이터')
        see(p,'놀이터 2곳')
        click(p,'★ 저장')
        see(p,'저장한 놀이터가 없어요')
        click(p,'검색 조건 초기화')
        click(p,'그네')
        see(p,'놀이터 1곳')
        click(p,'햇살어린이공원 ›')
        see(p,'안전검사 합격')
        click(p,'☆ 저장하기')
        see(p,'★ 저장 해제')
        p.reload()
        click(p,'★ 저장')
        see(p,'놀이터 1곳')
    print('검색 저장 재시작 통과')
    enroll(a,'나무네')
    enroll(b,'꽃잎네')
    print('인증 통과')
    click(a,'초대 코드 만들기')
    see(a,'한 번만 사용')
    import re
    invite=a.get_by_text(re.compile('^[a-f0-9]{20}$')).inner_text()
    field = b.get_by_placeholder('받은 코드 입력')
    field.fill('123')
    click(b,'연결 요청')
    see(b,'초대 코드 20자리')
    field.fill('0' * 20)
    click(b,'연결 요청')
    see(b,'새 코드를 요청해 주세요')
    field.fill(invite)
    click(b,'연결 요청')
    see(b,'변경했어요')
    a.reload()
    click(a,'친구')
    click(a,'수락')
    see(a,'친구 해제')
    click(a,'놀이터')
    click(a,'햇살어린이공원 ›')
    click(a,'이곳에서 약속 만들기')
    click(a,'꽃잎네')
    click(a,'초대 보내기')
    see(a,'약속을 저장했어요')
    b.reload()
    click(b,'약속')
    click(b,'우리도 갈게요')
    see(b,'2가족 참여')
    click(b,'친구')
    click(b,'차단')
    see(b,'변경했어요')
    click(b,'약속')
    see(b,'예정된 약속이 없어요')
    print('친구 승인 초대 참여 차단 통과')
    for p in (a,b):
        click(p,'내 정보')
        click(p,'계정 삭제')
        click(p,'삭제 확정')
        see(p,'보호자 로그인')
    print('탈퇴 통과')
    browser.close()

// 기존 문제의 식별자·회차를 유지하면서 주제, 대화 번역과 안전한 힌트를 덧붙인다.
const topics = new Map();
// 사람·인사·관계
for (const key of [
  ...'ともだち こども おとな おんな おとこ ひと こえ なまえ ちょっと パーティー あに あね おとうと いもうと ちち はは そふ そぼ いっしょ はなす きく'.split(' ').map(id=>'word:'+id),
  ...'desk watch bag friend who name noun'.split(' ').map(id=>'sentence:'+id),
  ...'morning night sleep first repeat slow birthday name origin thanks-back'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,0);
// 시간·계획·약속
for (const key of [
  ...'きょう あした きのう まいにち あさ ひる よる いま とけい じかん カレンダー スケジュール あさって おととい けさ こんばん ゆっくり しっかり'.split(' ').map(id=>'word:'+id),
  ...'meet wake sleep lunch leave past'.split(' ').map(id=>'sentence:'+id),
  ...'late time decline date meet days clock'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,1);
// 집·물건·집안일
for (const key of [
  ...'いえ へや つくえ いす かさ アパート エアコン エレベーター ストーブ ドア シャワー トイレ ベッド テーブル タオル ペット ガラス まど ゆか かべ てんじょう せっけん てぬぐい おふろ かがみ あらう'.split(' ').map(id=>'word:'+id),
  ...'hat keys room window under open inanimate'.split(' ').map(id=>'sentence:'+id),
  ...'leaving back find'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,2);
// 음식·외식
for (const key of [
  ...'ごはん おちゃ みず たまご あさごはん ひるごはん ばんごはん りょうり りんご みかん にく やさい しお さとう あじ くだもの アイス カレー ケーキ チョコ レストラン コーヒー ビール ジュース ワイン サラダ サンドイッチ スープ パン スプーン フォーク メニュー チーズ オレンジ ピザ クッキー はし さら ちゃわん なべ おにぎり すし うどん そば にんじん たまねぎ じゃがいも きゅうり ぶどう いちご すいか もも たべる のむ つくる バナナ レモン マンゴー パイナップル バター ヨーグルト ミルク ジャム コップ ナイフ フライパン ボウル ラーメン パスタ ハンバーガー ステーキ プリン ドーナツ パフェ ゼリー'.split(' ').map(id=>'word:'+id),
  ...'apple tea eat knife chopsticks invite only'.split(' ').map(id=>'sentence:'+id),
  ...'before-meal after-meal pay party-size order choice lunch quantity'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,3);
// 쇼핑·옷·결제
for (const key of [
  ...'みせ かばん くつ ふく ぼうし おかね カード コンビニ スーパー シャツ セーター スカート スーツ モデル ネクタイ ポケット あかい あおい しろい くろい リュック サンダル ベルト ブーツ'.split(' ').map(id=>'word:'+id),
  ...'shop close coat mom buy question want i-negative'.split(' ').map(id=>'sentence:'+id),
  ...'welcome price bag bill floor size'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,4);
// 교통·길찾기·여행
for (const key of [
  ...'まち えき みち ちず くるま でんしゃ じてんしゃ くうこう りょこう ホテル チケット パスポート ガイド タクシー バス トラック エンジン ひがし にし みなみ きた まえ うしろ みぎ ひだり ふね ひこうき ちかてつ しんかんせん きっぷ ざせき かいさつ のりば まっすぐ あるく はしる とまる まがる'.split(' ').map(id=>'word:'+id),
  ...'train bus bike family front east sea japan home negative desire ban na-noun comparison'.split(' ').map(id=>'sentence:'+id),
  ...'thanks restroom photo route ride'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,5);
// 학교·직장
for (const key of [
  ...'せんせい がくせい ほん かみ ことば しごと べんきょう がっこう としょかん だいがく きょうしつ べっさつ オフィス アルバイト クラス テスト ノート レポート ペン ファイル コピー えんぴつ ふでばこ じょうぎ じしょ よむ かく'.split(' ').map(id=>'word:'+id),
  ...'book study read pen start inside teacher progressive'.split(' ').map(id=>'sentence:'+id),
  ...'seat language loan owner'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,6);
// 취미·자연·날씨
for (const key of [
  ...'いぬ ねこ とり さかな やま かわ うみ そら あめ ゆき かぜ くも はな ひ つき ほし え しゃしん あそび うた おどり えいが おんがく てんき こうえん アニメ ドラマ イベント カメラ ビデオ ギター ピアノ ボール ゲーム クリスマス キャンプ クラブ プール サッカー スキー テニス ゴルフ スポーツ アルバム イメージ はる なつ あき ふゆ うさぎ きつね くま ねずみ うま うし ぶた ひつじ バレーボール バスケットボール バドミントン ボクシング バイオリン ドラム フルート トランペット'.split(' ').map(id=>'word:'+id),
  ...'photo song play sister brother dog park rain wind sun snow bloom sky weather listen animate request permission like i-past reason'.split(' ').map(id=>'sentence:'+id),
  ...'weather invite hobby'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,7);
// 몸·건강·감정
for (const key of [
  ...'め みみ くち て あし からだ こころ きもち びょうき くすり びょういん マスク ウイルス'.split(' ').map(id=>'word:'+id),
  ...'wash'.split(' ').map(id=>'sentence:'+id),
  ...'health'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,8);
// 연락·미디어·공공서비스
for (const key of [
  ...'こうばん てがみ きって でんわ にもつ テレビ ラジオ インターネット アプリ メール データ アドレス スマホ パソコン センター ニュース ポスト'.split(' ').map(id=>'word:'+id),
  ...'letter'.split(' ').map(id=>'sentence:'+id),
  ...'destination call delivery'.split(' ').map(id=>'dialogue:'+id),
]) topics.set(key,9);

// 각 줄은 기존 장면의 이름, 두 역할과 번역, 상황에 추가할 상대 대사 순서다.
const translations = new Map(`
morning|학생|안녕하세요.|선생님|안녕. 오늘도 일찍 왔구나.|おはよう。きょうもはやいね。
night|주민|안녕하세요.|이웃|안녕하세요. 오늘은 춥네요.|こんばんは。きょうはさむいですね。
sleep|아이|안녕히 주무세요.|부모|잘 자. 좋은 꿈 꿔.|おやすみ。いいゆめをみてね。
welcome|점원|어서 오세요.|손님|저기요, 우유는 어디에 있나요?|すみません、ぎゅうにゅうはどこですか。
leaving|외출하는 사람|다녀올게요.|가족|다녀와요.|いってらっしゃい。
back|귀가한 사람|다녀왔어요.|가족|어서 와요.|おかえりなさい。
before-meal|손님|잘 먹겠습니다.|주인|네, 많이 드세요.|はい、たくさんたべてください。
after-meal|손님|잘 먹었습니다.|주인|입에 맞으셨나요?|おくちにあいましたか。
first|신입생|처음 뵙겠습니다.|선배|처음 뵙겠습니다. 다나카입니다.|はじめまして。たなかです。
thanks|여행객|감사합니다.|주민|조심해서 가세요.|きをつけてくださいね。
late|늦은 친구|늦어서 미안해요.|기다린 친구|괜찮아요. 방금 왔어요.|だいじょうぶです。いまきました。
price|손님|이건 얼마인가요?|점원|500엔입니다.|ごひゃくえんです。
restroom|여행객|화장실은 어디인가요?|역무원|계단 옆입니다.|かいだんのよこです。
repeat|학생|한 번 더 부탁드립니다.|교사|네, 한 번 더 말할게요.|はい、もういちどいいますね。
slow|학습자|천천히 말해 주세요.|상대|네, 알겠습니다.|はい、わかりました。
pay|손님|계산 부탁드립니다.|직원|네, 여기로 오세요.|はい、こちらへどうぞ。
seat|학생|여기에 앉아도 될까요?|옆 사람|네, 비어 있어요.|はい、あいていますよ。
health|친구|몸조리 잘하세요.|아픈 친구|고마워요. 오늘은 일찍 잘게요.|ありがとう。きょうははやくねます。
photo|관광객|사진을 찍어 주세요.|행인|좋아요. 여기 서 주세요.|いいですよ。ここにたってください。
birthday|친구|생일 축하해!|생일인 친구|고마워! 정말 기뻐.|ありがとう。とてもうれしいよ。
name|접수원|성함이 어떻게 되세요?|신청자|유키입니다.
origin|주민|어디에서 오셨나요?|여행객|한국에서 왔습니다.
time|행인|지금 몇 시인가요?|주민|8시입니다.
party-size|점원|몇 분이세요?|손님|두 명입니다.
order|점원|주문하시겠어요?|손님|주스 주세요.
bag|점원|봉투가 필요하세요?|손님|아니요, 필요 없어요.
weather|친구|오늘 날씨는 어때요?|현지 친구|맑아요.
destination|동료|어디에 가요?|직원|우체국에 갑니다.
invite|친구|같이 영화 보지 않을래요?|상대|좋네요. 봅시다.
decline|친구|내일 테니스 치지 않을래요?|상대|미안해요. 일이 있어요.
find|가족|제 열쇠는 어디 있죠?|동생|책상 위에 있어요.
thanks-back|손님|감사했습니다.|안내원|천만에요.
language|안내원|일본어를 아세요?|여행객|네, 조금 알아요.
hobby|학생|취미가 뭐예요?|친구|책을 읽는 거예요.
route|여행객|역까지 어떻게 가나요?|동행|걸어가요.
loan|학생|이 펜을 빌려도 될까요?|친구|네, 여기요.
choice|주인|차와 커피 중 어느 게 좋으세요?|손님|차로 부탁드려요.
date|동료|언제 돌아가요?|여행자|다음 주에 돌아갑니다.
meet|친구|어디에서 만날까요?|상대|역 앞에서 만납시다.
ride|승객|이 버스는 공항에 가나요?|기사|아니요. 공항은 2번 버스예요.
lunch|친구|점심에 뭘 먹을 거예요?|상대|어제는 카레였어요. 오늘은 우동으로 할게요.
quantity|점원|사과를 몇 개 사실 건가요?|손님|세 개 부탁해요.
bill|손님|이 노트는 얼마예요?|점원|한 권에 200엔입니다.
owner|학생|이것은 누구 가방인가요?|친구|제 것이 아니에요. 켄 씨 거예요.
floor|방문객|서점은 몇 층인가요?|안내원|3층이에요. 엘리베이터는 저쪽입니다.
days|동료|언제 쉬나요?|직원|수요일과 금요일입니다.
clock|친구|7시라도 괜찮아요?|상대|7시는 어려워요. 8시로 합시다.
size|점원|이 셔츠는 어때요?|손님|조금 작아요. 더 큰 건 없나요?
call|친구|지금 전화해도 돼요?|상대|지금 수업 중이에요. 나중에 부탁해요.
delivery|수령인|짐은 언제 도착하나요?|직원|내일 오전 중입니다.
`.trim().split('\n').map(line=>{
  const [key,...fields]=line.split('|');
  return ['dialogue:'+key,fields];
}));

function transcript(q) {
  const [a,first,b,second,reply]=translations.get(q.group);
  const lines=[...q.text.matchAll(/「([^」]+)」/g)].map(m=>m[1]);
  const one=q.type==='D01'?q.answer:lines[0];
  const two=q.type==='D01'?reply:q.type==='D02'?q.answer:lines[1];
  return `A(${a})「${one}」 ${first}\nB(${b})「${two}」 ${second}\n${q.explain}`;
}

export function classify(q) {
  if (!'WGD'.includes(q.type[0])) return q;
  const keys=q.groups??[q.group];
  const assigned=keys.map(id=>topics.get(id));
  if (assigned.includes(undefined)) throw new Error('주제를 찾을 수 없습니다. '+q.id);
  const topic=assigned.every(t=>t===assigned[0])?assigned[0]:null;
  const row={...q,topic,band:0};
  if (q.id==='W01:しっかり') row.context='매듭을 묶을 때 쓰는 뜻을 골라 보세요.';
  if (q.id==='W02:まっすぐ') row.context='길의 방향을 나타내는 말이에요.';
  if (q.id==='W01:アパート') row.explain+=' 일본에서 흔히 저층 공동주택을 가리켜요.';
  if (q.type.startsWith('D')) {
    row.explain=transcript(q);
    row.hint=q.type==='D03'?'두 사람이 마지막에 확인한 내용을 찾아보세요.':'누구에게 어떤 뜻을 전해야 하는지 살펴보세요.';
  }
  if (q.type==='G03') row.hint='한국어 문장의 시제와 말하는 의도에 주목하세요.';
  return row;
}

// 일상 어휘의 뜻·철자·읽기·배열·그림·짝짓기 문항을 연결한다.
import content from '../data/content.json' with { type: 'json' };

// 같은 줄에 놓인 네 단어가 서로의 보기다. 추가 어휘의 읽기는 단어 전체를 지정한다.
const additions = `
あさって asatte 모레
おととい ototoi 그저께
けさ kesa 오늘_아침
こんばん konban 오늘_밤

はる haru 봄
なつ natsu 여름
あき aki 가을
ふゆ fuyu 겨울

ひがし higashi 동쪽
にし nishi 서쪽
みなみ minami 남쪽
きた kita 북쪽

まえ mae 앞
うしろ ushiro 뒤
みぎ migi 오른쪽
ひだり hidari 왼쪽

あに ani 나의_형·오빠
あね ane 나의_누나·언니
おとうと otouto 남동생
いもうと imouto 여동생

ちち chichi 나의_아버지
はは haha 나의_어머니
そふ sofu 나의_할아버지
そぼ sobo 나의_할머니

はし hashi 젓가락
さら sara 접시
ちゃわん chawan 밥공기
なべ nabe 냄비

おにぎり onigiri 주먹밥
すし sushi 초밥
うどん udon 우동
そば soba 메밀국수

にんじん ninjin 당근
たまねぎ tamanegi 양파
じゃがいも jagaimo 감자
きゅうり kyuuri 오이

ぶどう budou 포도
いちご ichigo 딸기
すいか suika 수박
もも momo 복숭아

うさぎ usagi 토끼
きつね kitsune 여우
くま kuma 곰
ねずみ nezumi 쥐

うま uma 말(동물)
うし ushi 소
ぶた buta 돼지
ひつじ hitsuji 양

まど mado 창문
ゆか yuka 바닥
かべ kabe 벽
てんじょう tenjou 천장

えんぴつ enpitsu 연필
ふでばこ fudebako 필통
じょうぎ jougi 자(문구)
じしょ jisho 사전

ふね fune 배(탈것)
ひこうき hikouki 비행기
ちかてつ chikatetsu 지하철
しんかんせん shinkansen 신칸센

きっぷ kippu 승차권
ざせき zaseki 좌석
かいさつ kaisatsu 개찰구
のりば noriba 타는_곳

せっけん sekken 비누
てぬぐい tenugui 일본식_면수건
おふろ ofuro 목욕탕
かがみ kagami 거울

いっしょ issho 함께
ゆっくり yukkuri 천천히
まっすぐ massugu 똑바로
しっかり shikkari 단단히

たべる taberu 먹다
のむ nomu 마시다
つくる tsukuru 만들다
あらう arau 씻다

よむ yomu 읽다
かく kaku 쓰다
はなす hanasu 말하다
きく kiku 듣다

あるく aruku 걷다
はしる hashiru 달리다
とまる tomaru 멈추다
まがる magaru 방향을_틀다

あかい akai 빨갛다
あおい aoi 파랗다
しろい shiroi 하얗다
くろい kuroi 검다

バナナ banana 바나나
レモン remon 레몬
マンゴー mangoo 망고
パイナップル painappuru 파인애플

バター bataa 버터
ヨーグルト yooguruto 요구르트
ミルク miruku 우유
ジャム jamu 잼

コップ koppu 컵
ナイフ naifu 나이프
フライパン furaipan 프라이팬
ボウル bouru 조리용_볼

リュック ryukku 배낭
サンダル sandaru 샌들
ベルト beruto 허리띠
ブーツ buutsu 부츠

ラーメン raamen 라멘
パスタ pasuta 파스타
ハンバーガー hanbaagaa 햄버거
ステーキ suteeki 스테이크

バレーボール bareebooru 배구
バスケットボール basukettobooru 농구
バドミントン badominton 배드민턴
ボクシング bokushingu 복싱

バイオリン baiorin 바이올린
ドラム doramu 드럼
フルート furuuto 플루트
トランペット toranpetto 트럼펫

プリン purin 푸딩
ドーナツ doonatsu 도넛
パフェ pafe 파르페
ゼリー zerii 젤리
`;

// 자동 전사된 중복 9행 대신 생활 표기만 쓴다. 기본판과 뜻이 겹치는 대체어는 제외한다.
const original = `
きょう あした きのう まいにち
あさ ひる よる いま
ともだち せんせい がくせい こども
おとな おんな おとこ ひと
いぬ ねこ とり さかな
やま かわ うみ そら
あめ ゆき かぜ くも
はな ひ つき ほし
いえ へや まち みせ
えき みち ちず こうばん
くるま でんしゃ じてんしゃ くうこう
ほん かみ え てがみ
つくえ いす かばん とけい
かさ くつ ふく ぼうし
め みみ くち て
あし からだ こころ こえ
なまえ ことば しゃしん きって
ごはん おちゃ みず たまご
あさごはん ひるごはん ばんごはん りょうり
りんご みかん にく やさい
おかね じかん でんわ にもつ
しごと べんきょう あそび りょこう
うた おどり えいが おんがく
てんき きもち びょうき くすり
がっこう びょういん こうえん としょかん
だいがく きょうしつ べっさつ ちょっと
しお さとう あじ くだもの
アイス カレー ケーキ チョコ
アパート オフィス ホテル レストラン
アニメ ドラマ テレビ ラジオ
アルバイト イベント クラス テスト
インターネット アプリ メール データ
エアコン エレベーター ストーブ ドア
カード チケット パスポート アドレス
カメラ ビデオ スマホ パソコン
カレンダー スケジュール ノート レポート
ギター ピアノ ボール ゲーム
クリスマス パーティー キャンプ クラブ
コーヒー ビール ジュース ワイン
コンビニ スーパー センター プール
サッカー スキー テニス ゴルフ
サラダ サンドイッチ スープ パン
シャツ セーター スカート スーツ
シャワー トイレ ベッド テーブル
スプーン フォーク メニュー タオル
スポーツ ニュース モデル ガイド
タクシー バス トラック エンジン
チーズ オレンジ ピザ クッキー
ネクタイ ポケット マスク ペン
ファイル アルバム コピー ポスト
ペット イメージ ウイルス ガラス
`;

function word(text, romaji, meaning) {
  const script = /^[ァ-ヶ]/.test(text) ? 'katakana' : 'hiragana';
  const group = 'word:' + text;
  return { text, romaji, meaning, group, script, goal: group + ':1:meaning' };
}

const source = content.items.filter(i => i.kind === 'word');
const entries = new Map(source.map(i => [i.text, i]));
const glosses = {
  さかな: '물고기',
  ゆき: '눈(날씨)', ことば: '말(언어)', おちゃ: '차(음료)', しごと: '일(직업)', びょうき: '질병',
  ギター: '기타(악기)', クラス: '반(학급)', チケット: '표(티켓)',
};
const words = original.trim().split(/\s+/).map(text => {
  const { romaji, meaning } = entries.get(text);
  return word(text, romaji, glosses[text] ?? meaning.split('/')[0]);
});
for (const line of additions.trim().split(/\n+/)) {
  const [text, romaji, gloss] = line.split(' ');
  words.push(word(text, romaji, gloss.replaceAll('_', ' ')));
}

// 장음·촉음은 생략하지 않으며, 문자별 자동 치환 없이 단어 단위로만 별칭을 인정한다.
const alternatives = {
  あした: 'asita', まいにち: 'mainiti', ともだち: 'tomodati', つき: 'tuki', ほし: 'hosi',
  まち: 'mati', みち: 'miti', ちず: 'tizu', でんしゃ: 'densya', じてんしゃ: 'zitensya',
  つくえ: 'tukue', くつ: 'kutu', ふく: 'huku', ぼうし: 'bousi', くち: 'kuti',
  あし: 'asi', しゃしん: 'syasin', おちゃ: 'otya', じかん: 'zikan', にもつ: 'nimotu',
  しごと: 'sigoto', きもち: 'kimoti', としょかん: 'tosyokan', きょうしつ: 'kyousitu',
  べっさつ: 'bessatu', ちょっと: 'tyotto', しお: 'sio', あじ: 'azi',
  チョコ: 'tyoko', ラジオ: 'razio', チケット: 'tiketto', スケジュール: 'sukezyuuru',
  ジュース: 'zyuusu', ゴルフ: 'goruhu', サンドイッチ: 'sandoitchi sandoitti', シャツ: 'syatu',
  スーツ: 'suutu', シャワー: 'syawaa', スポーツ: 'supootu', タクシー: 'takusii',
  エンジン: 'enzin', チーズ: 'tiizu', オレンジ: 'orenzi', イメージ: 'imeezi',
  なつ: 'natu', ふゆ: 'huyu', ひがし: 'higasi', にし: 'nisi', うしろ: 'usiro',
  ちち: 'titi', そふ: 'sohu', はし: 'hasi', ちゃわん: 'tyawan', すし: 'susi',
  にんじん: 'ninzin', じゃがいも: 'zyagaimo', いちご: 'itigo', きつね: 'kitune', うし: 'usi',
  ひつじ: 'hituzi', てんじょう: 'tenzyou', えんぴつ: 'enpitu', ふでばこ: 'hudebako',
  じょうぎ: 'zyougi', じしょ: 'zisyo', ふね: 'hune', ちかてつ: 'tikatetu',
  しんかんせん: 'sinkansen', かいさつ: 'kaisatu', おふろ: 'ohuro', いっしょ: 'issyo',
  しっかり: 'sikkari', つくる: 'tukuru', はしる: 'hasiru', しろい: 'siroi',
  ジャム: 'zyamu', ナイフ: 'naihu', フライパン: 'huraipan', ブーツ: 'buutu',
  ボクシング: 'bokusingu', フルート: 'huruuto', ドーナツ: 'doonatu',
};

// 단어별로 다른 소리와 비교할 위치와 대조 표기를 지정한다.
const contrast = {
  sokuon: `がっこう がこう
きって きて
ちょっと ちょと
べっさつ べさつ
きっぷ きぷ
せっけん せけん
いっしょ いしょ
ゆっくり ゆくり
まっすぐ ますぐ
しっかり しかり
サッカー サカー
クッキー クキー
トラック トラク
ベッド ベド
ペット ペト
チケット チケト
ポケット ポケト
コップ コプ
リュック リュク`,
  long: `きょう きょ
きのう きの
りょこう りょこ
くうこう くうこ
ぼうし ぼし
こうえん こえん
こうばん こばん
びょういん びょいん
べんきょう べんきょ
ひこうき ひこき
コーヒー コヒー
ジュース ジュス
ケーキ ケキ
カレー カレ
プール プル
スーパー スパー
ノート ノト
メール メル
テーブル テブル
スープ スプ`,
  yoon: `しゃしん しやしん
おちゃ おちや
でんしゃ でんしや
じてんしゃ じてんしや
じしょ じしよ
きょうしつ きようしつ
きゅうり きゆうり
りょうり りようり
シャツ シヤツ
シャワー シヤワー
チョコ チヨコ
ニュース ニユース`,
  voice: `かばん かはん
りんご りんこ
ともだち ともたち
でんわ てんわ
ぶどう ふどう
えんぴつ えんひつ
たまご たまこ
ピアノ ヒアノ
バス ハス
パン ハン
ボール ホール`,
  basic: `ねこ ぬこ
いぬ いめ
さかな さかね
みず めず
つくえ つくい
とけい とけき
くるま くるみ
かさ かき
こころ こごろ
はな ほな
てがみ てがめ
たべる たべろ
カメラ カマラ
テレビ テレヒ
ラジオ ラジア
ホテル ホテラ
タオル タオレ
メニュー メミュー
マスク マスコ
バナナ バナマ`,
};
const spellings = new Map();
for (const [slot, rows] of Object.entries(contrast)) {
  for (const line of rows.split('\n')) {
    const [text, wrong] = line.split(' ');
    spellings.set(text, { wrong, slot });
  }
}

const pictures = new Map([
  ['ねこ', '🐈'], ['いぬ', '🐕'], ['とり', '🐦'], ['さかな', '🐟'],
  ['りんご', '🍎'], ['にんじん', '🥕'], ['たまねぎ', '🧅'], ['いちご', '🍓'],
  ['すいか', '🍉'], ['ぶどう', '🍇'], ['もも', '🍑'], ['きつね', '🦊'],
  ['うさぎ', '🐇'], ['くま', '🐻'], ['うま', '🐎'], ['ひつじ', '🐑'],
  ['くるま', '🚗'], ['じてんしゃ', '🚲'], ['ふね', '🚢'], ['ひこうき', '✈️'],
  ['バナナ', '🍌'], ['レモン', '🍋'], ['ハンバーガー', '🍔'], ['ドーナツ', '🍩'],
  ['ギター', '🎸'], ['ピアノ', '🎹'], ['カメラ', '📷'], ['ペン', '🖊️'],
]);

function spellingQuestions({ text, meaning, script, group, romaji }, { slot, wrong }, explain) {
  const common = { group, script, goal: group + ':1:spell:' + script, kind: 'choice', level: 5, slot };
  if (slot === 'basic') {
    common.level = 6;
    delete common.slot;
  }
  const index = [...text].findIndex((c, i) => c !== wrong[i]);
  const answer = text[index];
  const hira = script === 'hiragana';
  const candidates = {
    sokuon: hira ? 'っつんう' : 'ッツンー',
    long: hira ? 'うおいえ' : 'ーッンツ',
    yoon: hira ? 'ゃゅょ' : 'ャュョ',
    voice: hira ? 'ばぱがだ' : 'バパガダ',
    basic: hira ? 'ねめこぬ' : 'シツソン',
  };
  const options = [...new Set([answer, ...(slot === 'sokuon' || slot === 'long' ? [] : [wrong[index]]), ...candidates[slot]])].slice(0, 4);
  const hints = {
    sokuon: '작은 っ(ッ)도 한 박을 차지해요.',
    long: '바로 앞의 모음을 길게 읽어요.',
    yoon: '앞 글자와 합쳐 한 박으로 읽어요.',
    voice: '탁점 두 획과 반탁점의 작은 원을 구별하세요.',
    basic: `로마자 표기는 ${romaji}입니다.`,
  };
  const hint = hints[slot];
  const note = `${explain} ${index + 1}번째 글자는 ${answer}입니다. ${hint}`;
  return [
    { ...common, type: 'W04', id: 'W04:' + text, prompt: `‘${meaning}’의 빈칸에 들어갈 글자를 고르세요.`,
      text: text.slice(0, index) + '□' + text.slice(index + 1), options, answer, explain: note, hint },
    { ...common, type: 'W06', id: 'W06:' + text, prompt: '뜻에 맞는 바른 표기를 고르세요.',
      text: meaning, options: [text, wrong], answer: text, explain: note, hint },
  ];
}

export const wordQuestions = [];

for (let start = 0; start < words.length; start += 4) {
  const set = words.slice(start, start + 4);
  const forms = set.map(w => w.text);
  const meanings = set.map(w => w.meaning);
  const { script } = set[0];
  const label = script === 'hiragana' ? '히라가나' : '가타카나';
  const pairs = set.map(w => w.text + ' · ' + w.meaning).join(' / ');
  wordQuestions.push({
    id: 'W07:' + forms[0], type: 'W07', kind: 'pairs', script, level: 6,
    group: 'set:' + forms[0], goal: 'set:' + forms[0] + ':1:meaning',
    groups: set.map(w => w.group), goals: set.map(w => w.goal), matches: meanings,
    prompt: '각 단어와 뜻을 짝지으세요.', text: label + ' 네 단어', options: forms,
    answer: pairs, explain: '네 쌍을 모두 맞혀야 정답이에요. 틀린 연결은 단어별로 복습할 수 있어요.',
  });
  for (const w of set) {
    const { text, meaning, romaji, group, goal } = w;
    const explain = `${text} · ${romaji} · ${meaning}.`;
    const base = { group, script, goal, kind: 'choice', level: 6, explain };
    wordQuestions.push(
      { ...base, type: 'W01', id: 'W01:' + text, prompt: '알맞은 뜻을 고르세요.',
        text, options: meanings, answer: meaning, hint: `로마자로 ${romaji}라고 써요.` },
      { ...base, type: 'W02', id: 'W02:' + text, goal: group + ':1:recall:' + script,
        prompt: `뜻에 맞는 ${label} 단어를 고르세요.`, text: meaning, options: forms, answer: text,
        hint: `첫 글자는 ${text[0]}입니다.` },
      { ...base, type: 'W03', id: 'W03:' + text, goal: group + ':1:read:' + script,
        prompt: '가나 철자대로 로마자를 입력하세요. ー는 앞 모음을 한 번 더 써요.', text,
        kind: 'input', options: [], answer: romaji, aliases: alternatives[text]?.split(' ') ?? [],
        hint: `기본 표기는 영문 ${romaji.length}자예요. 뜻은 ‘${meaning}’입니다.` },
    );
    const tiles = text.match(/.[ゃゅょャュョァィゥェォ]?/gu);
    if (new Set(tiles).size > 1) {
      wordQuestions.push({
        ...base, type: 'W05', id: 'W05:' + text, goal: group + ':1:spell:' + script,
        prompt: `${label}를 배열해 단어를 만드세요.`, text: meaning, kind: 'order',
        options: tiles, answer: text, hint: `첫 조각은 ${tiles[0]}입니다.`,
      });
    }
    if (pictures.has(text)) {
      wordQuestions.push({
        ...base, type: 'W08', id: 'W08:' + text, goal: group + ':1:recall:' + script,
        prompt: '그림에 맞는 단어를 고르세요.', text: pictures.get(text), picture: true,
        options: forms, answer: text, hint: `그림의 뜻 · ${meaning}`,
      });
    }
    if (spellings.has(text)) wordQuestions.push(...spellingQuestions(w, spellings.get(text), explain));
  }
}

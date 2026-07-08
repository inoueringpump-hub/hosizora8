import * as THREE from 'three';

// モバイル端末でのデバッグ用にグローバルエラーハンドラーを設置
window.onerror = function(message, source, lineno, colno, error) {
  alert("アプリ起動エラーが発生しました:\n" + message + "\n\nファイル: " + source + "\n行: " + lineno);
  return false;
};

// グローバルで共有するカメラの向きベクトル（未定義エラー防止のため最上部で宣言）
const cameraDirection = new THREE.Vector3();

// -------------------------------------------------------------
// アプリケーションの状態管理
// -------------------------------------------------------------
const state = {
  // 観測地 (デフォルト: 東京)
  latitude: 35.6895,
  longitude: 139.6917,
  hasSensor: false,
  isSensorActive: false,
  deviceOrientation: { alpha: 0, beta: 0, gamma: 0 },
  screenOrientation: 0,
  // ドラッグ操作用（PCおよびセンサーなしスマホのフォールバック）
  drag: {
    isDragging: false,
    lon: 0,      // 経度（左右回転）
    lat: 0,      // 緯度（上下回転）
    targetLon: 0,
    targetLat: 0,
    startX: 0,
    startY: 0,
    startLon: 0,
    startLat: 0
  },
  lockedTarget: null,
  currentDate: new Date()
};

// -------------------------------------------------------------
// ISS (国際宇宙ステーション) リアルタイム同期管理用ステート
// -------------------------------------------------------------
const issState = {
  lat: 0,
  lon: 0,
  alt: 418.0,
  vel: 27600,
  targetLat: 0,
  targetLon: 0,
  targetAlt: 418.0,
  isInitialized: false,
  isApiActive: false
};

// -------------------------------------------------------------
// 天体データ定義 (恒星・惑星・太陽・月、および架空星座)
// -------------------------------------------------------------

// 星座を構成する主要な恒星データ (赤経 RA は「時:h」から「度:deg (1h = 15deg)」に変換、赤緯 Dec は度)
// ★ ギョウ座、ピ座、土下座、銀座、歌舞伎座に加え、「阿波座座」と「ザヒロアキ座」を追加しました
const constellationData = {
  orion: {
    name: 'オリオン座',
    center: { ra: 5.60, dec: -1.0 },
    stars: [
      { name: 'ベテルギウス', ra: 5.92, dec: 7.41, mag: 0.42, color: 0xffaa66, desc: '冬の大三角を構成する赤色超巨星。まもなく超新星爆発を起こすのではないかと注目されています。' }, // 0
      { name: 'リゲル', ra: 5.25, dec: -8.20, mag: 0.12, color: 0x88ccff, desc: 'オリオン座の足元で青白く輝く超巨星。太陽の数万倍ものエネルギーで輝いています。' }, // 1
      { name: 'ベラトリックス', ra: 5.42, dec: 6.35, mag: 1.64, color: 0xaaccff, desc: 'オリオン座の左肩に位置する青色巨星。別名「女戦士の星」。' }, // 2
      { name: 'サイフ', ra: 5.79, dec: -9.67, mag: 2.06, color: 0xaaccff, desc: 'オリオン座の右足にあたる二等星。非常に高温の青色超巨星です。' }, // 3
      { name: 'アルニタク', ra: 5.68, dec: -1.94, mag: 1.74, color: 0xaaccff, desc: 'オリオン座の「三つ星」の東端（左側）にある青色超巨星。' }, // 4
      { name: 'アルニラム', ra: 5.60, dec: -1.20, mag: 1.69, color: 0xaaccff, desc: 'オリオン座の「三つ星」の中央に位置する青色超巨星。' }, // 5
      { name: 'ミンタカ', ra: 5.53, dec: -0.30, mag: 2.25, color: 0xaaccff, desc: 'オリオン座の「三つ星」の西端（右側）にある星。天の赤道に非常に近い位置にあります。' }  // 6
    ],
    connections: [
      [0, 2], [2, 6], [6, 1], [1, 3], [3, 0], // 体の輪郭
      [4, 5], [5, 6] // 三つ星
    ]
  },
  ursaMajor: {
    name: 'おおぐま座 (北斗七星)',
    center: { ra: 12.40, dec: 55.0 },
    stars: [
      { name: 'ドゥーベ', ra: 11.06, dec: 61.75, mag: 1.79, color: 0xffddaa, desc: '北斗七星のひしゃくの先端の星。メラクと結んだ線をのばすと北極星が見つかります。' }, // 0
      { name: 'メラク', ra: 11.03, dec: 56.38, mag: 2.34, color: 0xffffff, desc: '北斗七星のひしゃくの先端下側の星。北極星を指し示す指極星の一つ。' }, // 1
      { name: 'フェクダ', ra: 11.89, dec: 53.69, mag: 2.41, color: 0xffffff, desc: '北斗七星のひしゃくの底の星。' }, // 2
      { name: 'メグレズ', ra: 12.25, dec: 57.03, mag: 3.32, color: 0xffffff, desc: '北斗七星のひしゃくの柄の付け根にある、一番暗い星。' }, // 3
      { name: 'アリオト', ra: 12.90, dec: 55.96, mag: 1.76, color: 0xffffff, desc: '北斗七星の柄の最初（ひしゃく側）の星。おおぐま座で最も明るい星です。' }, // 4
      { name: 'ミザール', ra: 13.40, dec: 54.92, mag: 2.23, color: 0xffffff, desc: '北斗七星の柄のカーブにある星。すぐ隣にアルコルという暗い星があり、肉眼二重星として有名です。' }, // 5
      { name: 'アルカイド', ra: 13.79, dec: 49.31, mag: 1.85, color: 0xaaccff, desc: '北斗七星のひしゃくの柄の先端にある星。おおぐま座の尻尾の先端にあたります。' }  // 6
    ],
    connections: [
      [0, 1], [1, 2], [2, 3], [3, 0], // ひしゃくの器
      [3, 4], [4, 5], [5, 6] // ひしゃくの柄
    ]
  },
  cassiopeia: {
    name: 'カシオペヤ座',
    center: { ra: 1.00, dec: 60.0 },
    stars: [
      { name: 'カフ', ra: 0.15, dec: 59.15, mag: 2.28, color: 0xffffff, desc: 'カシオペヤ座のW字の右端（または左端）の星。' }, // 0
      { name: 'シェダル', ra: 0.68, dec: 56.54, mag: 2.24, color: 0xffccaa, desc: 'カシオペヤ座で最も明るいオレンジ色の二等星です。' }, // 1
      { name: 'ツィー', ra: 0.95, dec: 60.72, mag: 2.15, color: 0xaaccff, desc: 'W字の中央に位置する星。ガスを放出する変光星です。' }, // 2
      { name: 'ルクバー', ra: 1.43, dec: 60.23, mag: 2.66, color: 0xffffff, desc: 'W字の左から二番目の星。アラビア語で「膝」を意味します。' }, // 3
      { name: 'セギン', ra: 1.90, dec: 63.67, mag: 3.35, color: 0xaaccff, desc: 'W字の左端（または右端）の星。' }  // 4
    ],
    connections: [
      [0, 1], [1, 2], [2, 3], [3, 4] // W字の接続
    ]
  },
  cygnus: {
    name: 'はくちょう座',
    center: { ra: 20.20, dec: 40.0 },
    stars: [
      { name: 'デネブ', ra: 20.69, dec: 45.28, mag: 1.25, color: 0xffffff, desc: '夏の大三角を形作る一等星。非常に大きく、太陽の数万倍の光度を持つ白鳥の尾の星です。' }, // 0
      { name: 'サドル', ra: 20.37, dec: 40.26, mag: 2.23, color: 0xffddaa, desc: 'はくちょう座の胸の部分、十字架の交点にあたる二等星です。' }, // 1
      { name: 'ギェナー', ra: 20.77, dec: 33.97, mag: 2.48, color: 0xffffff, desc: 'はくちょう座の右の翼にあたる星。' }, // 2
      { name: 'ファワリス', ra: 19.60, dec: 45.13, mag: 2.87, color: 0xffffff, desc: 'はくちょう座の左の翼にあたる星。' }, // 3
      { name: 'アルビレオ', ra: 19.51, dec: 27.96, mag: 3.05, color: 0xffcc77, desc: '白鳥の頭部にあたる三等星。望遠鏡で見るとサファイアとトパーズのように美しい青と黄色の二重星です。' }  // 4
    ],
    connections: [
      [0, 1], [1, 4], // 胴体（縦の線）
      [1, 2], [1, 3]  // 翼（横の線）
    ]
  },
  lyra: {
    name: 'こと座',
    center: { ra: 18.80, dec: 36.0 },
    stars: [
      { name: 'ベガ', ra: 18.62, dec: 38.78, mag: 0.03, color: 0xd0e8ff, desc: '夏の大三角を構成する織姫星（織女星）。七夕伝説のヒロインであり、青白く強い輝きを放ちます。' }, // 0
      { name: 'シェリアク', ra: 18.83, dec: 33.36, mag: 3.45, color: 0xffffff, desc: 'こと座の平行四辺形を作る星の一つ。食変光星として有名です。' }, // 1
      { name: 'スラファト', ra: 18.98, dec: 32.68, mag: 3.24, color: 0xaaccff, desc: 'こと座の平行四辺形の南東の角にある星。' }, // 2
      { name: 'こと座デルタ星', ra: 18.90, dec: 36.96, mag: 4.30, color: 0xff8888, desc: 'こと座の平行四辺形の北東にある星。赤色の美しい二重星です。' }, // 3
      { name: 'こと座ゼータ星', ra: 18.75, dec: 37.60, mag: 4.34, color: 0xffffff, desc: 'ベガのすぐ隣に位置し、平行四辺形に繋がる星。' }  // 4
    ],
    connections: [
      [0, 4], [4, 3], [3, 1], [1, 2], [2, 4]
    ]
  },
  aquila: {
    name: 'わし座',
    center: { ra: 19.80, dec: 8.0 },
    stars: [
      { name: 'アルタイル', ra: 19.85, dec: 8.87, mag: 0.76, color: 0xffffff, desc: '夏の大三角を構成する彦星（牽牛星）。七夕伝説のヒーローであり、自転が極めて高速な若い星です。' }, // 0
      { name: 'タラゼド', ra: 19.77, dec: 10.61, mag: 2.72, color: 0xffccaa, desc: 'アルタイルのすぐ北側で寄り添うように輝くオレンジ色の二等星です。' }, // 1
      { name: 'アルシャイン', ra: 19.92, dec: 6.40, mag: 3.71, color: 0xffffff, desc: 'アルタイルのすぐ南側に位置する三等星。' }, // 2
      { name: 'わし座デルタ星', ra: 19.42, dec: 3.11, mag: 3.36, color: 0xffffff, desc: 'わしの胴体・右翼の付け根付近にある星。' }  // 3
    ],
    connections: [
      [1, 0], [0, 2], [0, 3]
    ]
  },
  scorpius: {
    name: 'さそり座',
    center: { ra: 16.50, dec: -26.0 },
    stars: [
      { name: 'アンタレス', ra: 16.49, dec: -26.43, mag: 1.06, color: 0xff8844, desc: 'さそりの心臓にあたる赤色超巨星。火星のライバル（対抗者）という意味を持ちます。' }, // 0
      { name: 'アクラブ', ra: 16.09, dec: -19.80, mag: 2.56, color: 0xaaccff, desc: 'さそり座のはさみの部分にある二等星。多重連星です。' }, // 1
      { name: 'ジュバ', ra: 16.01, dec: -22.62, mag: 2.29, color: 0xaaccff, desc: 'さそりの額にあたる星。周期的に急激に増光することで知られます。' }, // 2
      { name: 'グラフィアス', ra: 15.98, dec: -26.11, mag: 3.86, color: 0xaaccff, desc: 'さそりの南側のハサミに近い星。' }, // 3
      { name: 'さそり座イプシロン星', ra: 16.84, dec: -34.29, mag: 2.29, color: 0xffccaa, desc: 'アンタレスから尾の方へ下りた最初の星。' }, // 4
      { name: 'シャウラ', ra: 17.56, dec: -37.10, mag: 1.62, color: 0xaaccff, desc: 'さそりの毒針の先で鋭く輝く二等星。ギリシャ神話では天の川の水を吸う針とされます。' }  // 5
    ],
    connections: [
      [1, 2], [2, 3], [2, 0],
      [0, 4], [4, 5]
    ]
  },
  leo: {
    name: 'しし座',
    center: { ra: 10.80, dec: 16.0 },
    stars: [
      { name: 'レグルス', ra: 10.14, dec: 11.97, mag: 1.35, color: 0xd0e8ff, desc: 'しし座の心臓に位置する一等星。黄道のすぐそばにあり、しし座で最も明るい星です。' }, // 0
      { name: 'デネボラ', ra: 11.82, dec: 14.57, mag: 2.14, color: 0xffffff, desc: 'ライオンの尻尾にある二等星。春の大三角の一つ。' }, // 1
      { name: 'アルギエバ', ra: 10.33, dec: 19.84, mag: 2.01, color: 0xffccaa, desc: 'ライオンの首（たてがみ）にある星。非常に美しい二重星です。' }, // 2
      { name: 'ゾスマ', ra: 11.23, dec: 20.52, mag: 2.56, color: 0xffffff, desc: 'ライオンの腰にあたる二等星です。' }  // 3
    ],
    connections: [
      [0, 2], [2, 3], [3, 1], [3, 0]
    ]
  },
  pegasus: {
    name: 'ペガスス座 (秋の四辺形)',
    center: { ra: 23.60, dec: 22.0 },
    stars: [
      { name: 'マルカブ', ra: 23.08, dec: 15.20, mag: 2.49, color: 0xffffff, desc: 'ペガススの四辺形の南西（右下）の星。鞍を意味します。' }, // 0
      { name: 'シェアト', ra: 23.06, dec: 28.08, mag: 2.44, color: 0xffaa77, desc: 'ペガススの四辺形の北西（右上）の星。巨星でオレンジ色の光です。' }, // 1
      { name: 'アルゲニブ', ra: 0.22, dec: 15.18, mag: 2.83, color: 0xaaccff, desc: 'ペガススの四辺形の南東（左下）の星。' }, // 2
      { name: 'アルフェラッツ', ra: 0.14, dec: 29.09, mag: 2.07, color: 0xaaccff, desc: 'ペガススの四辺形の北東（左上）の星。' }  // 3
    ],
    connections: [
      [0, 1], [1, 3], [3, 2], [2, 0]
    ]
  },
  taurus: {
    name: 'おうし座',
    center: { ra: 4.50, dec: 22.0 },
    stars: [
      { name: 'アルデバラン', ra: 4.60, dec: 16.51, mag: 0.85, color: 0xffbb66, desc: 'おうし座の一等星。ヒアデス星団に重なる赤い巨星で、オリオン座から見つけやすい星です。' }, // 0
      { name: 'エルナト', ra: 5.43, dec: 28.60, mag: 1.65, color: 0xaaccff, desc: '牡牛の角の先にある二等星。ぎょしゃ座の五角形の一部でもあります。' }, // 1
      { name: 'おうし座ゼータ星', ra: 5.63, dec: 21.14, mag: 2.97, color: 0xaaccff, desc: '牡牛のもう一方の角の先にある星。' }, // 2
      { name: 'アルシオーネ (昴の主星)', ra: 3.78, dec: 24.10, mag: 2.85, color: 0x99ccff, desc: '日本で「すばる」として愛されるプレアデス星団（M45）で最も明るい星です。' }  // 3
    ],
    connections: [
      [0, 1], [0, 2]
    ]
  },
  // ★ 架空の星座データ
  gyoza: {
    name: 'ギョウ座 (餃子)',
    center: { ra: 8.50, dec: -45.0 }, // とも座付近の南天の空きスペース
    stars: [
      { name: 'ギョウ座アルファ星', ra: 7.80, dec: -48.0, mag: 1.5, color: 0xffccaa, desc: '現代日本で生まれた架空の星座。餃子のカリッとした焼き色を象徴する一番星。' }, // 0
      { name: 'ギョウ座ベータ星', ra: 8.10, dec: -44.0, mag: 2.1, color: 0xffffdd, desc: 'モチモチした皮の輪郭を形作る二等星。' }, // 1
      { name: 'ギョウ座ガンマ星', ra: 8.50, dec: -42.0, mag: 2.3, color: 0xffffdd, desc: '餃子の上部の丸みを表す星。' }, // 2
      { name: 'ギョウ座デルタ星', ra: 8.90, dec: -44.0, mag: 2.1, color: 0xffffdd, desc: '餃子の端の折り込みを形作る星。' }, // 3
      { name: 'ギョウ座イプシロン星', ra: 9.20, dec: -48.0, mag: 1.8, color: 0xffccaa, desc: '反対側の角を締めくくる星。' }, // 4
      { name: 'ギョウ座ゼータ星', ra: 8.00, dec: -50.0, mag: 2.8, color: 0xffddaa, desc: '焦げ目のついた平らな底面を表す星。' }, // 5
      { name: 'ギョウ座エータ星', ra: 8.50, dec: -51.0, mag: 2.5, color: 0xffaa44, desc: '一番美味しい「焦げ目の中央」の星。' }, // 6
      { name: 'ギョウ座シータ星', ra: 9.00, dec: -50.0, mag: 2.9, color: 0xffddaa, desc: '底面の右端に位置する星。' }, // 7
      { name: 'ギョウ座イオタ星', ra: 8.30, dec: -46.0, mag: 3.5, color: 0xffffff, desc: '包んだときにできる綺麗なひだの星。' }, // 8
      { name: 'ギョウ座カッパ星', ra: 8.70, dec: -46.0, mag: 3.4, color: 0xffffff, desc: 'もう一つの包み目のひだを示す星。' }  // 9
    ],
    connections: [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [0, 5], [5, 6], [6, 7], [7, 4],
      [1, 8], [8, 2], [2, 9], [9, 3]
    ]
  },
  pizza: {
    name: 'ピ座 (ピザ)',
    center: { ra: 15.00, dec: 25.0 },
    stars: [
      { name: 'ピ座アルファ星', ra: 14.20, dec: 28.0, mag: 1.4, color: 0xffbb66, desc: '現代の夜空に浮かぶ架空の星座。とろけるチーズを代表する一番星。' }, // 0
      { name: 'ピ座ベータ星', ra: 15.80, dec: 28.0, mag: 1.8, color: 0xffaa44, desc: 'ピザの香ばしく焼けた「ミミ」の端にあたる星。' }, // 1
      { name: 'ピ座ガンマ星', ra: 15.00, dec: 18.0, mag: 1.6, color: 0xff8844, desc: '切り分けられたピザのスライスの先端を示す星。' }, // 2
      { name: 'ピ座デルタ星', ra: 14.60, dec: 29.5, mag: 2.5, color: 0xffaa00, desc: 'ミミのふっくらした厚みを表現する星。' }, // 3
      { name: 'ピ座イプシロン星', ra: 15.00, dec: 30.0, mag: 2.2, color: 0xffaa00, desc: 'ピザの最上部にあたるこんがり焼けた星。' }, // 4
      { name: 'ピ座ゼータ星', ra: 15.40, dec: 29.5, mag: 2.4, color: 0xffaa00, desc: '右側のミミの厚みを示す星. ' }, // 5
      { name: 'ペパロニ星', ra: 14.60, dec: 25.0, mag: 3.2, color: 0xff3333, desc: 'サラミ（ペパロニ）星。赤く輝きます。' }, // 6
      { name: 'バジル星', ra: 15.20, dec: 26.0, mag: 3.5, color: 0x55ff55, desc: '緑のバジル星。' }, // 7
      { name: 'マッシュルーム星', ra: 14.90, dec: 23.0, mag: 3.4, color: 0xdddddd, desc: '白いマッシュルームの星。' }, // 8
      { name: 'オリーブ星', ra: 15.30, dec: 22.0, mag: 3.6, color: 0x88ff88, desc: '味わい深いオリーブの星。' }  // 9
    ],
    connections: [
      [0, 3], [3, 4], [4, 5], [5, 1],
      [0, 2], [1, 2],
      [0, 1]
    ]
  },
  dogeza: {
    name: '土下座座',
    center: { ra: 2.50, dec: -20.0 },
    stars: [
      { name: '土下座座アルファ星 (頭)', ra: 1.80, dec: -25.0, mag: 1.5, color: 0xff5555, desc: '架空の星座。謝罪と感謝の極地を示す頭部の星。地面に向けて低く下げられています。赤く輝きます。' }, // 0
      { name: '土下座座ベータ星 (首)', ra: 2.10, dec: -22.0, mag: 2.2, color: 0xffffff, desc: '首のあたりを示す二等星。' }, // 1
      { name: '土下座座ガンマ星 (背中)', ra: 2.50, dec: -17.0, mag: 2.0, color: 0xaaccff, desc: '丸まった謙虚な背中を象徴する星。' }, // 2
      { name: '土下座座デルタ星 (腰)', ra: 3.00, dec: -16.0, mag: 1.8, color: 0xaaccff, desc: '腰の位置にあたる明るい星。' }, // 3
      { name: '土下座座イプシロン星 (膝)', ra: 3.10, dec: -22.0, mag: 2.6, color: 0xffffff, desc: '地面について屈めている膝の星。' }, // 4
      { name: '土下座座ゼータ星 (足)', ra: 3.40, dec: -24.0, mag: 2.8, color: 0xffffff, desc: '正座のように畳まれた足の星。' }, // 5
      { name: '土下座座エータ星 (腕)', ra: 2.00, dec: -27.0, mag: 2.9, color: 0xffffff, desc: '畳みかけた肘・前腕の星。' }, // 6
      { name: '土下座座シータ星 (手)', ra: 2.30, dec: -28.0, mag: 2.7, color: 0xffffff, desc: '丁寧につかれた手の星。' }  // 7
    ],
    connections: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
      [1, 6], [6, 7]
    ]
  },
  ginza: {
    name: '銀座座',
    center: { ra: 13.50, dec: -15.0 },
    stars: [
      { name: '銀座四丁目', ra: 13.00, dec: -10.0, mag: 1.7, color: 0x00f0ff, desc: '架空の星座。銀座の象徴的交差点を指す一番星。ネオンのような明るいシアン色の星。' }, // 0
      { name: '銀座三丁目', ra: 13.50, dec: -10.0, mag: 2.5, color: 0xffffff, desc: '高級ブティックが輝く通りを示す二等星。' }, // 1
      { name: '銀座二丁目', ra: 14.00, dec: -10.0, mag: 2.6, color: 0xffffff, desc: '夜の銀座にきらめくビルの並びを示す星。' }, // 2
      { name: '銀座五丁目', ra: 13.00, dec: -15.0, mag: 2.4, color: 0xffffff, desc: '晴海通りへと続く大通り沿いの星。' }, // 3
      { name: '銀座中央通り', ra: 13.50, dec: -15.0, mag: 2.0, color: 0x00f0ff, desc: '歩行者天国になる、銀座のメインストリート。' }, // 4
      { name: '銀座一丁目', ra: 14.00, dec: -15.0, mag: 2.3, color: 0xffffff, desc: '洗練された店舗の多い一丁目エリア。' }, // 5
      { name: '銀座六丁目', ra: 13.00, dec: -20.0, mag: 2.2, color: 0xffffff, desc: '複合ファッションビルなどがそびえ立つエリア。' }, // 6
      { name: '銀座七丁目', ra: 13.50, dec: -20.0, mag: 2.5, color: 0xffffff, desc: '夜の灯りが美しい情緒豊かな並び。' }, // 7
      { name: '銀座八丁目', ra: 14.00, dec: -20.0, mag: 2.8, color: 0xffffff, desc: '新橋へと繋がる端の星。' }  // 8
    ],
    connections: [
      [0, 1], [1, 2],
      [3, 4], [4, 5],
      [6, 7], [7, 8],
      [0, 3], [3, 6],
      [1, 4], [4, 7],
      [2, 5], [5, 8]
    ]
  },
  kabukiza: {
    name: '歌舞伎座 (隈取り)',
    center: { ra: 21.80, dec: 10.0 },
    stars: [
      { name: '歌舞伎座アルファ星 (目頭左)', ra: 21.40, dec: 8.0, mag: 1.8, color: 0xff5555, desc: '架空の星座。伝統の隈取りの力強い目元を表す星。赤色。' }, // 0
      { name: '歌舞伎座ベータ星 (目頭右)', ra: 22.20, dec: 8.0, mag: 1.8, color: 0xff5555, desc: '隈取りの力強い目元を表す星。赤色。' }, // 1
      { name: '隈取左星1', ra: 21.10, dec: 10.0, mag: 2.5, color: 0xff3333, desc: '情熱と正義を示す紅い隈取り線。' }, // 2
      { name: '隈取左星2', ra: 20.80, dec: 13.0, mag: 2.2, color: 0xff3333, desc: 'おでこへ向かって跳ね上がる力強い星。' }, // 3
      { name: '隈取右星1', ra: 22.50, dec: 10.0, mag: 2.5, color: 0xff3333, desc: '右側の対称的な隈取り線。' }, // 4
      { name: '隈取右星2', ra: 22.80, dec: 13.0, mag: 2.2, color: 0xff3333, desc: '右側の跳ね上がる隈取り線。' }, // 5
      { name: '額星1', ra: 21.50, dec: 15.0, mag: 2.8, color: 0xff8888, desc: '額に描かれた太い紅い縦線。' }, // 6
      { name: '額星2', ra: 21.80, dec: 16.0, mag: 2.0, color: 0xff8888, desc: '役者の気迫を示す中央の星。' }, // 7
      { name: '額星3', ra: 22.10, dec: 15.0, mag: 2.8, color: 0xff8888, desc: '額のもう片方の星。' }, // 8
      { name: '鼻星', ra: 21.80, dec: 6.0, mag: 2.4, color: 0xffffff, desc: '隈取りの鼻筋を示す白い星。' }, // 9
      { name: '口紅星', ra: 21.80, dec: 4.0, mag: 2.6, color: 0xff3333, desc: '引き締まった真っ赤な口元を示す星。' }  // 10
    ],
    connections: [
      [0, 2], [2, 3],
      [1, 4], [4, 5],
      [0, 9], [1, 9],
      [9, 10],
      [6, 7], [7, 8]
    ]
  },
  // ★ 新規架空星座：阿波座座（大阪の阿波座JCTの複雑なループ道路）
  awaza: {
    name: '阿波座座 (大阪ジャンクション)',
    center: { ra: 17.50, dec: 12.0 }, // へびつかい座付近の空きスペース
    stars: [
      // ループを描く8つの星
      { name: '阿波座アルファ星', ra: 17.00, dec: 15.0, mag: 1.6, color: 0x00ffcc, desc: '大阪・阿波座ジャンクションのループを描く代表星。' }, // 0
      { name: '阿波座ベータ星', ra: 17.20, dec: 16.5, mag: 2.2, color: 0xffffff, desc: '阪神高速神戸線方面への接続ループを示す星。' }, // 1
      { name: '阿波座ガンマ星', ra: 17.60, dec: 17.0, mag: 2.0, color: 0xffffff, desc: '急カーブの頂点付近に輝く星。' }, // 2
      { name: '阿波座デルタ星', ra: 18.00, dec: 15.5, mag: 2.4, color: 0xffffff, desc: '池田線方面へと下りるループの星。' }, // 3
      { name: '阿波座イプシロン星', ra: 18.10, dec: 13.5, mag: 2.1, color: 0xffffff, desc: '湾岸線方面へのジャンクション分岐星。' }, // 4
      { name: '阿波座ゼータ星', ra: 17.80, dec: 12.0, mag: 2.3, color: 0xffffff, desc: '東大阪線へと合流する南側のループ星。' }, // 5
      { name: '阿波座エータ星', ra: 17.30, dec: 12.5, mag: 2.5, color: 0xffffff, desc: '料金所付近を象徴する星。' }, // 6
      { name: '阿波座シータ星', ra: 17.00, dec: 13.5, mag: 2.2, color: 0x00ffcc, desc: 'ループを一周して戻る西側の星。' }, // 7
      // 四方に伸びる高架アプローチ
      { name: '神戸アプローチ星', ra: 16.50, dec: 18.0, mag: 2.5, color: 0xff8888, desc: '西の神戸方面から延びる高架橋の星。' }, // 8
      { name: '阿波座交差点星 (中心部)', ra: 17.50, dec: 14.5, mag: 1.8, color: 0x00f0ff, desc: '高架道路が3重に重なる、阿波座ジャンクションの中心核星。' }, // 9
      { name: '奈良アプローチ星', ra: 18.50, dec: 10.0, mag: 2.7, color: 0xffddaa, desc: '東の奈良（生駒）方面へ延びる高架の星。' }, // 10
      { name: '堺アプローチ星', ra: 17.50, dec: 8.0, mag: 2.9, color: 0xffffff, desc: '南の堺・関空方面へ伸びる高架の星。' }  // 11
    ],
    connections: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], // ループの円
      [8, 9], [9, 10], [9, 11] // 幾何学的に交差する高架
    ]
  },
  // ★ 新規架空星座：ザヒロアキ座（夜空に浮かぶ巨大な笑顔の星座）
  hiroaki: {
    name: 'ザヒロアキ座 (笑顔)',
    center: { ra: 2.20, dec: 15.0 }, // おひつじ座付近に大きく配置
    stars: [
      // 顎のライン (0〜4)
      { name: 'ヒロアキ顎左', ra: 1.20, dec: 18.0, mag: 1.8, color: 0xaaccff, desc: '夜空から微笑みかける巨大な顔の輪郭左側。' }, // 0
      { name: 'ヒロアキ顎左下', ra: 1.50, dec: 12.0, mag: 2.1, color: 0xffffff, desc: 'シャープなフェイスラインを描く星。' }, // 1
      { name: 'ヒロアキ顎底 (アゴ)', ra: 2.20, dec: 8.0, mag: 1.5, color: 0x00ffcc, desc: '笑顔の顎の先端で力強く輝く星。' }, // 2
      { name: 'ヒロアキ顎右下', ra: 2.90, dec: 12.0, mag: 2.1, color: 0xffffff, desc: '右側の輪郭を形作る星。' }, // 3
      { name: 'ヒロアキ顎右', ra: 3.20, dec: 18.0, mag: 1.8, color: 0xaaccff, desc: '輪郭の右端に位置する星。' }, // 4
      // 髪の毛・額 (5〜9)
      { name: 'ヒロアキ髪左', ra: 1.10, dec: 23.0, mag: 2.0, color: 0xffffff, desc: '左側頭部の豊かな髪のライン。' }, // 5
      { name: 'ヒロアキ髪左上', ra: 1.60, dec: 27.0, mag: 2.4, color: 0xffffff, desc: '額左上の前髪の星。' }, // 6
      { name: 'ヒロアキつむじ星', ra: 2.20, dec: 28.0, mag: 1.7, color: 0x00ffcc, desc: '頭頂部（つむじ）付近で輝く知恵の星。' }, // 7
      { name: 'ヒロアキ髪右上', ra: 2.80, dec: 27.0, mag: 2.4, color: 0xffffff, desc: '額右上の前髪の星。' }, // 8
      { name: 'ヒロアキ髪右', ra: 3.30, dec: 23.0, mag: 2.0, color: 0xffffff, desc: '右側頭部の髪の星。' }, // 9
      // 瞳 (10, 11) - 結線はせず、ただ配置する
      { name: 'ヒロアキ左眼', ra: 1.70, dec: 20.0, mag: 1.0, color: 0x00f0ff, desc: '知性的に輝く左目の青い超輝星。' }, // 10
      { name: 'ヒロアキ右眼', ra: 2.70, dec: 20.0, mag: 1.0, color: 0x00f0ff, desc: '未来を見つめ優しく輝く右目の青い超輝星。' }, // 11
      // 鼻筋 (12, 13)
      { name: 'ヒロアキ鼻上', ra: 2.20, dec: 19.0, mag: 2.5, color: 0xffffff, desc: '真っ直ぐ通った鼻筋の上の星。' }, // 12
      { name: 'ヒロアキ鼻先', ra: 2.20, dec: 16.0, mag: 2.2, color: 0xffffff, desc: '鼻の先端を表す星。' }, // 13
      // 微笑む口元 (14〜17)
      { name: 'ヒロアキ口左', ra: 1.70, dec: 12.0, mag: 2.3, color: 0xff8888, desc: '優しく笑いかける口元の左端。' }, // 14
      { name: 'ヒロアキ口底', ra: 2.20, dec: 11.0, mag: 2.0, color: 0xff8888, desc: '緩やかなスマイルカーブを描く星。' }, // 15
      { name: 'ヒロアキ口右', ra: 2.70, dec: 12.0, mag: 2.3, color: 0xff8888, desc: '口元の右端。' }, // 16
      { name: 'ヒロアキ口角左 (えくぼ)', ra: 1.60, dec: 13.0, mag: 2.8, color: 0xffbbbb, desc: '口角をキュッと引き上げる愛嬌の星（えくぼ）。' }  // 17
    ],
    connections: [
      [5, 0], [0, 1], [1, 2], [2, 3], [3, 4], [4, 9], // 輪郭
      [5, 6], [6, 7], [7, 8], [8, 9], // 髪の毛
      [12, 13], // 鼻
      [17, 14], [14, 15], [15, 16] // 微笑む口元（目は結線せず中に浮かせる）
    ]
  }
};

// -------------------------------------------------------------
// UI要素の取得
// -------------------------------------------------------------
const canvas = document.getElementById('webgl-canvas');
const welcomeOverlay = document.getElementById('welcome-overlay');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const compassDirection = document.getElementById('compass-direction');
const compassDegrees = document.getElementById('compass-degrees');
const altitudeValue = document.getElementById('altitude-value');
const targetName = document.getElementById('target-name');
const targetDetails = document.getElementById('target-details');
const controlMode = document.getElementById('control-mode');
const reticle = document.querySelector('.reticle');
const httpsWarning = document.getElementById('https-warning');

// -------------------------------------------------------------
// 天文学位置計算用エンジン
// -------------------------------------------------------------

// 1. ユリウス日の計算 (J2000からの経過日数 d)
function getDaysSinceJ2000(date) {
  const ms = date.getTime();
  const julianDate = (ms / 86400000) + 2440587.5;
  return julianDate - 2451545.0;
}

// 2. 地方恒星時 (LST: Local Sidereal Time) の計算 (度単位: 0〜360)
function getLocalSiderealTime(d, longitude) {
  let gmst = 280.46061837 + 360.98564736629 * d;
  gmst = gmst % 360;
  if (gmst < 0) gmst += 360;

  let lst = gmst + longitude;
  lst = lst % 360;
  if (lst < 0) lst += 360;
  return lst;
}

// 3. 赤道座標 (RA/Dec) から地平座標 (Alt/Az) への変換
function raDecToAltAz(ra, dec, lat, lst) {
  const raDeg = ra <= 24 ? ra * 15 : ra;
  const raRad = THREE.MathUtils.degToRad(raDeg);
  const decRad = THREE.MathUtils.degToRad(dec);
  const latRad = THREE.MathUtils.degToRad(lat);
  const lstRad = THREE.MathUtils.degToRad(lst);

  // 時角 (Hour Angle) = LST - RA
  let haRad = lstRad - raRad;

  const sinAlt = Math.sin(decRad) * Math.sin(latRad) + Math.cos(decRad) * Math.cos(latRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1.0, Math.min(1.0, sinAlt)));

  const y = -Math.sin(haRad);
  const x = Math.tan(decRad) * Math.cos(latRad) - Math.sin(latRad) * Math.cos(haRad);
  
  let azRad = Math.atan2(y, x);
  let azDeg = THREE.MathUtils.radToDeg(azRad);
  
  if (azDeg < 0) azDeg += 360;

  return {
    altitude: THREE.MathUtils.radToDeg(altRad),
    azimuth: azDeg
  };
}

// 観測者(緯度、経度)から見たISS(緯度、経度、高度km)の高度・方位角の数学変換計算
// 地球半径 Re = 6378.137 km
function getISSAltAzForObserver(obsLat, obsLon, issLat, issLon, issAlt) {
  const Re = 6378.137;
  const Riss = Re + issAlt;

  // ラジアンへ変換
  const latO = THREE.MathUtils.degToRad(obsLat);
  const lonO = THREE.MathUtils.degToRad(obsLon);
  const latI = THREE.MathUtils.degToRad(issLat);
  const lonI = THREE.MathUtils.degToRad(issLon);

  // 1. 観測者の地心直交座標 (ECEF)
  const xo = Re * Math.cos(latO) * Math.cos(lonO);
  const yo = Re * Math.cos(latO) * Math.sin(lonO);
  const zo = Re * Math.sin(latO);

  // 2. ISSの地心直交座標 (ECEF)
  const xi = Riss * Math.cos(latI) * Math.cos(lonI);
  const yi = Riss * Math.cos(latI) * Math.sin(lonI);
  const zi = Riss * Math.sin(latI);

  // 3. 相対ベクトル (観測者から見たISSの方向)
  const dx = xi - xo;
  const dy = yi - yo;
  const dz = zi - zo;

  // 4. ローカル地平座標系への変換ベクトル (Up, East, North)
  const upVal = dx * Math.cos(latO) * Math.cos(lonO) + dy * Math.cos(latO) * Math.sin(lonO) + dz * Math.sin(latO);
  const eastVal = -dx * Math.sin(lonO) + dy * Math.cos(lonO);
  const northVal = -dx * Math.sin(latO) * Math.cos(lonO) - dy * Math.sin(latO) * Math.sin(lonO) + dz * Math.cos(latO);

  const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
  
  const altRad = Math.asin(upVal / dist);
  const azRad = Math.atan2(eastVal, northVal);

  let azDeg = THREE.MathUtils.radToDeg(azRad);
  if (azDeg < 0) azDeg += 360;

  return {
    altitude: THREE.MathUtils.radToDeg(altRad),
    azimuth: azDeg
  };
}

// 4. 太陽の位置計算 (赤経・赤緯)
function getSunPosition(d) {
  let g = 357.529 + 0.9856003 * d;
  let q = 280.459 + 0.9856474 * d;
  g = g % 360;
  q = q % 360;
  
  const gRad = THREE.MathUtils.degToRad(g);
  let L = q + 1.915 * Math.sin(gRad) + 0.020 * Math.sin(2 * gRad);
  L = L % 360;
  
  const LRad = THREE.MathUtils.degToRad(L);
  const e = 23.439 - 0.0000004 * d;
  const eRad = THREE.MathUtils.degToRad(e);

  const raRad = Math.atan2(Math.cos(eRad) * Math.sin(LRad), Math.cos(LRad));
  const decRad = Math.asin(Math.sin(eRad) * Math.sin(LRad));

  let raDeg = THREE.MathUtils.radToDeg(raRad);
  if (raDeg < 0) raDeg += 360;

  return { ra: raDeg, dec: THREE.MathUtils.radToDeg(decRad) };
}

// 5. 月の位置計算
function getMoonPosition(d) {
  let L = (218.316 + 13.176396 * d) % 360;
  let M = (134.963 + 13.064993 * d) % 360;
  let F = (93.272 + 13.229350 * d) % 360;
  let D = (297.850 + 12.190749 * d) % 360;

  const MRad = THREE.MathUtils.degToRad(M);
  const FRad = THREE.MathUtils.degToRad(F);
  const DRad = THREE.MathUtils.degToRad(D);

  let lambda = L + 6.289 * Math.sin(MRad) - 1.274 * Math.sin(MRad - 2 * DRad) + 0.658 * Math.sin(2 * DRad);
  let beta = 5.128 * Math.sin(FRad) + 0.280 * Math.sin(MRad + FRad);

  lambda = THREE.MathUtils.degToRad(lambda);
  beta = THREE.MathUtils.degToRad(beta);
  
  const epsilon = THREE.MathUtils.degToRad(23.439);

  const x = Math.cos(beta) * Math.cos(lambda);
  const y = Math.cos(epsilon) * Math.cos(beta) * Math.sin(lambda) - Math.sin(epsilon) * Math.sin(beta);
  const z = Math.sin(epsilon) * Math.cos(beta) * Math.sin(lambda) + Math.cos(epsilon) * Math.sin(beta);

  const raRad = Math.atan2(y, x);
  const decRad = Math.asin(z);

  let raDeg = THREE.MathUtils.radToDeg(raRad);
  if (raDeg < 0) raDeg += 360;

  const phase = 0.5 * (1 - Math.cos(DRad));

  return { ra: raDeg, dec: THREE.MathUtils.radToDeg(decRad), phase: phase };
}

// 6. 太陽系の主要惑星の位置計算
const planetOrbitElements = {
  mercury: { a: 0.3871, e: 0.2056, i: 7.005, L: 252.25, w: 77.46, P: 87.97 },
  venus:   { a: 0.7233, e: 0.0068, i: 3.395, L: 181.98, w: 131.56, P: 224.70 },
  earth:   { a: 1.0000, e: 0.0167, i: 0.000, L: 100.46, w: 102.94, P: 365.25 },
  mars:    { a: 1.5237, e: 0.0934, i: 1.850, L: 355.45, w: 336.06, P: 686.98 },
  jupiter: { a: 5.2028, e: 0.0484, i: 1.303, L: 34.35,  w: 14.33,  P: 4332.59 },
  saturn:  { a: 9.5388, e: 0.0541, i: 2.489, L: 50.08,  w: 92.85,  P: 10759.22 }
};

function getPlanetPosition(planetName, d) {
  const p = planetOrbitElements[planetName];
  const e = planetOrbitElements.earth;

  const getHelioCoords = (el) => {
    const M = (el.L + (360.0 / el.P) * d - el.w) % 360;
    const MRad = THREE.MathUtils.degToRad(M);
    const v = M + 2 * el.e * Math.sin(MRad) * 57.29578;
    const vRad = THREE.MathUtils.degToRad(v);
    const r = el.a * (1 - el.e * el.e) / (1 + el.e * Math.cos(vRad));
    const u = vRad + THREE.MathUtils.degToRad(el.w);
    const i = THREE.MathUtils.degToRad(el.i);
    
    const x = r * Math.cos(u);
    const y = r * Math.sin(u) * Math.cos(i);
    const z = r * Math.sin(u) * Math.sin(i);
    return { x, y, z };
  };

  const hp = getHelioCoords(p);
  const he = getHelioCoords(e);

  const x = hp.x - he.x;
  const y = hp.y - he.y;
  const z = hp.z - he.z;

  const epsilon = THREE.MathUtils.degToRad(23.439);
  const eqX = x;
  const eqY = y * Math.cos(epsilon) - z * Math.sin(epsilon);
  const eqZ = y * Math.sin(epsilon) + z * Math.cos(epsilon);

  const raRad = Math.atan2(eqY, eqX);
  const decRad = Math.asin(eqZ / Math.sqrt(eqX*eqX + eqY*eqY + eqZ*eqZ));

  let raDeg = THREE.MathUtils.radToDeg(raRad);
  if (raDeg < 0) raDeg += 360;

  return { ra: raDeg, dec: THREE.MathUtils.radToDeg(decRad) };
}

// -------------------------------------------------------------
// 3D空間への天体オブジェクトマッピング
// -------------------------------------------------------------

const celestialObjects3D = []; // レンダラーと当たり判定で使用する全3Dスプライト・メッシュ
const sceneObjectsGroup = new THREE.Group();
const constellationLinesGroup = new THREE.Group();
const constellationLabels = [];
const planetLabels = [];

sceneObjectsGroup.add(constellationLinesGroup);

function altAzToVector3(azimuthDeg, altitudeDeg, radius = 250) {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const alt = THREE.MathUtils.degToRad(altitudeDeg);
  
  const x = radius * Math.cos(alt) * Math.sin(az);
  const y = radius * Math.sin(alt);
  const z = -radius * Math.cos(alt) * Math.cos(az);
  
  return new THREE.Vector3(x, y, z);
}

// 織姫 (ベガ) と 彦星 (アルタイル) を結ぶ「七夕の架け橋」
let tanabataBridge = null;

// ISS (国際宇宙ステーション)
let issSprite = null;
let issOrbitLine = null;
const issOrbitRadius = 246;

// 天体の高度・方位角および3D位置・不透明度の更新
function updateCelestialPositions() {
  const d = getDaysSinceJ2000(state.currentDate);
  const lst = getLocalSiderealTime(d, state.longitude);
  const lat = state.latitude;

  // 1. 各天体の位置更新
  celestialObjects3D.forEach(obj => {
    let ra, dec;
    const ud = obj.userData;

    if (ud.type === 'iss' || ud.type === 'bridge') return;

    if (ud.type === 'star') {
      ra = ud.ra; dec = ud.dec;
    } else if (ud.type === 'sun') {
      const sun = getSunPosition(d);
      ra = sun.ra; dec = sun.dec;
    } else if (ud.type === 'moon') {
      const moon = getMoonPosition(d);
      ra = moon.ra; dec = moon.dec;
      ud.phase = moon.phase;
      
      const phaseText = Math.round(moon.phase * 100);
      ud.description = `地球の自然衛星。現在の満ち欠け率: ${phaseText}%。` + 
                       (phaseText < 15 ? " 新月に近い月です。" : phaseText > 85 ? " 満月に近い月です。" : " 半月の姿をしています。");
    } else if (ud.type === 'planet') {
      const planet = getPlanetPosition(ud.planetKey, d);
      ra = planet.ra; dec = planet.dec;
    } else if (ud.type === 'constellation_center') {
      ra = ud.ra; dec = ud.dec;
    }

    const coords = raDecToAltAz(ra, dec, lat, lst);
    ud.calculatedAltitude = coords.altitude;
    ud.calculatedAzimuth = coords.azimuth;

    const pos = altAzToVector3(coords.azimuth, coords.altitude, 250);
    obj.position.copy(pos);
    ud.directionVector.copy(pos).normalize();

    // 【地面透過対応】
    const isBelowHorizon = coords.altitude < 0;
    
    if (obj.material) {
      let baseOpacity = 1.0;
      if (ud.type === 'star') {
        baseOpacity = Math.max(0.4, 1.0 - (ud.mag || 0) * 0.15);
      }
      
      if (isBelowHorizon) {
        obj.material.opacity = baseOpacity * 0.25; // 地底下は25%の明るさに減光
      } else {
        obj.material.opacity = baseOpacity;
      }
    }
  });

  // 2. 星座線と星座線のフェード管理
  rebuildConstellations3D(lst, lat);

  // 3. 七夕の架け橋（ベガとアルタイルの接続線）の更新
  updateTanabataBridge();
}

// 星座線および各星座の個別描画
function rebuildConstellations3D(lst, lat) {
  const sphereRadius = 245;

  while (constellationLinesGroup.children.length > 0) {
    constellationLinesGroup.remove(constellationLinesGroup.children[0]);
  }

  Object.keys(constellationData).forEach(key => {
    const c = constellationData[key];
    const linePoints = [];
    
    const calculatedPositions = c.stars.map(star => {
      const coords = raDecToAltAz(star.ra, star.dec, lat, lst);
      const pos = altAzToVector3(coords.azimuth, coords.altitude, sphereRadius);
      return { pos, altitude: coords.altitude };
    });

    c.connections.forEach(pair => {
      const p1 = calculatedPositions[pair[0]];
      const p2 = calculatedPositions[pair[1]];
      linePoints.push(p1.pos, p2.pos);
    });

    if (linePoints.length > 0) {
      const lineGeometry = new THREE.BufferGeometry().setFromPoints(linePoints);
      
      const lineMaterial = new THREE.LineBasicMaterial({
        color: 0x00d8ff,
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending
      });
      
      const lineSegments = new THREE.LineSegments(lineGeometry, lineMaterial);
      lineSegments.userData = {
        constellationKey: key,
        baseOpacity: 0.15
      };
      constellationLinesGroup.add(lineSegments);
    }
  });
}

// 七夕の架け橋を更新する関数
function updateTanabataBridge() {
  let vega = null;
  let altair = null;

  celestialObjects3D.forEach(obj => {
    if (obj.userData.name === 'ベガ') vega = obj;
    if (obj.userData.name === 'アルタイル') altair = obj;
  });

  if (vega && altair && vega.visible && altair.visible) {
    const points = [vega.position.clone(), altair.position.clone()];
    
    if (tanabataBridge) {
      tanabataBridge.geometry.setFromPoints(points);
      const isAbove = vega.position.y > 0 && altair.position.y > 0;
      tanabataBridge.material.opacity = isAbove ? 0.35 : 0.08;
    } else {
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: 0xffccff,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending
      });
      tanabataBridge = new THREE.Line(geo, mat);
      tanabataBridge.userData = { type: 'bridge' };
      sceneObjectsGroup.add(tanabataBridge);
    }
  } else if (tanabataBridge) {
    tanabataBridge.visible = false;
  }
}

// -------------------------------------------------------------
// 3Dシーンと地平線の初期構築
// -------------------------------------------------------------
let scene, camera, renderer;

function initThree() {
  scene = new THREE.Scene();
  scene.add(sceneObjectsGroup);

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000);
  camera.position.set(0, 0, 0);

  renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: false
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  createStaticBackgroundStars(3500);
  createMilkyWay(1800);
  createHorizonGrid();
  createISSOrbit();
  createInteractiveObjects();

  window.addEventListener('resize', onWindowResize);
}

function createHorizonGrid() {
  const horizonColor = 0x00f0ff;
  
  const ringGeo = new THREE.RingGeometry(248, 250, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: horizonColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending
  });
  const horizonRing = new THREE.Mesh(ringGeo, ringMat);
  horizonRing.rotation.x = Math.PI / 2;
  scene.add(horizonRing);

  const groundGeo = new THREE.CylinderGeometry(250, 250, 10, 64);
  const groundMat = new THREE.MeshBasicMaterial({
    color: 0x030612,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -5.1;
  scene.add(ground);

  const gridHelper = new THREE.GridHelper(500, 24, 0x00f0ff, 0x004466);
  gridHelper.position.y = -5.0;
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.2;
  scene.add(gridHelper);

  const directions = [
    { text: 'N (北)', azimuth: 0 },
    { text: 'E (東)', azimuth: 90 },
    { text: 'S (南)', azimuth: 180 },
    { text: 'W (西)', azimuth: 270 }
  ];

  directions.forEach(dir => {
    const canvasText = document.createElement('canvas');
    canvasText.width = 128;
    canvasText.height = 64;
    const ctx = canvasText.getContext('2d');
    
    ctx.font = 'bold 30px Orbitron, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 8;
    ctx.fillText(dir.text, 64, 32);

    const texture = new THREE.CanvasTexture(canvasText);
    const spriteMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      blending: THREE.AdditiveBlending
    });
    
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(30, 15, 1);
    
    const pos = altAzToVector3(dir.azimuth, 2, 240);
    sprite.position.copy(pos);
    scene.add(sprite);
  });
}

function createStaticBackgroundStars(count) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const sphereRadius = 290;

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);

    positions[i * 3] = sphereRadius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = sphereRadius * Math.cos(phi);
    positions[i * 3 + 2] = sphereRadius * Math.sin(phi) * Math.sin(theta);

    const r = Math.random();
    if (r < 0.7) {
      colors[i * 3] = 0.8; colors[i * 3 + 1] = 0.8; colors[i * 3 + 2] = 0.9;
    } else if (r < 0.9) {
      colors[i * 3] = 0.6; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 1.0;
    } else {
      colors[i * 3] = 0.9; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 0.5;
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const canvasStar = document.createElement('canvas');
  canvasStar.width = 16;
  canvasStar.height = 16;
  const ctx = canvasStar.getContext('2d');
  const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 16);

  const texture = new THREE.CanvasTexture(canvasStar);
  const material = new THREE.PointsMaterial({
    size: 1.2,
    vertexColors: true,
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const starPoints = new THREE.Points(geometry, material);
  scene.add(starPoints);
}

function createMilkyWay(count) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const radius = 275;
  const galInclination = THREE.MathUtils.degToRad(63);

  for (let i = 0; i < count; i++) {
    const l = Math.random() * Math.PI * 2;
    const b = (Math.random() - Math.random()) * THREE.MathUtils.degToRad(12);

    const x_g = radius * Math.cos(b) * Math.cos(l);
    const y_g = radius * Math.cos(b) * Math.sin(l);
    const z_g = radius * Math.sin(b);

    const pos = new THREE.Vector3(x_g, y_g, z_g);
    pos.applyAxisAngle(new THREE.Vector3(1, 0, 0), galInclination);
    pos.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(282));

    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;

    const r = Math.random();
    if (r < 0.6) {
      colors[i * 3] = 0.85; colors[i * 3 + 1] = 0.85; colors[i * 3 + 2] = 0.95;
    } else if (r < 0.85) {
      colors[i * 3] = 0.7; colors[i * 3 + 1] = 0.8; colors[i * 3 + 2] = 1.0;
    } else {
      colors[i * 3] = 0.9; colors[i * 3 + 1] = 0.75; colors[i * 3 + 2] = 0.85;
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const canvasMilky = document.createElement('canvas');
  canvasMilky.width = 32;
  canvasMilky.height = 32;
  const ctx = canvasMilky.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,0.7)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.3)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);

  const texture = new THREE.CanvasTexture(canvasMilky);
  const material = new THREE.PointsMaterial({
    size: 5.5,
    vertexColors: true,
    map: texture,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const milkyWayPoints = new THREE.Points(geometry, material);
  scene.add(milkyWayPoints);
}

function createISSOrbit() {
  const points = [];
  const issInclination = THREE.MathUtils.degToRad(51.64);
  
  for (let i = 0; i <= 120; i++) {
    const theta = (i / 120) * Math.PI * 2;
    const v = new THREE.Vector3(issOrbitRadius * Math.cos(theta), 0, issOrbitRadius * Math.sin(theta));
    
    v.applyAxisAngle(new THREE.Vector3(1, 0, 0), issInclination);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(35));
    
    points.push(v);
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  
  const material = new THREE.LineDashedMaterial({
    color: 0x00f0ff,
    dashSize: 3,
    gapSize: 4,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending
  });

  issOrbitLine = new THREE.Line(geometry, material);
  issOrbitLine.computeLineDistances();
  scene.add(issOrbitLine);
}

function createInteractiveObjects() {
  const getGlowTexture = (colorHex, hasBorders = false) => {
    const canvasBody = document.createElement('canvas');
    canvasBody.width = 64;
    canvasBody.height = 64;
    const ctx = canvasBody.getContext('2d');
    
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.2, colorHex);
    grad.addColorStop(0.6, colorHex + '22');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    
    if (hasBorders) {
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(32, 32, 28, 0, 2*Math.PI);
      ctx.stroke();
    }
    
    return new THREE.CanvasTexture(canvasBody);
  };

  // ★ ユーザーの要望により、星座名の表示をさらにクッキリ大きくするため
  // キャンバス解像度を 512x128 へ上げ、フォントとスプライトスケールを大きく設定します
  const createLabelSprite = (text, isPlanet = false) => {
    const canvasLabel = document.createElement('canvas');
    canvasLabel.width = 512;
    canvasLabel.height = 128;
    const ctx = canvasLabel.getContext('2d');
    
    ctx.font = isPlanet ? 'bold 36px Orbitron, sans-serif' : 'bold 38px Noto Sans JP, sans-serif';
    ctx.fillStyle = isPlanet ? '#00f0ff' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 10;
    ctx.fillText(text, 256, 64);

    const texture = new THREE.CanvasTexture(canvasLabel);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending
    }));
    
    // 3D空間上の表示サイズを拡大 (星座名は幅55/高13.75 にスケールアップ)
    sprite.scale.set(isPlanet ? 32 : 55, isPlanet ? 8 : 13.75, 1);
    return sprite;
  };

  // 1. 太陽
  const sunTexture = getGlowTexture('#ffaa00');
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture, transparent: true, blending: THREE.AdditiveBlending }));
  sunSprite.scale.set(30, 30, 1);
  sunSprite.userData = {
    type: 'sun',
    name: '太陽 (Sun)',
    constellation: '黄道十二星座',
    description: '太陽系の中心恒星。昼間の空を照らします。',
    directionVector: new THREE.Vector3()
  };
  sceneObjectsGroup.add(sunSprite);
  celestialObjects3D.push(sunSprite);

  // 2. 月
  const moonTexture = getGlowTexture('#ffffcc');
  const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture, transparent: true, blending: THREE.AdditiveBlending }));
  moonSprite.scale.set(22, 22, 1);
  moonSprite.userData = {
    type: 'moon',
    name: '月 (Moon)',
    constellation: '天球',
    description: '地球の衛星。現在地と時刻からリアルタイムに満ち欠けを算出します。',
    phase: 0.5,
    directionVector: new THREE.Vector3()
  };
  sceneObjectsGroup.add(moonSprite);
  celestialObjects3D.push(moonSprite);

  // 3. ISS (国際宇宙ステーション)
  const issTexture = getGlowTexture('#00ffbb', true);
  issSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: issTexture, transparent: true, blending: THREE.AdditiveBlending }));
  issSprite.scale.set(12, 12, 1);
  issSprite.userData = {
    type: 'iss',
    name: 'ISS (宇宙ステーション)',
    constellation: '低軌道 (約400km)',
    description: '国際宇宙ステーション。地上約400kmを時速約27,600kmで飛行中。※現在地をAPIから同期しています。',
    directionVector: new THREE.Vector3()
  };
  sceneObjectsGroup.add(issSprite);
  celestialObjects3D.push(issSprite);

  const issLabel = createLabelSprite('ISS', true);
  issLabel.userData = { type: 'iss_label', parentObject: issSprite };
  sceneObjectsGroup.add(issLabel);

  // 4. 惑星の登録
  const planets = [
    { key: 'mercury', name: '水星 (Mercury)', jp: '水星', color: '#888888', scale: 12, desc: '太陽に最も近い第1惑星。昼夜の寒暖差が非常に激しいです。' },
    { key: 'venus',   name: '金星 (Venus)',   jp: '金星', color: '#ffdd88', scale: 18, desc: '第2惑星。温室効果で非常に高温で、宵の明星・明けの明星として眩しく輝きます。' },
    { key: 'mars',    name: '火星 (Mars)',    jp: '火星', color: '#ff6644', scale: 14, desc: '第4惑星。赤色の地表を持ち、有人探査が最も期待されている惑星です。' },
    { key: 'jupiter', name: '木星 (Jupiter)', jp: '木星', color: '#eeccaa', scale: 22, desc: '太陽系最大のガス巨大惑星。多数の衛星を持ち、大赤斑（巨大な渦）があります。' },
    { key: 'saturn',  name: '土星 (Saturn)',  jp: '土星', color: '#eedeaa', scale: 18, desc: '美しい氷とチリの環を持つ巨大なガス惑星。水に浮くほど比重が軽いです。' }
  ];

  planets.forEach(p => {
    const tex = getGlowTexture(p.color);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending }));
    sprite.scale.set(p.scale, p.scale, 1);
    sprite.userData = {
      type: 'planet',
      planetKey: p.key,
      name: p.name,
      constellation: '黄道',
      description: p.desc,
      directionVector: new THREE.Vector3()
    };
    sceneObjectsGroup.add(sprite);
    celestialObjects3D.push(sprite);

    const label = createLabelSprite(p.jp, true);
    label.userData = {
      type: 'planet_label',
      planetKey: p.key,
      parentObject: sprite
    };
    sceneObjectsGroup.add(label);
    planetLabels.push(label);
  });

  // 5. 恒星（星座含む）の登録
  Object.keys(constellationData).forEach(key => {
    const c = constellationData[key];
    
    const label = createLabelSprite(c.name, false);
    label.userData = {
      type: 'constellation_label',
      constellationKey: key,
      ra: c.center.ra,
      dec: c.center.dec,
      directionVector: new THREE.Vector3()
    };
    sceneObjectsGroup.add(label);
    constellationLabels.push(label);

    c.stars.forEach(star => {
      const isVega = star.name === 'ベガ';
      const isAltair = star.name === 'アルタイル';
      
      let glowTex;
      if (isVega) {
        glowTex = getGlowTexture('#88ccff', true);
      } else if (isAltair) {
        glowTex = getGlowTexture('#ff88cc', true);
      } else {
        glowTex = getGlowTexture('#' + star.color.toString(16).padStart(6, '0'));
      }

      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending }));
      const size = (isVega || isAltair) ? 18 : Math.max(6, 16 - star.mag * 3.0);
      sprite.scale.set(size, size, 1);
      
      let finalDesc = star.desc;
      if (isVega) {
        finalDesc += " 天の川を挟んで彦星(アルタイル)の対角に位置し、年に一度だけ七夕の日に出会うというロマンチックな伝説で知られます。";
      } else if (isAltair) {
        finalDesc += " 天の川を挟んで織姫星(ベガ)の対角に位置し、七夕の日に架け橋を渡って織姫と出会う伝説の星です。";
      }

      sprite.userData = {
        type: 'star',
        name: star.name,
        constellation: c.name,
        description: finalDesc,
        ra: star.ra,
        dec: star.dec,
        directionVector: new THREE.Vector3()
      };
      sceneObjectsGroup.add(sprite);
      celestialObjects3D.push(sprite);
    });
  });
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// -------------------------------------------------------------
// デバイスオリエンテーション & 位置情報
// -------------------------------------------------------------

function onDeviceOrientation(event) {
  if (!state.isSensorActive && (event.alpha !== null || event.beta !== null)) {
    state.isSensorActive = true;
    controlMode.textContent = 'SENSOR ACTIVE';
    controlMode.style.borderColor = 'var(--accent-color)';
    controlMode.style.color = 'var(--accent-color)';
  }

  state.deviceOrientation.alpha = event.alpha || 0;
  state.deviceOrientation.beta = event.beta || 0;
  state.deviceOrientation.gamma = event.gamma || 0;
}

function onScreenOrientation() {
  state.screenOrientation = window.orientation || 0;
}

const updateCameraRotationFromSensor = (() => {
  const zee = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler();
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

  return () => {
    const alpha = state.deviceOrientation.alpha ? THREE.MathUtils.degToRad(state.deviceOrientation.alpha) : 0;
    const beta = state.deviceOrientation.beta ? THREE.MathUtils.degToRad(state.deviceOrientation.beta) : 0;
    const gamma = state.deviceOrientation.gamma ? THREE.MathUtils.degToRad(state.deviceOrientation.gamma) : 0;
    const orient = state.screenOrientation ? THREE.MathUtils.degToRad(state.screenOrientation) : 0;

    euler.set(beta, alpha, -gamma, 'YXZ');
    camera.quaternion.setFromEuler(euler);
    camera.quaternion.multiply(q0.setFromAxisAngle(zee, -orient));
    camera.quaternion.multiply(q1);
  };
})();

function initGPS() {
  const gpsStatus = document.getElementById('gps-status');
  const gpsCoords = document.getElementById('gps-coords');

  if ("geolocation" in navigator) {
    gpsStatus.textContent = "GPS SEARCHING";
    gpsStatus.className = "gps-badge searching";

    navigator.geolocation.getCurrentPosition(
      (position) => {
        state.latitude = position.coords.latitude;
        state.longitude = position.coords.longitude;
        gpsCoords.textContent = `LAT: ${state.latitude.toFixed(2)}° / LON: ${state.longitude.toFixed(2)}°`;
        gpsStatus.textContent = "GPS ACTIVE";
        gpsStatus.className = "gps-badge";
        updateCelestialPositions();
      },
      (error) => {
        console.warn("GPS access denied or error. Using default (Tokyo):", error);
        gpsCoords.textContent = `LAT: ${state.latitude.toFixed(2)}° / LON: ${state.longitude.toFixed(2)}° (Default)`;
        gpsStatus.textContent = "TOKYO (DEFAULT)";
        gpsStatus.className = "gps-badge default";
        updateCelestialPositions();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
    );
  } else {
    gpsCoords.textContent = `LAT: ${state.latitude.toFixed(2)}° / LON: ${state.longitude.toFixed(2)}° (Default)`;
    gpsStatus.textContent = "TOKYO (DEFAULT)";
    gpsStatus.className = "gps-badge default";
    updateCelestialPositions();
  }
}

// -------------------------------------------------------------
// ドラッグ・フリック操作（PCおよびセンサーなしのフォールバック）
// -------------------------------------------------------------
function initDragControls() {
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#hud') || e.target.closest('#welcome-overlay')) return;

    state.drag.isDragging = true;
    state.drag.startX = e.clientX;
    state.drag.startY = e.clientY;
    state.drag.startLon = state.drag.lon;
    state.drag.startLat = state.drag.lat;
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.drag.isDragging) return;

    const factor = 0.15;
    const dx = e.clientX - state.drag.startX;
    const dy = e.clientY - state.drag.startY;

    state.drag.targetLon = state.drag.startLon - dx * factor;
    state.drag.targetLat = state.drag.startLat + dy * factor;

    state.drag.targetLat = Math.max(-85, Math.min(85, state.drag.targetLat));
  });

  window.addEventListener('pointerup', () => {
    state.drag.isDragging = false;
  });

  window.addEventListener('touchmove', (e) => {
    if (state.drag.isDragging) {
      e.preventDefault();
    }
  }, { passive: false });
}

function updateCameraRotationFromDrag() {
  state.drag.lon += (state.drag.targetLon - state.drag.lon) * 0.1;
  state.drag.lat += (state.drag.targetLat - state.drag.lat) * 0.1;

  const phi = THREE.MathUtils.degToRad(90 - state.drag.lat);
  const theta = THREE.MathUtils.degToRad(state.drag.lon + 180);

  const target = new THREE.Vector3();
  target.x = Math.sin(phi) * Math.sin(theta);
  target.y = Math.cos(phi);
  target.z = Math.sin(phi) * Math.cos(theta);

  camera.lookAt(target);
}

// -------------------------------------------------------------
// 星座名・惑星名のフェードイン・フェードアウト＆線強調システム
// -------------------------------------------------------------
function updateLabelsAndConstellationHighlights() {
  camera.getWorldDirection(cameraDirection);

  const d = getDaysSinceJ2000(state.currentDate);
  const lst = getLocalSiderealTime(d, state.longitude);
  const lat = state.latitude;

  // 1. 星座名ラベルと星座線のフォーカス判定
  constellationLabels.forEach(label => {
    const key = label.userData.constellationKey;
    
    const coords = raDecToAltAz(label.userData.ra, label.userData.dec, lat, lst);
    // スプライトの文字が大きくなったため、少し手前に浮かせて文字のめり込みを防止します
    const pos = altAzToVector3(coords.azimuth, coords.altitude, 210);
    label.position.copy(pos);
    label.userData.directionVector.copy(pos).normalize();

    const dot = cameraDirection.dot(label.userData.directionVector);
    const isFocused = dot > 0.966 && coords.altitude > -40;
    
    const targetOpacity = isFocused ? 1.0 : 0.0;
    label.material.opacity += (targetOpacity - label.material.opacity) * 0.15;

    constellationLinesGroup.children.forEach(line => {
      if (line.userData.constellationKey === key) {
        const lineTargetOpacity = isFocused ? 0.75 : 0.15;
        line.material.opacity += (lineTargetOpacity - line.material.opacity) * 0.15;
      }
    });
  });

  // 2. 惑星名ラベルのフェードイン管理
  planetLabels.forEach(label => {
    const parent = label.userData.parentObject;
    if (!parent) return;

    label.position.copy(parent.position).add(new THREE.Vector3(0, 10, 0));
    
    const dot = cameraDirection.dot(parent.userData.directionVector);
    const isFocused = dot > 0.985 && parent.position.y > -20;
    
    const targetOpacity = isFocused ? 1.0 : 0.0;
    label.material.opacity += (targetOpacity - label.material.opacity) * 0.15;
  });

  // 3. ISS名ラベルのフェードイン管理
  if (issSprite) {
    const label = sceneObjectsGroup.children.find(child => child.userData.type === 'iss_label');
    if (label) {
      label.position.copy(issSprite.position).add(new THREE.Vector3(0, 8, 0));
      const dot = cameraDirection.dot(issSprite.userData.directionVector);
      const isFocused = dot > 0.985 && issSprite.position.y > -20;
      
      const targetOpacity = isFocused ? 1.0 : 0.0;
      label.material.opacity += (targetOpacity - label.material.opacity) * 0.15;
    }
  }
}

// -------------------------------------------------------------
// 【API連動】ISS（宇宙ステーション）の軌道計算・アニメーション制御
// -------------------------------------------------------------

async function fetchISSLocation() {
  try {
    const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544');
    if (!res.ok) throw new Error("API response error");
    const data = await res.json();
    
    issState.isApiActive = true;
    issState.vel = data.velocity;
    
    if (!issState.isInitialized) {
      issState.lat = data.latitude;
      issState.lon = data.longitude;
      issState.alt = data.altitude;
      issState.targetLat = data.latitude;
      issState.targetLon = data.longitude;
      issState.targetAlt = data.altitude;
      issState.isInitialized = true;
    } else {
      issState.targetLat = data.latitude;
      issState.targetLon = data.longitude;
      issState.targetAlt = data.altitude;
    }
  } catch (err) {
    console.warn("Failed to fetch ISS real-time location. Falling back to simulation:", err);
    issState.isApiActive = false;
  }
}

function animateISS(timestamp) {
  if (!issSprite) return;

  if (issState.isApiActive && issState.isInitialized) {
    let diffLon = issState.targetLon - issState.lon;
    if (diffLon > 180) diffLon -= 360;
    if (diffLon < -180) diffLon += 360;

    issState.lon += diffLon * 0.015;
    issState.lat += (issState.targetLat - issState.lat) * 0.015;
    issState.alt += (issState.targetAlt - issState.alt) * 0.015;

    if (issState.lon > 180) issState.lon -= 360;
    if (issState.lon < -180) issState.lon += 360;

    const coords = getISSAltAzForObserver(
      state.latitude, state.longitude,
      issState.lat, issState.lon, issState.alt
    );

    const pos = altAzToVector3(coords.azimuth, coords.altitude, issOrbitRadius);
    issSprite.position.copy(pos);
    issSprite.userData.directionVector.copy(pos).normalize();

    issSprite.userData.description = `地上約 ${Math.round(issState.alt)} km 上空を、時速約 ${Math.round(issState.vel).toLocaleString()} km で超高速飛行中。現在地の直下点緯度: ${issState.lat.toFixed(2)}° / 経度: ${issState.lon.toFixed(2)}°。`;

  } else {
    const angle = (timestamp * 0.000045) % (Math.PI * 2);
    const issInclination = THREE.MathUtils.degToRad(51.64);
    
    const pos = new THREE.Vector3(issOrbitRadius * Math.cos(angle), 0, issOrbitRadius * Math.sin(angle));
    pos.applyAxisAngle(new THREE.Vector3(1, 0, 0), issInclination);
    pos.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(35));
    
    issSprite.position.copy(pos);
    issSprite.userData.directionVector.copy(pos).normalize();
    issSprite.userData.description = "国際宇宙ステーション。地上約400kmを時速約27,600km（約90分で地球1周）で飛行し、実験を行っています。（※現在地はシミュレーションです）";
  }

  const isBelow = issSprite.position.y < 0;
  issSprite.material.opacity = isBelow ? 0.25 : 1.0;
}

setInterval(fetchISSLocation, 8000);

// -------------------------------------------------------------
// 天体ロックオンシステム & HUD情報更新
// -------------------------------------------------------------
function checkTargetLockOn() {
  camera.getWorldDirection(cameraDirection);
  
  let closestBody = null;
  let maxDot = -1;

  celestialObjects3D.forEach(sprite => {
    if (sprite.position.y < -20) return;
    
    const bodyDir = sprite.userData.directionVector;
    const dot = cameraDirection.dot(bodyDir);

    if (dot > 0.999 && dot > maxDot) {
      maxDot = dot;
      closestBody = sprite.userData;
    }
  });

  if (closestBody) {
    if (state.lockedTarget !== closestBody.name) {
      state.lockedTarget = closestBody.name;
      
      targetName.textContent = closestBody.name;
      targetDetails.innerHTML = `<strong>【${closestBody.constellation}】</strong><br>${closestBody.description}`;
      reticle.classList.add('lock-on');
      
      if ('vibrate' in navigator) {
        navigator.vibrate(15);
      }
    }
  } else {
    if (state.lockedTarget !== null) {
      state.lockedTarget = null;
      targetName.textContent = '星空を探索中...';
      targetDetails.textContent = 'スマホを動かして、夜空の星や星座、月、惑星、ISSに照準を合わせてみましょう。';
      reticle.classList.remove('lock-on');
    }
  }
}

const hudDate = document.getElementById('hud-date');
const hudTime = document.getElementById('hud-time');

function updateHUDIndicators() {
  camera.getWorldDirection(cameraDirection);

  let angleRad = Math.atan2(cameraDirection.x, -cameraDirection.z);
  let azimuthDeg = THREE.MathUtils.radToDeg(angleRad);
  if (azimuthDeg < 0) azimuthDeg += 360;

  const roundedAzimuth = Math.round(azimuthDeg);
  compassDegrees.textContent = `${roundedAzimuth}°`;

  const directions = [
    { name: 'N (北)', min: 337.5, max: 360 },
    { name: 'N (北)', min: 0, max: 22.5 },
    { name: 'NE (北東)', min: 22.5, max: 67.5 },
    { name: 'E (東)', min: 67.5, max: 112.5 },
    { name: 'SE (南東)', min: 112.5, max: 157.5 },
    { name: 'S (南)', min: 157.5, max: 202.5 },
    { name: 'SW (南西)', min: 202.5, max: 247.5 },
    { name: 'W (西)', min: 247.5, max: 292.5 },
    { name: 'NW (北西)', min: 292.5, max: 337.5 }
  ];

  let dirName = 'N';
  for (const d of directions) {
    if (d.min === 0) {
      if (azimuthDeg >= 337.5 || azimuthDeg < 22.5) { dirName = d.name; break; }
    } else if (azimuthDeg >= d.min && azimuthDeg < d.max) {
      dirName = d.name;
      break;
    }
  }
  compassDirection.textContent = dirName;

  const lengthXZ = Math.sqrt(cameraDirection.x * cameraDirection.x + cameraDirection.z * cameraDirection.z);
  let pitchRad = Math.atan2(cameraDirection.y, lengthXZ);
  const pitchDeg = Math.round(THREE.MathUtils.radToDeg(pitchRad));
  altitudeValue.textContent = `${pitchDeg}°`;

  state.currentDate = new Date();
  const year = state.currentDate.getFullYear();
  const month = String(state.currentDate.getMonth() + 1).padStart(2, '0');
  const day = String(state.currentDate.getDate()).padStart(2, '0');
  const hrs = String(state.currentDate.getHours()).padStart(2, '0');
  const mins = String(state.currentDate.getMinutes()).padStart(2, '0');
  const secs = String(state.currentDate.getSeconds()).padStart(2, '0');

  hudDate.textContent = `${year}/${month}/${day}`;
  hudTime.textContent = `${hrs}:${mins}:${secs}`;
}

// -------------------------------------------------------------
// メインレンダリングループ
// -------------------------------------------------------------
let lastCalcTime = 0;

function animate(timestamp) {
  requestAnimationFrame(animate);

  if (state.isSensorActive) {
    updateCameraRotationFromSensor();
  } else {
    updateCameraRotationFromDrag();
  }

  if (timestamp - lastCalcTime > 10000) {
    updateCelestialPositions();
    lastCalcTime = timestamp;
  }

  animateISS(timestamp);
  updateLabelsAndConstellationHighlights();
  checkTargetLockOn();
  updateHUDIndicators();

  renderer.render(scene, camera);
}

// -------------------------------------------------------------
// アプリ起動プロセス
// -------------------------------------------------------------
async function startApp() {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const permissionState = await DeviceOrientationEvent.requestPermission();
      if (permissionState === 'granted') {
        setupSensorListeners();
      } else {
        alert('ジャイロセンサーのアクセスが拒否されました。ドラッグ操作で星空を移動してください。');
        switchToDragMode();
      }
    } catch (error) {
      console.error('センサー権限リクエストエラー:', error);
      alert('センサー許可時にエラーが発生しました: ' + error.message);
      switchToDragMode();
    }
  } else {
    if ('ondeviceorientation' in window) {
      setupSensorListeners();
      setTimeout(() => {
        if (!state.isSensorActive) {
          switchToDragMode();
        }
      }, 1500);
    } else {
      switchToDragMode();
    }
  }

  fetchISSLocation();
  initThree();
  initDragControls();
  initGPS();
  updateCelestialPositions();

  welcomeOverlay.classList.add('hidden');
  hud.classList.remove('hidden');

  animate(0);
}

function setupSensorListeners() {
  window.addEventListener('deviceorientation', onDeviceOrientation, true);
  window.addEventListener('orientationchange', onScreenOrientation);
  onScreenOrientation();
}

function switchToDragMode() {
  state.isSensorActive = false;
  controlMode.textContent = 'DRAG MODE';
  controlMode.style.borderColor = 'rgba(255, 255, 255, 0.3)';
  controlMode.style.color = 'var(--text-secondary)';
}

startBtn.addEventListener('click', startApp);

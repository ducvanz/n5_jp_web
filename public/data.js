// Bảng gốc là hiragana; katakana = mã Unicode + 0x60.
const ROWS = [
  // [id, nhóm, tên bài, "chữ:romaji ..."]
  ['a',  'basic', 'Nguyên âm', 'あ:a い:i う:u え:e お:o'],
  ['ka', 'basic', 'Hàng K', 'か:ka き:ki く:ku け:ke こ:ko'],
  ['sa', 'basic', 'Hàng S', 'さ:sa し:shi す:su せ:se そ:so'],
  ['ta', 'basic', 'Hàng T', 'た:ta ち:chi つ:tsu て:te と:to'],
  ['na', 'basic', 'Hàng N', 'な:na に:ni ぬ:nu ね:ne の:no'],
  ['ha', 'basic', 'Hàng H', 'は:ha ひ:hi ふ:fu へ:he ほ:ho'],
  ['ma', 'basic', 'Hàng M', 'ま:ma み:mi む:mu め:me も:mo'],
  ['ya', 'basic', 'Hàng Y', 'や:ya ゆ:yu よ:yo'],
  ['ra', 'basic', 'Hàng R', 'ら:ra り:ri る:ru れ:re ろ:ro'],
  ['wa', 'basic', 'Hàng W và ん', 'わ:wa を:wo ん:n'],
  ['ga', 'daku', 'Hàng G', 'が:ga ぎ:gi ぐ:gu げ:ge ご:go'],
  ['za', 'daku', 'Hàng Z', 'ざ:za じ:ji ず:zu ぜ:ze ぞ:zo'],
  ['da', 'daku', 'Hàng D', 'だ:da ぢ:ji づ:zu で:de ど:do'],
  ['ba', 'daku', 'Hàng B', 'ば:ba び:bi ぶ:bu べ:be ぼ:bo'],
  ['pa', 'daku', 'Hàng P', 'ぱ:pa ぴ:pi ぷ:pu ぺ:pe ぽ:po'],
  ['kya', 'yoon', 'Âm ghép K, G', 'きゃ:kya きゅ:kyu きょ:kyo ぎゃ:gya ぎゅ:gyu ぎょ:gyo'],
  ['sha', 'yoon', 'Âm ghép S, J', 'しゃ:sha しゅ:shu しょ:sho じゃ:ja じゅ:ju じょ:jo'],
  ['cha', 'yoon', 'Âm ghép CH, N', 'ちゃ:cha ちゅ:chu ちょ:cho にゃ:nya にゅ:nyu にょ:nyo'],
  ['hya', 'yoon', 'Âm ghép H, B, P', 'ひゃ:hya ひゅ:hyu ひょ:hyo びゃ:bya びゅ:byu びょ:byo ぴゃ:pya ぴゅ:pyu ぴょ:pyo'],
  ['mya', 'yoon', 'Âm ghép M, R', 'みゃ:mya みゅ:myu みょ:myo りゃ:rya りゅ:ryu りょ:ryo'],
].map(([id, group, name, s]) => ({
  id, group, name,
  chars: s.split(' ').map(p => p.split(':')),
}));

const GROUPS = { basic: 'Âm cơ bản', daku: 'Âm đục & bán đục', yoon: 'Âm ghép (yōon)' };

// Các nhóm chữ hay nhầm lẫn
const SIMILAR = {
  hira: ['ぬめ', 'ねれわ', 'るろ', 'さきち', 'はほま', 'いり', 'あお', 'こに', 'つしく'],
  kata: ['シツ', 'ソンノリ', 'クケタ', 'ウワフラ', 'チテ', 'コユヨ', 'スヌ', 'アマ', 'ナメ', 'セヤ'],
};

// [kana, romaji, nghĩa, cách đọc khác (tùy chọn)]
const WORDS = {
  hira: {
    'Cơ bản': [
      ['いえ','ie','ngôi nhà'], ['あお','ao','màu xanh dương'], ['うえ','ue','phía trên'], ['あめ','ame','mưa / kẹo'],
      ['いぬ','inu','con chó'], ['ねこ','neko','con mèo'], ['やま','yama','núi'], ['かわ','kawa','sông'],
      ['そら','sora','bầu trời'], ['はな','hana','hoa / mũi'], ['ほん','hon','sách'], ['みず','mizu','nước'],
      ['さかな','sakana','cá'], ['くるま','kuruma','ô tô'], ['つくえ','tsukue','cái bàn'], ['いす','isu','cái ghế'],
      ['とけい','tokei','đồng hồ'], ['さくら','sakura','hoa anh đào'], ['すし','sushi','sushi'], ['ひと','hito','người'],
      ['わたし','watashi','tôi'], ['あなた','anata','bạn'], ['あさ','asa','buổi sáng'], ['よる','yoru','buổi tối'],
    ],
    'Âm đục, âm ghép, âm ngắt, trường âm': [
      ['ともだち','tomodachi','bạn bè'], ['でんわ','denwa','điện thoại'], ['てがみ','tegami','lá thư'], ['かぞく','kazoku','gia đình'],
      ['しゃしん','shashin','bức ảnh'], ['でんしゃ','densha','tàu điện'], ['じしょ','jisho','từ điển'], ['おちゃ','ocha','trà'],
      ['きって','kitte','con tem'], ['がっこう','gakkou','trường học'], ['ざっし','zasshi','tạp chí'], ['まっちゃ','matcha','trà xanh matcha'],
      ['せんせい','sensei','thầy / cô giáo'], ['がくせい','gakusei','học sinh, sinh viên'], ['びょういん','byouin','bệnh viện'], ['ぎゅうにゅう','gyuunyuu','sữa bò'],
      ['きょう','kyou','hôm nay'], ['あした','ashita','ngày mai'], ['きのう','kinou','hôm qua'], ['りょこう','ryokou','du lịch'],
      ['おかあさん','okaasan','mẹ'], ['おとうさん','otousan','bố'], ['おおきい','ookii','to, lớn'], ['ちいさい','chiisai','nhỏ, bé'],
    ],
    'Câu chào hỏi': [
      ['おはよう','ohayou','chào buổi sáng'], ['こんにちは','konnichiwa','xin chào',['konnichiwa']], ['こんばんは','konbanwa','chào buổi tối',['konbanwa']],
      ['ありがとう','arigatou','cảm ơn'], ['すみません','sumimasen','xin lỗi / làm phiền'], ['さようなら','sayounara','tạm biệt'],
      ['おやすみなさい','oyasuminasai','chúc ngủ ngon'], ['いただきます','itadakimasu','mời cả nhà (trước khi ăn)'],
      ['ごちそうさま','gochisousama','cảm ơn vì bữa ăn'], ['はじめまして','hajimemashite','rất vui được gặp bạn'],
      ['おねがいします','onegaishimasu','làm ơn, nhờ bạn'], ['いってきます','ittekimasu','tôi đi đây'],
    ],
  },
  kata: {
    'Cơ bản': [
      ['アメリカ','amerika','nước Mỹ'], ['カメラ','kamera','máy ảnh'], ['トマト','tomato','cà chua'], ['ホテル','hoteru','khách sạn'],
      ['レモン','remon','quả chanh'], ['ミルク','miruku','sữa'], ['ナイフ','naifu','con dao'], ['ワイン','wain','rượu vang'],
      ['トイレ','toire','nhà vệ sinh'], ['クラス','kurasu','lớp học'], ['マスク','masuku','khẩu trang'], ['ネクタイ','nekutai','cà vạt'],
    ],
    'Âm đục, âm ghép, âm ngắt, trường âm': [
      ['コーヒー','koohii','cà phê'], ['ビール','biiru','bia'], ['タクシー','takushii','taxi'], ['テレビ','terebi','tivi'],
      ['パン','pan','bánh mì'], ['バス','basu','xe buýt'], ['ドア','doa','cửa ra vào'], ['ペン','pen','cây bút'],
      ['ノート','nooto','quyển vở'], ['ケーキ','keeki','bánh kem'], ['ジュース','juusu','nước ép'], ['シャツ','shatsu','áo sơ mi'],
      ['ベッド','beddo','cái giường'], ['コップ','koppu','cái cốc'], ['サッカー','sakkaa','bóng đá'], ['チョコレート','chokoreeto','sô-cô-la'],
      ['ニュース','nyuusu','tin tức'], ['エレベーター','erebeetaa','thang máy'], ['コンピューター','konpyuutaa','máy tính'], ['レストラン','resutoran','nhà hàng'],
      ['ベトナム','betonamu','Việt Nam'], ['ハノイ','hanoi','Hà Nội'], ['スーパー','suupaa','siêu thị'], ['アイスクリーム','aisukuriimu','kem'],
    ],
    'Âm mở rộng (ファ, ティ…)': [
      ['ファイル','fairu','tập tin'], ['フォーク','fooku','cái nĩa'], ['フィルム','firumu','cuộn phim'], ['カフェ','kafe','quán cà phê'],
      ['パーティー','paatii','bữa tiệc'], ['ビルディング','birudingu','toà nhà'], ['シェフ','shefu','bếp trưởng'], ['チェック','chekku','kiểm tra'],
      ['ジェット','jetto','máy bay phản lực'], ['ソファ','sofa','ghế sofa'],
    ],
  },
};

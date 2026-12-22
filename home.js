'use strict';
/* 首頁：左側選單、上方一排工具、選了工具顯示它的新功能和教學、右邊最近作品和品牌產品。
   工具清單來自 shared/nav.js 的 RABY_APPS 寫法（這裡另外抄一份，首頁不載 nav.js）；
   自家產品清單在 shared/products.js；使用者自己加的連結存在 localStorage「raby-home-links」。 */
(function(){
const $=s=>document.querySelector(s);
const h=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
const svg=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
/* 自己畫的工具圖示 */
const ICON={
  ps:svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/>'),
  lr:svg('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M5 8h14M5 16h14" opacity=".55"/><circle cx="12" cy="12" r="3" fill="#fff"/>'),
  ai:svg('<path d="M4 20c4-1 6-5 8-9s5-7 8-7"/><circle cx="4" cy="20" r="1.6" fill="#fff"/><circle cx="20" cy="4" r="1.6" fill="#fff"/><path d="M12 11l-4-4M12 11l4 4"/>'),
  pr:svg('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>'),
  ae:svg('<path d="M5 19L12 5l7 14"/><path d="M8 13h8"/><circle cx="19" cy="6" r="1.5" fill="#fff"/>'),
  pdf:svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>')
};
/* 自家產品的圖示（自己畫的，跟上面工具同一種線條風格） */
/* 方塊上的字（大小寫混排的兩個字，自家名稱） */
const LM={ps:'Ps',lr:'Lr',ai:'Ai',pr:'Pr',ae:'Ae',pdf:'Pdf',kol:'Kol',brandos:'Os',voice:'Vo',font:'Ty',site:'Wb'};
const PICON={
  kol:svg('<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/><path d="M18.5 4.5c1 .9 1.5 2 1.5 3.2s-.5 2.3-1.5 3.2" opacity=".7"/>'),
  brandos:svg('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="3.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="3.5"/><path d="M17 13.5l3.5 3.5-3.5 3.5-3.5-3.5z"/>'),
  voice:svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7"/>'),
  font:svg('<path d="M5 20L11 4h2l6 16"/><path d="M7.6 14h8.8"/><path d="M3 20h4M17 20h4" opacity=".7"/>'),
  site:svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 8.5h18"/><circle cx="6" cy="6.3" r=".6" fill="#fff"/><circle cx="8.2" cy="6.3" r=".6" fill="#fff"/><path d="M7 12.5h6M7 16h10" opacity=".7"/>')
};
const RAIL=[['home','首頁','<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>'],['tools','全部工具','<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'],['works','我的作品','<path d="M4 6h6l2 2h8v11H4z"/>'],['prods','品牌產品','<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>'],['move','搬家','<path d="M4 8h12l-3-3M20 16H8l3 3"/>']];
/* 每個工具的介紹：新功能（最新的放前面）、怎麼開始、快捷鍵 */
const T={
  ps:{name:'修圖與廣告圖',desc:'做貼文、限動、橫幅，修照片、去背，也能開 PSD。',c:'#ff4d8d',
    news:[['新','多色漸層','漸層可以放很多顏色：日落、金屬金、彩虹等預設，色條上點一下加顏色，還有角度、菱形兩種形狀'],['新','圖樣','圓點、條紋、格線等圖樣填滿，也能自己定義圖樣、當圖層樣式疊上去'],['新','智慧型物件','做樣品圖：先扭曲貼好，之後「替換內容」換照片就好，扭曲也不會越來越糊'],['新','格線＋參考線版面',"Ctrl+' 開格線會自動靠齊；一次建立 12 欄、留白的參考線"],['新','圖層構圖','一份檔案存好幾個版本（A／B 方案、中英文版），點一下切換、一次全部匯出'],['新','框裡的物件','用選取框大概框住，自動只選出框裡的那個東西'],['新','配合顏色','合成時把人物、商品的色調調成跟背景照片一致'],['新','內容感知縮放','把照片拉寬或變窄時先動背景，人和商品不變形，可一鍵撐滿畫布'],['新','一次調好光線顏色','曝光、白平衡、亮部陰影、清晰度、去霧、自然飽和度在同一個面板（Ctrl+Shift+A）'],['新','顏色查詢（LUT）','調整圖層可以套 .cube 色彩檔，可調強度，跟 LR、PR 共用 LUT'],['新','修補','圈起來後拖到乾淨的地方，用那裡的紋理修掉痘痘、電線，明暗自動接上'],['新','調整邊緣（頭髮）','選取主體後按調整邊緣，頭髮、毛邊算成半透明，還能淨化邊緣的背景色，輸出成新圖層'],['新','換天空','一鍵把天空換成藍天白雲、夕陽等 6 種內建天空或自己的照片，前景自動帶一點天空的顏色'],['新','選取天空','一鍵選出天空（樹枝縫隙也算），換天空、只調天空都方便；照顏色判斷，不是 AI'],['新','操控彎曲','在圖上放釘子，拖一個釘子其他地方不動，彎手臂、改姿勢、彎商品'],['新','內容感知移動','圈起來的東西直接拖到別的位置，原本的地方自動補（不是 AI）'],['新','選取顏色','只調紅色、黃色、白色…裡的青洋紅黃黑，修膚色、天空最常用（調整圖層）'],['新','陰影／亮部','逆光、暗處拉亮，亮處拉回，顏色自然不偏橘（濾鏡→光線）'],['新','移除雜物更自然','圈起來的東西改成從附近找相像的紋理拼上，污點修復也一起變好，大照片也能用'],['新','動作與批次處理','把常做的步驟錄起來一鍵重播，也能一次處理很多張照片再匯出'],['新','拖曳顯示間距','移動圖層時顯示到旁邊圖層的距離，兩邊差不多會自動變等距'],['新','路徑面板','鋼筆畫的路徑會存起來，之後可以載入再改、變成選取範圍、描邊或填滿'],['新','混合範圍','依亮暗把圖層藏一部分：字只出現在暗的地方、去掉白底，邊界可以柔和'],['新','色彩範圍','點顏色或選亮部、暗部、膚色，做邊緣柔和的選取，修圖調色更自然'],['新','快速遮色片跟 Photoshop 一樣','Q：紅色＝不選，筆刷塗紅排除、橡皮擦擦掉選進來'],['新','文字變形','文字彎成圓弧、拱形、波浪、旗幟，字還能改（Logo、貼紙常用）'],['新','選取圖層形狀','Ctrl 點圖層縮圖＝選取那層的形狀（Shift 加、Alt 減）'],['新','縮放工具','按 Z 點一下放大、Alt 點縮小、左右拖曳連續縮放'],['新','智慧參考線','拖圖層時會靠齊其他圖層的邊和中心，出現粉紅線'],['新','Adobe 快捷鍵補齊','Q 快速遮色片、Shift+F6 羽化、Ctrl+Shift+D 重新選取、Shift+F5 填滿'],['新','自然修膚','濾鏡「自然修膚」只修斑點和膚色不均，毛孔和臉的光影都留著，不再像塑膠'],['新','背景柔光漸層','棚拍背景變乾淨多了「柔光漸層」：中間亮、四周微暗，有棚拍空氣感'],['新','指令可取消選取','select.none／select.all，打字或外部程式做完局部修補後可以清掉選取範圍'],['新','棚拍背景變乾淨','淺色棚拍的灰背景、上亮下暗、偏色，一鍵變成均勻的白（可選粉白、淺灰藍），地上影子留著，白衣服不會一起爆白。也能「選取棚拍背景」，反轉就是選人物。'],['新','加亮／銳利筆刷更自然','加亮不會再把暗部刷成一塊灰或偏紅、瞳孔保持全黑；銳利化只加強亮度細節，不會把暗部雜點放大。'],['新','磨皮（保留毛孔）','濾鏡「人像」裡的磨皮：去掉斑點和不均，毛孔紋理還在，只修膚色；可再改強度。'],['新','鋼筆去背','按 P 用鋼筆點出商品外形，Enter 變成選取範圍，黑底黑瓶也抓得準。'],['新','漸層升級','放射、前景到透明、不透明度，也能畫在遮罩上做倒影淡出；過渡更平滑。'],['修','加深加亮更自然','同一筆刷過不會一直變深，大筆刷不再出現一圈一圈的條紋。'],['新','大圖縮放更順','6000 像素、二十幾層的檔，縮放不再卡頓；調整圖層滑桿拖曳更即時。'],['新','圖層面板加 ＋遮罩／＋純色／樣式','按住 Ctrl 點＝加在下面；選取主體的邊緣更乾淨'],['新','一次匯出多種尺寸','先看每種尺寸重新排好的樣子，勾要的尺寸，可打包成 ZIP；文字圖層自動用字當名字'],['新','拖進照片＝打開照片','空白畫布直接放照片，畫布會變成照片原本的大小（不再縮成 1080 加白邊）。'],['新','大檔移動更順','拖曳圖層時，上面的調整圖層先用半解析度預覽，放開才算完整；大圖第一筆更快。'],['新','大圖不卡','8000 像素、20 幾層的大檔：放大縮小、筆刷、橡皮擦、仿製、移動都只重畫需要的地方；自動存檔不再讓畫面停住；照片保留原本解析度。'],['新','選取主體','屬性面板「選取主體」一鍵選出人或商品（照顏色和位置判斷，背景單純最準，不準的地方用快速選取補）。'],['新','模糊／銳利、指尖、加亮／加深筆刷','R、Shift+R、O；按住 Alt 互換模糊銳利、加亮加深，上方可換海綿（加減飽和）。'],['新','畫布旋轉翻轉、描邊、對齊分佈、匯出 PDF','整張轉 90°／180°、左右上下翻轉；選取範圍描邊；選 2 個以上圖層可對齊、平均分佈；匯出可選 PDF（印刷四色 CMYK）。'],['新','減少雜訊、中間值、鏡頭模糊','「加濾鏡」新增：夜拍顆粒變乾淨但邊緣不糊；鏡頭模糊做出圓形光斑的背景散景（先選背景範圍再加）。'],['新','濾鏡、液化、快速選取','右邊「加濾鏡」有模糊、銳利化、雜訊、扭曲等 13 種，之後還能改數值；Ctrl+Shift+X 液化修臉型身形；Shift+W 快速選取用刷的；新調整：自然飽和度、色彩平衡、相片濾鏡、色版混合器。'],['新','多邊形、星形、直線箭頭、扭曲透視','Shift+U 切換形狀工具；移動工具按住 Ctrl 拖角落＝扭曲，右邊「透視」做近大遠小。'],['新','修補工具、段落文字、改尺寸自動重排','J 污點修復、Shift+J 修復筆刷、S 仿製印章（Alt 點來源）；文字工具拖框＝自動換行；「改尺寸並重排」一鍵變限動、橫幅，四種尺寸匯出也會重新排版。'],['新','步驟記錄、尺標參考線、群組裡放群組','按「步驟」或 F9 看做過的每一步，點一下就回去；Ctrl+R 開尺標，從尺標拖出參考線，移動時會靠齊；群組可以再放進群組。'],['新','圖層多選、範本更好改','圖層面板 Ctrl 點加選、Shift 點連續選，可一起拖、Ctrl+G 群組、一起刪；新圖層會加在選取的那層上面；Alt 點眼睛只顯示這一層。範本背景已鎖定，字打長會自動縮小不跑版，點畫面會選到真的有畫到的東西。'],['新','直接在圖上打字','文字工具點一下就在畫面上打字，點兩下文字就能改；角落外面拖曳可旋轉；圖層有縮圖，點兩下名字直接改名。'],['新','文字從點的地方開始','文字工具點一下，字從那裡往右長，改字不會跑位。'],['新','Photoshop 的按鍵習慣','按住 Ctrl 暫時移動、Alt 拖曳複製圖層、Shift 點一下畫直線、Alt＋右鍵調筆刷、選取範圍 Shift 加 Alt 減。'],['新','開 PSD 檔','圖層、遮罩、群組、調整圖層都讀得進來，讀不到的會照實告訴你。'],['新','圖層樣式','外光暈、內陰影、斜角浮雕、漸層疊加。'],['','放大不糊','畫面依螢幕重新繪製，文字放大也清楚。'],['','一次匯出多種尺寸','正方、直式、限動、橫幅一次給你。']],
    steps:[['開圖或選範本','把照片拖進畫面，或從範本開始。'],['加字、加形狀','左邊工具列選文字或形狀，在畫面上拖一下。'],['匯出','右上角「匯出」，選尺寸和格式。']],
    keys:[['V','移動'],['T','文字'],['Ctrl+Z','復原'],['Ctrl+J','複製圖層'],['空白鍵','拖曳畫面']]},
  lr:{name:'照片調色',desc:'一批照片調成同一個風格，像專業修圖師的調法。',c:'#31a8ff',
    news:[['新','印刷預覽','Shift+S 看照片印出來大概的樣子，或標出印不出來的顏色'],['新','印樣','多張照片排成一頁匯出 PDF，給客戶挑片或印出來對稿'],['新','參數曲線','曲線下面用亮部、亮色調、暗色調、陰影四條滑桿調，不用拉點'],['新','顏色標籤＋關鍵字','6 到 9 鍵標顏色、幫照片加關鍵字並篩選；匯出 JPG 帶相機資訊、星等和關鍵字'],['新','顏色範圍遮罩','點一下藍天、衣服、草地，只調這個顏色的地方'],['新','配合曝光','多選幾張照片，一鍵調成跟目前這張一樣亮'],['新','快照','把目前的調整存成「客戶版」「黑白版」這種版本，點一下就切回來'],['新','格狀檢視與並排比較','G 看全部照片大縮圖挑片，選幾張按 N 並排比較哪張最好'],['新','鏡頭模糊','背景像大光圈散景，可選主體清楚、中間清楚或水平一帶清楚，還能加光斑'],['新','自動遮罩：主體、天空','局部調整多了「＋ 主體」「＋ 天空」，自動找範圍後可再用筆刷補或擦'],['新','合併全景','左右轉著拍的幾張照片，自動接成一張寬的全景，亮度補平、邊緣自動裁齊'],['新','拍攝資訊','直方圖下面顯示相機、鏡頭、光圈、快門、ISO；直方圖改成紅綠藍三色'],['新','合併 HDR','選幾張不同曝光的同一個場景，合成亮部暗部都有細節的一張，手持晃動自動對齊'],['新','去除雜物更自然','新的補法會從附近找相像的紋理拼上，不會有一圈印子'],['新','匯出設定','品質、輸出銳利化、浮水印、自訂檔名＋序號（匯出設定旁的「更多…」）'],['新','透視校正','往上拍的建築、室內，按「自動」把牆和柱子拉直，也可以手動調垂直／水平'],['新','步驟記錄','F9 或上方「步驟」：列出做過的每一步，點一下回到那一步'],['新','我的風格','把調好的一張存成自己的風格，其他照片點一下就套用，也能調強度'],['新','鏡頭校正','廣角拍歪的線（桶狀、枕狀）拉直，去掉邊緣紫邊綠邊'],['新','自動拉正','「拉正」旁按「自動」，找建築、地平線把歪掉的照片轉正'],['新','建立複本','Ctrl＋引號鍵 同一張照片多一份，彩色黑白各調一張'],['新','前後對照','按 Y 左右對照調整前後，拖中間的線比較'],['新','LUT 色彩檔','載入 .cube 色調檔套在照片上，可調強度（跟 PR 共用）'],['新','挑片：旗標、星等、篩選','P 留用、X 不要、0-5 星，底片條上方篩選；J 看過曝死黑'],['新','紋理、去除霧氣','「質感」多了紋理（負值皮膚變柔、正值細節更立體）和去除霧氣（畫面更通透）。'],['新','在照片上拖曳裁切','按 R 直接拖裁切框，可鎖比例或自由裁切；加遮罩後滑桿自動出現在眼前'],['新','批次修圖','底片條顯示調過的樣子；Ctrl／Shift 點可多選；「套用到全部」可選要套到哪幾張、哪些設定（白平衡、亮度、顏色…）；多張匯出打包成一個 ZIP。'],['新','匯出原尺寸','匯出改用原檔完整解析度（以前最大 4096，A7III 的 6000×4000 會被縮小）；去除雜物點很多個也不會越來越慢。'],['新','細節：銳利、減少雜訊','「細節」區：只銳利邊緣（皮膚、天空不會變粗）、減少雜訊、減少顏色雜訊，高 ISO 夜拍救得回來。'],['新','去除雜物','按 Q 再點照片上的灰塵、電線、痘痘，自動從旁邊找乾淨的地方補上；虛線圈可以拖去換來源。'],['新','局部調整（遮罩）','M 漸層（天空壓暗）、Shift+M 圓形（臉提亮）、K 筆刷（塗衣服、物件），每一塊有自己的曝光、色溫、飽和度。'],['新','白平衡吸管','點照片上應該是白或灰的地方，偏色一次校正；選風格也會保留一鍵變好看的結果。'],['新','放大看細節','按 Z 或點兩下照片放大，拖曳移動，Ctrl＋滾輪縮放。'],['新','大師風格 20 款','日系清新、電影感、底片、人像、風景、黑白，有縮圖預覽、可調強度。'],['新','曲線','拉一條線調明暗，也能只調紅、綠、藍。'],['新','顏色混合','8 個顏色各自調色相、飽和度、明亮度，可直接在照片上拖。'],['新','分區上色','暗部、中間調、亮部各自加顏色。'],['新','原色校正','把綠、藍原色推一推，做出日系薄荷藍。']],
    steps:[['放照片進來','一次可以放很多張。'],['選一個風格','點縮圖就套用，強度拉低一點更自然。'],['套用到全部、整批匯出','調好一張，其他張一鍵同步。']],
    keys:[['←／→','換照片'],['\\','看調色前'],['Ctrl+Z','復原']]},
  ai:{name:'向量圖示與 Logo',desc:'畫圖示、Logo、插圖，匯出 SVG，放大不失真。',c:'#ff9a3d',
    news:[['新','線條工具組','弧線、螺旋、矩形格線、放射網格，拖一下就畫出來（Shift+\\）'],['新','點滴筆刷','筆刷選「點滴」，同顏色塗過的地方自動合併成一塊形狀'],['新','不透明度遮色片','上面放白到黑的漸層或照片，下面的東西照明暗變透明'],['新','自由扭曲','拖四個角把形狀、文字扭成透視或任意四邊形'],['新','扭曲與變形','縮攏膨脹、粗糙、鋸齒、扭轉，做手繪感和花邊'],['新','簡化路徑','描圖、筆刷畫出來錨點太多時，一鍵減少錨點，形狀幾乎不變（右鍵或物件選單）'],['新','線條箭頭','線的起點、終點加箭頭、圓點、方塊，匯出 PDF 還是向量'],['新','即時上色（K）','線稿畫好後，用油漆桶點線圍起來的區塊就填色，線有小缺口可以設縫隙'],['新','文件色票（全域色）','品牌色存成色票，改一次顏色整份文件用到的地方一起換；也能一鍵收集文件用到的顏色'],['新','主要物件','選好幾個後再點其中一個，其他物件對齊它，間距也以它為準'],['新','轉角變圓','星形、多邊形、自己畫的路徑，尖角一鍵變圓；也可以只改一個錨點'],['新','匯出選取的物件','選很多個物件，每個各存一個檔，可同時出 1x 2x 3x，網頁和 App 切圖用'],['新','拖曳顯示間距','移動物件時顯示到旁邊物件的距離，兩邊差不多會自動變等距'],['新','花紋填色','選幾個物件做成花紋，其他形狀、文字就能用它填滿，可調大小角度'],['新','文字樣式','把標題、內文的字型大小顏色存成樣式，改一次所有用到的文字一起改'],['新','畫板工具','Shift+O：拖控制點改畫板大小、空白處拖框新增畫板、點一下切換'],['新','旋轉、鏡射、縮放工具','R／O／S：點一下設基準點、拖曳或 Alt 點打數字，可複製一份'],['新','彎曲文字和形狀','圓弧、拱形、波浪、旗幟…整組彎，彎完還能改錨點'],['新','重新上色','效果選單：把整組顏色換掉，或一起轉色相、調濃淡明暗'],['新','連接路徑、填色線條互換','Ctrl+J 把兩條線接起來或封閉，Shift+X 填色和線條顏色互換'],['新','幾千個物件也順','物件很多時點選、放開快了一倍多，圖層面板只畫看得到的列。'],['新','Logo 錨點變少、群組對齊','形狀運算、轉外框的錨點少很多好修；群組按置中會整組對齊畫板'],['新','名片印出來尺寸對了','名片、A4 用印刷解析度（300），匯出 PDF 是真的 9×5.5 公分；畫板可改「印刷解析度」。'],['新','新增畫板選尺寸','IG 貼文、限動、FB 廣告、YouTube 縮圖、名片…；複製後到新畫板按 Ctrl+V 會貼在畫面中間。'],['新','幾千個物件也順','5000 個物件的檔：拖曳、平移、縮放、框選都快一倍以上；自動存檔不再有 5MB 上限，大照片也存得住。'],['新','印刷用 PDF 可轉 CMYK','匯出 PDF 選印刷用時，可勾「轉成印刷四色」（簡單換算，顏色以印刷廠打樣為準）。'],['新','立體字加斜角、透視','「立體」面板多了斜角和透視滑桿，還有「斜角浮雕」「透視大標」兩種一鍵樣式。'],['新','立體字（3D 擠出）','效果選單「立體」：文字或形狀拉出厚度、轉角度，側面照光線深淺上色，正面還是可以編輯；選它再按一次可以重調。'],['新','出血、裁切線、印刷顏色檢查','匯出 PDF 可選出血 3mm／5mm＋裁切線；檢視選單「印刷顏色檢查」找出太鮮豔印不出來的顏色，一鍵換掉。選顏色時也會顯示 CMYK。'],['新','匯出印刷用 PDF','上方「匯出 PDF」：形狀是向量，可以多個畫板一次變多頁；文字、圖片、漸層會轉成 300dpi 圖片。'],['新','位移路徑、段落文字、寬度工具、符號、外觀','物件選單有位移路徑和符號庫；文字工具拖一個框＝自動換行的段落文字；Shift+W 寬度工具讓線條中間粗兩頭尖；外框可以用漸層、可以多加幾圈；拖畫板名字就能搬畫板；F9 步驟記錄、Ctrl+R 尺標參考線。'],['新','子圖層、群組列','圖層裡可以再加子圖層（或把圖層拖到另一個圖層上）；群組在圖層面板會變成可收合的一列；Ctrl 點加選；Alt 點眼睛只顯示這一層。'],['新','右鍵選單、線條轉成形狀','畫面上按右鍵有常用功能；文字轉成外框、線條轉成形狀（外框化筆畫）在「物件」選單和右鍵都找得到。'],['新','直接在畫板上打字','文字工具點一下就在畫面上打字，點兩下文字就能改；角落外面拖曳可旋轉；物件清單有縮圖。'],['新','匯出透明背景 PNG','匯出時勾「透明背景」，Logo 直接拿去疊。畫完形狀工具不會跳掉，形狀相減後圓還是圓的。'],['新','鋼筆的按鍵組合','拖曳中按 Alt 折角、空白鍵移位、Shift 對齊 45°；按住 Ctrl 拖錨點；點線段加錨點、點錨點刪除。'],['新','圖層和多個畫板','分圖層整理、一份檔案做 IG、限動、橫幅，各自匯出。'],['新','筆刷、橡皮擦、剪刀','尖頭、書法筆刷；擦掉、剪開形狀。'],['新','文字轉外框、沿路徑','字變成可以改的形狀，或沿著圓圈排。'],['新','影像描圖','手寫字、印章、照片一鍵變成可以改的向量。'],['新','剪裁遮色片','把照片裝進圓形、任何形狀。'],['新','形狀運算 6 種','聯集、減去上下層、交集、差集、分割。'],['新','混合與重複排列','兩個形狀補出漸變，排一圈、排格子、鏡像。'],['新','樣式庫','金色漸層、霓虹光、柔和陰影一鍵套用，也能存自己的。'],['','一句話畫圖','跟 AI 說你要什麼，它幫你畫成向量。']],
    steps:[['選形狀或鋼筆','左邊工具列。'],['調顏色和線條','右邊屬性面板。'],['匯出 SVG 或 PNG','右上角「匯出」。']],
    keys:[['V','選取'],['P','鋼筆'],['Ctrl+G','組合'],['Ctrl+Z','復原'],['Delete','刪除']]},
  pr:{name:'影片剪輯',desc:'把素材丟進來，剪成短影音，單眼大檔也順。',c:'#9b6bff',
    news:[['新','倒轉播放','片段可以倒著播（畫面和聲音），像倒帶'],['新','片段遮罩','橢圓、矩形遮罩，只露出畫面一塊，可以羽化、反轉，在畫面上直接拖'],['新','替換素材','片段換成別的影片或聲音，位置、特效、調色都留著'],['新','三向色輪','暗部、中間調、亮部各加一個顏色，加上電影感、底片褪色曲線'],['新','聲音效果（等化器）','人聲清楚、變亮、去低頻嗡聲、電話聲，也能自己調低中高音和壓縮'],['新','音樂自動配長度','配樂太長或太短，一鍵在拍點上接好，跟影片一起結束'],['新','多機位剪輯','兩台以上相機：播放時按 1、2、3 切換，自動剪好；之後選一段按 Ctrl+數字換台'],['新','剪輯工具','波紋修剪 B、滾動修剪 N、內滑 Y、外滑 U，跟專業剪輯軟體一樣修接點'],['新','用聲音對齊','另外收音的聲音、第二台相機，照聲音自動對齊（拍手、講話都可以）'],['新','綠幕去背升級','自動找背景色，可調範圍、邊緣柔和、去掉綠邊，還能看黑白遮罩'],['新','動態追蹤','把貼圖或文字放在影片裡的東西上，按追蹤就會自動跟著它移動'],['新','聲音降噪','冷氣、風扇、電流這種一直在的底噪可以壓低（輕／一般／強），預覽和匯出都有效'],['新','穩定畫面（防手震）','手持晃動的影片一鍵變穩，可選一般、很穩、像架腳架；畫面會稍微放大蓋住邊'],['新','自動置中','橫的影片放進直式畫面，自動跟著主體左右移動，不用一格一格拉位置'],['新','示波器','調色時看亮度波形、RGB 波形、向量圖、直方圖（調色工作區自動打開）'],['新','調整圖層','放在上面軌道，下面所有影片一起調色、套 LUT、加特效'],['新','聲音交叉淡化','兩段聲音慢慢交接不會咔一下，選片段按 Ctrl+Shift+D'],['新','自動切場景','已經剪好的影片，在換鏡頭的地方自動切成很多段（屬性面板時間段落）'],['新','變速曲線','蒙太奇、英雄時刻、子彈時間、閃進閃出：一段影片快慢變化，屬性面板時間段落選'],['新','貼圖','箭頭、圈起來、星星、NEW、SALE…一點就放到播放頭，可以換顏色，進場會彈出來'],['新','步驟記錄','F9 或上方「步驟」：列出做過的每一步，點一下回到那一步'],['新','J／K／L 倍速','L 連按 2、4、8 倍快轉，J 倒著放，按住 K 再按＝一格一格'],['新','音量統一','一鍵把每段聲音調到差不多大聲，音樂自動放在人聲下面'],['新','入點／出點','按 I、O 標一段，匯出 MP4、GIF 只匯出這段'],['新','音量線','Ctrl 點片段加音量點，上下拖讓聲音慢慢變大變小'],['新','文字模板＋字幕動畫','8 款字幕模板（綜藝、新聞、打字機…）點一下套用，進場出場會動'],['新','LUT 色彩檔','S-Log 轉一般色彩、電影色調：調色區載入 .cube，可套到全部影片'],['新','一鍵拉到影片結尾','Logo、字幕、背景音樂點「長度拉到影片結尾」就跟主影片一樣長，音樂自動淡出'],['新','關鍵影格動畫、定格、標記','播放頭移到不同時間改縮放位置就會自己動；Shift+F 定格、M 加標記'],['新','改屬性不重畫時間軸','改位置、大小、顏色時不再整條時間軸重畫，幾百段也順。'],['新','音樂遇到人聲自動變小','點音樂片段勾「遇到人聲自動變小」；點空隙按 Delete 補上；Q／W 剪掉自動靠攏'],['新','字幕連打、片段調色','字幕按 Enter 直接接下一句；調色多了色溫、色調、亮部、陰影，可複製貼上或套用到全部'],['新','Logo 放上層照原本大小','把圖片拖到影片 2 以上的軌道，照圖片原本大小放，不會蓋滿整個畫面；素材放下時會靠齊播放頭和其他片段頭尾。'],['新','長專案不當機','幾百段 4K 片段的專案：以前會讓分頁當掉，現在只開播放頭附近的片段；拖曳、縮放時間軸、改設定快 3-5 倍，停著不動不再一直吃電腦。'],['新','巢狀可以剪短、切開','巢狀片段拉兩端剪掉頭尾，播放頭停在中間按「分割」切成兩段，跟一般片段一樣。'],['新','巢狀片段','選一段按「包成巢狀」，幾層一起變成一段：整組移動、縮小成圓形子母畫面；點兩下打開來改裡面。'],['新','Alt 拖曳複製片段','跟 Premiere 一樣，原本的留在原地；Alt＋滾輪縮放時間軸。'],['新','工作區','剪接、調色、聲音、字幕、直式，一鍵換版面。'],['新','混音台','每條軌道有音量推桿和音量表。'],['新','轉場和特效一大批','故障、光暈、旋轉、推拉，也能當單一片段的進場出場。'],['','多軌疊圖','最多 20 條影片軌，圓形子母畫面、LOGO 疊在最上面。'],['','預覽小檔','4K、高位元率影片自動做小檔，播放不卡。']],
    steps:[['把影片、音樂拖進素材區','單眼的 4K 檔也可以。'],['拖到時間軸','一段一軌疊上去也行。'],['加轉場、字幕，匯出','右上角「匯出」，MP4 或 GIF。']],
    keys:[['空白鍵','播放／暫停'],['Ctrl+K','切割'],['J／K／L','倒退／暫停／播放'],['Delete','刪除片段'],['Ctrl+Z','復原']]},
  ae:{name:'動態圖像',desc:'做片頭、人名條、促銷動畫。',c:'#d291ff',
    news:[['新','調整圖層','模糊、暗角、黑白、調色一次套在下面所有圖層，可以淡入淡出、加遮罩'],['新','多邊形和星形','形狀多了多邊形、星形，角數、內圈、圓角都能調，內圈可以做動畫'],['新','運動路徑','畫面上看到移動路徑，拖方塊改位置；可變平滑曲線、沿路徑轉向'],['新','圖層效果','投影、外光暈、霓虹光、調色，加上色彩增值、濾色等混合模式'],['新','影片變速、倒著播、定格','還能指定第幾秒對到素材第幾秒，做慢動作和倒帶'],['新','表達式','用公式讓位置、旋轉、大小自己動，例如 wiggle 晃動、一直轉、循環關鍵影格'],['新','路徑文字','文字沿著弧線、圓圈、波浪排，還可以讓字沿著路徑跑'],['新','影片和音樂圖層','可以放影片、音樂進來，文字動畫疊在影片上，匯出 MP4 有聲音、每一格都對準'],['新','遮罩形狀動畫','拖黃色方塊改遮罩形狀，在不同時間記格子，形狀會慢慢變過去'],['新','圖層遮罩','直接在圖層上畫矩形、橢圓或鋼筆形狀，可羽化、反轉，還有擦出來的動畫'],['新','鏡頭（2.5D）','加一個鏡頭，圖層有前後遠近：推近、平移時前景背景動得不一樣，還能做景深模糊'],['新','3D 翻轉','每個圖層可以上下、左右翻轉（有透視），也能做關鍵影格；進場多了 3D 翻牌'],['新','速度曲線','關鍵影格的快慢自己拉曲線：強烈慢進慢出、衝過頭再回來…'],['新','逐字動畫','文字一個字一個字浮上來、彈出、從模糊變清楚，還有逐字波浪'],['新','抖動／鏡頭震動','圖層手持感、鏡頭震動、慢慢漂，也能整個畫面一起震'],['新','線條描繪動畫','形狀可以只留外框線，一鍵做「線從頭畫出來」，畫圈、畫底線都行'],['新','步驟記錄','F9 或上方「步驟」：列出做過的每一步，點一下回到那一步'],['新','軌道遮罩','用上面那層的字或形狀當窗口：字裡面放照片、挖洞、用亮度遮'],['新','動態模糊','圖層動起來有拖影，像專業動畫：屬性面板勾「動態模糊」'],['新','父子圖層','讓文字跟著形狀一起動：屬性面板「跟著」選一個圖層'],['新','照片輪播一鍵排好','照片放進來自動填滿畫面；一次選多張會接著排成輪播'],['新','文字字型、字距動畫','文字可選字型、斜體；「字距」可以按碼表做動畫（字慢慢收攏）。J／K 跳到上一個／下一個關鍵影格。'],['新','圖片換成單色','深色 Logo 放深色背景時，一鍵換成白色或品牌色。'],['新','打色碼選顏色','品牌色票所有工具共用。'],['','粒子和重複排列','下雪、彩帶、一排排重複的圖形。'],['','現成動畫','進場、出場、循環動畫用選的。']],
    steps:[['加文字或圖片','左邊「加入」。'],['選一個動畫','右邊動畫清單點一下。'],['匯出影片','MP4、WebM 或 GIF。']],
    keys:[['空白鍵','播放'],['←／→','前後一格'],['[ ／ ]','圖層從這裡開始／結束'],['Ctrl+Z','復原']]},
  pdf:{name:'PDF 整理',desc:'改別人的字、簽名、蓋章、填表單、比對兩版。',c:'#2fbf8f',
    news:[['新','拆分','每幾頁一份、照頁碼範圍、照書籤每章一份或照檔案大小拆，打包成 ZIP'],['新','印前檢查','送印前一鍵檢查圖片解析度、RGB 顏色、字型內嵌、出血、特別色'],['新','標註圖形','在頁面畫矩形、圓圈、箭頭並寫留言，Acrobat 留言清單看得到'],['新','測量','量圖上的距離、周長、面積，可設比例尺（例如 1:100），結果變成 PDF 註解'],['新','塗黑常見個資','一次找出電話、Email、身分證、信用卡號，確認後全部塗黑'],['新','附件','把 Excel、原始設計檔夾帶在 PDF 裡，原檔附件也會保留'],['新','流水號','每一頁加不重複的編號（前綴＋補零），合併多個檔案也會連號'],['新','文件資訊、移除隱藏資訊','設定標題作者；傳給客戶前一鍵拿掉中繼資料、附件、程式動作和內部留言'],['新','書籤','原本 PDF 的書籤會照新頁序留下來，也能在任何一頁自己加書籤'],['新','掃描優化','手機拍的文件自動拉正紙張、拉直、去陰影變白，可選灰階或黑白'],['新','移動、刪除、換掉原本的圖片','編輯畫面的「圖片」模式：拖曳移動、拖角落縮放、Delete 刪除或換成新圖片，原圖畫質不變'],['新','插入檔案、取代頁面','另一份 PDF 或圖片的頁，可以插在指定位置，或直接取代勾選的頁'],['新','取出 PDF 裡的圖片','客戶給的 PDF 裡的照片，用原始畫質一次拿出來（轉成圖片視窗裡）'],['新','頁面大小','大小不一的頁面一鍵統一成 A4 等紙張，內容等比例置中'],['新','頁首頁尾','每頁上下角落加公司名稱、日期、檔名、第幾頁，中文也可以'],['新','裁切頁面','一鍵自動裁掉白邊，或自己輸入四邊公釐，匯出後頁面變小'],['新','轉成印刷四色','匯出時勾「印刷用」，字、色塊、照片、漸層換成 CMYK（簡單換算，以印刷廠打樣為準）'],['新','加連結','拖一個框做成可以點的網址、email 或跳到第幾頁；也能一鍵把頁面上的網址變成連結'],['新','步驟記錄','F9 或上方「步驟」：列出做過的每一步，點一下回到那一步'],['新','單選和下拉選單欄位','做表單時可以做一組只能選一個的選項，或下拉挑一個'],['新','做表單欄位','拖一個框做成可填的文字框、勾選框，匯出後任何 PDF 閱讀器都能填'],['新','合併自動做書籤、封面不編頁碼','還可以插入空白頁、頁碼放頁首'],['新','改字、簽名更順手','點兩下改字游標就在點的位置；新打的字跟旁邊同字型大小；簽名自動放到簽名欄的底線上'],['新','改字後檔案不再變大','改過字、簽名、加註解的頁面匯出時會壓縮；300 頁每頁都改字的檔，以前會變成原本的 5 倍大。'],['新','Office 裡的圖表也會轉','Word、Excel、PowerPoint 裡的長條圖、折線圖、圓餅圖等會照數字畫出來；Word 表格樣式的標題列、條紋也照原本。'],['新','Excel、PowerPoint 轉 PDF','.xlsx、.pptx 也能直接拖進來：表格的格線底色數字格式、簡報的版面配色圖片表格 SmartArt 都會轉（圖表會是灰框）。'],['新','Word 轉 PDF','把 .docx 拖進來就變成 PDF 頁面：字、表格、圖片、頁首頁尾、頁碼都會轉，字之後還能改。'],['新','掃描檔文字辨識','上方「文字辨識」：掃描的 PDF 或照片讀出字來，之後可以搜尋、複製、轉 Word（用你自己的 AI 金鑰）。'],['新','轉成 Word','上方「轉成 Word」：字可以直接改，圖片、色塊留在原本位置；表格會變成對齊的文字。'],['','加文字更順','打字到一半點別的地方，字會自動存好。'],['新','填表單','保留可填欄位，或壓平成不能改。'],['新','比對兩份 PDF','改了哪些字、圖片哪裡變了，一次標出來。'],['新','壓縮、加密碼、塗黑','塗黑是真的把字刪掉，不只蓋住。'],['','改原本的字','用原本的字型，位置對得剛好。'],['','簽名、蓋章','畫的、拍照去背、存起來下次用。']],
    steps:[['把 PDF 拖進來','有密碼的也能開。'],['點「編輯」','點字就能改，或加簽名、印章。'],['匯出','PDF 或轉成圖片。']],
    keys:[['E','改原本的字'],['T','加新的字'],['F','填表單'],['R','塗黑'],['Ctrl+Z','復原']]}
};
const APPS=(window.RABY_APPS||[['ps.html','PS','修圖與廣告圖','#ff4d8d'],['lr.html','LR','照片調色','#31a8ff'],['ai.html','AI','向量圖示與 Logo','#ff9a3d'],['pr.html','PR','影片剪輯','#9b6bff'],['ae.html','AE','動態圖像','#d291ff'],['pdf.html','PDF','PDF 整理','#2fbf8f']]).map(([href,tag,name,c])=>{const id=href.replace('.html','');return{id,href,tag,name,c,...(T[id]||{desc:name,news:[],steps:[],keys:[]}),name};});
const PRODS=(window.RABY_PRODUCTS||[]);
const mark=p=>p.mark||p.name.replace(/\s/g,'').slice(0,1);
const LINKS_KEY='raby-home-links';
const links=()=>{try{return JSON.parse(localStorage.getItem(LINKS_KEY)||'[]');}catch(e){return[];}};
const setLinks=a=>localStorage.setItem(LINKS_KEY,JSON.stringify(a));
let toastT=0;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2200);};
const H={sel:'feat',q:''};

/* ---- 左邊選單 ---- */
function buildRail(){const r=$('#rail');r.innerHTML='';for(const[id,label,d]of RAIL){const b=h('button');b.dataset.id=id;b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';b.append(h('span','',label));b.title=label;
  b.onclick=()=>{if(id==='move'){window.rabyBackup?rabyBackup.openUI():toast('搬家功能沒載入');return;}if(id==='home')select('feat');else if(id==='tools')select('all');else if(id==='works')select('works');else if(id==='prods')select('prods');};r.append(b);}}
function railOn(){const m={feat:'home',all:'tools',works:'works',prods:'prods'};document.querySelectorAll('#rail button').forEach(b=>b.classList.toggle('on',b.dataset.id===(m[H.sel]||(APPS.some(a=>a.id===H.sel)?'tools':''))));}

/* ---- 上方一排工具 ---- */
function buildStrip(){const s=$('#strip');s.innerHTML='';
  for(const a of APPS){const b=h('button','tile');b.style.setProperty('--c',a.c);b.dataset.id=a.id;b.title=a.name+'：點一下看介紹，點兩下直接開';const ic=h('span','ic lm');{const t=LM[a.id]||a.tag,bb=h('b','',t);if(t.length>2)bb.style.fontSize='19px';ic.append(bb);}b.append(ic,h('span','',a.tag));b.onclick=()=>select(a.id);b.ondblclick=()=>location.href=a.href;s.append(b);}
  if(PRODS.length){s.append(h('span','sep'));for(const p of PRODS){const b=h('button','tile'+(p.url?'':' soon'));b.style.setProperty('--c',p.color||'#666');b.title=p.name+(p.url?'':'（即將串接）');const ic=h('span','ic lm');const mk=h('b','',p.lm||LM[p.id]||mark(p));if((p.lm||LM[p.id]||mark(p)).length>2)mk.style.fontSize='17px';ic.append(mk);ic.style.color='#fff';if(!p.url)ic.append(h('i','soonDot',''));b.append(ic,h('span','',p.name));b.onclick=()=>openProd(p);s.append(b);}}}
function stripOn(){document.querySelectorAll('#strip .tile').forEach(b=>b.classList.toggle('on',b.dataset.id===H.sel));}

/* ---- 分類標籤 ---- */
function buildChips(){const c=$('#chips');c.innerHTML='';const add=(id,label)=>{const b=h('button','',label);b.dataset.id=id;b.onclick=()=>select(id);c.append(b);};add('feat','精選');for(const a of APPS)add(a.id,a.name.startsWith(a.tag)?a.name:a.tag+' '+a.name);}
function chipsOn(){document.querySelectorAll('#chips button').forEach(b=>b.classList.toggle('on',b.dataset.id===H.sel));}

function select(id){H.sel=id;H.q='';$('#q').value='';render();}
function panel(title,extra){const p=h('section','panel');const t=h('h3','',title);if(extra)t.append(extra);p.append(t);return p;}
function newsCards(a,list){const g=h('div','cards');for(const[tag,t,d]of list){const c=h('a','card');c.href=a.href;c.style.setProperty('--c',a.c);if(tag)c.append(h('span','tag',tag+'功能'));c.append(h('b','',t),h('span','',d));g.append(c);}return g;}

function toolView(a){const v=$('#view');v.style.setProperty('--c',a.c);
  const hero=h('section','panel hero');hero.style.setProperty('--c',a.c);const who=h('div','who');const ic=h('div','');ic.innerHTML=ICON[a.id]||'';ic.style.cssText='width:64px;height:64px;border-radius:16px;display:grid;place-items:center;background:'+a.c+';margin-bottom:12px';ic.firstChild&&(ic.firstChild.style.cssText='width:36px;height:36px');
  const open=h('a','open','開啟 '+a.tag);open.href=a.href;who.append(ic,h('h2','',a.name),h('p','',a.desc),open);
  const nw=h('div','');nw.append(h('h3','','最近加了什麼'),newsCards(a,a.news));hero.append(who,nw);v.append(hero);
  if(a.steps.length){const p=panel('怎麼開始（三步驟）');const g=h('div','steps');for(const[t,d]of a.steps){const c=h('div','card');c.style.setProperty('--c',a.c);c.append(h('b','',t),h('span','',d));g.append(c);}p.append(g);v.append(p);}
  if(a.keys.length){const p=panel('常用快捷鍵');const k=h('div','keys');for(const[key,d]of a.keys){const s=h('span');s.append(h('kbd','',key),document.createTextNode(d));k.append(s);}p.append(k);v.append(p);}}

function featView(){const v=$('#view');
  const p=panel('今天想做什麼？');const g=h('div','cards');
  const QS=[['ps','做一張社群貼文','選範本、換字換圖，一次匯出多種尺寸。'],['lr','照片調成日系或電影感','20 款大師風格，點一下就套用。'],['pr','把影片剪成短影音','拖進來、排一排，加轉場字幕。'],['pdf','改 PDF 上的字、簽名','用原本的字型，位置對得剛好。'],['ai','畫一個 Logo','形狀組合、打色碼，匯出 SVG。'],['ae','做片頭動畫','文字進場、粒子、匯出影片。']];
  for(const[id,t,d]of QS){const a=APPS.find(x=>x.id===id);if(!a)continue;const c=h('a','card');c.href=a.href;c.style.setProperty('--c',a.c);c.append(h('span','tag',a.tag),h('b','',t),h('span','',d));g.append(c);}p.append(g);v.append(p);
  const p2=panel('最近加了什麼');const all=[];for(const a of APPS)for(const n of a.news)if(n[0])all.push([a,n]);const g2=h('div','cards');for(const[a,[,t,d]]of all.slice(0,9)){const c=h('a','card');c.href=a.href;c.style.setProperty('--c',a.c);c.append(h('span','tag',a.tag),h('b','',t),h('span','',d));g2.append(c);}p2.append(g2);v.append(p2);}

function allView(){const v=$('#view');const p=panel('全部工具');const g=h('div','cards');for(const a of APPS){const c=h('a','card');c.href=a.href;c.style.setProperty('--c',a.c);c.append(h('span','tag',a.tag),h('b','',a.name),h('span','',a.desc));g.append(c);}p.append(g);v.append(p);
  if(PRODS.length){const p2=panel('品牌產品');p2.append(prodCards());v.append(p2);}}
function prodCards(){const g=h('div','cards');for(const pr of PRODS){const c=h('a','card');c.style.setProperty('--c',pr.color||'#888');c.href=pr.url||'#';c.onclick=e=>{if(!pr.url){e.preventDefault();toast(pr.name+' 即將串接');}};c.append(h('span','tag',pr.url?'開啟':'即將串接'),h('b','',pr.name),h('span','',pr.desc||''));g.append(c);}
  for(const l of links()){const c=h('a','card');c.href=l.url;c.target='_blank';c.rel='noopener';c.append(h('span','tag','我的連結'),h('b','',l.name),h('span','',l.url));g.append(c);}return g;}
function prodView(){const v=$('#view');const b=h('button','ghost','＋ 加連結');b.onclick=addLink;const p=panel('品牌產品',b);p.append(prodCards());v.append(p);}
function worksView(){const v=$('#view');const p=panel('我的作品（存在這台電腦的瀏覽器）');const g=h('div','recent');g.style.gridTemplateColumns='repeat(auto-fill,minmax(160px,1fr))';p.append(g);v.append(p);fillRecent(g,true);
  const n=h('p','empty','作品存在這台電腦的瀏覽器裡。換電腦或換網址前，請先按左邊「搬家」存成備份檔。');p.append(n);}

function searchView(q){const v=$('#view');q=q.toLowerCase();const hits=[];
  for(const a of APPS){const txt=[a.tag,a.name,a.desc,...a.news.map(n=>n[1]+n[2]),...a.steps.map(s=>s.join(''))].join(' ').toLowerCase();if(txt.includes(q)){hits.push([a,a.tag+' '+a.name,a.desc]);for(const n of a.news)if((n[1]+n[2]).toLowerCase().includes(q))hits.push([a,n[1],n[2]]);}}
  for(const p of PRODS)if((p.name+(p.desc||'')).toLowerCase().includes(q))hits.push([{href:p.url||'#',c:p.color,tag:'產品',_p:p},p.name,p.desc||'']);
  const p=panel(hits.length?'找到 '+hits.length+' 個結果':'找不到「'+q+'」，換個說法試試');const g=h('div','cards');
  for(const[a,t,d]of hits){const c=h('a','card');c.href=a.href;c.style.setProperty('--c',a.c);if(a._p&&!a._p.url)c.onclick=e=>{e.preventDefault();toast(a._p.name+' 即將串接');};c.append(h('span','tag',a.tag),h('b','',t),h('span','',d));g.append(c);}p.append(g);v.append(p);}

function render(){const v=$('#view');v.innerHTML='';v.style.removeProperty('--c');
  if(H.q)searchView(H.q);else if(H.sel==='feat')featView();else if(H.sel==='all')allView();else if(H.sel==='works')worksView();else if(H.sel==='prods')prodView();else{const a=APPS.find(x=>x.id===H.sel);a?toolView(a):featView();}
  railOn();stripOn();chipsOn();}

/* ---- 最近的作品：讀各工具的自動存檔 ---- */
const idbGet=(db,keys)=>new Promise(res=>{try{const r=indexedDB.open(db);r.onupgradeneeded=()=>{r.transaction.abort();};r.onerror=()=>res([]);r.onsuccess=()=>{const d=r.result;if(!d.objectStoreNames.contains('kv')){d.close();return res([]);}const t=d.transaction('kv'),st=t.objectStore('kv'),out=[];keys.forEach((k,i)=>{const g=st.get(k);g.onsuccess=()=>{out[i]=g.result;};});t.oncomplete=()=>{d.close();res(out);};t.onerror=()=>{d.close();res([]);};};}catch(e){res([]);}});
const ago=ts=>{if(!ts)return'';const m=Math.round((Date.now()-ts)/60000);if(m<1)return'剛剛';if(m<60)return m+' 分鐘前';const hh=Math.round(m/60);if(hh<24)return hh+' 小時前';return Math.round(hh/24)+' 天前';};
let urls=[];
async function recentItems(){const out=[];const ap=id=>APPS.find(a=>a.id===id);
  const [pr,lr,ae,pdf]=await idbGet('raby-auto',['pr','lr','ae','pdf']);
  const add=(id,v,sub,thumbKey)=>{const a=ap(id);if(!a||!v)return;out.push({a,ts:v.ts,sub,thumbKey});};
  if(lr)add('lr',lr,(lr.data&&lr.data.s?lr.data.s.length:0)+' 張照片',(lr.keys||[])[(lr.data&&lr.data.cur>0)?lr.data.cur:0]);
  if(pr){let n=0;try{const d=typeof pr.data==='string'?JSON.parse(pr.data):pr.data;n=(d.clips||[]).length;}catch(e){}add('pr',pr,n+' 個片段');}
  if(pdf)add('pdf',pdf,(pdf.data&&pdf.data.items?pdf.data.items.length:0)+' 頁');
  if(ae)add('ae',ae,(ae.data&&ae.data.layers?ae.data.layers.length:0)+' 個圖層');
  const [ps]=await idbGet('raby-ps',['auto']);if(ps&&ap('ps')){let n=0,thumb=null;try{const d=typeof ps==='string'?JSON.parse(ps):ps;n=d.layers.length;const im=d.layers.find(l=>l.src&&l.visible!==false);thumb=im&&im.src;if(thumb instanceof Blob){thumb=URL.createObjectURL(thumb);urls.push(thumb);}}catch(e){}out.push({a:ap('ps'),ts:0,sub:n+' 個圖層',thumbUrl:thumb});}
  {const [ai]=await idbGet('raby-auto',['ai']);let a=ai&&ai.data,ts=ai&&ai.ts||0;try{if(!a)a=localStorage.getItem('raby_ai_auto');if(a&&ap('ai')){const d=JSON.parse(a);const n=(d.objs||[]).length;if(n)out.push({a:ap('ai'),ts,sub:n+' 個圖形'});}}catch(e){}}
  out.sort((x,y)=>(y.ts||0)-(x.ts||0));
  /* LR 縮圖：存的原始照片 */
  const ks=out.filter(o=>o.thumbKey).map(o=>o.thumbKey);if(ks.length){const fs=await idbGet('raby-auto',ks);let i=0;for(const o of out)if(o.thumbKey){const f=fs[i++];if(f instanceof Blob&&/^image\//.test(f.type)){const u=URL.createObjectURL(f);urls.push(u);o.thumbUrl=u;}}}
  return out;}
async function fillRecent(box,big){const items=await recentItems();box.innerHTML='';
  if(!items.length){box.replaceWith(Object.assign(h('p','empty','還沒有作品。打開任何一個工具開始做，這裡會自動出現。'),{id:box.id}));return;}
  for(const it of items){const c=h('a','rc');c.href=it.a.href;c.style.setProperty('--c',it.a.c);c.title='打開 '+it.a.tag+'，按「接著上次沒做完的」';const th=h('div','th');if(it.thumbUrl)th.style.backgroundImage='url("'+it.thumbUrl+'")';else th.innerHTML=ICON[it.a.id]||'';if(big)th.style.height='110px';const t=h('div','t',it.a.tag+' '+it.a.name);t.append(h('small','',it.sub+(it.ts?' · '+ago(it.ts):'')));c.append(th,t);box.append(c);}}

/* ---- 右邊品牌產品 ---- */
function openProd(p){if(p.url)window.open(p.url,'_blank','noopener');else toast(p.name+' 即將串接');}
function buildProds(){const box=$('#prods');box.innerHTML='';
  for(const p of PRODS){const r=h('div','prod');r.style.setProperty('--c',p.color||'#666');{const ii=h('i','lm');ii.textContent=p.lm||LM[p.id]||mark(p);r.append(ii);}const t=h('div','');t.append(h('b','',p.name),h('small','',p.desc||''));r.append(t);if(!p.url)r.append(h('em','','即將串接'));r.onclick=()=>openProd(p);box.append(r);}
  links().forEach((l,i)=>{const r=h('div','prod');r.style.setProperty('--c','#3a3d4a');r.append(h('i','',l.name.slice(0,1)));const t=h('div','');t.append(h('b','',l.name),h('small','',l.url.replace(/^https?:\/\//,'').slice(0,28)));const x=h('button','x','✕');x.title='從清單拿掉';x.onclick=e=>{e.stopPropagation();const a=links();a.splice(i,1);setLinks(a);buildProds();if(H.sel==='prods'||H.sel==='all')render();toast('已拿掉');};r.append(t,x);r.onclick=()=>window.open(l.url,'_blank','noopener');box.append(r);});}
function addLink(){const d=$('#dLink');$('#lkName').value='';$('#lkUrl').value='';d.showModal();$('#lkName').focus();}
function bindLink(){$('#bAddLink').onclick=addLink;$('#lkCancel').onclick=()=>$('#dLink').close();
  $('#lkOk').onclick=()=>{const name=$('#lkName').value.trim();let url=$('#lkUrl').value.trim();if(!name||!url)return toast('名稱和網址都要填');if(!/^https?:\/\//i.test(url))url='https://'+url;try{new URL(url);}catch(e){return toast('網址看起來不對');}const a=links();a.push({name,url});setLinks(a);$('#dLink').close();buildProds();if(H.sel==='prods'||H.sel==='all')render();toast('已加入');};
  $('#lkUrl').onkeydown=e=>{if(e.key==='Enter')$('#lkOk').click();};}

/* ---- 打字操作：raby.run('home.select',{id}) 等 ---- */
window.rabyHome={select,addLink:(name,url)=>{const a=links();a.push({name,url});setLinks(a);buildProds();},links,apps:APPS,products:PRODS};

buildRail();buildStrip();buildChips();buildProds();bindLink();render();fillRecent($('#recent'));
$('#bMove').onclick=()=>window.rabyBackup?rabyBackup.openUI():toast('搬家功能沒載入');
$('#q').oninput=e=>{H.q=e.target.value.trim();render();};
$('#q').onkeydown=e=>{if(e.key==='Escape'){e.target.value='';H.q='';render();}if(e.key==='Enter'){const c=$('#view .card[href]');if(c&&c.getAttribute('href')!=='#')location.href=c.href;}};
document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement.tagName!=='INPUT'){e.preventDefault();$('#q').focus();}});
addEventListener('pagehide',()=>urls.forEach(u=>URL.revokeObjectURL(u)));
})();

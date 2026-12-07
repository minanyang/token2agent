// Traditional Chinese (Taiwan) → Simplified Chinese (mainland), for the generated /zh-cn/ edition.
// Used by scripts/zh-cn.mjs (lecture pages) and by the site config and UI strings at build time.
import * as OpenCC from 'opencc-js';

// twp: Taiwan phrases → mainland phrases, then characters. t: characters only, no vocabulary changes.
const withPhrases = OpenCC.Converter({ from: 'twp', to: 'cn' });
const charactersOnly = OpenCC.Converter({ from: 't', to: 'cn' });

// Fixed before conversion: OpenCC's Taiwan phrase table is wrong for these in an AI/engineering text, crosses a word
// boundary, or would rewrite a proper name. Each zh-TW form is swapped for a placeholder, so OpenCC cannot touch it,
// then becomes the mainland form given here. Longer entries come before the shorter ones they contain.
const fixed = [
	// Proper names keep their official wording.
	['人工智慧基本法', '人工智慧基本法'],
	['個人資料保護法', '个人资料保护法'],
	['全國法規資料庫', '全国法规资料库'],
	['數位發展部', '数位发展部'],
	['國家人工智慧戰略特別委員會', '国家人工智慧战略特别委员会'],
	// OpenCC's mapping means something else in this field.
	['向量', '向量'], // not 矢量 (physics)
	['指標', '指标'], // metric, not 指针 (pointer)
	['查詢', '查询'], // query, not 查找 (lookup)
	['序列', '序列'], // sequence, not 串行 (serial)
	['作業系統核心', '操作系统内核'],
	['核心', '核心'], // core, not 内核 (kernel)
	['程序性', '程序性'], // procedural memory, not 进程
	['進階', '进阶'], // not 高级
	['離線', '离线'], // not 脱机
	['過載', '过载'], // HTTP 529, not 重载 (overloading)
	['運算子', '算子'],
	['叢集分析', '聚类分析'],
	['外部儲存', '外部存储'],
	['持續整合', '持续集成'],
	['整合', '整合'], // integrate, not 集成, except in CI above
	['執行緒', '线程'],
	['執行', '执行'], // execute, not 运行
	['擷取網頁', '抓取网页'],
	['擷取', '提取'], // extract, not 截取 (cut)
	['暫存檔', '临时文件'],
	['存檔', '保存'], // not 存盘
	['複製', '复制'], // not 拷贝
	['逐字串流到畫面', '逐字流式输出到画面'],
	['能串流、', '支持流式输出、'],
	['串流給', '流式输出给'],
	['串流回應', '流式响应'],
	['串流', '流式'], // streaming
	['投影片', '幻灯片'], // not 投 + 影片 → 投视频
	['設定檔', '配置文件'],
	['通訊錄', '通讯录'], // not 通信录
	// 個資 (personal data), listed by context: a bare 個資 would also match 這個資料.
	['背誦個資', '背诵个人数据'],
	['居民個資', '居民个人数据'],
	['處理個資', '处理个人数据'],
	['傳輸個資', '传输个人数据'],
	['含個資', '含个人数据'],
	['宣告', '宣布'], // the model declares it is done; not 声明
	['說明與圖示', '说明与图示'], // diagrams, not icons
	['頁首頁尾', '页眉页脚'],
	['頁首', '页面顶部'], // the reading-mode switch at the top of the page
	['的啟用方式', '的启用方式'],
	['向量先正規化', '向量先归一化'], // normalization
	['初始化與正規化', '初始化与归一化'],
	['正規化', '正则化'], // the remaining uses are regularization
	// "介面" is 界面 for a UI but 接口 for an API.
	['統一呼叫介面', '统一调用接口'],
	['統一介面', '统一接口'],
	['相容介面', '兼容接口'],
	['很薄的介面', '很薄的接口'],
	['程式碼用的介面', '代码用的接口'],
	['工具介面', '工具接口'],
	['專用介面', '专用接口'],
	// OpenCC reads a phrase across a word boundary.
	['更多工具', '更多工具'], // not 更多任务具
	['進程式碼', '进代码'], // 寫進 + 程式碼, not 进程 + 式码
	['線上', '线上'], // also keeps 路線上 from becoming 路在线
];

// Taiwan terms OpenCC's phrase tables leave as they are, applied after conversion. Keep this list short and
// add to it only when a converted page reads wrong to a mainland reader.
const terms = [
	['程式', '程序'],
	['品质', '质量'],
	['逾时', '超时'],
	['预设', '默认'],
	['范本', '模板'],
	['回馈', '反馈'],
	['透过', '通过'],
	['回传', '返回'],
	['范例', '示例'],
	['依序', '依次'],
	['控管', '管控'],
	['纪录', '记录'],
	['实作', '实践'],
	['门槛', '阈值'],
	['管线', '流水线'],
	['串接前', '拼接前'], // joining strings
	['串接', '接入'], // connecting to an API
	['套件', '库'],
	['测试库', '测试套件'], // a test suite, not a library
	['平行', '并行'],
	['侦测', '检测'],
	['辨识', '识别'],
	['断词', '分词'],
	['量测', '测量'],
	['乱数', '随机数'],
	['终端机', '终端'],
	['笔电', '笔记本电脑'],
	['本机', '本地'],
	['帐', '账'],
	['个人化', '个性化'],
	['汇整', '汇总'],
];

/**
 * @param {string} text zh-TW text
 * @param {{ phrases?: boolean }} [options] phrases: false converts characters only (for the glossary, whose subject is
 *   the Taiwan wording itself)
 */
export const toSimplified = (text, { phrases = true } = {}) => {
	if (!phrases) return charactersOnly(text);
	const marked = fixed.reduce((s, [from], i) => s.replaceAll(from, `${i}`), text);
	const converted = terms.reduce((s, [from, to]) => s.replaceAll(from, to), withPhrases(marked));
	return converted.replace(/(\d+)/g, (_, i) => fixed[i][1]);
};

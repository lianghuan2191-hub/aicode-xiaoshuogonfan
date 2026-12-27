export const NAV_ITEMS = [
  {id:'write', number:'01', label:'开始写', desc:'选创作阶段，写清目标，再生成可编辑指令'},
  {id:'manuscript', number:'02', label:'正文稿件', desc:'保存、读取和导出章节正文'},
  {id:'review', number:'03', label:'分步审读', desc:'按结构、人物、连续性逐项检查'},
  {id:'milestone', number:'04', label:'阶段复盘', desc:'一次选 2–12 章，回看阶段问题'},
  {id:'revise', number:'05', label:'修改润色', desc:'润色、改写，或只让 AI 诊断'},
  {id:'audit', number:'06', label:'文本检查', desc:'本地查套话、标点和空情绪，不调用模型'},
  {id:'project', number:'07', label:'故事资料', desc:'书名、人物、大纲、世界规则'},
  {id:'canon', number:'08', label:'章节收口', desc:'把审读结论收成候选状态，不自动改正史'}
];

export const QUICK_STEPS = [
  {tab:'project', title:'先放故事资料', desc:'书名、主角、故事方向，填一项也能开始。'},
  {tab:'write', title:'生成创作指令', desc:'选阶段，写这次要解决的事；检查后再放入聊天。'},
  {tab:'manuscript', title:'保存章节正文', desc:'把模型返回的正文贴进来，手动保存成章节。'},
  {tab:'review', title:'分步审读', desc:'按顺序检查；保存本阶段报告后才解锁下一阶段。'},
  {tab:'canon', title:'章节收口', desc:'核对引用，保存候选；正史仍由你决定。'}
];

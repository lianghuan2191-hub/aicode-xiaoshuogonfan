'use strict';
(() => {
  const core = window.NovelWorkshop;
  const $ = id => document.getElementById(id);
  const fields = Object.keys(core.DEFAULT_PROFILE).filter(k => k !== 'version');
  let context, filePath, legacyFilePath, original = null, stored = {}, loaded = false, report = null, sealReport = null, sealFingerprint = '', dirty = false, manuscriptDirty = false, currentManuscript = null, reviewBuildSnapshot = null, reviewReportDirty = false, milestoneBuildSnapshot = null;
  const chapterCache = new Map();
  const status = (message, error = false) => { $('status').textContent = message; $('status').classList.toggle('error', error); };
  const readProfile = () => core.profile(Object.fromEntries(fields.map(k => {
    const input = $('p-' + k);
    return [k, input.type === 'checkbox' ? (input.checked ? 'approved' : 'planned') : input.value];
  })));
  const fillProfile = value => {
    const p = core.profile(value);
    fields.forEach(k => { const input = $('p-' + k); if (input.type === 'checkbox') input.checked = p[k] === 'approved'; else input.value = p[k]; });
    dirty = false;
  };
  const readText = async path => (await window.aicode.fs.read(path, {contextKey:context.contextKey})).content;
  const host = () => { if (!window.aicode) throw new Error('当前仅为浏览器预览；保存与聊天操作请在 AiCode 插件页使用。'); return window.aicode; };
  async function checkContext() {
    const ctx = await host().context();
    if (!context || ctx.contextKey !== context.contextKey || ctx.workspace !== context.workspace) throw new Error('工作区已变化，请关闭并重新打开工坊；未执行写入。');
    return ctx;
  }
  async function resolveProjectPath() {
    await checkContext();
    if (filePath === legacyFilePath) return legacyFilePath;
    const current = await host().fs.stat(filePath, {contextKey:context.contextKey});
    const legacy = current.exists ? null : await host().fs.stat(legacyFilePath, {contextKey:context.contextKey});
    filePath = core.selectProjectPath(filePath,legacyFilePath,current.exists,Boolean(legacy && legacy.exists));
    return filePath;
  }
  async function readProjectFromDisk() {
    filePath = await resolveProjectPath();
    const stat = await host().fs.stat(filePath, {contextKey:context.contextKey});
    const raw = stat.exists ? await readText(filePath) : null;
    return {raw, value:raw === null ? {} : JSON.parse(raw)};
  }
  async function writeProject(value, expectedRaw) {
    const latest = await readProjectFromDisk();
    if (latest.raw !== expectedRaw) throw new Error('资料已被其他页面或编辑器修改。请先导出资料备份，再重新读取；本次未覆盖。');
    const mergedValue = {...stored,...value,chapterLedger:value.chapterLedger || stored.chapterLedger || [],reviewLedger:value.reviewLedger || stored.reviewLedger || [],sealLedger:value.sealLedger || stored.sealLedger || []};
    const raw = JSON.stringify(mergedValue,null,2) + '\n';
    if (raw.length > 900000) throw new Error('项目资料超过安全写入上限，请先复制备份后整理历史章卡或候选复盘。');
    await host().fs.mkdir(filePath.slice(0,filePath.lastIndexOf('/')), {contextKey:context.contextKey});
    await host().fs.write(filePath,raw,{contextKey:context.contextKey});
    original = raw; stored = mergedValue; loaded = true;
    dirty = JSON.stringify(readProfile()) !== JSON.stringify(core.profile(mergedValue));
    renderChapters(); renderReviewProgress();
  }
  function chapterDirectory() { return filePath.slice(0,filePath.lastIndexOf('/') + 1) + 'chapters'; }
  async function refreshManuscripts() {
    await checkContext();
    chapterCache.clear();
    const dir = chapterDirectory();
    const stat = await host().fs.stat(dir,{contextKey:context.contextKey});
    if (!stat.exists) {renderChapters();return;}
    const listed = await host().fs.list(dir,{contextKey:context.contextKey});
    if (listed.entries.length >= 500) throw new Error('章节目录超过单次读取上限；请先整理章节文件数量。');
    const files = listed.entries.filter(item => !item.isDir && /^chapter-[a-f0-9]{8}\.md$/.test(item.name));
    for (const file of files) {
      const raw = await readText(dir + '/' + file.name);
      const match = raw.match(/^# (.+)\r?\n(?:\r?\n)?/);
      if (match) chapterCache.set(match[1],{chapter:match[1],body:raw.slice(match[0].length),raw,path:dir + '/' + file.name});
    }
    renderChapters();
  }
  async function loadManuscript(chapter) {
    const saved = chapterCache.get(chapter);
    if (!saved) throw new Error('请从章节列表选择一章');
    const latest = await readText(saved.path);
    if (latest !== saved.raw) throw new Error('文件在上次载入后已改变；请重新扫描章节目录，再读取该章。');
    currentManuscript = {...saved};
    $('chapter-title').value = saved.chapter;
    $('chapter-body').value = saved.body;
    manuscriptDirty = false;
    $('chapter-status').textContent = '已载入；尚未修改。';
    $('review-chapter').value = saved.chapter;
    renderReviewProgress();
  }
  async function saveManuscript() {
    const chapter = $('chapter-title').value.trim();
    const body = $('chapter-body').value;
    if (!chapter || !body.trim()) throw new Error('请填写章节标题和正文。');
    const path = chapterDirectory() + '/' + core.chapterFileName(chapter);
    const stat = await host().fs.stat(path,{contextKey:context.contextKey});
    const existing = stat.exists ? await readText(path) : null;
    if (existing !== null && !currentManuscript) throw new Error('目标路径已有文件且未载入；为避免覆盖不相关文件，已取消保存。');
    if (currentManuscript && currentManuscript.chapter === chapter && existing !== currentManuscript.raw) throw new Error('章节文件已被其他页面或编辑器修改；本次未覆盖，请重新载入再保存。');
    if (!currentManuscript && existing !== null) throw new Error('同一章名已有文件；请从章节列表载入后再编辑，避免覆盖。');
    if (currentManuscript && currentManuscript.chapter !== chapter) throw new Error('不能直接修改已载入章节的标题。请新建一章，再复制正文。');
    const raw = '# ' + chapter + '\n\n' + body;
    await host().fs.mkdir(path.slice(0,path.lastIndexOf('/')),{contextKey:context.contextKey});
    await host().fs.write(path,raw,{contextKey:context.contextKey});
    currentManuscript = {chapter,body,raw,path};
    manuscriptDirty = false;

    $('chapter-select').value = chapter;
    $('chapter-status').textContent = '已保存到 ' + path;
    await refreshManuscripts();
    $('chapter-select').value = chapter;
    $('review-chapter').value = chapter;
    renderReviewProgress();
  }
  async function selectedMilestoneChapters() {
    await checkContext();
    const selected = [...document.querySelectorAll('[data-milestone-chapter]:checked')].map(input => input.value);
    return Promise.all(selected.map(async chapter => {
      const manuscript = chapterCache.get(chapter);
      if (!manuscript) throw new Error('有章节已从当前扫描结果中消失，请重新扫描目录');
      if (await readText(manuscript.path) !== manuscript.raw) throw new Error('“' + chapter + '”已在外部修改，请重新扫描章节目录后再构建复盘。');
      return {chapter,text:manuscript.body};
    }));
  }
  function renderMilestoneChapters() {
    const root=$('milestone-chapters');
    if(!root) return;
    const selected=new Set([...root.querySelectorAll('[data-milestone-chapter]:checked')].map(input=>input.value));
    root.replaceChildren();
    const manuscripts=[...chapterCache.values()].sort((a,b)=>a.chapter.localeCompare(b.chapter,'zh-CN',{numeric:true,sensitivity:'base'}));
    for(const manuscript of manuscripts) {
      const label=document.createElement('label'); label.className='milestone-chapter';
      const checkbox=document.createElement('input'); checkbox.type='checkbox'; checkbox.value=manuscript.chapter; checkbox.dataset.milestoneChapter=''; checkbox.checked=selected.has(manuscript.chapter);
      const title=document.createElement('span'); title.textContent=manuscript.chapter + ' · ' + [...manuscript.body].length + ' 字';
      checkbox.addEventListener('change',()=>{milestoneBuildSnapshot=null;$('milestone-prompt').value='';$('milestone-report').value='';$('milestone-status').textContent='章节选择已变更；请重新构建指令。';});
      label.append(checkbox,title); root.append(label);
    }
    if(!manuscripts.length) {const p=document.createElement('p');p.className='muted';p.textContent='扫描到已保存章节后，可在此选择复盘范围。';root.append(p);}
    renderMilestoneHistory();
  }
  function renderMilestoneHistory() {
    const root=$('milestone-history');
    if(!root) return;
    root.replaceChildren();
    const ledger=Array.isArray(stored.batchReviewLedger)?stored.batchReviewLedger:[];
    for(const record of [...ledger].reverse().filter(item=>item && typeof item==='object')) {
      const article=document.createElement('article');
      const heading=document.createElement('strong'); heading.textContent=(Array.isArray(record.chapters)?record.chapters:[]).map(item=>item && typeof item.chapter==='string'?item.chapter:'').filter(Boolean).join('、') || '跨章复盘';
      const date=document.createElement('p'); date.className='muted'; date.textContent=new Date(record.savedAt).toLocaleString() + ' · ' + (core.batchReviewIsFresh(record,chapterCache)?'按最近扫描内容有效':'已变化或章节缺失，复盘过期');
      const report=document.createElement('details'); const summary=document.createElement('summary'); summary.textContent='查看已保存报告'; const content=document.createElement('p'); content.className='milestone-report'; content.textContent=typeof record.report==='string'?record.report:'';
      report.append(summary,content); article.append(heading,date,report); root.append(article);
    }
    if(!ledger.length) {const p=document.createElement('p');p.className='muted';p.textContent='尚无已保存的跨章节复盘。';root.append(p);}
  }
  function contractFromForm() {
    return {chapter:$('p-chapter').value.trim(),purpose:$('p-chapterPurpose').value,fixedEvents:$('p-chapterFixedEvents').value,sceneBeats:$('p-chapterBeats').value,ending:$('p-chapterEnding').value,keep:$('p-chapterKeep').value,avoid:$('p-chapterAvoid').value,status:$('p-chapterStatus').checked?'approved':'planned'};
  }
  function fillContract(contract) {
    const fields = {chapter:'chapter',purpose:'chapterPurpose',fixedEvents:'chapterFixedEvents',sceneBeats:'chapterBeats',ending:'chapterEnding',keep:'chapterKeep',avoid:'chapterAvoid'};
    for (const [key,field] of Object.entries(fields)) $('p-' + field).value = contract[key] || '';
    $('p-chapterStatus').checked = contract.status === 'approved';
    $('p-chapterSelect').value = contract.chapter;
    dirty = false;
  }
  function renderSeal(value) {
    const root = $('seal-result'); root.replaceChildren();
    const summary = document.createElement('p'); summary.textContent = value.disclaimer + ' 已验证引文：' + value.evidenceCount; root.append(summary);
  }
  function renderChapters() {
    const select = $('chapter-select');
    if (select) {
      const current = select.value;
      select.replaceChildren(new Option('选择已保存章节',''));
      for (const item of chapterCache.values()) select.append(new Option(item.chapter,item.chapter));
      select.value = current;
    }
    const reviewSelect = $('review-chapter');
    if (reviewSelect) {
      const current = reviewSelect.value;
      reviewSelect.replaceChildren(new Option('选择章节',''));
      for (const item of chapterCache.values()) reviewSelect.append(new Option(item.chapter,item.chapter));
      reviewSelect.value = current;
    }
    renderMilestoneChapters();
    const contractSelect = $('p-chapterSelect');
    if (contractSelect) {
      const current = contractSelect.value;
      contractSelect.replaceChildren(new Option('当前编辑卡 / 未保存',''));
      for (const item of stored.chapterLedger || []) contractSelect.append(new Option(item.chapter + ' · ' + (item.status === 'approved' ? '已确认' : '待确认'),item.chapter));
      contractSelect.value = current;
    }
  }
  function renderReviewProgress() {
    const root = $('review-progress');
    if (!root) return;
    root.replaceChildren();
    const chapter = $('review-chapter').value;
    const body = $('chapter-body').value;
    const entry = (stored.reviewLedger || []).find(item => item.chapter === chapter);
    const ledger = stored.reviewLedger || [];
    for (const stage of core.REVIEW_STAGES) {
      const ready = core.reviewReadiness(ledger,chapter,stage.id,body);
      const badge = document.createElement('span'); badge.className='stat';
      badge.textContent = stage.label + '：' + (entry && !ready.fresh ? '正文已变更，需重审' : ready.completed ? '已保存' : ready.ready ? '可审' : '等待前序');
      root.append(badge);
    }
    const selectedStage = $('review-stage').value;
    const stage = core.REVIEW_STAGES.find(item => item.id === selectedStage);
    const scope = $('review-scope').value.trim() || body;
    const readiness = chapter && body.trim() && stage ? core.reviewReadiness(ledger,chapter,stage.id,body,scope) : null;
    $('review-prerequisite').textContent = !chapter ? '先选择已保存章节。' : !body.trim() ? '所选章节内容为空。' : entry && !readiness.fresh ? '章节正文与上次审读基线不同，之前的审读报告已过期。' : readiness.ready ? '前置审读已完成，可构建本阶段指令。' : stage.dependsOn.length ? '需要先保存前置阶段：' + stage.dependsOn.map(id => core.REVIEW_STAGES.find(item=>item.id===id).label).join('、') : '首阶段可开始。';
    const report = readiness && readiness.reports[stage.id];
    const savedText = report && readiness.fresh ? report.text : '';
    if (!reviewReportDirty || $('review-report').value === savedText) $('review-report').value = savedText;
    $('review-save').disabled = !readiness || !readiness.ready;
  }
  async function loadProject() {
    const {raw, value} = await readProjectFromDisk();
    const p = core.profile(value);
    stored = value; original = raw; loaded = true; fillProfile(p);
    renderChapters();
    await refreshManuscripts();
    $('project-location').textContent = filePath;
    $('seal-result').replaceChildren();
    report = null; sealReport = null; sealFingerprint = ''; 
    status(raw === null ? '当前作品尚无资料文件。填写后可手动保存。' : '已读取当前作品资料，正文和指令不会自动保存。');
  }
  function showPrompt(args) {
    $('prompt').value = '';
    const result = core.compose(args);
    $('prompt').value = result.prompt;
    $('prompt-panel').hidden = false;
    $('prompt-panel').scrollIntoView({behavior:'smooth', block:'start'});
    status('指令已生成（' + result.characters + ' 字符），尚未发送给模型。');
  }
  function renderReport(value) {
    const root = $('audit-result'); root.replaceChildren();
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = value.disclaimer; root.append(p);
    const stats = document.createElement('div'); stats.className = 'stats';
    for (const [label, count] of [['正文字符',value.stats.characters],['汉字',value.stats.hanCharacters],['段落',value.stats.paragraphs],['候选问题',value.totalFindings]]) {
      const item = document.createElement('span'); item.className = 'stat'; item.textContent = label + ' ' + count; stats.append(item);
    }
    root.append(stats);
    const names = {template:'模板叙述',explanation:'解释腔',emotion:'概括情绪',precision:'精度核查',contrast:'转折骨架',dash:'破折号',quotes:'引号约定',cluster:'多线索共现','long-paragraph':'长段落'};
    for (const f of value.findings) {
      const el = document.createElement('article'); el.className = 'finding';
      const title = document.createElement('strong'); title.textContent = '第 ' + f.line + ' 行 · 第 ' + f.column + ' 列 / ' + names[f.rule] + (f.severity === 'constraint' ? '（作者约束）' : '（人工判断）');
      const quote = document.createElement('blockquote'); quote.textContent = f.excerpt;
      const advice = document.createElement('p'); advice.textContent = f.suggestion; el.append(title,quote,advice); root.append(el);
    }
    if (value.truncated) { const note = document.createElement('p'); note.textContent = '候选过多，仅展示前 200 项，请分章复查。'; root.append(note); }
    if (!value.totalFindings) { const note = document.createElement('p'); note.textContent = '未命中字面规则。仍需人工检查剧情、声口与连续性。'; root.append(note); }
    const h = document.createElement('h3'); h.textContent = '语义复核清单'; const ul = document.createElement('ul');
    value.semanticReview.forEach(s => {const li = document.createElement('li'); li.textContent = s; ul.append(li);}); root.append(h,ul);
  }
  const promptText = () => {
    const value = $('prompt').value;
    if (!value.trim()) throw new Error('请先生成指令');
    if (value.length > 30000) throw new Error('指令超过 30000 字符，请缩短后再交给聊天');
    return value;
  };
  const actions = {
    'compose-write': () => {
      const mode = $('mode').value;
      if (mode === 'chapterPlan' && !$('task').value.trim()) $('task').value = '本章固定事件：' + ($('p-chapterFixedEvents').value.trim() || '待补充') + '\n本章目的：' + ($('p-chapterPurpose').value.trim() || '待补充') + '\n根据素材拟定执行卡并标出待作者决定事项。';
      if (['review','seal','chapterClose'].includes(mode) && (!(stored.chapterLedger || []).some(item => item.chapter === $('p-chapter').value.trim() && item.status === 'approved'))) throw new Error('请先载入已确认的执行卡，再进行章节审读或复盘。');
      const status = ['review','seal','chapterClose'].includes(mode) ? 'approved' : ($('p-chapterStatus').checked ? 'approved' : 'planned');
      const sourceText = mode === 'seal' ? $('seal-source').value : $('source-write').value;
      return showPrompt({mode,task:$('task').value,text:sourceText,targetWords:Number($('target').value),profile:readProfile(),chapterContract:{...contractFromForm(),status}});
    },
    'compose-revise': () => showPrompt({mode:$('revise-mode').value, task:$('revision-task').value, text:$('source-revise').value, strength:$('strength').value, targetWords:Number($('target').value), profile:readProfile()}),
    audit: () => {report = core.audit({text:$('source-audit').value, profile:readProfile()}); renderReport(report); status('本地检查完成。原稿未修改，未调用模型。');},
    'use-revision': () => { $('source-audit').value = $('source-revise').value; status('已取入修订原文，点击检查即可。'); },
    'copy-report': async () => {if (!report) throw new Error('请先检查正文'); await host().clipboard.write(JSON.stringify(report,null,2)); status('已复制检查报告。');},
    'validate-seal': () => {
      const chapter = $('seal-chapter').value.trim();
      const sourceText = $('seal-source').value;
      const payload = $('seal-payload').value;
      const contract = (stored.chapterLedger || []).find(item => item.chapter === chapter);
      if (!contract || contract.status !== 'approved') throw new Error('请先载入并确认这章的执行卡，再核对其复盘候选。');
      sealReport = core.validateSeal({chapter,sourceText,payload});
      sealFingerprint = JSON.stringify({chapter,sourceText,payload});
      renderSeal(sealReport);
      status('复盘引文已逐字核对。这不代表事实解释已确认。');
    },
    'copy-seal': async () => {
      if (!sealReport) throw new Error('请先校验复盘引文');
      await host().clipboard.write(JSON.stringify(sealReport,null,2));
      status('已复制校验结果，未保存或合并正史。');
    },
    'save-seal': async () => {
      const current = JSON.stringify({chapter:$('seal-chapter').value.trim(),sourceText:$('seal-source').value,payload:$('seal-payload').value});
      if (!sealReport || current !== sealFingerprint) throw new Error('输入已变化或尚未核验，请重新校验后再保存。');
      await checkContext();
      const snapshot = await readProjectFromDisk();
      if (snapshot.raw !== original) throw new Error('故事资料已变化，请重新读取并再次核验复盘。');
      if (!(snapshot.value.chapterLedger || []).some(item => item.chapter === sealReport.chapter && item.status === 'approved')) throw new Error('该章执行卡已失效或未确认，请重新读取后再核验。');
      const ledger = Array.isArray(snapshot.value.sealLedger) ? snapshot.value.sealLedger : [];
      const entry = {...sealReport, savedAt:new Date().toISOString()};
      const nextLedger = [...ledger.filter(item => item.chapter !== entry.chapter),entry];
      if (nextLedger.length > 200) throw new Error('候选记录已达 200 章上限；请在复制备份后整理项目资料。');
      await writeProject({...snapshot.value,sealLedger:nextLedger},snapshot.raw);
      status('已保存为“引文校验候选”；没有把候选内容合并进正史。');
    },
    'copy-prompt': async () => {await host().clipboard.write(promptText()); status('已复制创作指令。');},
    'export-project': async () => {await host().clipboard.write(JSON.stringify({...stored,...readProfile()},null,2)); status('已复制资料 JSON，未写入文件。');},
    'save-contract': async () => {
      const contract = contractFromForm();
      const chapter = contract.chapter;
      const purpose = contract.purpose.trim();
      if (!chapter || !purpose) throw new Error('请填写章节名和本章目的后保存。');
      const current = core.profile({...readProfile(), chapterStatus:contract.status, chapter, chapterPurpose:purpose,
        chapterFixedEvents:contract.fixedEvents, chapterBeats:contract.sceneBeats,
        chapterEnding:contract.ending, chapterKeep:contract.keep, chapterAvoid:contract.avoid});
      const snapshot = await readProjectFromDisk();
      const existing = snapshot.value;
      const priorContract = (existing.chapterLedger || []).find(item=>item.chapter===chapter);
      if (priorContract && JSON.stringify(priorContract)!==JSON.stringify(contract) && !window.confirm('这会替换“' + chapter + '”已保存的执行卡，并将其状态回到待确认。继续吗？')) return;
      const approved = contract.status === 'approved';
      const ledger = Array.isArray(existing.chapterLedger) ? existing.chapterLedger.filter(item => item.chapter !== chapter) : [];
      const next = {...existing, ...current, chapterLedger:[...ledger,contract]};
      const updated = next;
      await writeProject(updated, snapshot.raw);
      fillContract(contract);
      status(approved ? '执行卡已保存并标记为作者确认，可用于正文指令。' : '执行卡已保存为待确认，仍不能用于正文指令。');
    },
    'save-project': async () => {
      await checkContext();
      if (!loaded) throw new Error('资料尚未成功读取；请先解决读取错误，避免覆盖已有文件。');
      const p = readProfile();
      const latest = await readProjectFromDisk();
      if (latest.raw !== original) throw new Error('资料已被其他页面或编辑器修改。请先复制当前资料备份，再重新读取；本次未覆盖。');
      await writeProject({...stored,...p},latest.raw);
      status('故事资料已保存到当前工作区。' + (dirty ? '保存过程中表单有变化，请再次保存最新内容。' : ''));
    },
    'reload-project': async () => {if (dirty && !window.confirm('重新读取会放弃尚未保存的资料编辑，继续吗？')) return; await loadProject();},
    draft: async () => {
      const text = promptText(); await checkContext();
      const ctx = await host().context();
      await host().chat.setDraft(text, ctx.sessionId ? {sessionId:ctx.sessionId,append:true} : {append:true});
      status('已追加到当前聊天输入框，未发送。关闭工坊后确认内容再发送。');
    },
    'new-session': async () => {
      const text = promptText(); await checkContext();
      const created = await host().chat.createSession({title:('写作 · ' + (readProfile().title || '新故事')).slice(0,100),mode:'build'});
      await host().chat.openSession(created.session.id);
      await host().chat.setDraft(text,{sessionId:created.session.id});
      status('已新建写作会话并填入草稿，尚未发送。关闭工坊后即可开始。');
    },
    'chapter-new': () => { if(manuscriptDirty&&!window.confirm('丢弃未保存正文并新建章节吗？'))return; $('chapter-select').value=''; $('review-chapter').value=''; $('chapter-title').value=''; $('chapter-body').value=''; $('chapter-status').textContent='新建草稿；写入前不会修改磁盘。'; currentManuscript=null; manuscriptDirty=false; renderReviewProgress(); },
    'chapter-load': async () => { if (manuscriptDirty && !window.confirm('丢弃未保存正文并重新读取吗？')) return; await loadManuscript($('chapter-select').value); },
    'chapter-save': async () => { await saveManuscript(); },
    'chapter-export': async () => {
      if (!currentManuscript) throw new Error('请先读取或保存章节');
      await host().clipboard.write('# ' + currentManuscript.chapter + '\\n\\n' + $('chapter-body').value);
      $('chapter-status').textContent='Markdown 已复制到剪贴板。';
    },
    'review-build': () => {
      const chapter=$('review-chapter').value;
      const manuscript=chapterCache.get(chapter);
      if (!manuscript) throw new Error('请先载入稿件页的章节正文');
      if (manuscriptDirty && currentManuscript && currentManuscript.chapter===chapter) throw new Error('当前正文有未保存更改，请先保存稿件，再发起审读。');
      const stage=$('review-stage').value;
      const scope=$('review-scope').value.trim() || manuscript.body;
      const task=$('review-task').value.trim();
      const readiness=core.reviewReadiness(stored.reviewLedger||[],chapter,stage,manuscript.body,scope);
      if (!readiness.ready) throw new Error('先完成并保存该阶段的前置审读');
      const prompt=core.reviewStage({chapter,text:scope,stage,task,chapterContract:(stored.chapterLedger||[]).find(x=>x.chapter===chapter),project:readProfile(),previousReviews:Object.fromEntries(Object.entries(readiness.reports).map(([k,v])=>[k,v.text]))});
      reviewBuildSnapshot={chapter,stage,bodyHash:core.reviewHash(manuscript.body),scopeHash:core.reviewHash(scope),taskHash:core.reviewHash(task),promptHash:core.reviewHash(prompt.prompt)};
      $('review-prompt').value=prompt.prompt;
      reviewReportDirty=false;
      $('review-status').textContent='阶段指令已生成。请放入聊天获取审读报告，再粘贴并确认保存。';
    },
    'review-draft': async () => { const prompt=$('review-prompt').value;if(!prompt)throw new Error('先构建审读指令');await host().chat.setDraft(prompt,{append:false});status('审读指令已放入聊天输入框，尚未发送。'); },
    'review-copy': async () => { const prompt=$('review-prompt').value;if(!prompt)throw new Error('先构建审读指令');await host().clipboard.write(prompt);status('已复制审读指令。'); },
    'review-save': async () => {
      const chapter=$('review-chapter').value;const stage=$('review-stage').value;const manuscript=chapterCache.get(chapter);
      if(!manuscript)throw new Error('请先载入章节正文');
      const scope=$('review-scope').value.trim() || manuscript.body;
      const task=$('review-task').value.trim();
      if (!reviewBuildSnapshot || reviewBuildSnapshot.chapter!==chapter || reviewBuildSnapshot.stage!==stage || reviewBuildSnapshot.bodyHash!==core.reviewHash(manuscript.body) || reviewBuildSnapshot.scopeHash!==core.reviewHash(scope) || reviewBuildSnapshot.taskHash!==core.reviewHash(task) || reviewBuildSnapshot.promptHash!==core.reviewHash($('review-prompt').value)) throw new Error('章节、阶段、审读范围、关注点或指令已变化，请重新构建审读指令');
      const reviewLedger=core.saveReviewReport({reviewLedger:stored.reviewLedger||[],chapter,body:manuscript.body,scope,stage,report:$('review-report').value,taskHash:reviewBuildSnapshot.taskHash,promptHash:reviewBuildSnapshot.promptHash});
      const snapshot=await readProjectFromDisk();if(snapshot.raw!==original)throw new Error('作品资料已被其他页面修改，请重载后再保存审读记录。');
      await writeProject({...snapshot.value,reviewLedger},snapshot.raw); reviewReportDirty=false; renderReviewProgress();
      $('review-status').textContent='本阶段审读已保存。后续阶段按依赖解锁；章节正文变更会使本章审读记录过期。';
    },
    'milestone-build': async () => {
      const chapters=await selectedMilestoneChapters();
      const built=core.buildBatchReview({chapters,task:$('milestone-task').value});
      milestoneBuildSnapshot={snapshotHash:built.snapshotHash,promptHash:core.reviewHash(built.prompt),chapters:built.chapters,task:$('milestone-task').value};
      $('milestone-prompt').value=built.prompt;
      $('milestone-report').value='';
      $('milestone-status').textContent='已为 ' + built.chapterCount + ' 章构建复盘指令（' + built.characters + ' 字符）。请提交到聊天获取报告，审阅后再保存。';
    },
    'milestone-draft': async () => {if(!milestoneBuildSnapshot)throw new Error('请先构建跨章复盘指令');await host().chat.setDraft($('milestone-prompt').value,{append:false});status('跨章复盘指令已放入聊天输入框，尚未发送。');},
    'milestone-copy': async () => {if(!milestoneBuildSnapshot)throw new Error('请先构建跨章复盘指令');await host().clipboard.write($('milestone-prompt').value);status('跨章复盘指令已复制。');},
    'milestone-save': async () => {
      if(!milestoneBuildSnapshot)throw new Error('请先构建跨章复盘指令');
      const chapters=await selectedMilestoneChapters();
      const current=core.buildBatchReview({chapters,task:$('milestone-task').value});
      if(current.snapshotHash!==milestoneBuildSnapshot.snapshotHash || core.reviewHash($('milestone-prompt').value)!==milestoneBuildSnapshot.promptHash) throw new Error('章节选择、正文、关注点或复盘指令已变化，请重新构建后再保存');
      const ledger=core.saveBatchReview({ledger:stored.batchReviewLedger||[],chapters,task:$('milestone-task').value,report:$('milestone-report').value,expectedSnapshotHash:milestoneBuildSnapshot.snapshotHash,promptHash:milestoneBuildSnapshot.promptHash});
      const snapshot=await readProjectFromDisk();if(snapshot.raw!==original)throw new Error('作品资料已被其他页面修改，请重载后再保存复盘记录。');
      await writeProject({...snapshot.value,batchReviewLedger:ledger},snapshot.raw);
      milestoneBuildSnapshot=null;$('milestone-report').value='';renderMilestoneHistory();
      $('milestone-status').textContent='跨章节复盘已保存。正文不会修改；任一所选章节正文变化后，该记录会标为过期。';
    },
    'milestone-refresh': async () => {
      if(manuscriptDirty&&!window.confirm('重新扫描章节不会保存当前未保存正文，继续吗？'))return;
      milestoneBuildSnapshot=null;$('milestone-prompt').value='';$('milestone-report').value='';
      await refreshManuscripts();
      $('milestone-status').textContent='章节目录已重新扫描。';
    },
    'milestone-task-change': () => {milestoneBuildSnapshot=null;$('milestone-prompt').value='';$('milestone-report').value='';$('milestone-status').textContent='关注点已修改；请重新构建指令。';}
  };
  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    if (manuscriptDirty && button.dataset.tab !== 'manuscript' && !window.confirm('章节正文尚未保存，继续离开稿件页吗？')) return;
    document.querySelectorAll('[data-tab]').forEach(b => {const active = b === button; b.classList.toggle('active',active); b.setAttribute('aria-selected',String(active));});
    document.querySelectorAll('.panel[id^="panel-"]').forEach(p => p.hidden = p.id !== 'panel-' + button.dataset.tab);
    $('prompt-panel').hidden = ['project','canon','audit','manuscript','review','milestone'].includes(button.dataset.tab) || !$('prompt').value;
  }));
  core.REVIEW_STAGES.forEach(stage => $('review-stage').append(new Option(stage.label,stage.id)));
  $('chapter-select').addEventListener('change', async () => {
    if (manuscriptDirty && !window.confirm('切换章节会放弃未保存正文，继续吗？')) {renderChapters();return;}
    if ($('chapter-select').value) { try { await loadManuscript($('chapter-select').value); } catch(e) { status(e.message,true); } }
    else {currentManuscript=null;$('chapter-title').value='';$('chapter-body').value='';manuscriptDirty=false;renderReviewProgress();}
  });
  $('chapter-title').addEventListener('input', () => { manuscriptDirty = true; milestoneBuildSnapshot=null; $('milestone-prompt').value=''; $('milestone-report').value=''; });
  $('chapter-body').addEventListener('input', () => { manuscriptDirty = true; chapterCache.delete($('chapter-title').value.trim()); milestoneBuildSnapshot=null; $('milestone-prompt').value=''; $('milestone-report').value=''; renderMilestoneChapters(); renderReviewProgress(); });
  $('review-chapter').addEventListener('change', () => {
    const manuscript=chapterCache.get($('review-chapter').value);
    if (manuscript && (!currentManuscript || currentManuscript.chapter!==manuscript.chapter)) {
      if (manuscriptDirty && !window.confirm('切换稿件会放弃未保存的正文，继续吗？')) { $('review-chapter').value=currentManuscript?.chapter || ''; return; }
      currentManuscript={...manuscript}; $('chapter-select').value=manuscript.chapter; $('chapter-title').value=manuscript.chapter; $('chapter-body').value=manuscript.body; manuscriptDirty=false;
    }
    renderReviewProgress();
  });
  $('review-stage').addEventListener('change', () => renderReviewProgress());
  $('review-scope').addEventListener('input', () => { reviewBuildSnapshot=null; reviewReportDirty=false; $('review-prompt').value=''; $('review-report').value=''; renderReviewProgress(); });
  $('review-task').addEventListener('input', () => { reviewBuildSnapshot=null; reviewReportDirty=false; $('review-prompt').value=''; $('review-report').value=''; renderReviewProgress(); });
  $('review-report').addEventListener('input', () => { reviewReportDirty=true; });
  $('milestone-task').addEventListener('input',actions['milestone-task-change']);
  const contractFieldIds = ['p-chapter','p-chapterPurpose','p-chapterFixedEvents','p-chapterBeats','p-chapterEnding','p-chapterKeep','p-chapterAvoid'];
  contractFieldIds.forEach(id => $(id).addEventListener('input', () => {
    $('p-chapterStatus').checked = false;
    dirty = true;
  }));
  $('p-chapterStatus').addEventListener('change', () => {dirty = true;});
  ['seal-chapter','seal-source','seal-payload'].forEach(id => $(id).addEventListener('input', () => {
    sealReport = null; sealFingerprint = '';
  }));
  fields.filter(k => !k.startsWith('chapter') && k !== 'lastSeal').forEach(k => $('p-' + k).addEventListener('input', () => {dirty = true;}));
  $('p-chapterSelect').addEventListener('change', () => {
    if (dirty && !window.confirm('切换章节会放弃尚未保存的资料编辑，继续吗？')) {renderChapters(); return;}
    const selected = (stored.chapterLedger || []).find(item => item.chapter === $('p-chapterSelect').value);
    if (selected) {
      fillContract(selected);
      $('seal-chapter').value = selected.chapter;
      $('p-chapter').value = selected.chapter;
      $('p-chapterSelect').value = selected.chapter;
    } else { fillContract({}); $('p-chapterStatus').checked = false; }
  });
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', async () => {
    const buttons = [...document.querySelectorAll('[data-action]')]; buttons.forEach(b => b.disabled = true);
    try {await actions[button.dataset.action]();} catch (e) {status(e.message || String(e),true);} finally {buttons.forEach(b => b.disabled = false);}
  }));
  document.querySelectorAll('a[href]').forEach(a => a.addEventListener('click', async event => {
    event.preventDefault(); try {await host().ui.openUrl(a.href);} catch(e) {status(e.message,true);}
  }));
  window.addEventListener('beforeunload', e => {
    if (dirty || manuscriptDirty || ['source-write','source-revise','source-audit','task','revision-task','prompt','milestone-task','milestone-prompt','milestone-report'].some(id => $(id).value)) {e.preventDefault(); e.returnValue = '';}
  });
  fillProfile(core.DEFAULT_PROFILE);
  (async () => {
    try {
      context = await host().context();
      if (!context.workspace) throw new Error('当前没有工作区，请选择作品所在工作区后重新打开。');
      const paths = core.projectPaths(context.workspace);
      filePath = paths.current;
      legacyFilePath = paths.legacy;
      await loadProject();
    } catch (e) {status(e.message || String(e),true);}
  })();
})();

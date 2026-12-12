'use strict';
(() => {
  const core = window.NovelWorkshop;
  const $ = id => document.getElementById(id);
  const fields = Object.keys(core.DEFAULT_PROFILE).filter(k => k !== 'version');
  let context, filePath, legacyFilePath, original = null, stored = {}, loaded = false, report = null, sealReport = null, sealFingerprint = '', dirty = false;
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
    const raw = JSON.stringify(value,null,2) + '\n';
    if (raw.length > 900000) throw new Error('项目资料超过安全写入上限，请先复制备份后整理历史章卡或候选复盘。');
    await host().fs.mkdir(filePath.slice(0,filePath.lastIndexOf('/')), {contextKey:context.contextKey});
    await host().fs.write(filePath,raw,{contextKey:context.contextKey});
    original = raw; stored = value; loaded = true;
    dirty = JSON.stringify(readProfile()) !== JSON.stringify(core.profile(value));
    renderChapters();
  }
  function renderChapters() {
    const select = $('p-chapterSelect');
    if (!select) return;
    const selected = select.value;
    select.replaceChildren(new Option('当前编辑卡 / 未保存',''));
    for (const chapter of stored.chapterLedger || []) {
      const item = new Option(chapter.chapter + ' · ' + (chapter.status === 'approved' ? '已确认' : '待确认'),chapter.chapter);
      select.append(item);
    }
    select.value = selected;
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
  async function loadProject() {
    const {raw, value} = await readProjectFromDisk();
    const p = core.profile(value);
    stored = value; original = raw; loaded = true; fillProfile(p);
    $('project-location').textContent = filePath;
    renderChapters();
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
      if (['review','seal'].includes(mode) && (!(stored.chapterLedger || []).some(item => item.chapter === $('p-chapter').value.trim() && item.status === 'approved'))) throw new Error('请先载入已确认的执行卡，再进行章节审读或复盘。');
      const status = ['review','seal'].includes(mode) ? 'approved' : ($('p-chapterStatus').checked ? 'approved' : 'planned');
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
      if (existing.chapter && existing.chapter !== chapter && !window.confirm('当前编辑资料关联到“' + existing.chapter + '”。将按章节归档保存新执行卡，不会删除已存卡。继续吗？')) return;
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
    }
  };
  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(b => {const active = b === button; b.classList.toggle('active',active); b.setAttribute('aria-selected',String(active));});
    document.querySelectorAll('.panel[id^="panel-"]').forEach(p => p.hidden = p.id !== 'panel-' + button.dataset.tab);
    $('prompt-panel').hidden = ['project','canon','audit'].includes(button.dataset.tab) || !$('prompt').value;
  }));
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
    if (dirty || ['source-write','source-revise','source-audit','task','revision-task','prompt'].some(id => $(id).value)) {e.preventDefault(); e.returnValue = '';}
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

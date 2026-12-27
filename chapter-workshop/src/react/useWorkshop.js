import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

const core = window.NovelWorkshop;
const MAX_TEXT_BYTES = 500 * 1024;

const host = () => {
  if (!window.aicode) throw new Error('请在 AiCode 插件页内使用此工作台。');
  return window.aicode;
};

export default function useWorkshop() {
  const [context, setContext] = useState(null);
  const [projectPath, setProjectPath] = useState('');
  const [legacyPath, setLegacyPath] = useState('');
  const [project, setProject] = useState({});
  const [manuscripts, setManuscripts] = useState([]);
  const [current, setCurrent] = useState(null);
  const [title, setTitleState] = useState('');
  const [body, setBodyState] = useState('');
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('正在连接工作区…');
  const [loadRevision, setLoadRevision] = useState(0);
  const [projectRevision, setProjectRevision] = useState(0);

  const contextRef = useRef(null);
  const projectPathRef = useRef('');
  const legacyPathRef = useRef('');
  const projectRef = useRef({});
  const rawRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const loadGenerationRef = useRef(0);
  const editRevisionRef = useRef(0);
  const selectionRevisionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const dirtyRef = useRef(false);
  const currentRef = useRef(null);
  const titleRef = useRef('');
  const bodyRef = useRef('');
  const contractRef = useRef({chapter:'',purpose:'',fixedEvents:'',sceneBeats:'',ending:'',keep:'',avoid:'',status:'planned'});
  const contractDirtyRef = useRef(false);
  const contractRevisionRef = useRef(0);
  const projectDirtyRef = useRef(false);
  const projectRevisionRef = useRef(0);

  const checkContext = useCallback(async () => {
    const expected = contextRef.current;
    const actual = await host().context();
    if (!expected || actual.contextKey !== expected.contextKey || actual.workspace !== expected.workspace) {
      throw new Error('工作区已变化，请重新打开工坊。');
    }
    return actual;
  }, []);

  const statAt = useCallback((ctx, path) => host().fs.stat(path, {contextKey:ctx.contextKey}), []);

  const readAt = useCallback(async (ctx, path) => {
    const info = await statAt(ctx,path);
    if (!info.exists) throw new Error('文件不存在，无法读取。');
    if (Number.isFinite(info.size) && info.size > MAX_TEXT_BYTES) {
      const error = new Error('文件超过 500 KiB，暂时不能在工作台中读取。');
      error.code = 'FILE_TOO_LARGE';
      throw error;
    }
    const content = (await host().fs.read(path, {contextKey:ctx.contextKey})).content;
    if (core.utf8ByteLength(content) > MAX_TEXT_BYTES) {
      const error = new Error('文件超过 500 KiB，暂时不能在工作台中读取。');
      error.code = 'FILE_TOO_LARGE';
      throw error;
    }
    return content;
  }, [statAt]);

  const readText = useCallback(path => readAt(contextRef.current,path), [readAt]);

  const resolvePath = useCallback(async ctx => {
    await checkContext();
    const currentPath = projectPathRef.current;
    const legacyPathValue = legacyPathRef.current;
    if (!currentPath || !legacyPathValue) throw new Error('作品路径尚未准备好，请重新打开工坊。');
    if (currentPath === legacyPathValue) return currentPath;
    const currentInfo = await statAt(ctx,currentPath);
    const legacyInfo = currentInfo.exists ? null : await statAt(ctx,legacyPathValue);
    return core.selectProjectPath(currentPath,legacyPathValue,currentInfo.exists,Boolean(legacyInfo && legacyInfo.exists));
  }, [checkContext, statAt]);

  const readProject = useCallback(async () => {
    const ctx = await checkContext();
    const path = await resolvePath(ctx);
    const info = await statAt(ctx,path);
    const raw = info.exists ? await readAt(ctx,path) : null;
    return {path,raw,value:raw === null ? {} : JSON.parse(raw)};
  }, [checkContext, readAt, resolvePath, statAt]);

  const scanFor = useCallback(async (ctx, path) => {
    const dir = path.slice(0,path.lastIndexOf('/') + 1) + 'chapters';
    const info = await statAt(ctx,dir);
    if (!info.exists) return {items:[],skipped:[]};
    const listed = await host().fs.list(dir,{contextKey:ctx.contextKey});
    if (listed.entries.length >= 500) throw new Error('章节目录超过单次读取上限，请先整理章节文件。');
    const items = [];
    const skipped = [];
    for (const file of listed.entries.filter(item => !item.isDir && /^chapter-[a-f0-9]{8}\.md$/.test(item.name))) {
      const filePath = dir + '/' + file.name;
      let raw;
      try { raw = await readAt(ctx,filePath); }
      catch (readError) {
        if (readError.code === 'FILE_TOO_LARGE') { skipped.push(file.name); continue; }
        throw readError;
      }
      const match = raw.match(/^# (.+)\r?\n(?:\r?\n)?/);
      if (match) items.push({chapter:match[1],body:raw.slice(match[0].length),raw,path:filePath});
    }
    items.sort((a,b) => a.chapter.localeCompare(b.chapter,'zh-CN',{numeric:true,sensitivity:'base'}));
    return {items,skipped};
  }, [readAt, statAt]);

  const scanManuscripts = useCallback(async path => {
    const ctx = await checkContext();
    const result = await scanFor(ctx,path);
    setManuscripts(result.items);
    if (result.skipped.length) setStatus(`有 ${result.skipped.length} 个章节文件超过 500 KiB，未读取：${result.skipped.join('、')}`);
    return result.items;
  }, [checkContext, scanFor]);

  const load = useCallback(async () => {
    const generation = ++loadGenerationRef.current;
    await queueRef.current;
    try {
      const ctx = await host().context();
      if (!ctx.workspace) throw new Error('当前没有工作区，请选择作品所在工作区。');
      const paths = core.projectPaths(ctx.workspace);
      const currentInfo = await statAt(ctx,paths.current);
      const legacyInfo = currentInfo.exists ? null : await statAt(ctx,paths.legacy);
      const path = core.selectProjectPath(paths.current,paths.legacy,currentInfo.exists,Boolean(legacyInfo && legacyInfo.exists));
      const info = await statAt(ctx,path);
      const raw = info.exists ? await readAt(ctx,path) : null;
      const value = raw === null ? {} : JSON.parse(raw);
      const scanned = await scanFor(ctx,path);
      if (generation !== loadGenerationRef.current) return value;
      if ((dirtyRef.current || projectDirtyRef.current || contractDirtyRef.current) && !window.confirm('正文、故事资料或执行卡有未保存修改。重新读取会丢弃这些修改，继续吗？')) return projectRef.current;
      const currentContext = await host().context();
      if (currentContext.contextKey !== ctx.contextKey || currentContext.workspace !== ctx.workspace) throw new Error('工作区在读取期间发生变化，请重新打开工坊。');
      contextRef.current = ctx;
      projectPathRef.current = path;
      legacyPathRef.current = paths.legacy;
      projectRef.current = value;
      rawRef.current = raw;
      projectDirtyRef.current = false;
      projectRevisionRef.current++;
      setProjectRevision(projectRevisionRef.current);
      contractDirtyRef.current = false;
      dirtyRef.current = false;
      currentRef.current = null; titleRef.current = ''; bodyRef.current = '';
      setCurrent(null); setTitleState(''); setBodyState(''); setDirty(false);
      contractRevisionRef.current++;
      contractRef.current = (value.chapterLedger || []).find(item => item.chapter === value.chapter) || {
        chapter:value.chapter || '',purpose:value.chapterPurpose || '',fixedEvents:value.chapterFixedEvents || '',
        sceneBeats:value.chapterBeats || '',ending:value.chapterEnding || '',keep:value.chapterKeep || '',
        avoid:value.chapterAvoid || '',status:value.chapterStatus || 'planned'
      };
      setContext(ctx);
      setProjectPath(path);
      setLegacyPath(paths.legacy);
      setProject(value);
      setManuscripts(scanned.items);
      setReady(true);
      setLoadRevision(value => value + 1);
      setError('');
      setStatus(scanned.skipped.length ? `有 ${scanned.skipped.length} 个章节文件超过 500 KiB，未读取：${scanned.skipped.join('、')}` : raw === null ? '当前作品尚无资料文件，填写后可手动保存。' : '工作区已连接；所有写入均需你确认。');
      return value;
    } catch (loadError) {
      if (generation !== loadGenerationRef.current) throw loadError;
      const message = loadError.message || String(loadError);
      setError(message); setStatus(message);
      throw loadError;
    }
  }, [readAt, scanFor, statAt]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const writeProject = useCallback(update => {
    const projectRevision = projectRevisionRef.current;
    const run = queueRef.current.then(async () => {
      const ctx = await checkContext();
      const latest = await readProject();
      if (latest.raw !== rawRef.current) throw new Error('作品资料已被其他页面或编辑器修改。请重新读取后再保存。');
      const patch = typeof update === 'function' ? update(projectRef.current) : update;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('作品更新必须是对象或更新函数。');
      const merged = core.mergeProjectPatch(projectRef.current,patch);
      const raw = JSON.stringify(merged,null,2) + '\n';
      if (core.utf8ByteLength(raw) > MAX_TEXT_BYTES) throw new Error('作品资料超过 500 KiB 读取上限，请先复制 JSON 备份并整理历史记录。');
      const before = await statAt(ctx,latest.path);
      const beforeRaw = before.exists ? await readAt(ctx,latest.path) : null;
      if (beforeRaw !== rawRef.current) throw new Error('作品资料已被其他页面或编辑器修改。请重新读取后再保存。');
      await host().fs.mkdir(latest.path.slice(0,latest.path.lastIndexOf('/')),{contextKey:ctx.contextKey});
      await host().fs.write(latest.path,raw,{contextKey:ctx.contextKey});
      const verifiedRaw = await readAt(ctx,latest.path);
      if (verifiedRaw !== raw) throw new Error('保存结果校验失败，请重新读取作品资料后再操作。');
      projectRef.current = merged;
      rawRef.current = raw;
      projectPathRef.current = latest.path;
      if (projectRevision === projectRevisionRef.current) projectDirtyRef.current = false;
      const ledgerContract = (merged.chapterLedger || []).find(item => item.chapter === merged.chapter);
      if (ledgerContract) contractRef.current = ledgerContract;
      setProject(merged); setProjectPath(latest.path); setStatus('资料已安全保存。');
      return merged;
    });
    queueRef.current = run.catch(() => {});
    return run;
  }, [checkContext, readAt, readProject, statAt]);

  const saveContract = useCallback(async contract => {
    if (!contract.chapter.trim() || !contract.purpose.trim()) throw new Error('章节名和本章目的必填。');
    const revision = contractRevisionRef.current;
    const normalized = {...contract,chapter:contract.chapter.trim(),purpose:contract.purpose.trim()};
    const old = (projectRef.current.chapterLedger || []).find(item => item.chapter === normalized.chapter);
    if (old && JSON.stringify(old) !== JSON.stringify(normalized) && !window.confirm('这会替换该章执行卡并重置确认状态，继续吗？')) return false;
    await writeProject(current => {
      const ledger = [...(current.chapterLedger || []).filter(item => item.chapter !== normalized.chapter),normalized];
      return {
        chapter:normalized.chapter,
        chapterPurpose:normalized.purpose,
        chapterFixedEvents:normalized.fixedEvents,
        chapterBeats:normalized.sceneBeats,
        chapterEnding:normalized.ending,
        chapterKeep:normalized.keep,
        chapterAvoid:normalized.avoid,
        chapterStatus:normalized.status,
        chapterLedger:ledger
      };
    });
    if (revision === contractRevisionRef.current) {
      contractRef.current = normalized;
      contractDirtyRef.current = false;
    }
    return true;
  }, [writeProject]);

  const saveProject = useCallback(update => writeProject(update), [writeProject]);
  const selectChapter = useCallback(async chapter => {
    if (dirtyRef.current && !window.confirm('丢弃未保存正文并读取另一章吗？')) return;
    const revision = ++selectionRevisionRef.current;
    if (!chapter) {
      currentRef.current = null; titleRef.current = ''; bodyRef.current = ''; dirtyRef.current = false;
      setCurrent(null); setTitleState(''); setBodyState(''); setDirty(false); return;
    }
    const item = manuscripts.find(x => x.chapter === chapter);
    if (!item) throw new Error('请从章节列表选择一章。');
    await checkContext();
    const latest = await readText(item.path);
    if (latest !== item.raw) throw new Error('章节文件已在外部修改，请重新扫描章节目录。');
    if (revision !== selectionRevisionRef.current) return;
    currentRef.current = item; titleRef.current = item.chapter; bodyRef.current = item.body; dirtyRef.current = false;
    setCurrent(item); setTitleState(item.chapter); setBodyState(item.body); setDirty(false);
    setStatus('已载入章节；尚未修改。');
  }, [checkContext, manuscripts, readText]);

  const saveChapter = useCallback(async () => {
    if (saveInFlightRef.current) throw new Error('章节正在保存，请等待本次保存完成。');
    saveInFlightRef.current = true;
    const editRevision = editRevisionRef.current;
    const selectionRevision = selectionRevisionRef.current;
    const chapter = titleRef.current.trim();
    const snapshotBody = bodyRef.current;
    const selected = currentRef.current;
    const path = projectPathRef.current;
    try {
      const ctx = await checkContext();
      if (!chapter || !snapshotBody.trim()) throw new Error('章节标题和正文不能为空。');
      if (selected && selected.chapter !== chapter) throw new Error('不能直接修改已载入章节标题，请新建一章。');
      const target = path.slice(0,path.lastIndexOf('/') + 1) + 'chapters/' + core.chapterFileName(chapter);
      const raw = '# ' + chapter + '\n\n' + snapshotBody;
      if (core.utf8ByteLength(raw) > MAX_TEXT_BYTES) throw new Error('单章正文超过 500 KiB 读取上限；请拆分章节或整理文本后再保存。');
      const info = await statAt(ctx,target);
      const disk = info.exists ? await readAt(ctx,target) : null;
      if (!selected && disk !== null) throw new Error('目标章节文件已存在，请先扫描并载入。');
      if (selected && disk !== selected.raw) throw new Error('章节文件已被外部修改，本次未覆盖；请重新读取。');
      await host().fs.mkdir(target.slice(0,target.lastIndexOf('/')),{contextKey:ctx.contextKey});
      await host().fs.write(target,raw,{contextKey:ctx.contextKey});
      const saved = {chapter,body:snapshotBody,raw,path:target};
      if (selectionRevision === selectionRevisionRef.current) {
        currentRef.current = saved;
        setCurrent(saved);
        const stillDirty = editRevision !== editRevisionRef.current;
        dirtyRef.current = stillDirty;
        setDirty(stillDirty);
      }
      const scan = await scanFor(ctx,path);
      setManuscripts(scan.items);
      setStatus(editRevision === editRevisionRef.current && selectionRevision === selectionRevisionRef.current ? '章节已保存。' : '当前编辑仍有未保存修改；本次已保存较早版本。');
    } finally {
      saveInFlightRef.current = false;
    }
  }, [checkContext, readAt, scanFor, statAt]);

  const newChapter = useCallback(() => {
    if (dirtyRef.current && !window.confirm('丢弃未保存正文并新建章节吗？')) return;
    selectionRevisionRef.current++;
    currentRef.current = null; titleRef.current = ''; bodyRef.current = ''; dirtyRef.current = false;
    setCurrent(null); setTitleState(''); setBodyState(''); setDirty(false);
    setStatus('新建草稿；写入前不会修改磁盘。');
  }, []);

  const exportChapter = useCallback(async () => {
    if (!currentRef.current) throw new Error('请先读取或保存章节。');
    await host().clipboard.write('# ' + currentRef.current.chapter + '\n\n' + bodyRef.current);
    setStatus('Markdown 已复制到剪贴板。');
  }, []);

  const setTitle = useCallback(value => { editRevisionRef.current++; titleRef.current = value; setTitleState(value); dirtyRef.current = true; setDirty(true); }, []);
  const setBody = useCallback(value => { editRevisionRef.current++; bodyRef.current = value; setBodyState(value); dirtyRef.current = true; setDirty(true); }, []);
  const setContractDraft = useCallback((contract, isDirty = true) => { contractRevisionRef.current++; contractRef.current = contract; contractDirtyRef.current = isDirty; }, []);
  const markProjectDirty = useCallback(() => {
    projectRevisionRef.current++;
    setProjectRevision(projectRevisionRef.current);
    projectDirtyRef.current = true;
  }, []);
  const markProjectSaved = useCallback(revision => { if (revision === projectRevisionRef.current) projectDirtyRef.current = false; }, []);

  const manuscriptMap = useMemo(() => new Map(manuscripts.map(item => [item.chapter,{body:item.body}])), [manuscripts]);

  const value = useMemo(() => ({
    core, context, ready, error, status, setStatus, loadRevision, projectRevision:projectRevisionRef.current,
    project, projectPath, manuscripts, manuscriptMap,
    current, title, body, dirty, setTitle, setBody,
    contractDraft:contractRef.current, setContractDraft, markProjectDirty, markProjectSaved,
    load, saveProject, saveContract, selectChapter, saveChapter, newChapter, exportChapter,
    writeProject, scanManuscripts
  }), [context, ready, error, status, loadRevision, projectRevision, project, projectPath, manuscripts, manuscriptMap, current, title, body, dirty, setTitle, setBody, setContractDraft, markProjectDirty, markProjectSaved, load, saveProject, saveContract, selectChapter, saveChapter, newChapter, exportChapter, writeProject, scanManuscripts]);

  return value;
}

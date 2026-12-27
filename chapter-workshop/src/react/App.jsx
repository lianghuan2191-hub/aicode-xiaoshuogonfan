import React, {useEffect, useMemo, useState} from 'react';
import useWorkshop from './useWorkshop.js';
import WorkshopNav from './components/WorkshopNav.jsx';
import HelpDialog from './components/HelpDialog.jsx';
import NextStepCard from './components/NextStepCard.jsx';

const emptyContract = {chapter:'', purpose:'', fixedEvents:'', sceneBeats:'', ending:'', keep:'', avoid:'', status:'planned'};
const emptyProject = {title:'', genre:'', pov:'', style:'', characters:'', outline:'', continuity:'', timeline:'', knowledge:'', plotThreads:'', worldRules:'', sample:''};
const auditStatLabels = {characters:'字符数',hanCharacters:'汉字数',paragraphs:'段落数',sentences:'句数',averageSentenceLength:'平均句长'};

function Icon({name, className = 'h-4 w-4'}) {
  const paths = {
    sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    chevron: <path d="m7 10 5 5 5-5"/>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20"/></>,
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.9"/><path d="M12 17h.01"/></>
  };
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Field({label, hint, children}) {
  return <label className="field"><span className="field-label">{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

function Heading({eyebrow, title, description, number}) {
  return <div className="mb-6 flex items-start justify-between gap-4"><div><div className="section-eyebrow">{eyebrow}</div><h2 className="mt-1 font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h2>{description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}</div>{number && <span className="rounded-full border border-white/70 bg-white/55 px-3 py-1 font-mono text-xs text-mint-700">{number}</span>}</div>;
}

export default function App() {
  const w = useWorkshop();
  const [tab, setTab] = useState('write');
  const [helpOpen, setHelpOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [mode, setMode] = useState('draft');
  const [target, setTarget] = useState(2000);
  const [task, setTask] = useState('');
  const [source, setSource] = useState('');
  const [prompt, setPrompt] = useState('');
  const [contract, setContract] = useState(emptyContract);
  const [contractDirty, setContractDirty] = useState(false);
  const contractEditRevisionRef = React.useRef(0);
  const [selectedContractChapter, setSelectedContractChapter] = useState('');
  const [projectForm, setProjectForm] = useState(emptyProject);
  const projectEditRevisionRef = React.useRef(0);
  const hydratedProjectRef = React.useRef(null);
  const [quoteStyle, setQuoteStyle] = useState('curly');
  const [dashPolicy, setDashPolicy] = useState('warn');
  const [reviewChapter, setReviewChapter] = useState('');
  const [reviewStage, setReviewStage] = useState('structure');
  const [reviewScope, setReviewScope] = useState('');
  const [reviewTask, setReviewTask] = useState('');
  const [reviewPrompt, setReviewPrompt] = useState('');
  const [reviewReport, setReviewReport] = useState('');
  const [reviewSnapshot, setReviewSnapshot] = useState(null);
  const [reviewReportDirty, setReviewReportDirty] = useState(false);
  const reviewReportRevisionRef = React.useRef(0);
  const reviewLoadedKeyRef = React.useRef('');
  const reviewLoadedTargetRef = React.useRef({chapter:'',stage:'structure',scope:''});
  const [milestoneSelection, setMilestoneSelection] = useState([]);
  const [milestoneTask, setMilestoneTask] = useState('');
  const [milestonePrompt, setMilestonePrompt] = useState('');
  const [milestoneReport, setMilestoneReport] = useState('');
  const [milestoneSnapshot, setMilestoneSnapshot] = useState(null);
  const [reviseMode, setReviseMode] = useState('revise');
  const [strength, setStrength] = useState('light');
  const [revisionTask, setRevisionTask] = useState('');
  const [revisionText, setRevisionText] = useState('');
  const [auditText, setAuditText] = useState('');
  const [auditResult, setAuditResult] = useState(null);
  const [sealChapter, setSealChapter] = useState('');
  const [sealSource, setSealSource] = useState('');
  const [sealPayload, setSealPayload] = useState('');
  const [sealResult, setSealResult] = useState(null);
  const [sealFingerprint, setSealFingerprint] = useState('');

  const notify = (message, error = false) => { setNotice(message); setNoticeError(error); };
  const run = fn => { try { const result = fn(); if (result && typeof result.catch === 'function') result.catch(e => notify(e.message || String(e), true)); } catch (e) { notify(e.message || String(e), true); } };
  const later = fn => { Promise.resolve().then(fn).catch(e => notify(e.message || String(e), true)); };

  useEffect(() => {
    const hydrationKey = `${w.projectPath}:${w.loadRevision}`;
    if (!w.ready || hydratedProjectRef.current === hydrationKey) return;
    hydratedProjectRef.current = hydrationKey;
    setProjectForm(Object.fromEntries(Object.keys(emptyProject).map(key => [key, w.project?.[key] || ''])));
    setQuoteStyle(w.project?.quoteStyle || 'curly');
    setDashPolicy(w.project?.dashPolicy || 'warn');
    const saved = (w.project?.chapterLedger || []).find(item => item.chapter === w.project?.chapter);
    const legacy = {chapter:w.project?.chapter || '',purpose:w.project?.chapterPurpose || '',fixedEvents:w.project?.chapterFixedEvents || '',sceneBeats:w.project?.chapterBeats || '',ending:w.project?.chapterEnding || '',keep:w.project?.chapterKeep || '',avoid:w.project?.chapterAvoid || '',status:w.project?.chapterStatus || 'planned'};
    const loadedContract = saved || legacy;
    setContract(loadedContract);
    setSelectedContractChapter(saved?.chapter || '');
    setContractDirty(false);
    w.setContractDraft(loadedContract,false);
  }, [w.ready, w.projectPath, w.loadRevision, w.project]);

  useEffect(() => {
    if (!reviewChapter && w.manuscripts.length) setReviewChapter(w.manuscripts[0].chapter);
  }, [reviewChapter, w.manuscripts]);

  useEffect(() => {
    if (w.status) { setNotice(w.status); setNoticeError(false); }
  }, [w.status]);

  useEffect(() => {
    if (!reviewChapter) return;
    const targetChanged = reviewLoadedKeyRef.current && reviewLoadedKeyRef.current !== [reviewChapter,reviewStage,w.core.reviewHash(reviewScope.trim() || w.manuscripts.find(item => item.chapter === reviewChapter)?.body || '')].join(':');
    if (reviewSnapshot && !targetChanged) return;
    const manuscript = w.manuscripts.find(item => item.chapter === reviewChapter);
    if (reviewSnapshot && targetChanged) setReviewSnapshot(null);
    if (reviewReportDirty && targetChanged && !window.confirm('审读报告有未保存修改，切换章节、范围或阶段会放弃这些内容。继续吗？')) {
      setReviewChapter(reviewLoadedTargetRef.current.chapter);
      setReviewStage(reviewLoadedTargetRef.current.stage);
      setReviewScope(reviewLoadedTargetRef.current.scope);
      return;
    }
    const ledger = w.project?.reviewLedger || [];
    const scope = reviewScope.trim() || manuscript?.body || '';
    const key = [reviewChapter,reviewStage,w.core.reviewHash(scope)].join(':');
    if (reviewLoadedKeyRef.current === key) return;
    const ready = manuscript ? w.core.reviewReadiness(ledger,reviewChapter,reviewStage,manuscript.body,scope) : null;
    const record = ready?.reports?.[reviewStage];
    if (!reviewLoadedKeyRef.current || !reviewReportDirty || targetChanged) {
      setReviewReport(record?.text || '');
      setReviewReportDirty(false);
      reviewReportRevisionRef.current++;
    }
    reviewLoadedKeyRef.current = key;
    reviewLoadedTargetRef.current = {chapter:reviewChapter,stage:reviewStage,scope:reviewScope};
  }, [reviewChapter, reviewStage, reviewScope, reviewSnapshot, reviewReportDirty, w.project, w.manuscripts]);

  const profile = useMemo(() => ({
    ...projectForm,
    chapter: contract.chapter, chapterPurpose: contract.purpose, chapterFixedEvents: contract.fixedEvents,
    chapterBeats: contract.sceneBeats, chapterEnding: contract.ending, chapterKeep: contract.keep,
    chapterAvoid: contract.avoid, chapterStatus: contract.status, quoteStyle, dashPolicy
  }), [projectForm, contract, quoteStyle, dashPolicy]);

  const updateProjectField = (key, value) => {
    projectEditRevisionRef.current++;
    setProjectForm(current => ({...current,[key]:value}));
    w.markProjectDirty();
  };

  const setContractField = (key, value) => {
    contractEditRevisionRef.current++;
    const next = {...contract,[key]:value,...(key === 'status' ? {} : {status:'planned'})};
    setContract(next);
    w.setContractDraft(next);
    setContractDirty(true);
  };

  const compose = args => {
    const result = w.core.compose(args);
    setPrompt(result.prompt);
    notify(`指令已生成（${result.characters} 字符），尚未发送。`);
    return result;
  };

  const composeWrite = () => {
    const needsApproved = ['draft','continue','review','seal','chapterClose'].includes(mode);
    const hasSavedApproval = (w.project?.chapterLedger || []).some(item => item.chapter === contract.chapter && item.status === 'approved');
    if (needsApproved && contract.chapter && !hasSavedApproval) throw new Error('请先保存并确认本章执行卡；确认前不能使用此模式。');
    if (needsApproved && !contract.chapter) throw new Error('请先载入并确认本章执行卡。');
    const effectiveContract = {...(hasSavedApproval ? ((w.project?.chapterLedger || []).find(item => item.chapter === contract.chapter) || contract) : contract)};
    if (needsApproved) {
      effectiveContract.status = 'approved';
      for (const [key, value] of Object.entries({chapter:effectiveContract.chapter,chapterPurpose:effectiveContract.purpose,chapterFixedEvents:effectiveContract.fixedEvents,chapterBeats:effectiveContract.sceneBeats,chapterEnding:effectiveContract.ending,chapterKeep:effectiveContract.keep,chapterAvoid:effectiveContract.avoid,chapterStatus:'approved'})) {
        if (value && !profile[key]) profile[key] = value;
      }
    }
    compose({mode, task, text:mode === 'seal' ? sealSource : source, targetWords:Number(target), profile, chapterContract:{...effectiveContract,status:effectiveContract.status}});
  };

  const saveContract = () => later(async () => {
    if (contract.status === 'approved') {
      const approved = window.confirm('保存后，该执行卡会以“已确认”状态用于正文与收口指令。确定已核对并确认吗？');
      if (!approved) return;
    }
    const revision = contractEditRevisionRef.current;
    const contractSnapshot = {...contract};
    const saved = await w.saveContract(contractSnapshot);
    if (saved) {
      if (revision === contractEditRevisionRef.current) {
        setContractDirty(false);
        setSelectedContractChapter(contractSnapshot.chapter);
        notify('执行卡已保存。');
      } else notify('已保存本次执行卡快照；新修改仍未保存。');
    }
  });

  const selectContract = chapter => {
    if (contractDirty && !window.confirm('执行卡有未保存修改，切换会放弃这些修改。继续吗？')) return;
    contractEditRevisionRef.current++;
    const found = (w.project?.chapterLedger || []).find(item => item.chapter === chapter);
    const next = found || emptyContract;
    setContract(next); w.setContractDraft(next,false); setSelectedContractChapter(found?.chapter || ''); setContractDirty(false);
  };

  const saveProject = () => later(async () => {
    const revision = projectEditRevisionRef.current;
    const persistenceRevision = w.projectRevision;
    const fields = {...projectForm,quoteStyle,dashPolicy};
    await w.saveProject(current => ({...current,...fields}));
    if (revision === projectEditRevisionRef.current) {
      w.markProjectSaved(persistenceRevision);
      notify('作品资料已保存。');
    } else notify('已保存本次资料快照；新输入仍未保存。');
  });

  const copy = text => later(async () => { await window.aicode.clipboard.write(text); notify('已复制。'); });
  const draft = (text, append = false) => later(async () => {
    if (!text.trim()) throw new Error('请先生成指令。');
    const ctx = await window.aicode.context();
    await window.aicode.chat.setDraft(text, ctx.sessionId ? {sessionId:ctx.sessionId, append} : {append});
    notify('已放入聊天输入框，尚未发送。');
  });
  const newSession = text => later(async () => {
    if (!text.trim()) throw new Error('请先生成指令。');
    const created = await window.aicode.chat.createSession({title:('写作 · ' + (projectForm.title || '新故事')).slice(0, 100), mode:'build'});
    await window.aicode.chat.openSession(created.session.id);
    await window.aicode.chat.setDraft(text, {sessionId:created.session.id});
    notify('已新建写作会话并填入草稿，尚未发送。');
  });

  const buildReview = () => {
    const manuscript = w.manuscripts.find(item => item.chapter === reviewChapter);
    if (!manuscript) throw new Error('请先保存并选择一章。');
    const scope = reviewScope.trim() || manuscript.body;
    const ready = w.core.reviewReadiness(w.project?.reviewLedger || [], reviewChapter, reviewStage, manuscript.body, scope);
    if (!ready.ready) throw new Error('请先完成并保存前置审读阶段。');
    const result = w.core.reviewStage({chapter:reviewChapter, text:scope, stage:reviewStage, task:reviewTask, chapterContract:(w.project?.chapterLedger || []).find(item => item.chapter === reviewChapter), project:profile, previousReviews:Object.fromEntries(Object.entries(ready.reports).map(([key, value]) => [key, value.text]))});
    setReviewPrompt(result.prompt);
    setReviewSnapshot({chapter:reviewChapter, stage:reviewStage, bodyHash:w.core.reviewHash(manuscript.body), scopeHash:w.core.reviewHash(scope), taskHash:w.core.reviewHash(reviewTask.trim()), promptHash:w.core.reviewHash(result.prompt)});
    reviewLoadedKeyRef.current = [reviewChapter,reviewStage,w.core.reviewHash(scope)].join(':');
    reviewLoadedTargetRef.current = {chapter:reviewChapter,stage:reviewStage,scope:reviewScope};
    setReviewReport('');
    reviewReportRevisionRef.current++;
    setReviewReportDirty(true);
    notify('审读指令已生成，请交给当前聊天模型并核对报告。');
  };

  const saveReview = () => later(async () => {
    const manuscript = w.manuscripts.find(item => item.chapter === reviewChapter);
    if (!manuscript || !reviewSnapshot) throw new Error('请先构建当前审读指令。');
    const reportRevision = reviewReportRevisionRef.current;
    const scope = reviewScope.trim() || manuscript.body;
    if (reviewSnapshot.chapter !== reviewChapter || reviewSnapshot.stage !== reviewStage || reviewSnapshot.bodyHash !== w.core.reviewHash(manuscript.body) || reviewSnapshot.scopeHash !== w.core.reviewHash(scope) || reviewSnapshot.taskHash !== w.core.reviewHash(reviewTask.trim()) || reviewSnapshot.promptHash !== w.core.reviewHash(reviewPrompt)) throw new Error('章节、范围、关注点或指令已变化，请重新构建。');
    const ledger = w.core.saveReviewReport({reviewLedger:w.project?.reviewLedger || [], chapter:reviewChapter, body:manuscript.body, scope, stage:reviewStage, report:reviewReport, taskHash:reviewSnapshot.taskHash, promptHash:reviewSnapshot.promptHash});
    await w.writeProject(current => ({...current,reviewLedger:ledger}));
    if (reportRevision === reviewReportRevisionRef.current) {
      setReviewSnapshot(null);
      setReviewReportDirty(false);
      reviewLoadedKeyRef.current = '';
    }
    notify('本阶段审读已保存。');
  });

  const buildMilestone = () => {
    const chapters = w.manuscripts.filter(item => milestoneSelection.includes(item.chapter)).map(item => ({chapter:item.chapter, text:item.body}));
    const result = w.core.buildBatchReview({chapters, task:milestoneTask});
    setMilestonePrompt(result.prompt);
    setMilestoneReport('');
    setMilestoneSnapshot({snapshotHash:result.snapshotHash, promptHash:w.core.reviewHash(result.prompt)});
    notify(`已为 ${result.chapterCount} 章生成复盘指令。`);
  };

  const saveMilestone = () => later(async () => {
    if (!milestoneSnapshot) throw new Error('请先构建复盘指令。');
    const chapters = w.manuscripts.filter(item => milestoneSelection.includes(item.chapter)).map(item => ({chapter:item.chapter, text:item.body}));
    const result = w.core.buildBatchReview({chapters, task:milestoneTask});
    if (result.snapshotHash !== milestoneSnapshot.snapshotHash || w.core.reviewHash(milestonePrompt) !== milestoneSnapshot.promptHash) throw new Error('章节、关注点或指令已变化，请重新构建。');
    const ledger = w.core.saveBatchReview({ledger:w.project?.batchReviewLedger || [], chapters, task:milestoneTask, report:milestoneReport, expectedSnapshotHash:milestoneSnapshot.snapshotHash, promptHash:milestoneSnapshot.promptHash});
    await w.writeProject(current => ({...current,batchReviewLedger:ledger}));
    setMilestoneSnapshot(null); setMilestoneReport(''); notify('阶段复盘已保存。');
  });

  const validateSeal = () => {
    if (!(w.project?.chapterLedger || []).some(item => item.chapter === sealChapter && item.status === 'approved')) throw new Error('请先确认该章执行卡。');
    const result = w.core.validateSeal({chapter:sealChapter, sourceText:sealSource, payload:sealPayload});
    setSealResult(result);
    setSealFingerprint(JSON.stringify({chapter:sealChapter, sourceText:sealSource, payload:sealPayload}));
    notify('引文已逐字核对；这不代表事实解释已确认。');
  };

  const saveSeal = () => later(async () => {
    if (!sealResult || sealFingerprint !== JSON.stringify({chapter:sealChapter, sourceText:sealSource, payload:sealPayload})) throw new Error('内容变化，请重新校验。');
    const ledger = [...(w.project?.sealLedger || []).filter(item => item.chapter !== sealChapter), {...sealResult, savedAt:new Date().toISOString()}];
    await w.writeProject(current => ({...current,sealLedger:ledger}));
    notify('已保存候选，未合并正史。');
  });

  const goTab = id => {
    setTab(id);
    setHelpOpen(false);
    window.scrollTo({top:0, behavior:'smooth'});
  };

  const workspacePath = w.context?.workspace || '';
  const workspaceName = w.context?.workspaceName || (workspacePath ? workspacePath.split('/').filter(Boolean).pop() : '');
  const workspaceState = w.ready ? '已连接当前工作区' : w.error ? '工作区连接失败' : '正在连接当前工作区';

  return <div className="min-h-screen px-3 pb-10 pt-5 text-ink sm:px-6 sm:pt-8">
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"><div className="absolute -left-28 -top-28 h-80 w-80 rounded-full bg-emerald-200/35 blur-3xl"/><div className="absolute -right-20 top-56 h-96 w-96 rounded-full bg-lime-100/50 blur-3xl"/><div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-teal-100/30 blur-3xl"/></div>
    <div className="mx-auto max-w-7xl">
      <header className="mb-5 flex flex-nowrap items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 flex-1 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl rounded-bl-md bg-mint-700 font-serif text-lg font-bold text-white shadow-soft sm:h-12 sm:w-12 sm:rounded-2xl sm:text-xl">拾</div><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-mint-700 sm:text-[10px]">Chapter Workshop · 写作工作台</p><h1 className="whitespace-nowrap font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">拾章小说工坊</h1><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500"><span>当前作品</span><strong className="max-w-[12rem] truncate text-mint-700">{w.project?.title || '未命名作品'}</strong><span>·</span><span>{w.manuscripts.length} 章</span>{w.dirty && <span className="unsaved-chip">正文未保存</span>}</div></div></div>
        <div className="flex shrink-0 items-center gap-2"><div className="hidden items-center gap-2 rounded-full border border-white/70 bg-white/60 px-3 py-2 text-xs text-mint-900 shadow-soft backdrop-blur-xl sm:flex"><span className={`h-2 w-2 rounded-full ${w.ready ? 'bg-emerald-500' : 'bg-amber-500'}`}/>{w.ready ? '工作区已连接' : '正在连接工作区'}</div><div className="hidden sm:block"><button type="button" className="secondary-button min-h-0 px-3 py-2 text-xs" onClick={() => setHelpOpen(true)}><Icon name="help"/>怎么用</button></div><div className="sm:hidden"><button type="button" className="secondary-button min-h-0 px-2.5 py-2" onClick={() => setHelpOpen(true)} aria-label="打开使用说明"><Icon name="help"/></button></div></div>
      </header>
      <div className={`workspace-bar ${w.ready ? 'workspace-connected' : w.error ? 'workspace-error' : ''}`} title={workspacePath || undefined}>
        <span className="workspace-dot" aria-hidden="true"/>
        <span className="workspace-state">{workspaceState}</span>
        <strong className="workspace-name">{workspaceName || '未选择工作区'}</strong>
        {workspacePath && <span className="workspace-path">{workspacePath}</span>}
      </div>
      <div role="status" className={`mb-4 rounded-2xl border px-4 py-3 text-sm shadow-soft backdrop-blur-xl ${noticeError || w.error ? 'border-rose-200/80 bg-rose-50/80 text-rose-800' : 'border-white/80 bg-white/65 text-slate-600'}`}>{notice || w.error || w.status || '从任一工作区开始，创作、审读和保存都由你确认。'}</div>
      <WorkshopNav tab={tab} onChange={goTab} onHelp={() => setHelpOpen(true)} />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>

      {tab === 'write' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="从这里开始" title="准备下一章" description="用当前聊天模型生成可编辑指令；检查后由你决定是否发送。" number="01 / 08"/><NextStepCard w={w} onJump={goTab} onHelp={() => setHelpOpen(true)}/><div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,.85fr)]"><div className="space-y-4"><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]"><Field label="创作阶段"><select className="control" value={mode} onChange={e => setMode(e.target.value)}><option value="idea">开书：故事核与前三章</option><option value="conceptPlan">题材诊断：卖点与故事引擎</option><option value="outline">章纲：目标、阻碍与后果</option><option value="chapterPlan">准备本章执行卡</option><option value="openingReview">开篇成交检查</option><option value="draft">正文：完整章节</option><option value="continue">续写：接住前文断点</option><option value="review">审读本章</option><option value="chapterClose">章节交付收口</option><option value="seal">复盘：生成待确认状态变更</option></select></Field><Field label="目标中文字符数"><input className="control" type="number" min="100" max="10000" step="100" value={target} onChange={e => setTarget(Number(e.target.value))}/></Field></div><Field label="这次要写什么"><textarea className="control min-h-28" value={task} onChange={e => setTask(e.target.value)} placeholder="写下本次目标、冲突、必须发生的事件或希望改善的阅读效果。"/></Field><Field label="前文 / 本章素材" hint="续写时保留最后动作和当前视角"><textarea className="control min-h-48 font-serif leading-8" value={mode === 'seal' ? sealSource : source} onChange={e => mode === 'seal' ? setSealSource(e.target.value) : setSource(e.target.value)} placeholder="粘贴前文、已有段落或参考材料。"/></Field><button className="primary-button w-full" onClick={() => run(composeWrite)}><Icon name="sparkle"/>生成创作指令<Icon name="chevron" className="h-4 w-4 -rotate-90"/></button></div><aside className="space-y-3"><details className="bento-inset group" open><summary className="flex cursor-pointer list-none items-center gap-3 p-4"><span className="icon-tile"><Icon name="file"/></span><span className="min-w-0 flex-1"><strong className="block text-sm">章节执行卡</strong><small className="block text-xs text-slate-500">正文前确认目标、节拍与禁区</small></span><Icon name="chevron" className="h-4 w-4 text-slate-400 transition group-open:rotate-180"/></summary><div className="space-y-3 border-t border-white/70 p-4"><Field label="载入已保存版本"><select className="control" value={selectedContractChapter} onChange={e => selectContract(e.target.value)}><option value="">当前编辑卡 / 未保存</option>{(w.project?.chapterLedger || []).map(item => <option key={item.chapter} value={item.chapter}>{item.chapter} · {item.status === 'approved' ? '已确认' : '待确认'}</option>)}</select></Field><Field label="章节编号 / 章名"><input className="control" value={contract.chapter} onChange={e => setContractField('chapter', e.target.value)} placeholder="第 1 章 · 失物招领"/></Field><Field label="本章功能 / 主角欲望与失败代价"><textarea className="control" value={contract.purpose} onChange={e => setContractField('purpose', e.target.value)}/></Field><Field label="固定事件与不可更改事实"><textarea className="control" value={contract.fixedEvents} onChange={e => setContractField('fixedEvents', e.target.value)}/></Field><Field label="场景节拍"><textarea className="control min-h-24" value={contract.sceneBeats} onChange={e => setContractField('sceneBeats', e.target.value)}/></Field><Field label="章末落点"><textarea className="control" value={contract.ending} onChange={e => setContractField('ending', e.target.value)}/></Field><Field label="必须保留"><textarea className="control" value={contract.keep} onChange={e => setContractField('keep', e.target.value)}/></Field><Field label="视角与人物禁区"><textarea className="control" value={contract.avoid} onChange={e => setContractField('avoid', e.target.value)}/></Field><label className="flex items-start gap-3 rounded-xl border border-mint-200/70 bg-mint-50/70 p-3 text-xs leading-5"><input type="checkbox" checked={contract.status === 'approved'} onChange={e => setContractField('status', e.target.checked ? 'approved' : 'planned')}/><span>我已检查并确认这张执行卡，可以开始写正文</span></label><button className="secondary-button w-full" onClick={saveContract}>保存执行卡</button></div></details><div className="bento-inset flex gap-3 p-4"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500"/><div><strong className="text-xs">作者始终掌握最后决定</strong><p className="mt-1 text-xs leading-5 text-slate-500">指令由你检查后发送；正文、章节状态和故事正史不会自动改写。</p></div></div></aside></div></section>}

      {tab === 'manuscript' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="正文" title="正文稿件" description="先保存，再读取；Markdown 文件保存在当前作品内，保存前会检查文件冲突。" number="02 / 08"/><div className="grid gap-3 sm:grid-cols-2"><Field label="选择已保存章节"><select className="control" value={w.current?.chapter || ''} onChange={e => run(() => w.selectChapter(e.target.value))}><option value="">新章节</option>{w.manuscripts.map(item => <option key={item.chapter} value={item.chapter}>{item.chapter}</option>)}</select></Field><Field label="章节标题"><input className="control" value={w.title} onChange={e => w.setTitle(e.target.value)}/></Field></div><Field label="章节正文"><textarea className="control min-h-[54vh] font-serif text-base leading-8" value={w.body} onChange={e => w.setBody(e.target.value)} placeholder="在这里编辑章节正文。保存是手动操作。"/></Field><div className="action-row"><button className="secondary-button" onClick={w.newChapter}>新建空白章</button><button className="secondary-button" onClick={() => run(() => w.selectChapter(w.current?.chapter || ''))}>重新读取</button><button className="primary-button" onClick={() => run(() => w.saveChapter())}>保存章节</button><button className="secondary-button" onClick={() => run(() => w.exportChapter())}>导出 Markdown</button></div><p className="mt-3 text-xs text-slate-500">{w.status}</p></section>}

      {tab === 'review' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="按顺序检查" title="分步审读" description="先结构，再人物、连续性、节奏、语言和章末落点；保存本阶段报告后才解锁下一阶段。" number="03 / 08"/><div className="grid gap-3 sm:grid-cols-2"><Field label="章节"><select className="control" value={reviewChapter} onChange={e => setReviewChapter(e.target.value)}><option value="">选择章节</option>{w.manuscripts.map(item => <option key={item.chapter} value={item.chapter}>{item.chapter}</option>)}</select></Field><Field label="审读阶段"><select className="control" value={reviewStage} onChange={e => setReviewStage(e.target.value)}>{w.core.REVIEW_STAGES.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></Field></div><Field label="本轮审读范围"><textarea className="control" value={reviewScope} onChange={e => setReviewScope(e.target.value)} placeholder="留空则审读整章，也可粘贴一个场景片段。"/></Field><Field label="本阶段关注点"><textarea className="control" value={reviewTask} onChange={e => setReviewTask(e.target.value)} placeholder="例如：重点核对人物知情边界。"/></Field><div className="mb-4 flex flex-wrap gap-2">{w.core.REVIEW_STAGES.map(stage => { const manuscript = w.manuscripts.find(item => item.chapter === reviewChapter); const ready = manuscript ? w.core.reviewReadiness(w.project?.reviewLedger || [], reviewChapter, stage.id, manuscript.body, reviewScope || manuscript.body) : null; return <span key={stage.id} className="status-chip">{stage.label} · {ready?.completed ? '已保存' : ready?.ready ? '可审' : '等待前序'}</span>; })}</div><button className="primary-button" onClick={() => run(buildReview)}><Icon name="sparkle"/>构建本阶段审读指令</button><Field label="审读指令"><textarea className="control min-h-36 font-mono text-xs" value={reviewPrompt} onChange={e => setReviewPrompt(e.target.value)}/></Field><div className="action-row"><button className="secondary-button" onClick={() => draft(reviewPrompt, false)}>放入聊天输入框</button><button className="secondary-button" onClick={() => copy(reviewPrompt)}>复制指令</button></div><Field label="模型返回的阶段报告"><textarea className="control min-h-40" value={reviewReport} onChange={e => { reviewReportRevisionRef.current++; setReviewReport(e.target.value); setReviewReportDirty(true); }} placeholder="粘贴报告，核对证据后确认保存。"/></Field><button className="primary-button" disabled={!reviewSnapshot || !reviewReport.trim()} onClick={saveReview}><Icon name="check"/>确认并保存报告</button></section>}

      {tab === 'milestone' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="阶段回看" title="阶段复盘" description="一次选 2–12 章做阶段性回看，不自动触发、不承诺问题数量。" number="04 / 08"/><div className="grid gap-2 sm:grid-cols-2">{w.manuscripts.map(item => <label key={item.chapter} className="flex items-start gap-3 rounded-xl border border-white/70 bg-white/50 p-3 text-sm"><input type="checkbox" checked={milestoneSelection.includes(item.chapter)} onChange={e => setMilestoneSelection(current => e.target.checked ? [...current, item.chapter] : current.filter(x => x !== item.chapter))}/><span>{item.chapter}<small className="block text-xs text-slate-500">{[...item.body].length} 字</small></span></label>)}</div><Field label="本轮关注点"><textarea className="control" value={milestoneTask} onChange={e => setMilestoneTask(e.target.value)}/></Field><div className="action-row"><button className="primary-button" onClick={() => run(buildMilestone)}><Icon name="sparkle"/>构建复盘指令</button><button className="secondary-button" onClick={() => draft(milestonePrompt, false)}>放入聊天</button><button className="secondary-button" onClick={() => copy(milestonePrompt)}>复制</button></div><Field label="复盘指令"><textarea className="control min-h-36 font-mono text-xs" value={milestonePrompt} onChange={e => setMilestonePrompt(e.target.value)}/></Field><Field label="复盘报告"><textarea className="control min-h-36" value={milestoneReport} onChange={e => setMilestoneReport(e.target.value)}/></Field><button className="primary-button" onClick={saveMilestone}><Icon name="check"/>确认保存复盘</button><div className="mt-6 space-y-3"><h3 className="font-serif text-lg font-semibold">历史复盘</h3>{(w.project?.batchReviewLedger || []).slice().reverse().map((record, index) => <details key={record.savedAt || index} className="bento-inset p-4"><summary className="cursor-pointer text-sm font-medium">{(record.chapters || []).map(item => item.chapter).join('、')} · {w.core.batchReviewIsFresh(record, w.manuscriptMap) ? '正文未变更' : '复盘过期'}</summary><pre className="mt-3 whitespace-pre-wrap text-xs leading-6">{record.report}</pre></details>)}</div></section>}

      {tab === 'revise' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="编辑" title="修改润色" description="保留剧情事实和人物声口，按你指定的力度修改。" number="05 / 08"/><div className="grid gap-3 sm:grid-cols-2"><Field label="处理方式"><select className="control" value={reviseMode} onChange={e => setReviseMode(e.target.value)}><option value="revise">修订全文</option><option value="diagnose">只诊断，不改写</option></select></Field><Field label="修改力度"><select className="control" value={strength} onChange={e => setStrength(e.target.value)}><option value="light">轻润色</option><option value="medium">中度修订</option><option value="deep">结构重写</option></select></Field></div><Field label="必须保留 / 希望改善"><textarea className="control" value={revisionTask} onChange={e => setRevisionTask(e.target.value)}/></Field><Field label="待修订原文"><textarea className="control min-h-60 font-serif" value={revisionText} onChange={e => setRevisionText(e.target.value)}/></Field><button className="primary-button" onClick={() => run(() => compose({mode:reviseMode, task:revisionTask, text:revisionText, strength, targetWords:Number(target), profile}))}><Icon name="sparkle"/>生成修订指令</button></section>}

      {tab === 'audit' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="本地检查" title="文本检查" description="不上传原稿、不调用模型；结果是人工核对线索，不是来源判定或评分。" number="06 / 08"/><Field label="待检查正文"><textarea className="control min-h-60 font-serif" value={auditText} onChange={e => setAuditText(e.target.value)}/></Field><div className="action-row"><button className="primary-button" onClick={() => run(() => setAuditResult(w.core.audit({text:auditText, profile})))}><Icon name="sparkle"/>开始本地检查</button><button className="secondary-button" onClick={() => setAuditText(revisionText)}>从修订区取原文</button><button className="secondary-button" disabled={!auditResult} onClick={() => copy(JSON.stringify(auditResult, null, 2))}>复制报告</button></div>{auditResult && <div className="mt-5 space-y-4"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(auditResult.stats).slice(0, 4).map(([key, value]) => <div key={key} className="bento-inset p-3 text-xs text-slate-500">{auditStatLabels[key] || key}<strong className="mt-1 block text-lg text-ink">{value}</strong></div>)}</div>{auditResult.findings.map((finding, index) => <article key={index} className="border-t border-mint-900/10 py-4"><strong className="text-sm">第 {finding.line} 行 · 第 {finding.column} 列 · {finding.rule}</strong><blockquote className="my-2 border-l-2 border-mint-500 pl-3 text-sm">{finding.excerpt}</blockquote><p className="text-sm text-slate-600">{finding.suggestion}</p></article>)}<div className="bento-inset p-4"><h3 className="text-sm font-semibold">人工复核清单</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-xs leading-5 text-slate-600">{auditResult.semanticReview.map((item,index)=><li key={index}>{item}</li>)}</ul></div></div>}</section>}

      {tab === 'project' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="作品资料" title="故事资料" description="书名、人物、大纲和世界规则；先填一点也能开始，只有点击保存才会写入。" number="07 / 08"/><div className="grid gap-3 sm:grid-cols-2">{[['title', '书名'], ['genre', '题材'], ['pov', '叙事视角']].map(([key, label]) => <Field key={key} label={label}><input className="control" value={projectForm[key]} onChange={e => updateProjectField(key,e.target.value)}/></Field>)}</div>{[['style', '文风与禁区'], ['characters', '人物声口 / 关系 / 设定'], ['outline', '故事大纲'], ['continuity', '连续性摘要'], ['timeline', '时间线'], ['knowledge', '人物知情表'], ['plotThreads', '伏笔 / 故事线'], ['worldRules', '世界规则 / 能力代价'], ['sample', '作者授权的文风样本']].map(([key, label]) => <Field key={key} label={label}><textarea className="control" value={projectForm[key]} onChange={e => updateProjectField(key,e.target.value)}/></Field>)}<div className="grid gap-3 sm:grid-cols-2"><Field label="对白引号"><select className="control" value={quoteStyle} onChange={e => { setQuoteStyle(e.target.value); updateProjectField('quoteStyle',e.target.value); }}><option value="curly">中文弯引号</option><option value="corner">直角引号</option><option value="preserve">沿用原稿</option></select></Field><Field label="破折号"><select className="control" value={dashPolicy} onChange={e => { setDashPolicy(e.target.value); updateProjectField('dashPolicy',e.target.value); }}><option value="warn">提示人工判断</option><option value="allow">允许</option><option value="forbid">禁用</option></select></Field></div><div className="action-row"><button className="primary-button" onClick={saveProject}>保存资料</button><button className="secondary-button" onClick={() => later(async () => { await w.load(); notify('已重新读取资料。'); })}>重新读取</button><button className="secondary-button" onClick={() => copy(JSON.stringify({...w.project, ...projectForm, ...contract}, null, 2))}>复制 JSON</button></div></section>}

      {tab === 'canon' && <section className="bento-card p-4 sm:p-7"><Heading eyebrow="收口" title="章节收口" description="把审读结果收成候选；只校验引用是否存在，不自动合并正史。" number="08 / 08"/><Field label="章节名"><input className="control" value={sealChapter} onChange={e => setSealChapter(e.target.value)}/></Field><Field label="已审阅正文"><textarea className="control min-h-48 font-serif" value={sealSource} onChange={e => setSealSource(e.target.value)}/></Field><Field label="复盘 JSON"><textarea className="control min-h-48 font-mono text-xs" value={sealPayload} onChange={e => setSealPayload(e.target.value)}/></Field><div className="action-row"><button className="primary-button" onClick={() => run(validateSeal)}>校验原文引句</button><button className="secondary-button" onClick={saveSeal}>保存候选</button></div>{sealResult && <pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-xl bg-white/55 p-4 text-xs">{JSON.stringify(sealResult, null, 2)}</pre>}</section>}

      </div>

      {prompt && <section className="bento-card mt-5 p-4 sm:p-6"><Heading eyebrow="待确认" title="可编辑的创作指令" description="下面操作只填入聊天草稿或复制；不会自动发送。"/><textarea className="control min-h-56 font-mono text-xs" value={prompt} onChange={e => setPrompt(e.target.value)}/><div className="action-row"><button className="primary-button" onClick={() => draft(prompt, true)}>放入当前聊天</button><button className="secondary-button" onClick={() => newSession(prompt)}>新建写作会话并填入</button><button className="secondary-button" onClick={() => copy(prompt)}>复制</button></div></section>}

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} onJump={goTab} activeTab={tab}/>
    </div>
  </div>;
}

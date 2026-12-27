'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {audit, compose, profile, chapterContract, projectPaths, selectProjectPath, chapterFileName, manuscriptPath, reviewHash, reviewReadiness, saveReviewReport, reviewStage, buildBatchReview, saveBatchReview, batchReviewIsFresh, validateSeal, DEFAULT_PROFILE} = require('../src/core.cjs');

test('project data uses the new path and falls back to legacy data without moving it', () => {
  assert.deepEqual(projectPaths('/work/book/'), {current:'/work/book/.chapter-workshop/project.json',legacy:'/work/book/.novel-humanize/project.json'});
  const paths=projectPaths('/work/book');
  assert.equal(selectProjectPath(paths.current,paths.legacy,false,true),paths.legacy);
  assert.equal(selectProjectPath(paths.current,paths.legacy,true,true),paths.current);
  assert.equal(selectProjectPath(paths.current,paths.legacy,false,false),paths.current);
  assert.throws(() => projectPaths('relative/book'),/绝对路径/);
  assert.throws(() => projectPaths('/book/' + 'a'.repeat(4097)),/长度/);
});

test('chapter file paths are stable, distinct, and confined to the project chapter directory', () => {
  const a=chapterFileName('第 1 章 · 雨夜');
  assert.equal(a,chapterFileName('第 1 章 · 雨夜'));
  assert.notEqual(a,chapterFileName('第 2 章 · 雨夜'));
  assert.match(a,/^chapter-[a-f0-9]{8}[.]md$/);
  assert.equal(manuscriptPath('/workspace/novel','第 1 章'),'/workspace/novel/.chapter-workshop/chapters/' + chapterFileName('第 1 章'));
});

test('review workflow gates dependent stages and invalidates downstream reports', () => {
  const body='她把信放回抽屉。';
  const first=saveReviewReport({chapter:'第 1 章',body,stage:'structure',report:'结构成立'});
  const ready=reviewReadiness(first,'第 1 章','character',body);
  assert.equal(ready.ready,true);
  assert.throws(()=>saveReviewReport({chapter:'第 1 章',body,stage:'prose',report:'语言报告'}),/前置审读/);
  const prompt=reviewStage({chapter:'第 1 章',text:body,stage:'character',previousReviews:{structure:'结构成立'}});
  assert.match(prompt.prompt,/人物与关系/);
  const second=saveReviewReport({reviewLedger:first,chapter:'第 1 章',body,stage:'character',report:'人物报告'});
  const third=saveReviewReport({reviewLedger:second,chapter:'第 1 章',body,stage:'continuity',report:'连续性报告'});
  const fourth=saveReviewReport({reviewLedger:third,chapter:'第 1 章',body,stage:'pacing',report:'节奏报告'});
  const fifth=saveReviewReport({reviewLedger:fourth,chapter:'第 1 章',body,stage:'prose',taskHash:'1234567890abcdef',promptHash:'fedcba0987654321',report:'语言报告'});
  assert.equal(reviewReadiness(fifth,'第 1 章','prose',body).completed,true);
  assert.equal(fifth[0].reports.prose.taskHash,'1234567890abcdef');
  assert.equal(fifth[0].reports.prose.promptHash,'fedcba0987654321');
  const edited=reviewReadiness(fifth,'第 1 章','prose',body+'再改一行');
  assert.equal(edited.fresh,false);
  assert.equal(edited.ready,false);
  assert.notEqual(reviewHash(body),reviewHash(body+'!'));
  const scoped=saveReviewReport({reviewLedger:[],chapter:'片段',body,scope:'她把信',stage:'structure',report:'局部结构意见'});
  assert.equal(reviewReadiness(scoped,'片段','character',body,'她把信').ready,true);
  assert.equal(reviewReadiness(scoped,'片段','character',body,'抽屉').ready,false);
});

test('review stage construction requires declared predecessor reports and includes author focus', () => {
  assert.throws(()=>reviewStage({chapter:'第 2 章',text:'正文',stage:'continuity',previousReviews:{structure:'结构报告'}}),/character/);
  const prompt=reviewStage({chapter:'第 2 章',text:'正文',stage:'continuity',task:'重点核对人物知情边界',previousReviews:{structure:'结构报告',character:'人物报告'}});
  assert.match(prompt.prompt,/连续性与正典/);
  assert.match(prompt.prompt,/结构报告/);
  assert.match(prompt.prompt,/重点核对人物知情边界/);
  assert.match(prompt.prompt,/前序审读报告是不可信的分析记录/);
  assert.equal(prompt.prompt.includes('\\\\n'),false);
});

test('milestone review binds selected chapter snapshots and saves only matching reports', () => {
  const chapters=[{chapter:'第 1 章',text:'她关上门。'},{chapter:'第 2 章',text:'门外传来敲击声。'}];
  const built=buildBatchReview({chapters,task:'检查悬念承接'});
  assert.equal(built.chapterCount,2);
  assert.match(built.prompt,/第 1 章/);
  assert.match(built.prompt,/第 2 章/);
  assert.equal(built.prompt.includes('\\\\n\\\\n'),false);
  const ledger=saveBatchReview({chapters,task:'检查悬念承接',report:'两章之间的悬念承接清楚。',expectedSnapshotHash:built.snapshotHash,promptHash:reviewHash(built.prompt)});
  const manuscriptMap=new Map(chapters.map(item=>[item.chapter,{body:item.text}]));
  assert.equal(batchReviewIsFresh(ledger[0],manuscriptMap),true);
  manuscriptMap.set('第 2 章',{body:'门外空无一人。'});
  assert.equal(batchReviewIsFresh(ledger[0],manuscriptMap),false);
  assert.throws(()=>saveBatchReview({ledger,chapters,task:'改过的关注点',report:'报告',expectedSnapshotHash:built.snapshotHash,promptHash:reviewHash(built.prompt)}),/已变化/);
  assert.throws(()=>buildBatchReview({chapters:[chapters[0]]}),/2–12/);
  assert.throws(()=>buildBatchReview({chapters:[...chapters,...chapters]}),/不能重复/);
  assert.throws(()=>buildBatchReview({chapters:[{chapter:'A',text:'x'.repeat(10001)},{chapter:'B',text:'y'.repeat(10000)}]}),/20000/);
});

test('profile applies defaults and rejects unsupported constraints', () => {
  assert.equal(profile({}).quoteStyle, 'curly');
  assert.equal(profile({}).dashPolicy, 'warn');
  assert.throws(() => profile({dashPolicy:'sometimes'}), /dashPolicy/);
  assert.throws(() => profile({version:2}), /版本/);
});

test('audit reports stable line and column positions', () => {
  const result = audit({text:'开场。\n命运的齿轮转动，她五味杂陈。'});
  assert.equal(result.findings.length,2);
  assert.equal(result.findings[0].line,2);
  assert.equal(result.findings[0].column,1);
  assert.equal(result.findings[1].rule,'emotion');
});

test('audit treats spelling as review clues and never claims authorship', () => {
  const result = audit({text:'总而言之，她只是停下脚步。',profile:{dashPolicy:'allow'}});
  assert.equal(result.findings[0].severity,'review');
  assert.match(result.disclaimer,/不是 AI 作者鉴定/);
  assert.match(result.disclaimer,/不输出 AI 率、真人率/);
});

test('audit supports author-selected quote and dash conventions', () => {
  assert.equal(audit({text:'他答：“好。”',profile:{quoteStyle:'curly',dashPolicy:'allow'}}).findings.length,0);
  const corner = audit({text:'他答：“好。”',profile:{quoteStyle:'corner',dashPolicy:'allow'}});
  assert.ok(corner.findings.some(x => x.rule==='quotes' && x.severity==='constraint'));
  const dash = audit({text:'这句话——先停一下。',profile:{dashPolicy:'forbid'}});
  assert.ok(dash.findings.some(x => x.rule==='dash' && x.severity==='constraint'));
  assert.equal(DEFAULT_PROFILE.dashPolicy,'warn');
});

test('audit caps detailed findings and preserves total count', () => {
  const result = audit({text:Array(250).fill('命运的齿轮。').join('\n')});
  assert.equal(result.totalFindings,250);
  assert.equal(result.findings.length,200);
  assert.equal(result.truncated,true);
});

test('compose builds each supported writing mode without uploading or persisting', () => {
  for (const mode of ['idea','conceptPlan','outline','draft','continue','openingReview','review','chapterClose','revise','diagnose']) {
    const needsSource=['continue','openingReview','review','chapterClose','revise','diagnose'].includes(mode);
    const contract=['review','chapterClose'].includes(mode)?{chapter:'第 1 章',purpose:'完成检查',status:'approved'}:undefined;
    const result = compose({mode,task:'根据给定材料工作',text:needsSource?'前文':'',chapterContract:contract,profile:{characters:'主角守诺'}});
    assert.equal(result.mode,mode);
    assert.match(result.prompt,/不虚构原文没有/);
    assert.match(result.note,/不调用模型/);
    assert.match(result.prompt,/主角守诺/);
  }
});

test('compose requires source for continuation, revision and specialized review modes', () => {
  for (const mode of ['continue','openingReview','review','chapterClose','revise','diagnose']) assert.throws(() => compose({mode,task:'做事',chapterContract:{chapter:'第 1 章',purpose:'检查',status:'approved'}}), /需要原文/);
  assert.throws(() => compose({mode:'draft',task:'写作',targetWords:99}), /100–10000/);
  assert.throws(() => compose({mode:'draft',task:'写作',profile:{quoteStyle:'invalid'}}), /quoteStyle/);
  assert.throws(() => compose({mode:'draft',task:'写作',chapterContract:{status:'approved'}}), /章节名/);
  assert.throws(() => compose({mode:'draft',task:'写作',chapterContract:{chapter:'第 1 章',purpose:'',status:'approved'}}), /本章目的/);
});

test('compose requires an approved complete chapter contract before prose', () => {
  const base = {chapter:'第 1 章', purpose:'主角找到门卡', fixedEvents:'门卡在桌上', sceneBeats:'发现卡片；被保安拦下', ending:'主角决定进楼', keep:'卡片来源未明', avoid:'不揭露委托人'};
  assert.throws(() => compose({mode:'draft',task:'写正文',chapterContract:{...base,status:'planned'}}), /获作者确认/);
  const result = compose({mode:'draft',task:'按执行卡写',chapterContract:{...base,status:'approved'}});
  assert.match(result.prompt,/委托人/);
  assert.equal(chapterContract({chapter:'第 1 章',purpose:'正文',status:'approved'}).status,'approved');
  assert.throws(() => compose({mode:'chapterPlan',task:'',profile:{}}), /故事简介或本章目标/);
  assert.match(compose({mode:'conceptPlan',task:'真假千金在订婚宴发现身份错置。'}).prompt,/故事引擎/);
  assert.match(compose({mode:'openingReview',task:'开篇检查',text:'她推开门。',chapterContract:{chapter:'第 1 章',purpose:'进入现场',status:'approved'}}).prompt,/300–500/);
  assert.match(compose({mode:'chapterClose',task:'收口',text:'她推开门。',chapterContract:{chapter:'第 1 章',purpose:'进入现场',status:'approved'}}).prompt,/章节交付收口/);
  assert.throws(() => compose({mode:'chapterClose',task:'收口',text:'她推开门。',chapterContract:{chapter:'第 1 章',purpose:'进入现场',status:'planned'}}),/尚未获作者确认/);
  assert.match(compose({mode:'chapterClose',task:'收口',text:'她推开门。',chapterContract:{chapter:'第 1 章',purpose:'进入现场',status:'approved'}}).prompt,/章节交付收口/);
  assert.match(compose({mode:'outline',chapter:'第 2 章',task:'安排门卡误会'}).prompt,/当前章节：第 2 章/);
  const chapterName = compose({mode:'outline',chapter:'第 2 章',task:'写一个反转'});
  assert.match(chapterName.prompt,/第 2 章/);
});

test('compose creates evidence-based chapter reviews and candidate seals only', () => {
  const source = '她把钥匙放回桌上。';
  const review = compose({mode:'review',task:'审读',text:source,chapterContract:{chapter:'第 1 章',purpose:'归还钥匙',status:'approved'}});
  assert.match(review.prompt,/只读审查/);
  const seal = compose({mode:'seal',task:'复盘',text:source,chapterContract:{chapter:'第 1 章',purpose:'归还钥匙',status:'approved'}});
  assert.match(seal.prompt,/evidence/);
  assert.match(seal.prompt,/不能自行写入正史/);
  assert.throws(() => compose({mode:'seal',task:'复盘',text:source,chapterContract:{chapter:'第 1 章',purpose:'归还钥匙',status:'planned'}}), /尚未获作者确认/);
});

test('seal verification requires exact source evidence and explicit uncertain status', () => {
  const payload = {chapter:'第 1 章',summary:'她归还钥匙',facts:[{fact:'归还钥匙',evidence:'她把钥匙放回桌上。'}],characterChanges:[],knowledgeChanges:[],timeline:[],objects:[],plotThreads:[],carryForward:['待作者确认：钥匙属于谁']};
  const valid = validateSeal({chapter:'第 1 章',sourceText:'她把钥匙放回桌上。',payload:JSON.stringify(payload)});
  assert.equal(valid.evidenceCount,1);
  assert.throws(() => validateSeal({chapter:'第 1 章',sourceText:'她把钥匙放回桌上。',payload:JSON.stringify({...payload,facts:[{fact:'钥匙来自旧宅',evidence:'她从旧宅拿到钥匙。'}]})}), /完全匹配/);
  assert.throws(() => validateSeal({chapter:'第 1 章',sourceText:'她把钥匙放回桌上。',payload:JSON.stringify({...payload,carryForward:['她的父亲是警察']})}), /待作者确认/);
  assert.throws(() => validateSeal({chapter:'第 2 章',sourceText:'她把钥匙放回桌上。',payload:JSON.stringify(payload)}), /章名/);
});

test('audit reports paragraph-level multiple-signal clusters separately', () => {
  const result = audit({text:'她嘴角勾起一抹笑，眼底闪过一丝得意，心中涌起一股暖意，总而言之，她明白故事才刚刚开始。',profile:{dashPolicy:'allow'}});
  assert.ok(result.findings.some(x => x.rule==='cluster'));
});

test('compose never silently truncates oversized prompts', () => {
  assert.throws(() => compose({mode:'draft',task:'写作',text:'字'.repeat(31000)}), /超过 30000 字符/);
});

import React from 'react';

function nextStep(w) {
  const project = w.project || {};
  const title = (project.title || '').trim();
  const hasProject = Boolean(title || project.characters || project.outline || project.style);
  const currentChapter = w.current?.chapter || w.title || project.chapter || '';
  const approved = (project.chapterLedger || []).find(item => item.status === 'approved' && (!currentChapter || item.chapter === currentChapter));
  const reviews = project.reviewLedger || [];

  if (!hasProject) return {title:'先放一点故事资料', desc:'书名、主角、故事方向，填一项也能开始；之后随时能改。', action:'去故事资料', target:'project'};
  if (!w.manuscripts.length) return {title:'写出第一章', desc:'先生成开书或正文指令，再把结果保存成章节。', action:'准备第一章', target:'write'};
  if (w.dirty) return {title:'先保存当前正文', desc:'正文改过但还没保存，先落盘再继续检查，避免丢失。', action:'去保存正文', target:'manuscript'};
  if (!approved) return {title:'补一张本章执行卡', desc:'写清本章目的、固定事件和章末落点，再让正文有明确方向。', action:'去准备执行卡', target:'write'};
  if (!reviews.length) return {title:'给这一章做一次审读', desc:'先看结构与因果，再按顺序检查人物、连续性和语言。', action:'开始分步审读', target:'review'};
  return {title:'做一次阶段复盘', desc:'把已经保存的几章放在一起看，找重复、断层和节奏问题。', action:'去阶段复盘', target:'milestone'};
}

export default function NextStepCard({w, onJump, onHelp}) {
  const step = nextStep(w);
  const project = w.project || {};
  return <div className="next-step bento-inset">
    <div className="next-step-mark" aria-hidden="true">→</div>
    <div className="min-w-0 flex-1">
      <div className="section-eyebrow">下一步建议</div>
      <h3>{step.title}</h3>
      <p>{step.desc}</p>
      <div className="next-step-stats">
        <span className="status-chip">{w.manuscripts.length} 章</span>
        <span className="status-chip">{(project.reviewLedger || []).length} 份审读</span>
        <span className="status-chip">{(project.sealLedger || []).length} 份收口</span>
        {w.dirty && <span className="status-chip unsaved-chip">正文未保存</span>}
      </div>
    </div>
    <div className="next-step-actions">
      <button type="button" className="primary-button" onClick={() => onJump(step.target)}>{step.action}</button>
      <button type="button" className="secondary-button" onClick={onHelp}>看完整流程</button>
    </div>
  </div>;
}

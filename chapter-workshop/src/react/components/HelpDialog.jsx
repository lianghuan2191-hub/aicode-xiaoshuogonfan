import React, {useEffect, useRef} from 'react';
import {createPortal} from 'react-dom';
import {NAV_ITEMS, QUICK_STEPS} from '../navigation.js';

export default function HelpDialog({open, onClose, onJump, activeTab}) {
  const closeRef = useRef(null);
  const bodyRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({preventScroll:true});
    const resetScroll = () => { if (bodyRef.current) bodyRef.current.scrollTop = 0; };
    resetScroll();
    const frame = requestAnimationFrame(resetScroll);
    const timer = setTimeout(resetScroll, 80);
    const onKey = event => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = oldOverflow;
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }, [open]);

  if (!open) return null;

  const jump = id => { onJump(id); onClose(); };

  return createPortal(<div className="help-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="help-panel" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <div className="help-head">
        <div>
          <div className="section-eyebrow">新手导航</div>
          <h2 id="help-title">这个工作台怎么用</h2>
          <p>不用一次填完。先做当前最需要的一步，其他功能随时可以从顶部切换。</p>
        </div>
        <button ref={closeRef} type="button" className="help-close" onClick={onClose} aria-label="关闭帮助">×</button>
      </div>

      <div className="help-body" ref={bodyRef}>
        <section className="help-section">
          <h3>第一次用，按这 5 步</h3>
          <ol className="help-steps">
            {QUICK_STEPS.map((step, index) => <li key={step.tab}>
              <button type="button" className="help-step" onClick={() => jump(step.tab)}>
                <span className="help-step-number">{index + 1}</span>
                <span><strong>{step.title}</strong><small>{step.desc}</small></span>
                <span className="help-step-go">去这里</span>
              </button>
            </li>)}
          </ol>
        </section>

        <section className="help-section help-swipe-tip">
          <h3>顶部功能条可以左右滑动</h3>
          <p>手机上 8 个功能不会挤在一行。看到渐变、箭头或“左右滑动查看更多功能”的提示时，直接横向滑动即可。键盘也可以用左右方向键切换。</p>
        </section>

        <section className="help-section">
          <h3>全部功能</h3>
          <div className="help-grid">
            {NAV_ITEMS.map(item => <button key={item.id} type="button" className={`help-link ${activeTab === item.id ? 'help-link-active' : ''}`} onClick={() => jump(item.id)}>
              <span className="help-link-number">{item.number}</span>
              <span><strong>{item.label}</strong><small>{item.desc}</small></span>
            </button>)}
          </div>
        </section>

        <p className="help-note">安全边界：工作台只生成可编辑指令、保存你确认的内容；不会自动发送聊天，也不会自动改写正文或故事正史。</p>
      </div>
    </div>
  </div>, document.body);
}

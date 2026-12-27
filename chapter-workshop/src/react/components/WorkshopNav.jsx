import React, {useCallback, useEffect, useRef, useState} from 'react';
import {NAV_ITEMS} from '../navigation.js';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function WorkshopNav({tab, onChange, onHelp}) {
  const scroller = useRef(null);
  const buttons = useRef({});
  const pendingFocus = useRef(null);
  const [overflow, setOverflow] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const update = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const max = Math.max(0, box.scrollWidth - box.clientWidth);
    setOverflow(max > 4);
    setAtStart(box.scrollLeft <= 4);
    setAtEnd(box.scrollLeft >= max - 4);
  }, []);

  useEffect(() => {
    update();
    const box = scroller.current;
    if (!box) return;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(box);
    window.addEventListener('resize', update);
    return () => { observer?.disconnect(); window.removeEventListener('resize', update); };
  }, [update]);

  useEffect(() => {
    const box = scroller.current;
    const item = buttons.current[tab];
    if (!box || !item) return;
    const left = item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2;
    box.scrollTo({left:Math.max(0, left), behavior:reduceMotion() ? 'auto' : 'smooth'});
    if (pendingFocus.current === tab) {
      item.focus({preventScroll:true});
      pendingFocus.current = null;
    }
  }, [tab]);

  const scroll = direction => {
    const box = scroller.current;
    if (!box) return;
    box.scrollBy({left:direction * Math.max(180, box.clientWidth * 0.72), behavior:reduceMotion() ? 'auto' : 'smooth'});
  };

  const onKeyDown = event => {
    const current = NAV_ITEMS.findIndex(item => item.id === tab);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % NAV_ITEMS.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = NAV_ITEMS.length - 1;
    else return;
    event.preventDefault();
    const id = NAV_ITEMS[next].id;
    pendingFocus.current = id;
    onChange(id);
  };

  const active = NAV_ITEMS.find(item => item.id === tab) || NAV_ITEMS[0];

  return <>
    <div className="nav-shell">
      <div className="relative">
        {overflow && !atStart && <div className="nav-fade nav-fade-left" aria-hidden="true"/>}
        {overflow && !atEnd && <div className="nav-fade nav-fade-right" aria-hidden="true"/>}
        <div ref={scroller} className="nav-scroll" role="tablist" aria-label="工坊功能导航" onScroll={update} onKeyDown={onKeyDown}>
          {NAV_ITEMS.map(item => <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={tab === item.id ? `panel-${item.id}` : undefined}
            tabIndex={tab === item.id ? 0 : -1}
            ref={node => { buttons.current[item.id] = node; }}
            className={`nav-item ${tab === item.id ? 'nav-item-active' : ''}`}
            onClick={() => onChange(item.id)}
            title={item.desc}
          ><span className="nav-number">{item.number}</span><span>{item.label}</span></button>)}
        </div>
        {overflow && !atStart && <button type="button" className="nav-arrow nav-arrow-left" onClick={() => scroll(-1)} aria-label="向左查看更多功能">‹</button>}
        {overflow && !atEnd && <button type="button" className="nav-arrow nav-arrow-right" onClick={() => scroll(1)} aria-label="向右查看更多功能">›</button>}
      </div>
      {overflow && <div className="nav-hint" aria-hidden="true"><span>←</span>{atStart ? '向右滑动查看更多功能' : atEnd ? '已到最后一个功能，向左滑动返回' : '左右滑动查看更多功能'}<span>→</span></div>}
    </div>
    <div className="nav-meta">
      <span className="nav-meta-label">当前</span>
      <p><strong>{active.label}</strong><span> · {active.desc}</span></p>
      <button type="button" className="nav-help hidden sm:inline-block" onClick={onHelp}>怎么用</button>
    </div>
  </>;
}

import { useEffect } from "react";
import { raise } from "../../lib/toplayer";

/** Global tooltip layer: every `title` becomes `data-tip`, shown in a custom bubble. The browser tooltip never appears. */
export function TooltipLayer() {
  useEffect(() => {
    const tip = document.createElement("div");
    tip.id = "u-tip";
    tip.setAttribute("role", "tooltip");
    tip.setAttribute("popover", "manual"); // above dialogs too
    document.body.appendChild(tip);
    let cur: HTMLElement | null = null;
    let timer = 0;
    const convert = (root: ParentNode) => {
      root.querySelectorAll?.("[title]").forEach((el) => {
        const t = el.getAttribute("title");
        if (t) el.setAttribute("data-tip", t);
        el.removeAttribute("title");
      });
    };
    convert(document);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "attributes" && m.attributeName === "title") {
          const el = m.target as HTMLElement;
          const t = el.getAttribute("title");
          if (t !== null) { if (t) el.setAttribute("data-tip", t); el.removeAttribute("title"); if (el === cur) place(el); }
        } else m.addedNodes.forEach((n) => { if (n.nodeType === 1) { const el = n as HTMLElement; if (el.hasAttribute("title")) convert(el.parentNode || el); convert(el); } });
      }
    });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["title"] });
    const place = (el: HTMLElement) => {
      tip.textContent = el.getAttribute("data-tip") || "";
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom || "1") || 1;
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let x = (r.left + r.width / 2) / zoom - tw / 2;
      let y = r.top < 48 * zoom ? r.bottom / zoom + 8 : r.top / zoom - th - 8;
      const W = window.innerWidth / zoom, H = window.innerHeight / zoom;
      if (y + th > H - 4) y = r.top / zoom - th - 6;
      x = Math.max(4, Math.min(W - tw - 4, x));
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
    };
    const over = (e: Event) => {
      const el = (e.target as HTMLElement)?.closest?.("[data-tip]") as HTMLElement | null;
      if (el === cur) return;
      cur = el;
      clearTimeout(timer);
      tip.classList.remove("on");
      if (!el || !el.getAttribute("data-tip")) return;
      timer = window.setTimeout(() => { if (!el.isConnected) return; raise(tip); place(el); tip.classList.add("on"); }, 380);
    };
    const hide = () => { cur = null; clearTimeout(timer); tip.classList.remove("on"); };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", hide);
    return () => {
      mo.disconnect(); tip.remove();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", hide);
    };
  }, []);
  return null;
}
